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
  reverseSpeed: 6.2,
  wheelKW: 132, driveGain: 0.37, driveGainLow: 1.75,
  response: 0.28, rollingDamping: 0.045,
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
  tireWidth: 0.42,
  substanceFriction: 1.0,
  softForceScale: 0.35,
  radiusOffset: 0.014,
  diffLock: 'switchable',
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
  reverseSpeed: 8.0,
  aeroDrag: 6.5,
  wheelKW: 343, driveGain: 0.76, driveGainLow: 1.26,
  response: 0.12, rollingDamping: 0.04,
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
  tireWidth: 0.29,
  substanceFriction: 0.55,
  softForceScale: 0.85,
  radiusOffset: 0.004,
  diffLock: 'lsd',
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
  // K-700 operator's manual, table 1 at 1,700 rpm. Work range II and transport IV.
  topSpeed: 31.7 / 3.6, topSpeedLow: 10 / 3.6,
  reverseSpeed: 28.7 / 3.6, reverseSpeedLow: 9.1 / 3.6,
  wheelKW: 125, driveGain: 0.155, driveGainLow: 2.15,
  response: 0.5, rollingDamping: 0.025,
  mu: 1.34,
  muLow: 1.56,
  latGrip: 5600,
  rollResist: 130,
  rollResistCap: 720,
  brakeLong: 6750,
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
  tireWidth: 0.77,
  substanceFriction: 1.2,
  softForceScale: 0.12,
  radiusOffset: 0.03,
  diffLock: 'always',
};

// Both vehicles steer by differential drive. A contact on each side of every
// axle carries part of the sprung mass. restY includes the track shoe thickness.
function armorContacts(front, spacing, n, offset, radius) {
  return Array.from({length: 2 * n}, (_, index) => {
    const axle = Math.floor(index / 2), s = index % 2 ? -1 : 1;
    return {
      tag: (n === 3 ? 'FMR'[axle] : axle + 1) + (s > 0 ? 'L' : 'R'),
      xw: front - spacing * axle, zw: -s * offset, s, sd: 0, index, radius, restY: radius,
    };
  });
}

const ARMOR_BASE = {
  ...K700_SPEC,
  articulated: false, differentialSteer: true, steerRate: 4.25,
  maxSteerSlow: 1, maxSteerFast: .48, steerSpeedRef: 23, radiusOffset: .005,
  mu: 1.12, muLow: 1.28, asphaltGrip: 1.17, waterGrip: .94,
  dzMin: -.18, dzMax: .125, bump: .102, softForceScale: .5,
  mudDrag: .26, mudGrip: 1.12, mudSink: .21, spinDig: .18, bodyMudSlow: .21,
  angDamp: 1.48, looseLat: .84, driveGainLow: 1.64,
};

export const ABRAMS_SPEC = {
  ...ARMOR_BASE, id: 'abrams', kind: 'abrams',
  corners: armorContacts(2.13, .71, 7, 1.46, .38), restRadius: .38,
  mass: 54000, iRoll: 78500, iPitch: 275000, iYaw: 287000,
  rideHeight: 1.07, minClearance: .68, skidOffset: .65, bodyRadius: 1.97,
  tireWidth: .62, radiusOffset: 0, ks: 407000, cComp: 35300, cReb: 44600,
  topSpeed: 72 / 3.6, topSpeedLow: 6.6, reverseSpeed: 40 / 3.6, reverseSpeedLow: 5.4,
  wheelKW: 865, driveGain: .169, response: .42, rollingDamping: .014,
  rollResist: 220, rollResistCap: 980, brakeLong: 16500, brakeLat: 13800,
  handbrakeLat: 17300, latGrip: 17800, turnRate: .78, winchPull: 148000,
};

export const AMX_SPEC = {
  ...ARMOR_BASE, id: 'amx', kind: 'amx',
  corners: armorContacts(1.997, 1.997, 3, 1.174, .568), restRadius: .568,
  mass: 15800, iRoll: 18400, iPitch: 55300, iYaw: 59600,
  rideHeight: 1.135, minClearance: .69, skidOffset: .69, bodyRadius: 1.57,
  tireWidth: .39, ks: 215000, cComp: 20200, cReb: 28100,
  dzMin: -.26, dzMax: .155, bump: .131, mudGrip: .94, mudSink: .32,
  // The original RC has a reversing gearbox with four ratios in both directions.
  topSpeed: 85 / 3.6, topSpeedLow: 9.1, reverseSpeed: 85 / 3.6, reverseSpeedLow: 9.1,
  wheelKW: 181, driveGain: .216, response: .33, rollingDamping: .007,
  rollResist: 100, rollResistCap: 366, brakeLong: 11300, brakeLat: 8200,
  handbrakeLat: 13600, latGrip: 10500, turnRate: 1.08, winchPull: 51000,
};

export const SUBSTANCE_MUD = {
  id: 'mud',
  friction: 2.2,
  linResistance: 10.0,
  fullPushDepth: 1.2,
  minDepth: 0.025,
};
export const SUBSTANCE_WATER = {
  id: 'water',
  friction: 0.4,
  linResistance: 1.0,
  fullPushDepth: 2.0,
  minDepth: 0.05,
};
export const SUBSTANCE_LIGHT_MUD = {
  id: 'light-mud',
  friction: 1.35,
  linResistance: 4.2,
  fullPushDepth: 1.2,
  minDepth: 0.025,
};

const SUBSTANCE_DRAG_SCALE = 52;
const LOW_RANGE_SLIP_CAP = 1.55;

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function mudSlipCurve(slip, vRim) {
  const s = Math.abs(slip);
  const rim = Math.abs(vRim);
  let peak;
  if (s <= 1.0) {
    peak = s;
  } else {
    peak = 1.0 - 0.8 * clamp01((s - 1.0) / 9.0);
  }
  return peak / (1 + 0.05 * rim);
}

export function mudDepthCurve(depth, radius) {
  const R = Math.max(0.05, radius);
  if (depth <= 0) return 0;
  const peak = 0.5 * R;
  const end = 2.0 * R;
  if (depth <= peak) return depth / peak;
  if (depth >= end) return 0;
  return 1 - (depth - peak) / (end - peak);
}

export function mudWidthWeightBonus(width, mass, numWheels) {
  const wTerm = Math.min(4.0, Math.max(0.2, width) / 0.52);
  const wtTerm = Math.min(1.0, (mass / Math.max(1, numWheels)) / 4000);
  return (0.5 + 0.5 * wTerm) * (0.5 + 0.5 * wtTerm);
}

export function substanceTractionScale({
  slip,
  vRim,
  depth,
  radius,
  width,
  mass,
  numWheels,
  substanceFriction,
  tireFriction,
}) {
  return mudSlipCurve(slip, vRim)
    * mudDepthCurve(depth, radius)
    * mudWidthWeightBonus(width, mass, numWheels)
    * substanceFriction
    * tireFriction;
}

export function substanceForSurface(surf) {
  if (!surf) return null;
  if (surf.id === 'water') return SUBSTANCE_WATER;
  if (surf.id === 'mud') return SUBSTANCE_MUD;
  if (surf.id === 'light-mud') return SUBSTANCE_LIGHT_MUD;
  return null;
}

export function mudLayerMeters(surf) {
  if (!surf) return 0;
  if (surf.id === 'water') return Math.max(0, surf.depth || 0);
  if (surf.id === 'mud') {
    const amount = clamp01(surf.depth ?? surf.mud ?? 0.5);
    return 0.10 + 0.52 * amount;
  }
  if (surf.id === 'light-mud') {
    const amount = clamp01((surf.depth ?? 0.18) / 0.45);
    return 0.04 + 0.20 * amount;
  }
  return 0;
}

export function submergenceDepth(surfaceY, wheelPosY, radius) {
  return Math.max(0, surfaceY - (wheelPosY - radius));
}

export function softenedSpeed(v) {
  const a = Math.abs(v);
  return a > 1 ? Math.pow(a, 0.75) : a;
}

export function diffLockTargets(omegas, locked) {
  const n = omegas.length;
  const abs = new Array(n);
  let minW = Infinity;
  let maxW = 0;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const w = Math.abs(omegas[i] || 0);
    abs[i] = w;
    if (w < minW) minW = w;
    if (w > maxW) maxW = w;
    sum += w;
  }
  if (!Number.isFinite(minW)) minW = 0;
  const avg = sum / Math.max(1, n);
  const minShare = locked ? 0.01 : 0.25;
  const omegaRef = locked
    ? 0.9 * minW + 0.1 * avg + 0.01
    : 0.40 * minW + 0.60 * avg + 0.01;
  const tol = clamp(0.05 * maxW, 0.05, 0.5);
  const targets = new Array(n);
  for (let i = 0; i < n; i++) {
    targets[i] = Math.max(minShare, 1 - Math.max(0, abs[i] - omegaRef) / tol);
  }
  return { targets, omegaRef, tol, minShare };
}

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
    power: 0,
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
    omega: corners.map(() => 0),
    slipVel: corners.map(() => 0),
    mudDepth: corners.map(() => 0),
    diffShare: corners.map(() => 1 / corners.length),
    softF: corners.map(() => 0),
    squish: corners.map(() => 0),
  };
  const contactWheel = corners.map(() => new THREE.Vector3());
  const contactGround = corners.map(() => 0);
  const contactNx = corners.map(() => 0);
  const contactNy = corners.map(() => 1);
  const contactNz = corners.map(() => 0);
  const contactVLong = corners.map(() => 0);
  const contactVLat = corners.map(() => 0);
  const contactLoad = corners.map(() => 0);
  const contactRadius = corners.map(() => 0);
  const contactSteer = corners.map(() => 0);
  const contactSurf = corners.map(() => null);
  const contactDepth = corners.map(() => 0);
  const wheelFwdX = corners.map(() => 1);
  const wheelFwdY = corners.map(() => 0);
  const wheelFwdZ = corners.map(() => 0);
  const wheelRightX = corners.map(() => 0);
  const wheelRightY = corners.map(() => 0);
  const wheelRightZ = corners.map(() => 1);
  const contactRX = corners.map(() => 0);
  const contactRY = corners.map(() => 0);
  const contactRZ = corners.map(() => 0);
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
    state.speed = state.throttle = state.power = state.brake = state.slipAvg = 0;
    state.handbrake = false;
    state.slip.fill(0);
    state.grounded.fill(false);
    state.load.fill(0);
    state.surface = sampleSurface(x, z).id;
    state.dz.fill(0);
    state.dzPrev.fill(0);
    state.spin.fill(0);
    state.spinRate.fill(0);
    state.sink.fill(0);
    state.omega.fill(0);
    state.slipVel.fill(0);
    state.mudDepth.fill(0);
    state.diffShare.fill(1 / corners.length);
    state.softF.fill((spec.mass * G) / corners.length);
    state.squish.fill(0);
    state.steer = 0;
    state.steerTarget = 0;
    state.yaw = yaw || 0;
    state.stuck = false;
    stuckTime = 0;
  }

  function cornerSteer(c) {
    if (spec.articulated) return c.xw > (spec.pivotX ?? 0) ? state.steer : 0;
    return state.steer * c.sd;
  }

  function diffLockedNow() {
    if (spec.diffLock === 'always') return true;
    if (spec.diffLock === 'switchable') return !!state.lowRange;
    return false;
  }

  function updateDiffShares() {
    const locked = diffLockedNow();
    const { targets } = diffLockTargets(state.omega, locked);
    let sum = 0;
    for (let i = 0; i < targets.length; i++) sum += targets[i];
    const inv = 1 / Math.max(1e-6, sum);
    let emaSum = 0;
    for (let i = 0; i < targets.length; i++) {
      const target = targets[i] * inv;
      state.diffShare[i] = 0.8 * state.diffShare[i] + 0.2 * target;
      emaSum += state.diffShare[i];
    }
    const emaInv = 1 / Math.max(1e-6, emaSum);
    for (let i = 0; i < targets.length; i++) state.diffShare[i] *= emaInv;
  }

  function wheelInertia(radius) {
    return Math.max(12, (spec.mass / corners.length) * 0.42) * radius * radius;
  }

  function solveTravel(c, steer, guess, extraSink = 0, squish = 0) {
    let dz = guess;
    const wheel = new THREE.Vector3();
    const radius = Math.max(0.08, cornerRadius(c) - squish);
    for (let k = 0; k < 4; k++) {
      wheelWorld(c, dz, steer, wheel);
      const ground = contactHeight(wheel.x, wheel.z, extraSink);
      const target = ground + radius;
      dz += (target - wheel.y) / Math.max(0.35, _up.y);
    }
    wheelWorld(c, dz, steer, wheel);
    return { dz, wheel, ground: contactHeight(wheel.x, wheel.z, extraSink), radius };
  }

  function step(dt, input) {
    basis();
    const longitudinal = state.vel.dot(_fwd);
    const speedAbs = Math.abs(longitudinal);
    const maxSteer = THREE.MathUtils.lerp(
      spec.maxSteerSlow,
      spec.maxSteerFast,
      THREE.MathUtils.clamp(speedAbs / spec.steerSpeedRef, 0, 1),
    );
    state.steerTarget = THREE.MathUtils.clamp(input.steer, -1, 1) * maxSteer;
    state.steer += (state.steerTarget - state.steer) * (1 - Math.exp(-dt * spec.steerRate));

    const throttle = THREE.MathUtils.clamp(input.throttle, -1, 1);
    const reversing = speedAbs > 1.8 ? longitudinal < 0 : throttle < 0;
    const braking = !!input.brake || (speedAbs > 1.8 && throttle * Math.sign(longitudinal) < -0.05);
    state.throttle = throttle;
    state.brake = braking ? 1 : 0;
    state.handbrake = !!input.handbrake;
    state.lowRange = !!input.lowRange;

    _force.set(0, -MASS * G, 0);
    _torque.set(0, 0, 0);

    const driveBias = state.lowRange ? spec.driveGainLow : 1.0;
    const topSpeed = reversing
      ? (state.lowRange ? (spec.reverseSpeedLow ?? Math.min(spec.topSpeedLow, spec.reverseSpeed)) : spec.reverseSpeed)
      : (state.lowRange ? spec.topSpeedLow : spec.topSpeed);
    const brakesLocked = state.handbrake || state.brake > 0.5;
    // Wheel power and tractive effort belong to the whole vehicle. Divide them
    // among contacts once, so extra wheels don't multiply engine output.
    if (brakesLocked) state.power = 0;
    else state.power += (throttle - state.power) * (1 - Math.exp(-dt / (throttle ? spec.response : 0.09)));
    if (Math.abs(state.power) < 0.0001) state.power = 0;
    const engine = state.power;
    const availableForce = Math.min(MASS * G * spec.driveGain * driveBias,
      spec.wheelKW * 1000 / Math.max(0.5, speedAbs));
    const governor = clamp01((topSpeed - speedAbs) / (topSpeed * 0.004) + 0.45);
    const driveForce = engine * availableForce * governor;
    const softScale = spec.softForceScale ?? 1;
    const radiusOffset = spec.radiusOffset ?? 0;
    const tireWidth = spec.tireWidth ?? 0.42;
    const tireFriction = spec.substanceFriction ?? 1;
    const nWheels = corners.length;
    let mudSupportDamp = 0;
    // Split the steering effort between ground contacts. Opposite drive
    // forces turn the hull even from rest, subject to the same traction cap.
    const yawError = spec.differentialSteer && !brakesLocked
      ? state.steer * spec.turnRate - state.ang.dot(_up) : 0;
    const steerMoment = yawError * I_YAW * 8.4 / nWheels;

    for (let i = 0; i < corners.length; i++) {
      const c = corners[i];
      const steer = cornerSteer(c);
      const radius = cornerRadius(c);
      const solved = solveTravel(c, steer, state.dz[i], state.sink[i], state.squish[i]);
      const dz = solved.dz;
      const rate = (dz - state.dzPrev[i]) / dt;
      state.dzPrev[i] = dz;

      let F = 0;
      if (dz >= DZ_MIN_S) {
        const dzClamped = Math.min(dz, DZ_MAX_S + 0.1);
        const damp = (rate > 0 ? C_COMP : C_REB) * (1.18 - 0.18 * softScale);
        F = KS * (dzClamped + PRELOAD) + damp * rate;
        const bumpGain = 0.28 + 0.72 * softScale;
        if (dz > BUMP) F += KS * 11 * (dz - BUMP) * bumpGain;
        if (dz > DZ_MAX_S) F += KS * 20 * (dz - DZ_MAX_S);
        F = Math.max(0, F);
        const forceCap = spec.forceCap ?? (MASS * G * 3.4);
        F = Math.min(F, forceCap);
      }

      const staticF = (MASS * G) / nWheels;
      if (softScale >= 0.82) {
        state.softF[i] = F;
      } else {
        const follow = 0.42 + 0.58 * softScale;
        state.softF[i] += (F - state.softF[i]) * follow;
        const softened = staticF + (state.softF[i] - staticF) * (0.78 + 0.22 * softScale);
        F = Math.max(0, softened);
      }
      const loadN = Math.max(F, 0);
      state.squish[i] = radiusOffset * clamp01(loadN / Math.max(800, staticF));

      state.dz[i] = THREE.MathUtils.clamp(dz, DZ_MIN_S, DZ_MAX_S);
      state.grounded[i] = dz >= DZ_MIN_S && F > 80;
      state.load[i] = F;
      contactSteer[i] = steer;
      contactRadius[i] = solved.radius;
      contactWheel[i].copy(solved.wheel);
      contactGround[i] = solved.ground;
      contactLoad[i] = F;
      contactDepth[i] = 0;
      contactSurf[i] = null;

      if (!state.grounded[i]) {
        const airDrive = engine * driveBias * 9.5;
        state.omega[i] += airDrive * dt;
        state.omega[i] *= Math.exp(-dt * 0.55);
        if (state.lowRange) {
          const cap = (Math.abs(state.vel.dot(_fwd)) + LOW_RANGE_SLIP_CAP) / Math.max(0.08, radius);
          if (Math.abs(state.omega[i]) > cap) state.omega[i] = Math.sign(state.omega[i] || 1) * cap;
        }
        state.spinRate[i] = state.omega[i];
        state.spin[i] += state.spinRate[i] * dt;
        state.slip[i] = 0;
        state.slipVel[i] = 0;
        state.mudDepth[i] = 0;
        continue;
      }

      normalAt(solved.wheel.x, solved.wheel.z, _nrm);
      contactNx[i] = _nrm.x;
      contactNy[i] = _nrm.y;
      contactNz[i] = _nrm.z;
      _nForce.copy(_nrm).multiplyScalar(F);
      _nForce.lerp(_up.clone().multiplyScalar(F), 0.28);
      _force.add(_nForce);

      _contact.copy(solved.wheel);
      _contact.y = solved.ground + 0.02;
      _r.subVectors(_contact, state.pos);
      contactRX[i] = _r.x;
      contactRY[i] = _r.y;
      contactRZ[i] = _r.z;
      _torque.add(_r.clone().cross(_nForce));

      _wheelFwd.set(Math.cos(steer), 0, -Math.sin(steer)).applyQuaternion(state.quat);
      _wheelRight.crossVectors(_nrm, _wheelFwd);
      if (_wheelRight.lengthSq() < 1e-8) _wheelRight.set(0, 0, 1);
      _wheelRight.normalize();
      _wheelFwd.crossVectors(_wheelRight, _nrm).normalize();
      wheelFwdX[i] = _wheelFwd.x;
      wheelFwdY[i] = _wheelFwd.y;
      wheelFwdZ[i] = _wheelFwd.z;
      wheelRightX[i] = _wheelRight.x;
      wheelRightY[i] = _wheelRight.y;
      wheelRightZ[i] = _wheelRight.z;

      _pointVel.copy(state.ang).cross(_r).add(state.vel);
      contactVLong[i] = _pointVel.dot(_wheelFwd);
      contactVLat[i] = _pointVel.dot(_wheelRight);

      const surf = sampleSurface(solved.wheel.x, solved.wheel.z);
      contactSurf[i] = surf;
      state.surface = surf.id;
      const layer = mudLayerMeters(surf);
      const groundY = heightAt(solved.wheel.x, solved.wheel.z);
      const surfaceY = groundY + layer;
      const depth = submergenceDepth(surfaceY, solved.wheel.y, solved.radius);
      contactDepth[i] = depth;
      state.mudDepth[i] = depth;
    }

    updateDiffShares();

    for (let i = 0; i < corners.length; i++) {
      if (!state.grounded[i]) continue;
      const c = corners[i];
      const steer = contactSteer[i];
      const radius = contactRadius[i];
      const F = contactLoad[i];
      const vLong = contactVLong[i];
      const vLat = contactVLat[i];
      _nrm.set(contactNx[i], contactNy[i], contactNz[i]);
      _wheelFwd.set(wheelFwdX[i], wheelFwdY[i], wheelFwdZ[i]);
      _wheelRight.set(wheelRightX[i], wheelRightY[i], wheelRightZ[i]);
      _r.set(contactRX[i], contactRY[i], contactRZ[i]);
      const surf = contactSurf[i];
      const depth = contactDepth[i];
      const substance = substanceForSurface(surf);
      // A submerged gravel track has solid contact under the water.
      // Reserve the soil-slip curve for unconsolidated beds.
      const inSubstance = !!(substance && !surf.firmBed && depth >= substance.minDepth);
      const slopeLoss = THREE.MathUtils.clamp(
        (0.82 - _nrm.y) * (spec.slopeGripLoss ?? 0.7),
        0,
        spec.slopeGripCap ?? 0.28,
      );
      const grip = surfaceGrip(surf) * (state.lowRange ? (spec.muLow / spec.mu) : 1);
      const mu = grip - slopeLoss;
      const load = Math.max(F, 250);
      const drag = surfaceDrag(surf);
      const drive = driveForce * state.diffShare[i];

      let fLong = 0;
      let fLat = 0;
      if (brakesLocked) {
        fLong = -Math.sign(vLong || 1) * Math.min(Math.abs(vLong) * spec.brakeLong, mu * load * 1.1);
        fLat = -vLat * (state.handbrake ? spec.handbrakeLat : spec.brakeLat);
        state.omega[i] += ((vLong * 0.18 / Math.max(0.08, radius)) - state.omega[i]) * Math.min(1, dt * 20);
      } else if (inSubstance) {
        const vRimSigned = state.omega[i] * radius;
        const vRim = Math.abs(vRimSigned);
        let slipVel = vRimSigned - vLong;
        let curve = mudSlipCurve(slipVel, vRim);
        if (Math.abs(vLong) < 0.45 && Math.abs(engine) > 0.06) {
          curve = Math.max(curve, 0.28 * Math.abs(engine));
        }
        const peakCurve = Math.max(0.25, mudSlipCurve(1.0, Math.max(1.0, Math.abs(vLong) + 1.0)));
        const slipK = clamp(curve / peakCurve, 0.14, 1.08);
        const depthK = mudDepthCurve(depth, radius);
        const bonus = mudWidthWeightBonus(tireWidth, MASS, nWheels);
        const widthK = bonus / 0.92;
        let tractionK = slipK * Math.max(0.28, depthK) * widthK * tireFriction;
        if (surf.id === 'water') tractionK *= 1.12;
        if (surf.id === 'light-mud') tractionK *= 1.08;
        if (state.lowRange) tractionK *= 1.14;
        tractionK *= spec.mudGrip != null && surf.id !== 'water' ? (0.55 + 0.45 * spec.mudGrip) : 1;
        if (surf.id === 'water') tractionK *= 0.70 + 0.42 * (spec.waterGrip ?? 0.7);
        if (spec.kind === 'racer' && surf.id === 'water') tractionK *= 2.05;
        if (spec.kind === 'rover' && surf.id === 'water') tractionK *= 1.22;

        fLong = drive * tractionK - Math.sign(vLong) * Math.min(Math.abs(vLong) * spec.rollResist, spec.rollResistCap);
        // Moving earth in front of a tire or track costs more at speed.
        // Keep the low-speed traction advantage of wide tires in deep mud.
        if (surf.id === 'mud' || surf.id === 'water') {
          fLong -= load * vLong * Math.abs(vLong) * Math.min(0.019, depth * 0.029);
        }
        const vEff = softenedSpeed(vLong);
        const submerged = Math.min(2 * radius, depth);
        const frontal = Math.min(2.4, submerged * Math.max(0.2, tireWidth));
        const lateralArea = Math.min(3.6, Math.PI * radius * submerged);
        const dragGain = SUBSTANCE_DRAG_SCALE * (state.lowRange ? 0.58 : 1);
        fLong -= Math.sign(vLong || 0) * substance.linResistance * frontal * vEff * dragGain;
        const latGrip = spec.latGrip * (spec.looseLat ?? (spec.kind === 'racer' ? 0.48 : 0.72));
        fLat = -vLat * latGrip * (0.58 + 0.42 * depthK) * (0.7 + 0.3 * slipK);
        fLat -= Math.sign(vLat || 0) * substance.linResistance * lateralArea * softenedSpeed(vLat) * dragGain * 0.55;

        const support = Math.min(1, depth / substance.fullPushDepth);
        _force.y += support * load * 0.03;
        mudSupportDamp = Math.max(mudSupportDamp, support * (2.4 + 4.6 * (1.05 - softScale)));

        const targetSlip = state.lowRange
          ? 1.20 * Math.abs(engine)
          : (spec.kind === 'racer' ? 5.4 : 9.2) * Math.abs(engine) * (1.18 - 0.28 * slipK);
        const targetOmega = (vLong + Math.sign(engine || vLong || 1) * targetSlip) / Math.max(0.08, radius);
        const spinFollow = state.lowRange ? 7.5 : 4.2;
        state.omega[i] += (targetOmega * state.diffShare[i] * nWheels - state.omega[i]) * Math.min(1, dt * spinFollow);
        const gripCouple = state.lowRange ? (4.8 + 3.0 * slipK) : (1.3 + 2.6 * slipK);
        state.omega[i] += ((vLong / Math.max(0.08, radius)) - state.omega[i]) * Math.min(1, dt * gripCouple);
        if (state.lowRange) {
          const cap = (Math.abs(vLong) + LOW_RANGE_SLIP_CAP) / Math.max(0.08, radius);
          if (Math.abs(state.omega[i]) > cap) state.omega[i] = Math.sign(state.omega[i] || engine || 1) * cap;
        }
        slipVel = state.omega[i] * radius - vLong;
        state.slipVel[i] = slipVel;
      } else {
        fLong = drive - Math.sign(vLong) * Math.min(Math.abs(vLong) * spec.rollResist, spec.rollResistCap);
        fLong -= vLong * drag * 118;
        if (surf.firmBed && surf.id === 'water') {
          const immersion = clamp(depth / (2 * radius), 0, 1);
          fLong -= load * vLong * Math.abs(vLong) * (.005 + .023 * immersion);
        }
        if (spec.kind === 'racer') {
          const spd = Math.abs(vLong);
          fLong -= vLong * spd * spec.aeroDrag / nWheels;
        }
        const loose = surf.id === 'snow';
        fLat = -vLat * spec.latGrip * (loose ? (spec.looseLat ?? (spec.kind === 'racer' ? 0.48 : 0.72)) : 1);
        state.omega[i] = vLong / Math.max(0.08, radius);
        state.slipVel[i] = 0;
      }

      const deepMud = !surf.firmBed && (surf.grade === 'deep' || surf.id === 'mud' || surf.id === 'water');
      const mud = deepMud ? (surf.mud != null ? surf.mud : (surf.depth || 0.4)) : 0;
      const sinkNow = state.sink[i];
      let fMax = mu * load;
      if (inSubstance) {
        const depthK = mudDepthCurve(depth, radius);
        const curve = mudSlipCurve(state.slipVel[i], Math.abs(state.omega[i] * radius));
        const peakCurve = Math.max(0.25, mudSlipCurve(1.0, Math.max(1.0, Math.abs(vLong) + 1.0)));
        const slipK = clamp(curve / peakCurve, 0.16, 1.08);
        fMax = mu * load * Math.max(0.22, depthK) * slipK * (0.72 + 0.28 * tireFriction);
        if (surf.id === 'water') fMax *= 0.92;
        if (state.lowRange) fMax *= 1.12;
      } else if (surf.id === 'light-mud') {
        fLong -= vLong * (28 + (surf.depth || 0.3) * 70);
      } else if (mud > 0.16) {
        const bury = THREE.MathUtils.clamp(sinkNow / 0.28, 0, 1.4);
        fMax *= 1 - bury * (spec.buryCut ?? (spec.kind === 'racer' ? 0.40 : 0.16));
        fLong -= vLong * (70 + mud * 160 + bury * 240);
        if (state.lowRange) fMax *= 1.12;
      }

      if (spec.differentialSteer && !brakesLocked) {
        const turn = steerMoment / c.zw;
        // Keep some friction available for turning under full throttle.
        const budget = Math.max(0, fMax - Math.abs(turn));
        fLong = clamp(fLong * (1 - .41 * Math.abs(state.steer)), -budget, budget) + turn;
      }

      if (spec.kind === 'racer' && !brakesLocked) {
        const steerAmt = Math.min(1, Math.abs(steer) / Math.max(0.18, spec.maxSteerSlow));
        const longCap = fMax * THREE.MathUtils.lerp(1.0, 0.58, steerAmt);
        if (Math.abs(fLong) > longCap) fLong = Math.sign(fLong) * longCap;
        const latRemain = Math.sqrt(Math.max(0, fMax * fMax - fLong * fLong));
        if (Math.abs(fLat) > latRemain) fLat = Math.sign(fLat || 1) * latRemain;
        const mag = Math.hypot(fLong, fLat);
        state.slip[i] = mag / Math.max(fMax, 1);
        if (steerAmt > 0.08 && c.sd) {
          const yawAssist = steer * spec.mass * 1.85 * (0.35 + 0.65 * THREE.MathUtils.clamp(speedAbs / 6, 0, 1));
          _torque.y += yawAssist / nWheels;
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

      if (inSubstance && Math.abs(state.slipVel[i]) > 1.15) {
        state.slip[i] = Math.max(state.slip[i], clamp01((Math.abs(state.slipVel[i]) - 1.0) / 9.0));
      }

      if (deepMud && mud > 0.16 && !brakesLocked) {
        const spinning = (state.slip[i] > 0.52 || Math.abs(state.slipVel[i]) > 1.8) && Math.abs(engine) > 0.32;
        const crawl = state.lowRange ? 0.42 : 1;
        const water = surf.id === 'water';
        const dig = (spec.spinDig ?? 1) * crawl * (water ? 0.38 : 1);
        const sinkCap = water
          ? Math.min(spec.sinkCap ?? 0.18, spec.kind === 'racer' ? 0.07 : 0.09)
          : (spec.sinkCap ?? (spec.kind === 'racer' ? 0.28 : 0.18));
        const idleCap = water
          ? Math.min(spec.idleSinkCap ?? 0.12, 0.06)
          : (spec.idleSinkCap ?? (spec.kind === 'racer' ? 0.24 : 0.15));
        if (spinning) {
          state.sink[i] = Math.min(sinkCap, sinkNow + dt * (0.045 + mud * 0.08) * dig);
        } else if (Math.abs(vLong) > 0.55 && state.slip[i] < 0.42) {
          state.sink[i] = Math.max(0, sinkNow - dt * 0.06);
        } else {
          state.sink[i] = Math.min(idleCap, sinkNow + dt * mud * 0.012 * (spec.mudSink ?? 1) * (water ? 0.45 : 1));
        }
      } else {
        state.sink[i] = Math.max(0, sinkNow - dt * 0.28);
      }

      _tire.copy(_wheelFwd).multiplyScalar(fLong).addScaledVector(_wheelRight, fLat);
      _force.add(_tire);
      _torque.add(_r.clone().cross(_tire));
      if (brakesLocked) {
        state.spinRate[i] = vLong * 0.2 / Math.max(0.08, radius);
      } else {
        state.spinRate[i] = spec.differentialSteer && !engine
          ? vLong / Math.max(.08, radius) : state.omega[i];
      }
      state.spin[i] += state.spinRate[i] * dt;
      const maxOmega = (spec.topSpeed * 2.6) / Math.max(0.08, radius) + 16;
      state.omega[i] = clamp(state.omega[i], -maxOmega, maxOmega);
    }

    if (mudSupportDamp > 0) {
      state.vel.y *= Math.exp(-dt * mudSupportDamp);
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
    // Retain suspension/side damping. Rolling resistance acts along the hull.
    const forward = state.vel.dot(_fwd);
    const rolling = forward * Math.exp(dt * (0.12 - spec.rollingDamping));
    // Selecting low range at speed should slow a vehicle progressively.
    const limit = Math.max(topSpeed, speedAbs - 3.5 * dt);
    state.vel.addScaledVector(_fwd, clamp(rolling, -limit, limit) - forward);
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
