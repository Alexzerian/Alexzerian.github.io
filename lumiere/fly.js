import * as T from 'three';

export function flight(camera, canvas, { limits, paused, showHud, hidden, travel, pad, zoom = () => 1 }) {
  const keys = new Set(), points = new Map();
  const move = new T.Vector3(), angles = new T.Euler(0, 0, 0, 'YXZ');
  const { clamp, degToRad } = T.MathUtils;
  const lookLimit = degToRad(89.9);
  let tap = null, pair = null;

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

  function translate() {
    if (travel) travel(camera.position,move);
    else camera.position.add(move);
    contain();
  }

  function slide(dx, dy, forward, panDepth) {
    const depth = reach();
    const scale = (panDepth ?? depth) * 2 * Math.tan(degToRad(camera.fov) / 2) / Math.max(1, canvas.clientHeight);
    move.set(-dx * scale, dy * scale, -forward * depth).applyQuaternion(camera.quaternion);
    translate();
  }

  function pinch() {
    if (!pair) return;
    const [a,b] = points.values();
    const x = (a.x+b.x)/2, y = (a.y+b.y)/2;
    const distance = Math.max(16,Math.hypot(a.x-b.x,a.y-b.y));
    if (pair.distance && (x !== pair.x || y !== pair.y || distance !== pair.distance)) {
      slide(x-pair.x,y-pair.y,clamp(Math.log(distance/pair.distance),-.5,.5),pair.depth);
    }
    pair.x = x;
    pair.y = y;
    pair.distance = distance;
  }

  function stop() {
    pad?.stop();
    pair = null;
    keys.clear();
    tap = null;
    for (const id of points.keys()) {
      if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
    }
    points.clear();
    canvas.style.cursor = 'grab';
  }

  const axis = (a, b) => Number(keys.has(a)) - Number(keys.has(b));
  function stepCamera(x,y,z,dt) {
    if (!x && !y && !z) return;
    move.set(x, 0, z).applyQuaternion(camera.quaternion);
    move.y += y;
    const speed = (.65 + .5 * reach()) * 1.25;
    move.multiplyScalar(speed * dt / Math.max(1, move.length()));
    translate();
  }
  function nudge(x,y,z) {
    if (!paused()) stepCamera(x,y,z,.055);
  }
  function update(dt) {
    contain();
    if (paused()) {
      if (keys.size || points.size || pad?.x || pad?.y || pad?.z) stop();
      return;
    }
    pinch();
    const step = clamp(dt, 0, .1);
    pad?.sample(step);
    if (!keys.size && !pad?.x && !pad?.y && !pad?.z) return;
    const yaw = axis('ArrowRight', 'ArrowLeft'), pitch = axis('ArrowUp', 'ArrowDown');
    if (yaw || pitch) turn(yaw * step * 1.25, pitch * step * 1.25);
    const up = keys.has('Space') || keys.has('KeyE');
    const down = keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('KeyQ');
    const x = axis('KeyD','KeyA') + (pad?.x ?? 0);
    const y = Number(up) - Number(down) + (pad?.y ?? 0);
    const z = axis('KeyS','KeyW') + (pad?.z ?? 0);
    stepCamera(x,y,z,step);
  }

  const bindings = new Set(['KeyW','KeyA','KeyS','KeyD','KeyQ','KeyE','Space',
    'ArrowLeft','ArrowRight','ArrowUp','ArrowDown','ShiftLeft','ShiftRight']);
  function editing(target) {
    return target.isContentEditable || target.closest?.('input,textarea,select');
  }
  window.addEventListener('keydown', e => {
    if (!bindings.has(e.code) || paused() || editing(e.target) ||
        e.altKey || e.metaKey || e.ctrlKey || e.isComposing || e.defaultPrevented) return;
    if (e.code === 'Space' && e.target.closest?.('button,a,summary,[role="button"]')) return;
    if (!e.code.startsWith('Shift')) e.preventDefault();
    if (!e.repeat) keys.add(e.code);
  });
  window.addEventListener('keyup', e => keys.delete(e.code));
  window.addEventListener('blur', stop);
  window.addEventListener('pagehide', stop);
  window.addEventListener('orientationchange', stop);
  window.screen?.orientation?.addEventListener?.('change', stop);
  document.addEventListener('visibilitychange', stop);
  document.addEventListener('focusin', e => { if (editing(e.target)) keys.clear(); });

  for (const type of ['touchstart','touchend']) {
    canvas.addEventListener(type, e => { if (e.cancelable) e.preventDefault(); }, {passive:false});
  }
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('wheel', e => {
    if (paused() || e.metaKey) return;
    e.preventDefault();
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? canvas.clientHeight : 1;
    slide(0, 0, clamp(-e.deltaY * unit * .0013, -.45, .45));
  }, { passive: false });

  canvas.addEventListener('pointerdown', e => {
    if (paused() || points.size >= 2 || (e.button !== 0 && e.button !== 2)) return;
    const x = e.clientX, y = e.clientY;
    const pan = e.button === 2;
    tap = hidden() && !points.size && !pan ? { x, y } : null;
    points.set(e.pointerId, { x, y, pan });
    if (points.size === 2) {
      pair = {depth:reach()};
      pinch();
    }
    if (e.isTrusted) canvas.setPointerCapture(e.pointerId);
    canvas.style.cursor = 'grabbing';
  });

  canvas.addEventListener('pointermove', e => {
    const p = points.get(e.pointerId);
    if (!p || paused()) return;
    const x = e.clientX, y = e.clientY;
    if (tap && Math.hypot(x - tap.x, y - tap.y) < 7) return;
    tap = null;
    const dx = x - p.x, dy = y - p.y;
    if (pair) {
      p.x = x;
      p.y = y;
      return;
    }
    if (p.pan) {
      slide(dx, dy, 0);
    } else {
      const span = clamp(Math.min(canvas.clientWidth, canvas.clientHeight), 420, 940);
      const magnification = e.pointerType === 'touch' ? Math.max(1,zoom()) : 1;
      const baseFov = 2 * Math.atan(Math.tan(degToRad(camera.fov) / 2) * magnification);
      const sensitivity = (1.4 + .7 * baseFov) / (span * magnification);
      turn(dx * sensitivity, -dy * sensitivity);
      contain();
    }
    p.x = x;
    p.y = y;
  });

  function release(e) {
    if (!points.has(e.pointerId)) return;
    if (pair && e.type === 'pointerup' && !paused()) pinch();
    pair = null;
    points.delete(e.pointerId);
    if (tap && e.type === 'pointerup' && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 7) showHud();
    tap = null;
    if (!points.size) canvas.style.cursor = 'grab';
  }
  for (const name of ['pointerup','pointercancel','lostpointercapture']) canvas.addEventListener(name, release);
  return { update, stop, nudge };
}
