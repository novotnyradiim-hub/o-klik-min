import { createGlobe, initialLongitude, projectCzechia } from './globe-render.js';

const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
const slowDevice = navigator.connection?.saveData === true
  || (navigator.deviceMemory !== undefined && navigator.deviceMemory < 2)
  || (navigator.hardwareConcurrency > 0 && navigator.hardwareConcurrency < 3);
const lowerResolution = (navigator.hardwareConcurrency > 0 && navigator.hardwareConcurrency < 6)
  || (navigator.deviceMemory !== undefined && navigator.deviceMemory < 4);
const mounts = new Map();
let texturePromise;
let userPaused = false;

function texture() {
  texturePromise ??= (async () => {
    // Coastline mask from the public-domain Natural Earth 1:110m Land dataset (v5.1.2).
    const image = new Image();
    image.src = new URL('./globe-land.png', import.meta.url).href;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw Error('Canvas 2D');
    context.drawImage(image, 0, 0);
    return context.getImageData(0, 0, canvas.width, canvas.height);
  })();
  return texturePromise;
}

function mount(host) {
  let visible = !('IntersectionObserver' in window);
  let longitude = initialLongitude;
  let previousTime = 0;
  let frame = 0;
  let resizeTimer = 0;
  let disposed = false;
  let unavailable = false;
  let preparing = false;
  let resolution = 0;
  let frameCost = 0;
  let draw;

  const canvas = document.createElement('canvas');
  canvas.className = 'globe-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  const context = canvas.getContext('2d');
  if (!context || slowDevice) return { update() {}, dispose() {} };

  const button = document.createElement('button');
  button.className = 'globe-control';
  button.type = 'button';
  button.hidden = true;
  host.append(canvas, button);

  function canAnimate() {
    return !disposed && visible && !document.hidden && !motion.matches && !unavailable;
  }

  function currentResolution() {
    const width = Math.min(host.clientWidth, host.clientHeight || host.clientWidth);
    const ratio = Math.min(lowerResolution ? 1.25 : 1.6, window.devicePixelRatio || 1);
    return Math.max(240, Math.min(lowerResolution ? 640 : 832, Math.round(width * ratio / 8) * 8));
  }

  async function prepare() {
    if (preparing || !canAnimate()) return;
    preparing = true;
    await new Promise((resolve) => {
      if ('requestIdleCallback' in window) window.requestIdleCallback(resolve, { timeout: 800 });
      else window.setTimeout(resolve, 130);
    });
    try {
      if (!canAnimate()) return;
      const { data, width, height } = await texture();
      if (!canAnimate()) return;
      resolution = currentResolution();
      const render = createGlobe(resolution, data, width, height);
      canvas.width = resolution;
      canvas.height = resolution;
      const frameData = context.createImageData(resolution, resolution);
      draw = () => {
        const start = performance.now();
        render(longitude, frameData.data);
        context.putImageData(frameData, 0, 0);
        const marker = projectCzechia(longitude);
        host.style.setProperty('--globe-marker-x', `${(marker.x * 100).toFixed(3)}%`);
        host.style.setProperty('--globe-marker-y', `${(marker.y * 100).toFixed(3)}%`);
        host.style.setProperty('--globe-marker-opacity', marker.opacity.toFixed(3));
        frameCost = performance.now() - start;
      };
      draw();
    } catch {
      unavailable = true;
    } finally {
      preparing = false;
      update();
    }
  }

  function animate(time) {
    frame = 0;
    if (!canAnimate() || userPaused) return;
    if (!previousTime) previousTime = time;
    const elapsed = time - previousTime;
    const interval = Math.max(resolution >= 680 ? 42 : 30, frameCost * 2.5);
    if (elapsed >= interval) {
      longitude = (longitude + Math.min(elapsed, 100) * 360 / 78_000) % 360;
      previousTime = time;
      draw();
    }
    frame = requestAnimationFrame(animate);
  }

  function update() {
    const liveGraphic = Boolean(draw) && !motion.matches && !unavailable;
    host.classList.toggle('globe-is-live', liveGraphic);
    button.hidden = !liveGraphic;
    const label = userPaused ? 'Spustit otáčení Země' : 'Pozastavit otáčení Země';
    button.dataset.paused = String(userPaused);
    button.setAttribute('aria-label', label);
    button.title = label;

    const active = canAnimate();
    if (active && (!draw || resolution !== currentResolution())) void prepare();
    const rotating = active && !userPaused && Boolean(draw);
    host.classList.toggle('globe-is-rotating', rotating);
    if (rotating) {
      if (!frame) frame = requestAnimationFrame(animate);
    } else {
      cancelAnimationFrame(frame);
      frame = 0;
      previousTime = 0;
    }
  }

  button.addEventListener('click', () => {
    userPaused = !userPaused;
    update();
  });

  let intersection;
  if ('IntersectionObserver' in window) {
    intersection = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      update();
    }, { threshold: 0.06 });
    intersection.observe(host);
  }

  let resize;
  if ('ResizeObserver' in window) {
    resize = new ResizeObserver(() => {
      clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        if (draw && resolution !== currentResolution()) void prepare();
      }, 160);
    });
    resize.observe(host);
  }

  update();
  return {
    update,
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      clearTimeout(resizeTimer);
      intersection?.disconnect();
      resize?.disconnect();
    },
  };
}

function sync() {
  for (const [host, controller] of mounts) {
    if (!host.isConnected) {
      controller.dispose();
      mounts.delete(host);
    }
  }
  for (const host of document.querySelectorAll('.hero-globe[data-globe]')) {
    if (!mounts.has(host)) mounts.set(host, mount(host));
  }
}

const updateAll = () => {
  for (const controller of mounts.values()) controller.update();
};

new MutationObserver(sync).observe(document.querySelector('main') || document.body, { childList: true, subtree: true });
document.addEventListener('visibilitychange', updateAll);
motion.addEventListener('change', updateAll);
sync();
