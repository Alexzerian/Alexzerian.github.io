import * as THREE from 'three';
import {
  CORNERS, R, DZ_MIN, DZ_MAX, wheelCenterBlender,
} from './rig.js';
import { K700_CORNERS } from './k700.js';

const G = 9.81;

export const ROVER_SPEC = {
  id: 'rover',
  kind: 'rover',
  corners: CORNERS,
  mass: 3000,
  iRoll: 2800,
  iYaw: 5400,
  iPitch: 6200,
  ks: 34000,
  cComp: 4200,
  cReb: 5600,
  bump: 0.16,
  dzMin: DZ_MIN,
  dzMax: DZ_MAX,
  rideHeight: 0.82,
  minClearance: 0.40,
  skidOffset: 0.53,
  skidStiffness: 220000,
  skidDamp: 9000,
  maxSteerSlow: 0.48,
  maxSteerFast: 0.16,
  steerSpeedRef: 14,
  steerRate: 8,
  topSpeed: 16.0,
  topSpeedLow: 7.2,
  driveGain: 0.20,
  driveGainLow: 1.65,
  mu: 0.94,
  muLow: 1.08,
  latGrip: 2600,
  rollResist: 90,
  rollResistCap: 500,
  brakeLong: 2200,
  brakeLat: 1100,
  handbrakeLat: 1100,
  angDamp: 1.8,
  useArmKinematics: true,
  restRadius: R,
  mudGrip: 0.80,
  mudDrag: 0.48,
  snowGrip: 0.66,
  snowDrag: 0.50,
  waterDrag: 0.62,
  mudSink: 0.40,
  spinDig: 0.50,
  lightMudGrip: 0.84,
  lightMudDrag: 0.34,
  asphaltGrip: 1.00,
  waterGrip: 0.70,
  bodyRadius: 1.35,
};

export const RACER_CORNERS = [
  { tag: 'FL', xw: 1.449, zw: -0.912, restY: 0.372, radius: 0.372, sd: 1, s: 1, index: 0 },
  { tag: 'FR', xw: 1.449, zw: 0.912, restY: 0.372, radius: 0.372, sd: 1, s: -1, index: 1 },
  { tag: 'RL', xw: -1.521, zw: -0.941, restY: 0.455, radius: 0.455, sd: 0, s: 1, index: 2 },
  { tag: 'RR', xw: -1.521, zw: 0.941, restY: 0.455, radius: 0.455, sd: 0, s: -1, index: 3 },
];

export const RACER_SPEC = {
  id: 'racer',
  kind: 'racer',
  corners: RACER_CORNERS,
  mass: 1620,
  iRoll: 1280,
  iYaw: 1620,
  iPitch: 2100,
  ks: 52000,
  cComp: 4100,
  cReb: 5600,
  bump: 0.08,
  dzMin: -0.088,
  dzMax: 0.118,
  rideHeight: 0.42,
  minClearance: 0.16,
  skidOffset: 0.30,
  skidStiffness: 42000,
  skidDamp: 2800,
  maxSteerSlow: 0.78,
  maxSteerFast: 0.40,
  steerSpeedRef: 30,
  steerRate: 16,
  topSpeed: 24.0,
  topSpeedLow: 9.0,
  aeroDrag: 28.5,
  governorSpeed: 23.35,
  driveGain: 0.26,
  driveGainLow: 1.45,
  mu: 1.10,
  muLow: 1.18,
  latGrip: 4600,
  rollResist: 70,
  rollResistCap: 420,
  brakeLong: 2600,
  brakeLat: 1400,
  handbrakeLat: 900,
  angDamp: 1.28,
  useArmKinematics: false,
  restRadius: 0.41,
  forceCap: 22000,
  mudGrip: 0.22,
  mudDrag: 1.35,
  snowGrip: 0.44,
  snowDrag: 0.88,
  waterDrag: 1.15,
  mudSink: 0.92,
  spinDig: 0.95,
  lightMudGrip: 0.50,
  lightMudDrag: 0.72,
  asphaltGrip: 1.24,
  waterGrip: 0.70,
  bodyRadius: 1.15,
};

export const K700_SPEC = {
  id: 'k700',
  kind: 'k700',
  corners: K700_CORNERS,
  mass: 16450,
  iRoll: 14800,
  iYaw: 26800,
  iPitch: 33200,
  ks: 390000,
  cComp: 24600,
  cReb: 31800,
  bump: 0.08,
  dzMin: -0.20,
  dzMax: 0.10,
  rideHeight: 1.02,
  minClearance: 0.62,
  skidOffset: 0.34,
  skidStiffness: 320000,
  skidDamp: 16000,
  maxSteerSlow: 0.5236,
  maxSteerFast: 0.28,
  steerSpeedRef: 8.4,
  steerRate: 3.6,
  topSpeed: 11.2,
  topSpeedLow: 5.4,
  driveGain: 0.42,
  driveGainLow: 2.35,
  speedLimitGain: 26000,
  mu: 1.34,
  muLow: 1.56,
  latGrip: 5600,
  rollResist: 130,
  rollResistCap: 720,
  brakeLong: 3000,
  brakeLat: 1600,
  handbrakeLat: 1500,
  angDamp: 2.25,
  useArmKinematics: false,
  restRadius: 0.85,
  forceCap: 520000,
  mudGrip: 1.26,
  mudDrag: 0.16,
  snowGrip: 1.10,
  snowDrag: 0.24,
  waterDrag: 0.22,
  waterGrip: 1.22,
  mudSink: 0.14,
  spinDig: 0.16,
  lightMudGrip: 1.28,
  lightMudDrag: 0.14,
  asphaltGrip: 1.38,
  bodyRadius: 2.05,
  buryCut: 0.04,
  sinkCap: 0.08,
  idleSinkCap: 0.06,
  bodyMudSlow: 0.18,
  looseLat: 0.95,
  slopeGripLoss: 0.18,
  slopeGripCap: 0.07,
  pivotX: -0.013,
  articulated: true,
};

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

export function createVehicle(heightAt, normalAt, spec = ROVER_SPEC, surfaceAt = null, collideAt = null) {
  const corners = spec.corners;
  const MASS = spec.mass;
  const I_ROLL = spec.iRoll;
  const I_YAW = spec.iYaw;
  const I_PITCH = spec.iPitch;
  const KS = spec.ks;
  const PRELOAD = (MASS * G) / corners.length / KS;
  const C_COMP = spec.cComp;
  const C_REB = spec.cReb;
  const BUMP = spec.bump;
  const DZ_MIN_S = spec.dzMin;
  const DZ_MAX_S = spec.dzMax;

  const state = {
    pos: new THREE.Vector3(0, 2, 0),
    quat: new THREE.Quaternion(),
    vel: new THREE.Vector3(),
    ang: new THREE.Vector3(),
    dz: corners.map(() => 0),
    dzPrev: corners.map(() => 0),
    spin: corners.map(() => 0),
    spinRate: corners.map(() => 0),
    steer: 0,
    steerTarget: 0,
    throttle: 0,
    brake: 0,
    handbrake: false,
    lowRange: false,
    grounded: corners.map(() => false),
    load: corners.map(() => 0),
    slip: corners.map(() => 0),
    speed: 0,
    yaw: 0,
    surface: 'dirt',
    slipAvg: 0,
    sink: corners.map(() => 0),
    stuck: false,
    winch: null,
  };
  let winchForce = null;
  let stuckTime = 0;

  function sampleSurface(x, z) {
    if (!surfaceAt) return { id: 'dirt', mu: spec.mu, drag: 0.12, sink: 0, deform: false, spray: 'dust', depth: 0 };
    return surfaceAt(x, z);
  }

  function surfaceGrip(surf) {
    if (surf.id === 'asphalt') return spec.asphaltGrip ?? spec.mu;
    if (surf.id === 'light-mud') return spec.lightMudGrip ?? 0.7;
    if (surf.id === 'mud') return spec.mudGrip ?? 0.55;
    if (surf.id === 'snow') return spec.snowGrip ?? 0.52;
    if (surf.id === 'water') return spec.waterGrip ?? Math.min(spec.mu, 0.70);
    return surf.mu ?? spec.mu;
  }

  function surfaceDrag(surf) {
    if (surf.id === 'asphalt') return surf.drag ?? 0.05;
    if (surf.id === 'light-mud') {
      const depth = surf.depth != null ? surf.depth : 0.3;
      return (spec.lightMudDrag ?? 0.4) * (0.7 + 0.5 * depth);
    }
    if (surf.id === 'mud') {
      const depth = surf.depth != null ? surf.depth : 0.45;
      return (spec.mudDrag ?? 1.0) * (0.42 + 0.70 * depth) + (surf.drag || 0) * 0.25;
    }
    if (surf.id === 'snow') return spec.snowDrag ?? 0.6;
    if (surf.id === 'water') return (spec.waterDrag ?? 1.0) * (0.55 + (surf.depth || 0) * 0.7);
    return surf.drag ?? 0.12;
  }

  function contactHeight(x, z, extraSink = 0) {
    const surf = sampleSurface(x, z);
    const mud = surf.mud != null ? surf.mud : (surf.id === 'mud' || surf.id === 'water' ? (surf.depth || 0.4) : 0);
    const base = (surf.sink || 0) * (spec.mudSink ?? 1);
    const wet = (surf.wet || 0) * mud * 0.06;
    return heightAt(x, z) - base - wet - extraSink;
  }

  function basis() {
    _fwd.set(1, 0, 0).applyQuaternion(state.quat);
    _up.set(0, 1, 0).applyQuaternion(state.quat);
    _right.set(0, 0, 1).applyQuaternion(state.quat);
  }

  function cornerRadius(c) {
    return c.radius != null ? c.radius : spec.restRadius;
  }

  function wheelWorld(c, dz, steer, out) {
    if (spec.useArmKinematics) {
      wheelCenterBlender(c, dz, steer, _wheelB);
      blenderLocalToVehicle(_wheelB.x, _wheelB.y, _wheelB.z, _local);
    } else {
      const restY = (c.restY != null ? c.restY : cornerRadius(c)) - spec.rideHeight;
      if (spec.articulated && Math.abs(steer) > 1e-5 && c.xw > (spec.pivotX ?? 0)) {
        const px = spec.pivotX ?? -0.013;
        const lx = c.xw - px;
        const lz = c.zw;
        const cos = Math.cos(steer);
        const sin = Math.sin(steer);
        _local.set(px + lx * cos + lz * sin, restY + dz, -lx * sin + lz * cos);
      } else {
        _local.set(c.xw, restY + dz, c.zw);
      }
    }
    out.copy(_local).applyQuaternion(state.quat).add(state.pos);
    return out;
  }

  function reset(x = state.pos.x, z = state.pos.z, yaw = 0) {
    state.pos.set(x, contactHeight(x, z) + spec.rideHeight + 0.22, z);
    state.quat.identity();
    if (yaw) state.quat.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    state.vel.set(0, 0, 0);
    state.ang.set(0, 0, 0);
    state.dz.fill(0);
    state.dzPrev.fill(0);
    state.spin.fill(0);
    state.spinRate.fill(0);
    state.sink.fill(0);
    state.steer = 0;
    state.steerTarget = 0;
    state.yaw = yaw || 0;
    state.stuck = false;
    stuckTime = 0;
  }

  function solveTravel(c, steer, guess, extraSink = 0) {
    let dz = guess;
    const wheel = new THREE.Vector3();
    const radius = cornerRadius(c);
    for (let k = 0; k < 4; k++) {
      wheelWorld(c, dz, steer, wheel);
      const ground = contactHeight(wheel.x, wheel.z, extraSink);
      const target = ground + radius;
      dz += (target - wheel.y) / Math.max(0.35, _up.y);
    }
    wheelWorld(c, dz, steer, wheel);
    return { dz, wheel, ground: contactHeight(wheel.x, wheel.z, extraSink) };
  }

  function step(dt, input) {
    basis();
    const speedAbs = Math.abs(state.vel.dot(_fwd));
    const maxSteer = THREE.MathUtils.lerp(
      spec.maxSteerSlow,
      spec.maxSteerFast,
      THREE.MathUtils.clamp(speedAbs / spec.steerSpeedRef, 0, 1),
    );
    state.steerTarget = THREE.MathUtils.clamp(input.steer, -1, 1) * maxSteer;
    state.steer += (state.steerTarget - state.steer) * (1 - Math.exp(-dt * spec.steerRate));

    const throttle = THREE.MathUtils.clamp(input.throttle, -1, 1);
    const movingForward = state.vel.dot(_fwd) > 0.45;
    const braking = !!input.brake || (throttle < -0.05 && movingForward);
    state.throttle = throttle;
    state.brake = braking ? 1 : 0;
    state.handbrake = !!input.handbrake;
    state.lowRange = !!input.lowRange;

    _force.set(0, -MASS * G, 0);
    _torque.set(0, 0, 0);

    const driveBias = state.lowRange ? spec.driveGainLow : 1.0;
    const topSpeed = state.lowRange ? spec.topSpeedLow : spec.topSpeed;
    const engine = throttle >= 0 ? throttle : (movingForward ? 0 : throttle * 0.72);

    for (let i = 0; i < corners.length; i++) {
      const c = corners[i];
      const steer = spec.articulated
        ? (c.xw > (spec.pivotX ?? 0) ? state.steer : 0)
        : state.steer * c.sd;
      const radius = cornerRadius(c);
      const solved = solveTravel(c, steer, state.dz[i], state.sink[i]);
      const dz = solved.dz;
      const rate = (dz - state.dzPrev[i]) / dt;
      state.dzPrev[i] = dz;

      let F = 0;
      if (dz >= DZ_MIN_S) {
        const dzClamped = Math.min(dz, DZ_MAX_S + 0.1);
        const damp = rate > 0 ? C_COMP : C_REB;
        F = KS * (dzClamped + PRELOAD) + damp * rate;
        if (dz > BUMP) F += KS * 11 * (dz - BUMP);
        if (dz > DZ_MAX_S) F += KS * 20 * (dz - DZ_MAX_S);
        F = Math.max(0, F);
        const forceCap = spec.forceCap ?? (MASS * G * 3.4);
        F = Math.min(F, forceCap);
      }

      state.dz[i] = THREE.MathUtils.clamp(dz, DZ_MIN_S, DZ_MAX_S);
      state.grounded[i] = dz >= DZ_MIN_S && F > 80;
      state.load[i] = F;

      if (!state.grounded[i]) {
        state.spinRate[i] = (state.vel.dot(_fwd) / radius) * 0.25;
        state.spin[i] += state.spinRate[i] * dt;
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
      const slopeLoss = THREE.MathUtils.clamp(
        (0.82 - _nrm.y) * (spec.slopeGripLoss ?? 0.7),
        0,
        spec.slopeGripCap ?? 0.28,
      );
      const surf = sampleSurface(solved.wheel.x, solved.wheel.z);
      state.surface = surf.id;
      const grip = surfaceGrip(surf) * (state.lowRange ? (spec.muLow / spec.mu) : 1);
      const mu = grip - slopeLoss;
      const load = Math.max(F, 250);
      const drag = surfaceDrag(surf);

      let fLong = 0;
      let fLat = 0;
      const locked = state.handbrake || state.brake > 0.5;
      if (locked) {
        fLong = -Math.sign(vLong || 1) * Math.min(Math.abs(vLong) * spec.brakeLong, mu * load * 1.1);
        fLat = -vLat * (state.handbrake ? spec.handbrakeLat : spec.brakeLat);
      } else {
        const drive = engine * driveBias * (MASS * G * spec.driveGain);
        fLong = drive - Math.sign(vLong) * Math.min(Math.abs(vLong) * spec.rollResist, spec.rollResistCap);
        const mudDragScale = state.lowRange && (surf.id === 'mud' || surf.id === 'water') ? 0.52 : 1;
        fLong -= vLong * drag * 118 * mudDragScale;
        if (spec.kind === 'racer') {
          const spd = Math.abs(vLong);
          fLong -= vLong * spd * (spec.aeroDrag ?? 28.5) / corners.length;
          const gov = spec.governorSpeed ?? 23.55;
          if (engine > 0 && spd > gov * 0.90) {
            const t = THREE.MathUtils.clamp((spd - gov * 0.90) / Math.max(0.2, gov * 0.10), 0, 1);
            fLong *= 1 - 0.88 * t * t;
          }
        }
        if (Math.abs(vLong) > topSpeed) {
          fLong -= Math.sign(vLong) * (Math.abs(vLong) - topSpeed) * (spec.speedLimitGain ?? 2400);
        }
        const loose = surf.id === 'mud' || surf.id === 'light-mud' || surf.id === 'snow';
        fLat = -vLat * spec.latGrip * (loose ? (spec.looseLat ?? (spec.kind === 'racer' ? 0.48 : 0.72)) : 1);
      }

      const deepMud = surf.grade === 'deep' || surf.id === 'mud' || surf.id === 'water';
      const mud = deepMud ? (surf.mud != null ? surf.mud : (surf.depth || 0.4)) : 0;
      const sinkNow = state.sink[i];
      let fMax = mu * load;
      if (surf.id === 'light-mud') {
        fLong -= vLong * (28 + (surf.depth || 0.3) * 70);
      } else if (mud > 0.16) {
        const bury = THREE.MathUtils.clamp(sinkNow / 0.28, 0, 1.4);
        fMax *= 1 - bury * (spec.buryCut ?? (spec.kind === 'racer' ? 0.40 : 0.16));
        fLong -= vLong * (70 + mud * 160 + bury * 240);
        if (state.lowRange) fMax *= 1.12;
      }

      if (spec.kind === 'racer' && !locked) {
        const steerAmt = Math.min(1, Math.abs(steer) / Math.max(0.18, spec.maxSteerSlow));
        const longCap = fMax * THREE.MathUtils.lerp(1.0, 0.58, steerAmt);
        if (Math.abs(fLong) > longCap) fLong = Math.sign(fLong) * longCap;
        const latRemain = Math.sqrt(Math.max(0, fMax * fMax - fLong * fLong));
        if (Math.abs(fLat) > latRemain) fLat = Math.sign(fLat || 1) * latRemain;
        const mag = Math.hypot(fLong, fLat);
        state.slip[i] = mag / Math.max(fMax, 1);
        if (steerAmt > 0.08 && c.sd) {
          const yawAssist = steer * spec.mass * 1.85 * (0.35 + 0.65 * THREE.MathUtils.clamp(speedAbs / 6, 0, 1));
          _torque.y += yawAssist / corners.length;
        }
      } else {
        const mag = Math.hypot(fLong, fLat);
        if (mag > fMax && mag > 1e-4) {
          fLong *= fMax / mag;
          fLat *= fMax / mag;
          state.slip[i] = 1;
        } else {
          state.slip[i] = mag / Math.max(fMax, 1);
        }
      }

      if (deepMud && mud > 0.16 && !locked) {
        const spinning = state.slip[i] > 0.52 && Math.abs(engine) > 0.32;
        const crawl = state.lowRange ? 0.42 : 1;
        const dig = (spec.spinDig ?? 1) * crawl;
        if (spinning) {
          state.sink[i] = Math.min(spec.sinkCap ?? (spec.kind === 'racer' ? 0.28 : 0.18), sinkNow + dt * (0.045 + mud * 0.08) * dig);
        } else if (Math.abs(vLong) > 0.55 && state.slip[i] < 0.42) {
          state.sink[i] = Math.max(0, sinkNow - dt * 0.06);
        } else {
          state.sink[i] = Math.min(spec.idleSinkCap ?? (spec.kind === 'racer' ? 0.24 : 0.15), sinkNow + dt * mud * 0.012 * (spec.mudSink ?? 1));
        }
      } else {
        state.sink[i] = Math.max(0, sinkNow - dt * 0.28);
      }

      _tire.copy(_wheelFwd).multiplyScalar(fLong).addScaledVector(_wheelRight, fLat);
      _force.add(_tire);
      _torque.add(_r.clone().cross(_tire));
      state.spinRate[i] = (locked ? vLong * 0.2 : vLong) / radius;
      state.spin[i] += state.spinRate[i] * dt;
    }

    const skidY = state.pos.y - spec.skidOffset;
    const under = contactHeight(state.pos.x, state.pos.z);
    if (skidY < under + 0.05) {
      const pen = under + 0.05 - skidY;
      const skidK = spec.skidStiffness ?? 220000;
      const skidD = spec.skidDamp ?? 9000;
      _force.y += pen * skidK + Math.max(0, -state.vel.y) * skidD;
      const surfBody = sampleSurface(state.pos.x, state.pos.z);
      if (!winchForce && ((surfBody.mud || 0) > 0.42 || surfBody.id === 'mud' || surfBody.id === 'water')) {
        const mudSlow = spec.bodyMudSlow ?? (spec.kind === 'racer' ? 1.55 : 0.72);
        state.vel.x *= Math.exp(-dt * mudSlow);
        state.vel.z *= Math.exp(-dt * mudSlow);
      }
    }

    if (winchForce) {
      _force.x += winchForce.x;
      _force.y += winchForce.y || 0;
      _force.z += winchForce.z;
    }

    state.vel.addScaledVector(_force, dt / MASS);
    state.vel.multiplyScalar(Math.exp(-dt * 0.12));
    state.pos.addScaledVector(state.vel, dt);
    if (collideAt) {
      const hit = collideAt(state.pos.x, state.pos.z, spec.bodyRadius ?? 1.3);
      if (hit && hit.hit) {
        const pushX = hit.x - state.pos.x;
        const pushZ = hit.z - state.pos.z;
        state.pos.x = hit.x;
        state.pos.z = hit.z;
        const plen = Math.hypot(pushX, pushZ);
        let nx = plen > 1e-8 ? pushX / plen : hit.nx;
        let nz = plen > 1e-8 ? pushZ / plen : hit.nz;
        if (!Number.isFinite(nx) || !Number.isFinite(nz) || (nx === 0 && nz === 0)) {
          nx = 1;
          nz = 0;
        }
        const vn = state.vel.x * nx + state.vel.z * nz;
        if (vn < 0) {
          state.vel.x -= vn * nx;
          state.vel.z -= vn * nz;
        }
        state.vel.x *= 0.992;
        state.vel.z *= 0.992;
      }
    }

    const invQ = state.quat.clone().invert();
    const localTorque = _torque.clone().applyQuaternion(invQ);
    const localAng = state.ang.clone().applyQuaternion(invQ);
    localAng.x += (localTorque.x / I_ROLL) * dt;
    localAng.y += (localTorque.y / I_YAW) * dt;
    localAng.z += (localTorque.z / I_PITCH) * dt;
    localAng.multiplyScalar(Math.exp(-dt * spec.angDamp));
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

    const minY = contactHeight(state.pos.x, state.pos.z) + spec.minClearance;
    if (state.pos.y < minY) {
      state.pos.y = minY;
      if (state.vel.y < 0) state.vel.y *= -0.08;
    }

    if (spec.speedLimitGain) {
      const fwdSpeed = state.vel.dot(_fwd);
      const cap = (state.lowRange ? spec.topSpeedLow : spec.topSpeed) * 1.04;
      if (Math.abs(fwdSpeed) > cap) {
        state.vel.addScaledVector(_fwd, Math.sign(fwdSpeed) * cap - fwdSpeed);
      }
    }
    state.speed = state.vel.length();
    state.yaw = new THREE.Euler().setFromQuaternion(state.quat, 'YXZ').y;
    const bodySurf = sampleSurface(state.pos.x, state.pos.z);
    state.surface = bodySurf.id;
    let slipSum = 0;
    let sinkSum = 0;
    for (let i = 0; i < state.slip.length; i++) {
      slipSum += state.slip[i];
      sinkSum += state.sink[i];
    }
    state.slipAvg = slipSum / Math.max(1, state.slip.length);
    const avgSink = sinkSum / Math.max(1, state.sink.length);
    const trying = Math.abs(state.throttle) > 0.4;
    const muddy = bodySurf.grade === 'deep' || bodySurf.id === 'mud' || bodySurf.id === 'water';
    if (trying && state.speed < 0.85 && muddy && (state.slipAvg > 0.48 || avgSink > 0.12)) {
      stuckTime += dt;
    } else {
      stuckTime = Math.max(0, stuckTime - dt * 1.6);
    }
    state.stuck = stuckTime > 1.15;
    state.winch = !!winchForce;
  }

  function setWinch(force) {
    winchForce = force;
  }

  reset(0, 0);
  return { state, step, reset, wheelWorld, basis, spec, corners, setWinch };
}
