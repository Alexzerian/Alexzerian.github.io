const DEADZONE = 0.08;

export function isTouchPlayDevice() {
  const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  const noHover = typeof matchMedia === 'function' && matchMedia('(hover: none)').matches;
  const touchPoints = (navigator.maxTouchPoints || 0) > 0;
  const touchStart = 'ontouchstart' in window;
  if (coarse) return true;
  if ((touchStart || touchPoints) && noHover) return true;
  if (touchPoints && touchStart && Math.min(window.innerWidth, window.innerHeight) <= 920) return true;
  return false;
}

function preventBrowserGestures() {
  const block = (e) => e.preventDefault();
  document.addEventListener('gesturestart', block, { passive: false });
  document.addEventListener('gesturechange', block, { passive: false });
  document.addEventListener('gestureend', block, { passive: false });
  document.addEventListener('contextmenu', block);
  document.addEventListener('selectstart', block);
  document.addEventListener('dblclick', block);
  document.addEventListener('touchmove', (e) => {
    if (e.touches.length > 1) e.preventDefault();
  }, { passive: false });
}

function bindHold(el, onChange) {
  const ids = new Set();
  const sync = () => {
    const held = ids.size > 0;
    el.classList.toggle('active', held);
    onChange(held);
  };
  const release = (e) => {
    if (!ids.has(e.pointerId)) return;
    ids.delete(e.pointerId);
    sync();
  };
  el.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    ids.add(e.pointerId);
    try { el.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
    sync();
  });
  el.addEventListener('pointerup', release);
  el.addEventListener('pointercancel', release);
  el.addEventListener('lostpointercapture', release);
  return () => { ids.clear(); sync(); };
}

export function setupTouchControls(actions = {}) {
  const enabled = isTouchPlayDevice();
  const root = document.getElementById('touch-ui');
  const state = {
    enabled,
    steer: 0,
    steerActive: false,
    gas: false,
    rev: false,
    brake: false,
    pull: false,
  };

  document.body.classList.toggle('touch', enabled);
  if (root) root.hidden = !enabled;
  preventBrowserGestures();
  if (!enabled || !root) {
    return {
      enabled: false,
      getInput: () => state,
      setLowActive() {},
      setWinchUi() {},
    };
  }

  const steerEl = document.getElementById('steer');
  const trackEl = steerEl.querySelector('.steer-track');
  const knobEl = steerEl.querySelector('.steer-knob');
  const gasEl = document.getElementById('btn-gas');
  const revEl = document.getElementById('btn-rev');
  const hbEl = document.getElementById('btn-hb');
  const camEl = document.getElementById('btn-cam');
  const lowEl = document.getElementById('btn-low');
  const rstEl = document.getElementById('btn-rst');
  const hudEl = document.getElementById('btn-hud');
  const winchEl = document.getElementById('btn-winch');
  const pullEl = document.getElementById('btn-pull');
  const homeEl = document.getElementById('nav-home');
  if (homeEl) {
    homeEl.addEventListener('pointerdown', (e) => { e.stopPropagation(); });
  }

  let steerPointer = null;

  function applySteerVisual(n) {
    steerEl.setAttribute('aria-valuenow', n.toFixed(2));
    const rect = trackEl.getBoundingClientRect();
    const travel = Math.max(12, rect.width * 0.5 - 22);
    knobEl.style.transform = `translate(-50%, -50%) translateX(${(-n) * travel}px)`;
  }

  function steerFromClientX(clientX) {
    const rect = trackEl.getBoundingClientRect();
    const mid = rect.left + rect.width * 0.5;
    const half = Math.max(12, rect.width * 0.5 - 18);
    let n = (clientX - mid) / half;
    n = Math.max(-1, Math.min(1, n));
    if (Math.abs(n) < DEADZONE) n = 0;
    else n = Math.sign(n) * ((Math.abs(n) - DEADZONE) / (1 - DEADZONE));
    // Keyboard A/left is +1, so invert the screen axis.
    state.steer = -n;
    applySteerVisual(state.steer);
  }

  function resetSteer() {
    steerPointer = null;
    state.steer = 0;
    state.steerActive = false;
    steerEl.classList.remove('active');
    applySteerVisual(0);
  }

  steerEl.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    if (steerPointer !== null) return;
    steerPointer = e.pointerId;
    state.steerActive = true;
    steerEl.classList.add('active');
    try { steerEl.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
    steerFromClientX(e.clientX);
  });
  steerEl.addEventListener('pointermove', (e) => {
    if (steerPointer !== e.pointerId) return;
    e.preventDefault();
    steerFromClientX(e.clientX);
  });
  const endSteer = (e) => {
    if (steerPointer !== e.pointerId) return;
    resetSteer();
  };
  steerEl.addEventListener('pointerup', endSteer);
  steerEl.addEventListener('pointercancel', endSteer);
  steerEl.addEventListener('lostpointercapture', endSteer);

  const releaseGas = bindHold(gasEl, (held) => { state.gas = held; });
  const releaseRev = bindHold(revEl, (held) => { state.rev = held; });
  const releaseBrake = bindHold(hbEl, (held) => { state.brake = held; });

  const cancelTaps = [];
  function bindTap(el, fn) {
    let armed = null;
    const cancel = () => { armed = null; };
    cancelTaps.push(cancel);
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (armed !== null || el.disabled) return;
      armed = e.pointerId;
      try { el.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
    });
    el.addEventListener('pointerup', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.pointerId !== armed) return;
      cancel();
      fn();
    });
    for (const event of ['pointercancel', 'lostpointercapture']) {
      el.addEventListener(event, e => { if (armed === e.pointerId) cancel(); });
    }
    el.addEventListener('click', e => { if (e.detail === 0) fn(); });
  }

  bindTap(camEl, () => actions.onCam && actions.onCam());
  bindTap(rstEl, () => actions.onReset && actions.onReset());
  bindTap(hudEl, () => actions.onHud && actions.onHud());
  bindTap(lowEl, () => actions.onLow && actions.onLow());
  if (winchEl) bindTap(winchEl, () => actions.onWinch && actions.onWinch());
  const releasePull = pullEl && bindHold(pullEl, (held) => { state.pull = held && !pullEl.disabled; });

  applySteerVisual(0);

  return {
    enabled: true,
    release() {
      resetSteer();
      cancelTaps.forEach(cancel => cancel());
      releaseGas();
      releaseRev();
      releaseBrake();
      releasePull?.();
    },
    getInput: () => state,
    setLowActive(on) {
      lowEl.classList.toggle('active', !!on);
      lowEl.setAttribute('aria-pressed', on ? 'true' : 'false');
    },
    setWinchUi(attached, pulling) {
      if (winchEl) {
        const label = attached ? 'DETACH' : 'WINCH';
        if (winchEl.textContent !== label) winchEl.textContent = label;
        winchEl.classList.toggle('active', !!attached);
        winchEl.setAttribute('aria-pressed', attached ? 'true' : 'false');
      }
      if (pullEl) {
        pullEl.disabled = !attached;
        pullEl.classList.toggle('active', !!pulling);
        pullEl.setAttribute('aria-pressed', pulling ? 'true' : 'false');
        if (!attached) state.pull = false;
      }
    },
  };
}
