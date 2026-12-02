import { initialLongitude, projectCzechia } from './globe-render.js';
import { createGlobeWebGL } from './globe-webgl.js';

const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
const compactViewport = window.matchMedia('(max-width: 760px)');
const slowDevice = navigator.connection?.saveData === true
  || (navigator.deviceMemory !== undefined && navigator.deviceMemory < 2)
  || (navigator.hardwareConcurrency > 0 && navigator.hardwareConcurrency < 3);
const lowerResolution = (navigator.hardwareConcurrency > 0 && navigator.hardwareConcurrency < 5)
  || (navigator.deviceMemory !== undefined && navigator.deviceMemory < 4);
const mounts = new Map();
const surfaceTextures = new Map();
let cloudTexture;
let userPaused = false;

async function loadTexture(path) {
  const image = new Image();
  image.src = new URL(path, import.meta.url).href;
  await image.decode();
  return image;
}

async function textures(compact) {
  if (!surfaceTextures.has(compact)) {
    surfaceTextures.set(compact, loadTexture(compact ? './globe-surface-2048.webp' : './globe-surface-4096.webp'));
  }
  cloudTexture ??= loadTexture('./globe-clouds.webp');
  const [surface, clouds] = await Promise.all([surfaceTextures.get(compact), cloudTexture]);
  return { surface, clouds };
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
    const compact = compactViewport.matches || lowerResolution;
    const ratio = Math.min(window.devicePixelRatio || 1, compact ? 2 : 2.5);
    const limit = compact ? 1120 : 2200;
    const size = Math.max(256, Math.min(limit, Math.round(width * ratio * 1.18 / 8) * 8));
    if (canvas.width === size && canvas.height === size) return;
    canvas.width = size;
    canvas.height = size;
    draw();
  }

  async function prepare() {
    if (preparing || !canAnimate()) return;
    preparing = true;
    try {
      const assets = await textures(compactViewport.matches || lowerResolution);
      if (!canAnimate()) return;
      renderer = createGlobeWebGL(canvas, assets);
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
    const fps = compactViewport.matches || lowerResolution ? 30 : 60;
    if (elapsed >= 1000 / fps - 1) {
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
