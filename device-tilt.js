// One sensor stream for the portrait, sharpener, and all mounted project cards.
const subscribers = new Set();
let currentX = 0, currentY = 0;

export function subscribeTilt(callback) {
  subscribers.add(callback);
  callback(currentX, currentY);
  return () => subscribers.delete(callback);
}

function publish(x, y) {
  if (x === currentX && y === currentY) return;
  currentX = x; currentY = y;
  for (const callback of subscribers) callback(x, y);
}

const toggle = document.getElementById('device-tilt-toggle');
if (toggle) setup(toggle);

function setup(button) {
  const panel = button.closest('.tilt-control');
  const status = document.getElementById('device-tilt-status');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const touch = matchMedia('(any-pointer: coarse)');
  const orientation = window.DeviceOrientationEvent;
  const screenAngle = () => screen.orientation?.angle ?? window.orientation ?? 0;
  const supported = () => window.isSecureContext && !!orientation &&
    (navigator.maxTouchPoints > 0 || touch.matches) && !reduce.matches;

  let enabled = false, listening = false, permissionAttempt = 0;
  let neutral = null, angle = 0, timeout = 0, frame = 0;
  let nextX = 0, nextY = 0;
  const radians = Math.PI / 180;
  // A tilt of about 20° reaches the full visual range. Ignore sub-pixel jitter.
  const range = Math.sin(20 * radians);
  const scaled = value => Math.round(64 * Math.max(-1, Math.min(1, value / range))) / 64;

  function recenter() {
    neutral = null;
    angle = screenAngle();
    cancelAnimationFrame(frame);
    frame = 0;
    publish(0, 0);
  }

  function sample(event) {
    if (!Number.isFinite(event.beta) || !Number.isFinite(event.gamma)) return;
    if (angle !== screenAngle()) recenter();
    const beta = event.beta * radians, gamma = event.gamma * radians;
    const alpha = Number.isFinite(event.alpha) ? event.alpha * radians : null;
    if (!neutral) {
      clearTimeout(timeout);
      neutral = {alpha, cosB: Math.cos(beta), sinB: Math.sin(beta), cosG: Math.cos(gamma), sinG: Math.sin(gamma)};
      return;
    }

    // Express the current screen normal in the starting device's frame
    // (deviceorientation uses Z-X-Y order). Only relative heading is needed.
    const heading = alpha !== null && neutral.alpha !== null ? alpha - neutral.alpha : 0;
    const nx = Math.sin(gamma), ny = -Math.sin(beta) * Math.cos(gamma);
    const nz = Math.cos(beta) * Math.cos(gamma);
    const x = nx * Math.cos(heading) - ny * Math.sin(heading);
    const y = nx * Math.sin(heading) + ny * Math.cos(heading);
    const right = neutral.cosG * x + neutral.sinG * (neutral.sinB * y - neutral.cosB * nz);
    const down = -(neutral.cosB * y + neutral.sinB * nz);
    const rotation = angle * radians;
    nextX = scaled(right * Math.cos(rotation) + down * Math.sin(rotation));
    nextY = scaled(down * Math.cos(rotation) - right * Math.sin(rotation));
    if (!frame) frame = requestAnimationFrame(() => { frame = 0; publish(nextX, nextY); });
  }

  function pause() {
    window.removeEventListener('deviceorientation', sample);
    listening = false;
    clearTimeout(timeout);
    recenter();
  }
  function start() {
    if (listening || !enabled || document.hidden) return;
    recenter();
    listening = true;
    window.addEventListener('deviceorientation', sample);
    timeout = setTimeout(() => disable('No tilt data received. You can try again.'), 5000);
  }
  function disable(message = '') {
    ++permissionAttempt;
    enabled = false;
    pause();
    button.disabled = false;
    button.setAttribute('aria-pressed', 'false');
    status.textContent = message;
  }
  function updateSupport() {
    const available = supported();
    if (!available) disable();
    panel.hidden = !available;
  }

  button.addEventListener('click', async () => {
    if (enabled) { disable(); return; }
    if (!supported()) return;
    const attempt = ++permissionAttempt;
    button.disabled = true;
    status.textContent = '';
    try {
      // Safari requires the permission request to begin inside this tap handler.
      const permission = typeof orientation.requestPermission === 'function' ?
        await orientation.requestPermission() : 'granted';
      if (attempt !== permissionAttempt) return;
      if (permission !== 'granted') { disable('Motion access was denied.'); return; }
      enabled = true;
      button.disabled = false;
      button.setAttribute('aria-pressed', 'true');
      start();
    } catch {
      if (attempt === permissionAttempt) disable('Motion access is unavailable.');
    }
  });
  reduce.addEventListener('change', updateSupport);
  touch.addEventListener('change', updateSupport);
  screen.orientation?.addEventListener?.('change', recenter);
  window.addEventListener('orientationchange', recenter);
  document.addEventListener('visibilitychange', () => document.hidden ? pause() : start());
  window.addEventListener('pagehide', pause);
  window.addEventListener('pageshow', start);
  updateSupport();
}
