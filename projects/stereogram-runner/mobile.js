// Touch controls for the original, fixed-camera Pages release.
function attachMobileControls(shell) {
  const field = shell.querySelector('.playfield');
  const landscape = matchMedia('(orientation: landscape) and (pointer: coarse)');
  let tap;
  let triedFullscreen = false;
  let wasFullscreen = false;

  function setLandscape(active) {
    shell.toggleAttribute('data-mobile-landscape', active);
    tap = null;
    triedFullscreen = false;
  }

  function rotate() {
    setLandscape(landscape.matches);
    if (!landscape.matches && document.fullscreenElement === field) {
      document.exitFullscreen().catch(() => {});
    }
  }

  function enterNativeFullscreen() {
    if (triedFullscreen || !shell.hasAttribute('data-mobile-landscape') ||
        !document.fullscreenEnabled || !field.requestFullscreen) return;
    triedFullscreen = true;
    field.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
  }

  landscape.addEventListener('change', rotate);
  document.addEventListener('fullscreenchange', () => {
    const active = document.fullscreenElement === field;
    if (wasFullscreen && !active) setLandscape(false);
    wasFullscreen = active;
  });
  rotate();

  // Reuse the game's own fullscreen buttons, including the viewport fallback.
  shell.addEventListener('click', event => {
    if (!landscape.matches) return;
    const button = event.target.closest('button');
    if (!button) return;
    if (button.matches('[aria-label="Exit fullscreen"]') && shell.hasAttribute('data-mobile-landscape')) {
      event.stopPropagation();
      setLandscape(false);
      if (document.fullscreenElement === field) document.exitFullscreen().catch(() => {});
      shell.querySelector('[aria-label="Fullscreen game"]').focus({ preventScroll: true });
    } else if (button.matches('[aria-label="Fullscreen game"]')) {
      event.stopPropagation();
      setLandscape(true);
      field.focus({ preventScroll: true });
      enterNativeFullscreen();
    } else if (button.closest('.fullscreen-hud')) {
      enterNativeFullscreen();
    }
  }, true);

  function isPlaySurface(target) {
    return target === field || target === field.querySelector('canvas');
  }

  field.addEventListener('pointerdown', event => {
    if (event.pointerType === 'mouse' || !event.isPrimary || event.button !== 0 ||
        !isPlaySurface(event.target)) return;
    tap = { id: event.pointerId, x: event.clientX, y: event.clientY };
  });

  function moved(event) {
    return Math.hypot(event.clientX - tap.x, event.clientY - tap.y) > 12;
  }
  field.addEventListener('pointermove', event => {
    if (tap?.id === event.pointerId && moved(event)) tap = null;
  });
  field.addEventListener('pointercancel', event => {
    if (tap?.id === event.pointerId) tap = null;
  });
  field.addEventListener('pointerup', event => {
    if (tap?.id !== event.pointerId) return;
    const valid = !moved(event) && isPlaySurface(document.elementFromPoint(event.clientX, event.clientY));
    tap = null;
    if (!valid || shell.querySelector('[role="dialog"]') ||
        shell.querySelector('[data-testid="game-action"]').disabled) return;
    event.preventDefault();
    enterNativeFullscreen();
    // One tap uses the same start, jump, resume, or retry action as one Space press.
    const key = { key: ' ', code: 'Space', bubbles: true, cancelable: true };
    field.dispatchEvent(new KeyboardEvent('keydown', key));
    field.dispatchEvent(new KeyboardEvent('keyup', key));
  });

  field.setAttribute('aria-label', 'Game playfield. Tap, or press Space or Arrow Up, to start or jump.');
}

// The released game mounts React after its module loads.
if (navigator.maxTouchPoints > 0 || matchMedia('(any-pointer: coarse)').matches) {
  const root = document.getElementById('root');
  const connect = () => {
    const shell = root.querySelector('.runner-shell');
    if (!shell) return;
    observer.disconnect();
    attachMobileControls(shell);
  };
  const observer = new MutationObserver(connect);
  observer.observe(root, { childList: true, subtree: true });
  connect();
}
