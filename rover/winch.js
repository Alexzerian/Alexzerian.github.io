import * as THREE from 'three';

export const WINCH_RANGE = 28;
export const WINCH_BREAK = 31;

export function createWinch(scene) {
  const geo = new THREE.BufferGeometry();
  const positions = new Float32Array(6);
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.LineBasicMaterial({
    color: 0xc9b48a,
    linewidth: 2,
    transparent: true,
    opacity: 0.95,
  });
  const line = new THREE.Line(geo, mat);
  line.frustumCulled = false;
  line.visible = false;
  line.name = 'WinchCable';
  scene.add(line);

  const hook = new THREE.Mesh(
    new THREE.TorusGeometry(0.16, 0.035, 6, 10),
    new THREE.MeshStandardMaterial({ color: 0x8a8478, metalness: 0.7, roughness: 0.35 }),
  );
  hook.visible = false;
  hook.castShadow = true;
  scene.add(hook);

  const state = {
    attached: false,
    pulling: false,
    tree: null,
    length: 0,
    restLength: 0,
  };

  function detach() {
    state.attached = false;
    state.pulling = false;
    state.tree = null;
    state.length = 0;
    state.restLength = 0;
    line.visible = false;
    hook.visible = false;
  }

  function toggle(vehicle, forest, aim = null) {
    if (state.attached) {
      detach();
      return { attached: false };
    }
    const s = vehicle.state;
    const tree = forest.findWinchTree(s.pos.x, s.pos.z, WINCH_RANGE, aim);
    if (!tree) return { attached: false, reason: 'no-tree' };
    state.attached = true;
    state.pulling = false;
    state.tree = tree;
    state.length = Math.hypot(tree.x - s.pos.x, tree.z - s.pos.z);
    state.restLength = state.length;
    line.visible = true;
    hook.visible = true;
    return { attached: true, tree };
  }

  function update(vehicle, supportHeightAt, pulling = false, dt = 1 / 120) {
    state.pulling = !!(state.attached && pulling);
    if (!state.attached || !state.tree) {
      vehicle.setWinch(null);
      return;
    }
    const s = vehicle.state;
    const tx = state.tree.x;
    const tz = state.tree.z;
    const ty = supportHeightAt(tx, tz) + 1.35;
    const dx = tx - s.pos.x;
    const dz = tz - s.pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist > WINCH_BREAK || dist < 2.2) {
      detach();
      vehicle.setWinch(null);
      return;
    }

    state.length = dist;
    if (state.pulling) {
      state.restLength = Math.max(2.4, Math.min(state.restLength, dist) - dt * 2.8);
      const pull = vehicle.spec.winchPull ?? (vehicle.spec.kind === 'racer' ? 16800 : vehicle.spec.kind === 'k700' ? 46000 : 32000);
      const nx = dx / dist;
      const nz = dz / dist;
      const stretch = Math.max(0.15, dist - state.restLength);
      vehicle.setWinch({
        x: nx * pull * (0.62 + Math.min(1, stretch / 6)),
        y: 280,
        z: nz * pull * (0.62 + Math.min(1, stretch / 6)),
      });
    } else {
      vehicle.setWinch(null);
    }

    const from = s.pos;
    positions[0] = from.x;
    positions[1] = from.y + 0.35;
    positions[2] = from.z;
    positions[3] = tx;
    positions[4] = ty;
    positions[5] = tz;
    geo.attributes.position.needsUpdate = true;
    hook.position.set(tx, ty, tz);
    hook.lookAt(from.x, from.y, from.z);
  }

  return {
    state,
    toggle,
    detach,
    update,
    line,
  };
}
