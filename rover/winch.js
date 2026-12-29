import * as THREE from 'three';
import { fleetBounds } from './buildings.js';

export const WINCH_RANGE = 28;
export const WINCH_BREAK = 31;
const BUMPER_GAP = 1.1;

// Intersect the cable direction with the same footprint used for collisions.
// This keeps the hook on the near bumper, rack or flank as the trucks turn.
function hitch(truck, nx, nz, point) {
  const { pos, quat, yaw } = truck.state;
  const box = fleetBounds[truck.spec.kind];
  const x = nx*Math.cos(yaw) - nz*Math.sin(yaw);
  const z = nx*Math.sin(yaw) + nz*Math.cos(yaw);
  const reach = Math.min((box.hx + Math.sign(x)*box.x) / Math.abs(x), box.hz / Math.abs(z));
  point.set(x*reach, -.04, z*reach).applyQuaternion(quat).add(pos);
  return reach;
}

export function createWinch(scene, forest, fleet) {
  const segments = 12;
  const line = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(.035, .035, 1, 6, 1, true),
    new THREE.MeshStandardMaterial({ color: 0xffcc78, roughness: .7 }),
    segments,
  );
  const from = new THREE.Vector3(), to = new THREE.Vector3();
  const prev = new THREE.Vector3(), next = new THREE.Vector3(), delta = new THREE.Vector3();
  const link = new THREE.Object3D(), up = new THREE.Vector3(0,1,0);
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
    attached: false, pulling: false, tree: null, truck: null, blocked: null,
    length: 0, restLength: 0,
  };
  let operator = null, reelSpeed = 0, moving = false, strain = 0;

  function detach() {
    operator?.setWinch(null);
    if (moving) state.truck.park();
    operator = null;
    moving = false;
    reelSpeed = strain = 0;
    state.blocked = null;
    state.attached = state.pulling = false;
    state.tree = state.truck = null;
    state.length = state.restLength = 0;
    line.visible = hook.visible = false;
  }

  function aim(vehicle, dir) {
    if (state.attached) return state;
    const { x, z } = vehicle.state.pos;
    // Only prefer vehicles close to the centre of the camera's aim. Trees
    // are still selectable to either side, even in a crowded clearing.
    let truck = null, best = -Infinity;
    for (const { truck: other } of fleet.values()) {
      if (other === vehicle) continue;
      const dx = other.state.pos.x - x, dz = other.state.pos.z - z;
      const d = Math.hypot(dx,dz);
      if (d > WINCH_RANGE || d < 1) continue;
      const along = dx*dir.x + dz*dir.z;
      const side = Math.abs(dx*dir.z - dz*dir.x);
      if (along <= 0 || side > 1.7 + .12*d) continue;
      const score = along/d - .002*d;
      if (score > best) { truck = other; best = score; }
    }
    return { truck, tree: truck ? null : forest.findWinchTree(x, z, WINCH_RANGE, dir) };
  }

  function clearance(a, b, nx, nz, dist) {
    return dist - hitch(a, nx, nz, from) - hitch(b, -nx, -nz, to);
  }

  function tooClose(vehicle, truck) {
    const a = vehicle.state.pos, b = truck.state.pos;
    const dx = b.x-a.x, dz = b.z-a.z;
    const dist = Math.hypot(dx,dz);
    return dist < 2.2 || clearance(vehicle,truck,dx/dist,dz/dist,dist) <= BUMPER_GAP;
  }

  function toggle(vehicle, dir) {
    if (state.attached) {
      detach();
      return { attached: false };
    }
    const { tree, truck } = aim(vehicle, dir);
    if (!tree && !truck) return { attached: false, reason: 'no-target' };
    const target = truck ? truck.state.pos : tree;
    const dx = target.x - vehicle.state.pos.x, dz = target.z - vehicle.state.pos.z;
    const dist = Math.hypot(dx,dz);
    if (truck && tooClose(vehicle,truck)) {
      return { attached: false, reason: 'too-close' };
    }
    operator = vehicle;
    state.attached = true;
    state.tree = tree;
    state.truck = truck;
    state.length = state.restLength = dist;
    return { attached: true };
  }

  // The reel regulates closing speed instead of storing up a large impulse
  // while the wheels are buried. Both chassis feel the same cable tension.
  function tow(nx, nz, gap, rating, dt) {
    const truck = state.truck;
    const a = operator.state, b = truck.state;
    // Low trades cable speed for twice the available pull.
    const ratio = a.lowRange ? 2 : 1;
    reelSpeed = Math.min(2.8/ratio, reelSpeed + dt*6, Math.max(.65, (gap - 1)*1.5));
    const closing = (a.vel.x - b.vel.x)*nx + (a.vel.z - b.vel.z)*nz;
    // Stop the reel if the braced operator starts sliding, or the load
    // cannot be shifted. Require a fresh pull after the driver adjusts.
    strain = closing < .08 ? strain + dt : 0;
    if (a.brake && a.vel.x*nx + a.vel.z*nz > .23) state.blocked = 'grip';
    else if (strain > 1.6) state.blocked = 'load';
    if (state.blocked) return;
    const tension = THREE.MathUtils.clamp((reelSpeed - closing)*truck.mass*3*ratio, 0, rating*ratio);
    const fx = tension*nx, fz = tension*nz;
    operator.setWinch({ x:fx, z:fz, brace:true });
    // A pull at the front or rear turns the unpowered chassis into line.
    const forward = nx*Math.cos(b.yaw) - nz*Math.sin(b.yaw);
    const side = nx*Math.sin(b.yaw) + nz*Math.cos(b.yaw);
    truck.setWinch({ x:-fx, z:-fz, yawTorque:-tension*forward*side*1.6 });
    moving = true;
  }

  function update(pulling, dt) {
    if (!state.attached) return;
    const a = operator.state.pos, { tree, truck } = state;
    const b = truck ? truck.state.pos : tree;
    const dx = b.x - a.x, dz = b.z - a.z;
    const dist = Math.hypot(dx,dz);
    if (dist > WINCH_BREAK || dist < 2.2 || tree?.felled) return detach();
    const nx = dx/dist, nz = dz/dist;
    const gap = truck ? clearance(operator,truck,nx,nz,dist) : dist;
    if (truck && gap <= BUMPER_GAP) return detach();
    state.length = dist;
    const rating = operator.spec.winchPull ?? (operator.spec.kind === 'k700' ? 46000 : 32000);
    if (!pulling) state.blocked = null;
    if (pulling && truck && !state.blocked) tow(nx, nz, gap, rating, dt);
    state.pulling = !!pulling && !state.blocked;
    if (!state.pulling) {
      reelSpeed = strain = 0;
      operator.setWinch(null);
      truck?.setWinch(null);
    } else if (tree) {
      state.restLength = Math.max(2.4, Math.min(state.restLength, dist) - dt*2.8);
      const stretch = Math.max(.15, dist - state.restLength);
      const tension = rating * (.62 + Math.min(1, stretch/6));
      operator.setWinch({ x:nx*tension, y:280, z:nz*tension });
    }
  }

  function stepTowedVehicle(dt) {
    if (!moving) return null;
    const { truck, pulling } = state;
    truck.step(dt, { throttle:0, steer:0, brake:!pulling, lowRange:truck.state.lowRange });
    if (!pulling && truck.state.speed < .05) {
      truck.park();
      moving = false;
    }
    return truck;
  }

  // Refresh both endpoints after physics. The slack line follows the relief,
  // and goes taut while reeling. All links share a single draw call.
  function draw(heightAt) {
    if (!state.attached) return;
    const a = operator.state.pos, { tree, truck } = state;
    const b = truck ? truck.state.pos : tree;
    const dx = b.x - a.x, dz = b.z - a.z;
    const d = Math.hypot(dx,dz) || 1;
    hitch(operator, dx/d, dz/d, from);
    if (truck) hitch(truck, -dx/d, -dz/d, to);
    else to.set(tree.x, heightAt(tree.x,tree.z)+1.35, tree.z);
    const sag = state.pulling ? .045 : Math.min(.65, from.distanceTo(to)*.06);
    prev.copy(from);
    for (let i=1;i<=segments;i++) {
      const t = i/segments;
      next.lerpVectors(from,to,t);
      if (i < segments) next.y = Math.max(heightAt(next.x,next.z)+.06, next.y - 4*t*(1-t)*sag);
      delta.subVectors(next,prev);
      link.position.lerpVectors(next,prev,.5);
      link.scale.y = delta.length()+.012;
      link.quaternion.setFromUnitVectors(up,delta.normalize());
      link.updateMatrix();
      line.setMatrixAt(i-1, link.matrix);
      prev.copy(next);
    }
    line.instanceMatrix.needsUpdate = true;
    hook.position.copy(to);
    hook.lookAt(from);
    line.visible = hook.visible = true;
  }

  return { state, aim, tooClose, toggle, detach, update, stepTowedVehicle, draw };
}
