import * as T from 'three';

export function flight(camera, canvas, { limits, paused, showHud, hidden }) {
  const keys = new Set(), points = new Map();
  const move = new T.Vector3(), angles = new T.Euler(0, 0, 0, 'YXZ');
  const { clamp, degToRad } = T.MathUtils;
  const lookLimit = degToRad(89.9);
  let tap = null;

  function reach() {
    const { x, y, z } = camera.position;
    const street = Math.hypot(Math.max(0, Math.abs(x - 1) - 7), Math.max(0, y - 6), z + 5);
    const car = Math.hypot(Math.max(0, Math.abs(x - 3) - 1.65), y - .75, z);
    const bench = Math.hypot(x + 3.5, y - .85, z + 3.5);
    return clamp(Math.min(street, car, bench), 1.4, 24);
  }

  function contain() {
    const box = limits();
    camera.position.clamp(box.min, box.max);
  }

  function turn(right, up) {
    angles.setFromQuaternion(camera.quaternion, 'YXZ');
    angles.y -= right;
    angles.x = clamp(angles.x + up, -lookLimit, lookLimit);
    angles.z = 0;
    camera.quaternion.setFromEuler(angles);
  }

  function slide(dx, dy, forward) {
    const depth = reach();
    const scale = depth * 2 * Math.tan(degToRad(camera.fov) / 2) / Math.max(1, canvas.clientHeight);
    move.set(-dx * scale, dy * scale, -forward * depth).applyQuaternion(camera.quaternion);
    camera.position.add(move);
    contain();
  }

  function stop() {
    keys.clear();
    tap = null;
    for (const id of points.keys()) {
      if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
    }
    points.clear();
    canvas.style.cursor = 'grab';
  }

  const axis = (a, b) => Number(keys.has(a)) - Number(keys.has(b));
  function update(dt) {
    contain();
    if (paused()) {
      if (keys.size || points.size) stop();
      return;
    }
    if (!keys.size) return;
    const step = clamp(dt, 0, .1);
    const yaw = axis('ArrowRight', 'ArrowLeft'), pitch = axis('ArrowUp', 'ArrowDown');
    if (yaw || pitch) turn(yaw * step * 1.25, pitch * step * 1.25);
    const x = axis('KeyD', 'KeyA'), y = axis('KeyE', 'KeyQ'), z = axis('KeyS', 'KeyW');
    if (!x && !y && !z) return;
    move.set(x, 0, z).applyQuaternion(camera.quaternion);
    move.y += y;
    const boost = keys.has('ShiftLeft') || keys.has('ShiftRight');
    const speed = (.65 + .5 * reach()) * (boost ? 2.7 : 1);
    camera.position.addScaledVector(move, speed * step / Math.max(1, move.length()));
    contain();
  }

  const bindings = new Set(['KeyW','KeyA','KeyS','KeyD','KeyQ','KeyE',
    'ArrowLeft','ArrowRight','ArrowUp','ArrowDown','ShiftLeft','ShiftRight']);
  function editing(target) {
    return target.isContentEditable || target.closest?.('input,textarea,select');
  }
  function shortcut(e) {
    if (!e.ctrlKey && !e.metaKey) return false;
    if (keys.size || points.size) stop();
    return true;
  }
  window.addEventListener('keydown', e => {
    if (shortcut(e) || !bindings.has(e.code) || paused() || editing(e.target) ||
        e.altKey || e.isComposing || e.defaultPrevented) return;
    if (!e.code.startsWith('Shift')) e.preventDefault();
    if (!e.repeat) keys.add(e.code);
  });
  window.addEventListener('keyup', e => keys.delete(e.code));
  window.addEventListener('blur', stop);
  document.addEventListener('visibilitychange', stop);
  document.addEventListener('focusin', e => { if (editing(e.target)) keys.clear(); });

  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('wheel', e => {
    if (shortcut(e) || paused()) return;
    e.preventDefault();
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? canvas.clientHeight : 1;
    slide(0, 0, clamp(-e.deltaY * unit * .0013, -.45, .45));
  }, { passive: false });

  canvas.addEventListener('pointerdown', e => {
    if (shortcut(e) || paused() || points.size >= 2 || (e.button !== 0 && e.button !== 2)) return;
    const x = e.clientX, y = e.clientY;
    const pan = e.button === 2 || e.shiftKey;
    tap = hidden() && !points.size && !pan ? { x, y } : null;
    points.set(e.pointerId, { x, y, pan });
    if (e.isTrusted) canvas.setPointerCapture(e.pointerId);
    canvas.style.cursor = 'grabbing';
  });

  canvas.addEventListener('pointermove', e => {
    const p = points.get(e.pointerId);
    if (!p || shortcut(e) || paused()) return;
    const x = e.clientX, y = e.clientY;
    if (tap && Math.hypot(x - tap.x, y - tap.y) < 7) return;
    tap = null;
    const dx = x - p.x, dy = y - p.y;
    if (points.size === 2) {
      const [a, b] = points.values();
      const q = a === p ? b : a;
      const prev = Math.max(16, Math.hypot(q.x - p.x, q.y - p.y));
      const next = Math.max(16, Math.hypot(q.x - x, q.y - y));
      slide(dx / 2, dy / 2, clamp(Math.log(next / prev), -.5, .5));
    } else if (p.pan) {
      slide(dx, dy, 0);
    } else {
      const span = clamp(Math.min(canvas.clientWidth, canvas.clientHeight), 420, 940);
      const rate = (1.4 + .7 * degToRad(camera.fov)) / span;
      turn(dx * rate, -dy * rate);
      contain();
    }
    p.x = x;
    p.y = y;
  });

  function release(e) {
    if (!points.delete(e.pointerId)) return;
    if (tap && e.type === 'pointerup' && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 7) showHud();
    tap = null;
    if (!points.size) canvas.style.cursor = 'grab';
  }
  for (const name of ['pointerup','pointercancel','lostpointercapture']) canvas.addEventListener(name, release);
  return { update, stop };
}
