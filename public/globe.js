import { initialLongitude, projectCzechia } from './globe-render.js';
import { createGlobeWebGL } from './globe-webgl.js';

const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
const slowDevice = navigator.connection?.saveData === true
  || (navigator.deviceMemory !== undefined && navigator.deviceMemory < 2)
  || (navigator.hardwareConcurrency > 0 && navigator.hardwareConcurrency < 3);
const lowerResolution = (navigator.hardwareConcurrency > 0 && navigator.hardwareConcurrency < 5)
  || (navigator.deviceMemory !== undefined && navigator.deviceMemory < 4);
const mounts = new Map();
let texturePromise;
let userPaused = false;

function texture() {
  texturePromise ??= (async () => {
    const image = new Image();
    image.src = new URL('./globe-coast-distance.png', import.meta.url).href;
    await image.decode();
    return image;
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
  let renderer;
  const interval = lowerResolution ? 1000 / 30 : 1000 / 60;

  const canvas = document.createElement('canvas');
  canvas.className = 'globe-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  if (slowDevice || !window.WebGL2RenderingContext) return { update() {}, dispose() {} };

  const button = document.createElement('button');
  button.className = 'globe-control';
  button.type = 'button';
  button.hidden = true;
  host.append(canvas, button);

  function canAnimate() {
    return !disposed && visible && !document.hidden && !motion.matches && !unavailable;
  }

  function usePoster() {
    unavailable = true;
    update();
  }

  function draw() {
    try { renderer.draw(longitude); }
    catch { usePoster(); return; }
    const marker = projectCzechia(longitude);
    host.style.setProperty('--globe-marker-x', `${(marker.x * 100).toFixed(3)}%`);
    host.style.setProperty('--globe-marker-y', `${(marker.y * 100).toFixed(3)}%`);
    host.style.setProperty('--globe-marker-opacity', marker.opacity.toFixed(3));
  }

  function resizeCanvas() {
    if (!renderer || unavailable || disposed) return;
    const width = Math.min(host.clientWidth, host.clientHeight || host.clientWidth);
    const ratio = Math.min(window.devicePixelRatio || 1, 3);
    const limit = lowerResolution ? 1280 : 2560;
    const size = Math.max(256, Math.min(limit, Math.round(width * ratio * 1.25 / 8) * 8));
    if (canvas.width === size && canvas.height === size) return;
    canvas.width = size;
    canvas.height = size;
    draw();
  }

  async function prepare() {
    if (preparing || !canAnimate()) return;
    preparing = true;
    try {
      const image = await texture();
      if (!canAnimate()) return;
      renderer = createGlobeWebGL(canvas, image);
      resizeCanvas();
    } catch {
      unavailable = true;
    } finally {
      preparing = false;
      update();
    }
  }

  function animate(time) {
    frame = 0;
    if (!renderer || !canAnimate() || userPaused) return;
    if (!previousTime) previousTime = time;
    const elapsed = time - previousTime;
    if (elapsed >= interval - 1) {
      longitude = (longitude + Math.min(elapsed, 100) * 360 / 78_000) % 360;
      previousTime = time;
      draw();
    }
    if (canAnimate()) frame = requestAnimationFrame(animate);
  }

  function update() {
    const liveGraphic = Boolean(renderer) && !motion.matches && !unavailable;
    host.classList.toggle('globe-is-live', liveGraphic);
    button.hidden = !liveGraphic;
    const label = userPaused ? 'Spustit otáčení Země' : 'Pozastavit otáčení Země';
    button.dataset.paused = String(userPaused);
    button.setAttribute('aria-label', label);
    button.title = label;

    const active = canAnimate();
    if (active && !renderer) void prepare();
    const rotating = active && !userPaused && liveGraphic;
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
  canvas.addEventListener('webglcontextlost', usePoster);

  let intersection;
  if ('IntersectionObserver' in window) {
    intersection = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      update();
    }, { threshold: 0.06 });
    intersection.observe(host);
  }

  function queueResize() {
    clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(resizeCanvas, 120);
  }
  let resize;
  if ('ResizeObserver' in window) {
    resize = new ResizeObserver(queueResize);
    resize.observe(host);
  }
  window.addEventListener('resize', queueResize);

  update();
  return {
    update,
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      clearTimeout(resizeTimer);
      window.removeEventListener('resize', queueResize);
      intersection?.disconnect();
      resize?.disconnect();
      renderer?.dispose();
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
