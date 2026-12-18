import * as THREE from 'three';
import {
  CORNERS, ARM_L, PIV_Y, WZ, WOFF, R, DZ_MIN, DZ_MAX, wheelCenterBlender,
} from './rig.js';

const MASS = 3000;
const G = 9.81;
const I_ROLL = 2800;
const I_YAW = 5400;
const I_PITCH = 6200;
const KS = 34000;
const PRELOAD = (MASS * G) / 6 / KS;
const C_COMP = 4200;
const C_REB = 5600;
const BUMP = 0.16;

const _wheelB = new THREE.Vector3();
const _local = new THREE.Vector3();
const _fwd = new THREE.Vector3();
const _up = new THREE.Vector3();
const _right = new THREE.Vector3();
const _nrm = new THREE.Vector3();
const _contact = new THREE.Vector3();
const _r = new THREE.Vector3();
const _wheelFwd = new THREE.Vector3();
const _wheelRight = new THREE.Vector3();
const _pointVel = new THREE.Vector3();
const _force = new THREE.Vector3();
const _torque = new THREE.Vector3();
const _nForce = new THREE.Vector3();
const _tire = new THREE.Vector3();

function blenderLocalToVehicle(bx, by, bz, out) {
  // Blender Z-up -> vehicle local Y-up: (x, z, -y)
  out.set(bx, bz, -by);
  return out;
}

export function createVehicle(heightAt, normalAt) {
  const state = {
    pos: new THREE.Vector3(0, 2, 0),
    quat: new THREE.Quaternion(),
    vel: new THREE.Vector3(),
    ang: new THREE.Vector3(),
    dz: CORNERS.map(() => 0),
    dzPrev: CORNERS.map(() => 0),
    spin: CORNERS.map(() => 0),
    steer: 0,
    steerTarget: 0,
    throttle: 0,
    brake: 0,
    handbrake: false,
    lowRange: false,
    grounded: CORNERS.map(() => false),
    load: CORNERS.map(() => 0),
    slip: CORNERS.map(() => 0),
    speed: 0,
    yaw: 0,
  };

  function basis() {
    _fwd.set(1, 0, 0).applyQuaternion(state.quat);
    _up.set(0, 1, 0).applyQuaternion(state.quat);
    _right.set(0, 0, 1).applyQuaternion(state.quat);
  }

  function wheelWorld(c, dz, steer, out) {
    wheelCenterBlender(c, dz, steer, _wheelB);
    blenderLocalToVehicle(_wheelB.x, _wheelB.y, _wheelB.z, _local);
    out.copy(_local).applyQuaternion(state.quat).add(state.pos);
    return out;
  }

  function reset(x = state.pos.x, z = state.pos.z) {
    state.pos.set(x, heightAt(x, z) + 0.82, z);
    state.quat.identity();
    state.vel.set(0, 0, 0);
    state.ang.set(0, 0, 0);
    state.dz.fill(0);
    state.dzPrev.fill(0);
    state.spin.fill(0);
    state.steer = 0;
    state.steerTarget = 0;
    state.yaw = 0;
  }

  function solveTravel(c, steer, guess) {
    let dz = guess;
    const wheel = new THREE.Vector3();
    for (let k = 0; k < 4; k++) {
      wheelWorld(c, dz, steer, wheel);
      const ground = heightAt(wheel.x, wheel.z);
      const target = ground + R;
      dz += (target - wheel.y) / Math.max(0.35, _up.y);
    }
    wheelWorld(c, dz, steer, wheel);
    return { dz, wheel, ground: heightAt(wheel.x, wheel.z) };
  }

  function step(dt, input) {
    basis();
    const speedAbs = Math.abs(state.vel.dot(_fwd));
    const maxSteer = THREE.MathUtils.lerp(0.48, 0.16, THREE.MathUtils.clamp(speedAbs / 14, 0, 1));
    state.steerTarget = THREE.MathUtils.clamp(input.steer, -1, 1) * maxSteer;
    state.steer += (state.steerTarget - state.steer) * (1 - Math.exp(-dt * 8));

    const throttle = THREE.MathUtils.clamp(input.throttle, -1, 1);
    const movingForward = state.vel.dot(_fwd) > 0.45;
    const braking = !!input.brake || (throttle < -0.05 && movingForward);
    state.throttle = throttle;
    state.brake = braking ? 1 : 0;
    state.handbrake = !!input.handbrake;
    state.lowRange = !!input.lowRange;

    _force.set(0, -MASS * G, 0);
    _torque.set(0, 0, 0);

    const driveBias = state.lowRange ? 1.65 : 1.0;
    const topSpeed = state.lowRange ? 7.2 : 16.0;
    const engine = throttle >= 0 ? throttle : (movingForward ? 0 : throttle * 0.72);

    for (let i = 0; i < CORNERS.length; i++) {
      const c = CORNERS[i];
      const steer = state.steer * c.sd;
      const solved = solveTravel(c, steer, state.dz[i]);
      const dz = solved.dz;
      const rate = (dz - state.dzPrev[i]) / dt;
      state.dzPrev[i] = dz;

      let F = 0;
      if (dz >= DZ_MIN) {
        const dzClamped = Math.min(dz, DZ_MAX + 0.1);
        const damp = rate > 0 ? C_COMP : C_REB;
        F = KS * (dzClamped + PRELOAD) + damp * rate;
        if (dz > BUMP) F += KS * 11 * (dz - BUMP);
        if (dz > DZ_MAX) F += KS * 20 * (dz - DZ_MAX);
        F = Math.max(0, F);
      }

      state.dz[i] = THREE.MathUtils.clamp(dz, DZ_MIN, DZ_MAX);
      state.grounded[i] = dz >= DZ_MIN && F > 80;
      state.load[i] = F;

      if (!state.grounded[i]) {
        state.spin[i] += (state.vel.dot(_fwd) / R) * dt * 0.25;
        state.slip[i] = 0;
        continue;
      }

      normalAt(solved.wheel.x, solved.wheel.z, _nrm);
      _nForce.copy(_nrm).multiplyScalar(F);
      _nForce.lerp(_up.clone().multiplyScalar(F), 0.28);
      _force.add(_nForce);

      _contact.copy(solved.wheel);
      _contact.y = solved.ground + 0.02;
      _r.subVectors(_contact, state.pos);
      _torque.add(_r.clone().cross(_nForce));

      _wheelFwd.set(Math.cos(steer), 0, -Math.sin(steer)).applyQuaternion(state.quat);
      _wheelRight.crossVectors(_nrm, _wheelFwd);
      if (_wheelRight.lengthSq() < 1e-8) _wheelRight.set(0, 0, 1);
      _wheelRight.normalize();
      _wheelFwd.crossVectors(_wheelRight, _nrm).normalize();

      _pointVel.copy(state.vel).add(_r.clone().cross(state.ang).negate());
      // point velocity = v + omega x r
      _pointVel.copy(state.ang).cross(_r).add(state.vel);

      const vLong = _pointVel.dot(_wheelFwd);
      const vLat = _pointVel.dot(_wheelRight);
      const slopeLoss = THREE.MathUtils.clamp((0.82 - _nrm.y) * 0.7, 0, 0.28);
      const mu = (state.lowRange ? 1.05 : 0.90) - slopeLoss;
      const load = Math.max(F, 250);

      let fLong = 0;
      let fLat = 0;
      const locked = state.handbrake || state.brake > 0.5;
      if (locked) {
        fLong = -Math.sign(vLong || 1) * Math.min(Math.abs(vLong) * 2200, mu * load * 1.1);
        fLat = -vLat * 1100;
      } else {
        const drive = engine * driveBias * (MASS * G * 0.20);
        fLong = drive - Math.sign(vLong) * Math.min(Math.abs(vLong) * 90, 500);
        if (Math.abs(vLong) > topSpeed) fLong -= Math.sign(vLong) * (Math.abs(vLong) - topSpeed) * 2400;
        fLat = -vLat * 2600;
      }

      const fMax = mu * load;
      const mag = Math.hypot(fLong, fLat);
      if (mag > fMax && mag > 1e-4) {
        fLong *= fMax / mag;
        fLat *= fMax / mag;
        state.slip[i] = 1;
      } else {
        state.slip[i] = mag / Math.max(fMax, 1);
      }

      _tire.copy(_wheelFwd).multiplyScalar(fLong).addScaledVector(_wheelRight, fLat);
      _force.add(_tire);
      _torque.add(_r.clone().cross(_tire));
      state.spin[i] += ((locked ? vLong * 0.2 : vLong) / R) * dt;
    }

    const skidY = state.pos.y - 0.53;
    const under = heightAt(state.pos.x, state.pos.z);
    if (skidY < under + 0.05) {
      const pen = under + 0.05 - skidY;
      _force.y += pen * 220000 + Math.max(0, -state.vel.y) * 9000;
    }

    state.vel.addScaledVector(_force, dt / MASS);
    state.vel.multiplyScalar(Math.exp(-dt * 0.12));
    state.pos.addScaledVector(state.vel, dt);

    const invQ = state.quat.clone().invert();
    const localTorque = _torque.clone().applyQuaternion(invQ);
    const localAng = state.ang.clone().applyQuaternion(invQ);
    localAng.x += (localTorque.x / I_ROLL) * dt;
    localAng.y += (localTorque.y / I_YAW) * dt;
    localAng.z += (localTorque.z / I_PITCH) * dt;
    localAng.multiplyScalar(Math.exp(-dt * 1.8));
    localAng.x = THREE.MathUtils.clamp(localAng.x, -4.5, 4.5);
    localAng.y = THREE.MathUtils.clamp(localAng.y, -3.2, 3.2);
    localAng.z = THREE.MathUtils.clamp(localAng.z, -4.5, 4.5);
    state.ang.copy(localAng).applyQuaternion(state.quat);

    const hx = state.ang.x * dt * 0.5;
    const hy = state.ang.y * dt * 0.5;
    const hz = state.ang.z * dt * 0.5;
    const qx = state.quat.x, qy = state.quat.y, qz = state.quat.z, qw = state.quat.w;
    state.quat.x += hx * qw + hy * qz - hz * qy;
    state.quat.y += hy * qw + hz * qx - hx * qz;
    state.quat.z += hz * qw + hx * qy - hy * qx;
    state.quat.w += -hx * qx - hy * qy - hz * qz;
    state.quat.normalize();

    const minY = heightAt(state.pos.x, state.pos.z) + 0.40;
    if (state.pos.y < minY) {
      state.pos.y = minY;
      if (state.vel.y < 0) state.vel.y *= -0.08;
    }

    state.speed = state.vel.length();
    state.yaw = new THREE.Euler().setFromQuaternion(state.quat, 'YXZ').y;
  }

  reset(0, 0);
  return { state, step, reset, wheelWorld, basis };
}
