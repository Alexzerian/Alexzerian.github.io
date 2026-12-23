export function touchControls(nudge) {
  const el = id => document.getElementById(id);
  const pad = el('move-pad'), lift = el('move-lift'), panel = el('touch-controls');
  const toggle = el('show-stick'), swap = el('swap-stick');
  const stick = pad.querySelector('.thumb');
  const touch = matchMedia('(pointer: coarse)');
  let available = touch.matches;
  const hud = el('chrome'), fingers = new Set();
  const state = {x:0, y:0, z:0, stop, refresh, sample, clearance, wake,
    get idle() { return hud.classList.contains('idle'); }
  };
  let timer, touchMode = available;

  function scheduleFade() {
    clearTimeout(timer);
    if (!touchMode || !window.__ready || document.hidden || hud.hidden || state.idle ||
        fingers.size || !el('camera-help').hidden || !el('settings').hidden) return;
    timer = setTimeout(() => hud.classList.add('idle'), 4000);
  }
  function wake() {
    hud.classList.remove('idle');
    scheduleFade();
  }
  function otherInput() {
    if (!touchMode) return;
    touchMode = false;
    wake();
  }
  function interrupt() {
    fingers.clear();
    scheduleFade();
  }
  window.addEventListener('pointerdown', e => {
    if (e.pointerType !== 'touch') return otherInput();
    fingers.add(e.pointerId);
    touchMode = true;
    clearTimeout(timer);
    if (!available) detect();
  }, true);
  for (const type of ['pointerup','pointercancel']) {
    window.addEventListener(type, e => {
      if (fingers.delete(e.pointerId)) scheduleFade();
    }, true);
  }
  window.addEventListener('pointermove', e => {
    if (e.pointerType === 'mouse') otherInput();
  }, true);
  window.addEventListener('keydown', otherInput, true);
  window.addEventListener('blur', interrupt);
  document.addEventListener('visibilitychange', interrupt);
  hud.addEventListener('focusin', wake);
  let drag, press;

  function setting(button, key, initial) {
    let value = initial;
    try { value = (localStorage.getItem(key) ?? String(initial)) === 'true'; } catch {}
    button.setAttribute('aria-checked', value);
    button.addEventListener('click', () => {
      value = !value;
      button.setAttribute('aria-checked', value);
      try { localStorage.setItem(key, String(value)); } catch {}
      refresh();
    });
    return () => value;
  }
  const enabled = setting(toggle, 'street.stick', true);
  const swapped = setting(swap, 'street.swap', false);

  function refresh() {
    const active = available && enabled();
    hud.classList.toggle('touch-ui', available);
    el('pad-options').hidden = !available;
    el('stick-guide').hidden = swap.hidden = !active;
    panel.classList.toggle('flipped', swapped());
    panel.hidden = !active || !window.__ready || hud.hidden ||
      !el('camera-help').hidden || !el('settings').hidden;
    if (panel.hidden) stop();
    wake();
  }
  function clearance() {
    if (!available || !enabled()) return null;
    const { left, right, bottom } = getComputedStyle(panel);
    const r = parseFloat(getComputedStyle(pad).width)/2;
    const side = r + Math.max(parseFloat(left),parseFloat(right));
    const base = r + parseFloat(bottom);
    return p => Math.hypot((1-Math.abs(p.x))*innerWidth/2-side,(1+p.y)*innerHeight/2-base) - r;
  }
  function release(root, pointer) {
    root.classList.remove('engaged');
    if (pointer && root.hasPointerCapture(pointer.id)) root.releasePointerCapture(pointer.id);
  }
  function rest() {
    if (!drag) return;
    const last = drag;
    drag = null;
    state.x = state.z = 0;
    stick.style.transform = '';
    release(pad, last);
  }
  function lower() {
    if (!press) return;
    const last = press;
    press = null;
    state.y = 0;
    last.button.classList.remove('held');
    release(lift, last);
  }
  function stop() {
    rest();
    lower();
  }
  function sample(dt) {
    if (drag && (state.x || state.z)) drag.sampled = true;
    if (press) {
      press.elapsed += dt;
      state.y = press.direction * (.34 + .66 * Math.min(1,press.elapsed/.32));
    }
  }
  function steer(e) {
    if (drag?.id !== e.pointerId) return;
    const x = (e.clientX - drag.cx) / drag.range;
    const z = (e.clientY - drag.cy) / drag.range;
    const distance = Math.hypot(x,z);
    const extent = Math.max(1,distance);
    const strength = Math.max(0, (Math.min(distance,1) - .115) / .885);
    const motion = strength * (.32 + .68 * strength) / (distance || 1);
    state.x = x * motion;
    state.z = z * motion;
    const shift = drag.range / extent;
    stick.style.transform = 'translate3d(' + x * shift + 'px,' + z * shift + 'px,0)';
  }
  function start(root, e) {
    if (panel.hidden || e.button !== 0) return false;
    e.preventDefault();
    if (e.isTrusted) root.setPointerCapture(e.pointerId);
    root.classList.add('engaged');
    return true;
  }
  pad.addEventListener('pointerdown', e => {
    if (drag || !start(pad,e)) return;
    const box = pad.getBoundingClientRect();
    drag = {id:e.pointerId, cx:box.left + box.width/2, cy:box.top + box.height/2, range:box.width*.332};
    steer(e);
  });
  pad.addEventListener('pointermove', steer);
  lift.addEventListener('pointerdown', e => {
    const button = e.target.closest('button');
    if (press || !button || !start(lift,e)) return;
    press = {id:e.pointerId, direction:+button.dataset.y, button, elapsed:0};
    button.classList.add('held');
  });
  for (const type of ['pointerup','pointercancel','lostpointercapture']) {
    pad.addEventListener(type, e => {
      if (drag?.id !== e.pointerId) return;
      if (type === 'pointerup' && !drag.sampled) nudge(state.x,0,state.z);
      rest();
    });
    lift.addEventListener(type, e => {
      if (press?.id !== e.pointerId) return;
      if (type === 'pointerup' && !press.elapsed) nudge(0,press.direction*.5,0);
      lower();
    });
  }
  panel.addEventListener('click', e => {
    const key = e.target.closest('button')?.dataset;
    if (!key || e.detail || e.pointerType || panel.hidden) return;
    nudge(+key.x || 0, +key.y || 0, +key.z || 0);
  });
  for (const type of ['touchstart','touchend']) {
    panel.addEventListener(type, e => { if (e.cancelable) e.preventDefault(); }, {passive:false});
  }
  panel.addEventListener('contextmenu', e => e.preventDefault());
  function detect() {
    if (!available) { available = true; refresh(); }
  }
  touch.addEventListener('change', e => {
    touchMode = e.matches;
    if (touchMode) detect();
    wake();
  });
  refresh();
  return state;
}
