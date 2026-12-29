import * as THREE from 'three';
import {
  CORNERS, R, DZ_MIN, DZ_MAX, wheelCenterBlender,
} from './rig.js';
import { K700_CORNERS, K700_MAX_ART, K700_PIVOT_X } from './k700.js';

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
  wheelKW: 132, driveGain: 0.53, driveGainLow: 1.32,
  response: 0.28, rollingDamping: 0.045,
  mu: 0.94,
  muLow: 1.08,
  latGrip: 3500,
  rollResist: 90,
  rollResistCap: 500,
  angDamp: 1.8,
  useArmKinematics: true,
  restRadius: R,
  mudGrip: 0.80,
  mudDrag: 0.48,
  snowGrip: 0.66,
  snowDrag: 0.50,
  waterDrag: 0.62,
  wadeDepth: .90,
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
  maxSteerSlow: K700_MAX_ART,
  maxSteerFast: 0.36,
  steerSpeedRef: 9,
  steerRate: 5.2,
  // K-700 operator's manual, table 1 at 1,700 rpm. Work range II and transport IV.
  topSpeed: 31.7 / 3.6, topSpeedLow: 10 / 3.6,
  reverseSpeed: 28.7 / 3.6, reverseSpeedLow: 9.1 / 3.6,
  wheelKW: 125, driveGain: 0.53, driveGainLow: 1.42,
  response: 0.5, rollingDamping: 0.025,
  mu: 1.34,
  muLow: 1.56,
  latGrip: 61000,
  rollResist: 130,
  rollResistCap: 720,
  angDamp: 2.25, yawDamp: .68,
  useArmKinematics: false,
  restRadius: 0.85,
  forceCap: 520000,
  mudGrip: 1.26,
  mudDrag: 0.16,
  snowGrip: 1.10,
  snowDrag: 0.24,
  waterDrag: 0.22,
  wadeDepth: 1.17,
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
  pivotX: K700_PIVOT_X,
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
  angDamp: 1.48, looseLat: .84, driveGainLow: 1.30,
};

export const ABRAMS_SPEC = {
  ...ARMOR_BASE, id: 'abrams', kind: 'abrams',
  wadeDepth: 1.10,
  corners: armorContacts(2.13, .71, 7, 1.46, .38), restRadius: .38,
  mass: 54000, iRoll: 78500, iPitch: 275000, iYaw: 287000,
  rideHeight: 1.07, minClearance: .68, skidOffset: .65, bodyRadius: 1.97,
  tireWidth: .62, radiusOffset: 0, ks: 407000, cComp: 35300, cReb: 44600,
  topSpeed: 72 / 3.6, topSpeedLow: 6.6, reverseSpeed: 40 / 3.6, reverseSpeedLow: 5.4,
  wheelKW: 865, driveGain: .61, response: .42, rollingDamping: .014,
  rollResist: 220, rollResistCap: 980,
  latGrip: 17800, turnRate: .78, winchPull: 148000,
};

export const AMX_SPEC = {
  ...ARMOR_BASE, id: 'amx', kind: 'amx',
  wadeDepth: 1.00,
  corners: armorContacts(1.997, 1.997, 3, 1.174, .568), restRadius: .568,
  mass: 15800, iRoll: 18400, iPitch: 55300, iYaw: 59600,
  rideHeight: 1.135, minClearance: .69, skidOffset: .69, bodyRadius: 1.57,
  tireWidth: .39, ks: 215000, cComp: 20200, cReb: 28100,
  dzMin: -.26, dzMax: .155, bump: .131, mudGrip: .94, mudSink: .32,
  // The original RC has a reversing gearbox with four ratios in both directions.
  topSpeed: 85 / 3.6, topSpeedLow: 9.1, reverseSpeed: 85 / 3.6, reverseSpeedLow: 9.1,
  wheelKW: 181, driveGain: .50, response: .33, rollingDamping: .007,
  rollResist: 100, rollResistCap: 366,
  latGrip: 10500, turnRate: 1.08, winchPull: 51000,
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
  // Keep the unloaded springs and engine. Cargo increases the forces needed
  // to accelerate, stop and turn, as well as static suspension compression.
  let MASS = spec.mass, I_ROLL = spec.iRoll, I_YAW = spec.iYaw, I_PITCH = spec.iPitch;
  let payload = 0, pressure = 0;
  function setPayload(kg) {
    payload = Math.max(0,kg);
    MASS = spec.mass + payload;
    I_ROLL = spec.iRoll + payload * 1.4;
    I_PITCH = spec.iPitch + payload * 3.6;
    I_YAW = spec.iYaw + payload * 3.2;
    pressure = Math.min(1, payload / (corners.length * spec.tireWidth * 315));
  }
  const KS = spec.ks;
  const PRELOAD = (spec.mass * G) / corners.length / KS;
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
    autoHold: false,
    lowRange: false,
    grounded: corners.map(() => false),
    load: corners.map(() => 0),
    slip: corners.map(() => 0),
    speed: 0,
    yaw: 0,
    surface: 'dirt',
    waterDepth: 0,
    deepWater: false,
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
  const contactNx = corners.map(() => 0);
  const contactNy = corners.map(() => 1);
  const contactNz = corners.map(() => 0);
  const contactVLong = corners.map(() => 0);
  const contactVLat = corners.map(() => 0);
  const contactLoad = corners.map(() => 0);
  const contactRadius = corners.map(() => 0);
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

  function contactHeight(x, z, extraSink = 0, surf = sampleSurface(x, z), height = heightAt(x, z)) {
    const mud = surf.mud != null ? surf.mud : (surf.id === 'mud' || surf.id === 'water' ? (surf.depth || 0.4) : 0);
    const base = (surf.sink || 0) * (spec.mudSink ?? 1);
    const wet = (surf.wet || 0) * mud * 0.06;
    // The height field already contains cuts from previous passes.
    return height - base - wet - Math.max(0, extraSink - (surf.rut || 0));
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
      if (spec.articulated && c.xw > spec.pivotX) {
        const px = spec.pivotX;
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
    state.handbrake = state.autoHold = false;
    state.slip.fill(0);
    state.grounded.fill(false);
    state.load.fill(0);
    state.surface = sampleSurface(x, z).id;
    state.waterDepth = 0;
    state.deepWater = false;
    state.dz.fill(0);
    state.dzPrev.fill(0);
    state.spin.fill(0);
    state.spinRate.fill(0);
    state.sink.fill(0);
    state.omega.fill(0);
    state.slipVel.fill(0);
    state.mudDepth.fill(0);
    state.diffShare.fill(1 / corners.length);
    state.softF.fill((MASS * G) / corners.length);
    state.squish.fill(0);
    state.steer = 0;
    state.steerTarget = 0;
    state.yaw = yaw || 0;
    state.stuck = false;
    stuckTime = 0;
  }

  // Leave the load, ruts, suspension and pose intact when changing seats
  // or disconnecting a vehicle that was being recovered.
  function park() {
    winchForce = null;
    state.winch = false;
    state.vel.set(0, 0, 0);
    state.ang.set(0, 0, 0);
    state.speed = state.power = state.throttle = 0;
    state.brake = 1;
    state.autoHold = true;
    state.spinRate.fill(0);
    state.omega.fill(0);
  }

  function cornerSteer(c) {
    if (spec.articulated) return c.xw > spec.pivotX ? state.steer : 0;
    return state.steer * c.sd;
  }

  function diffLockedNow() {
    if (spec.diffLock === 'always') return true;
    if (spec.diffLock === 'switchable') return !!state.lowRange;
    return false;
  }

  function updateDiffShares() {
    // Equal road speed does not mean equal rpm on different tire sizes or
    // inside a turn. Bias the drive using actual support and excess slip.
    const locked = diffLockedNow();
    let sum = 0;
    for (let i = 0; i < corners.length; i++) {
      const support = contactLoad[i] / (MASS * G / corners.length);
      const slip = Math.abs(state.slipVel[i]);
      const share = locked ? support : (.48 + .52 * support) / (1 + .14 * slip);
      state.diffShare[i] = state.grounded[i] ? share : 0;
      sum += state.diffShare[i];
    }
    if (sum > 0) for (let i = 0; i < corners.length; i++) state.diffShare[i] /= sum;
  }

  function solveTravel(c, steer, guess, extraSink = 0, squish = 0) {
    let dz = guess;
    const wheel = contactWheel[c.index];
    const radius = Math.max(0.08, cornerRadius(c) - squish);
    for (let k = 0; k < 4; k++) {
      wheelWorld(c, dz, steer, wheel);
      const ground = contactHeight(wheel.x, wheel.z, extraSink);
      const target = ground + radius;
      dz += (target - wheel.y) / Math.max(0.35, _up.y);
    }
    wheelWorld(c, dz, steer, wheel);
    const surf = sampleSurface(wheel.x, wheel.z), height = heightAt(wheel.x, wheel.z);
    return { dz, wheel, ground: contactHeight(wheel.x, wheel.z, extraSink, surf, height), radius, surf, height };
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
    const driverBrake = !!input.brake || !!input.handbrake || (speedAbs > 1.8 && throttle * Math.sign(longitudinal) < -0.05);
    // Catch the last crawl (~1 km/h) using the same grip-limited brakes as
    // the pedal. Check sideways motion too, and let tracked vehicles pivot.
    const pivoting = spec.differentialSteer && state.steerTarget !== 0;
    // The operator can brace a recovery winch against the ground. A tree
    // pull or a cable on the rescued vehicle must release the brakes.
    const canHold = !winchForce || winchForce.brace;
    state.autoHold = !!canHold && !driverBrake && throttle === 0 && !pivoting
      && Math.hypot(state.vel.x, state.vel.z) < (state.autoHold ? .55 : .3)
      && state.grounded.some(Boolean);
    const brakesLocked = driverBrake || state.autoHold;
    state.throttle = throttle;
    state.brake = brakesLocked ? 1 : 0;
    state.handbrake = !!input.handbrake;
    state.lowRange = !!input.lowRange;

    _force.set(0, -MASS * G, 0);
    _torque.set(0, 0, 0);

    const driveBias = state.lowRange ? spec.driveGainLow : 1.0;
    const topSpeed = reversing
      ? (state.lowRange ? (spec.reverseSpeedLow ?? Math.min(spec.topSpeedLow, spec.reverseSpeed)) : spec.reverseSpeed)
      : (state.lowRange ? spec.topSpeedLow : spec.topSpeed);
    // Wheel power and tractive effort belong to the whole vehicle. Divide them
    // among contacts once, so extra wheels don't multiply engine output.
    if (brakesLocked) state.power = 0;
    else state.power += (throttle - state.power) * (1 - Math.exp(-dt / (throttle ? spec.response : 0.09)));
    if (Math.abs(state.power) < 0.0001) state.power = 0;
    const engine = state.power;
    // First gear supplies starting torque. At road speed the same engine
    // power limit takes over, including on grades and in reverse.
    const availableForce = Math.min(spec.mass * G * spec.driveGain * driveBias,
      spec.wheelKW * 1000 / Math.max(0.5, speedAbs));
    const governor = clamp01((topSpeed - speedAbs) / (topSpeed * 0.004) + 0.45);
    const driveForce = engine * availableForce * governor;
    const softScale = spec.softForceScale ?? 1;
    const radiusOffset = spec.radiusOffset ?? 0;
    const tireWidth = spec.tireWidth ?? 0.42;
    const tireFriction = spec.substanceFriction ?? 1;
    const nWheels = corners.length;
    // The first axle to dip warns the driver. Only the contacts actually
    // in deep water lose grip, so the others can still pull the truck back.
    const wadeDepth = spec.wadeDepth - pressure * .10;
    let deepest = 0, immersion = 0;
    let mudSupportDamp = 0, brakeCapacity = 0;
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
      // Let the tire carcass settle over several steps. Applying the full
      // radius change instantly makes the damper unload on alternate steps.
      const compression = radiusOffset * clamp01(F / Math.max(800, staticF));
      state.squish[i] += (compression - state.squish[i]) * Math.min(1, 14 * dt);

      state.dz[i] = THREE.MathUtils.clamp(dz, DZ_MIN_S, DZ_MAX_S);
      state.grounded[i] = dz >= DZ_MIN_S && F > 80;
      state.load[i] = F;
      contactRadius[i] = solved.radius;
      contactLoad[i] = F;
      contactDepth[i] = 0;
      contactSurf[i] = null;

      if (!state.grounded[i]) {
        // Extra sink belongs to the soil. A lifted wheel cannot carry a
        // buried contact point with it onto the next patch of road.
        state.sink[i] = Math.max(0, state.sink[i] - .42 * dt);
        const airDrive = engine * driveBias * 9.5;
        state.omega[i] += airDrive * dt;
        state.omega[i] = brakesLocked ? 0 : state.omega[i] * Math.exp(-dt * 0.55);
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
      _nForce.copy(_nrm).lerp(_up, .28).multiplyScalar(F);
      _force.add(_nForce);

      _contact.copy(solved.wheel);
      _contact.y = solved.ground + 0.02;
      _r.subVectors(_contact, state.pos);
      contactRX[i] = _r.x;
      contactRY[i] = _r.y;
      contactRZ[i] = _r.z;
      _torque.add(_pointVel.crossVectors(_r, _nForce));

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

      const surf = solved.surf;
      contactSurf[i] = surf;
      state.surface = surf.id;
      const layer = mudLayerMeters(surf);
      const surfaceY = solved.height + layer;
      const depth = submergenceDepth(surfaceY, solved.wheel.y, solved.radius);
      contactDepth[i] = depth;
      state.mudDepth[i] = depth;
    }

    // Include the slope and the cable reaction before adding tire forces.
    // A light vehicle can lose its footing when pulling a heavier one.
    const anchorLoad = winchForce?.brace ? Math.hypot(_force.x + winchForce.x, _force.z + winchForce.z) : 0;
    updateDiffShares();

    for (let i = 0; i < corners.length; i++) {
      if (!state.grounded[i]) continue;
      const c = corners[i];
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
      const mu = Math.max(.08, grip - slopeLoss);
      const load = Math.max(F, 250);
      const drag = surfaceDrag(surf);
      const drive = driveForce * state.diffShare[i];

      const deepMud = !surf.firmBed && (surf.grade === 'deep' || surf.id === 'mud' || surf.id === 'water');
      const mud = deepMud ? (surf.mud ?? surf.depth ?? .4) : 0;
      const sinkNow = state.sink[i];
      const water = surf.id === 'water';
      const depthK = inSubstance ? mudDepthCurve(depth, radius) : 1;
      let fMax = mu * load;
      if (inSubstance) {
        // Static grip exists at zero slip. Apply burial and wheelspin loss
        // once, to the friction limit, never to the engine torque as well.
        const shoe = mudWidthWeightBonus(tireWidth, MASS, nWheels);
        const contact = clamp(.73 + .21 * shoe + .11 * tireFriction, .79, 1.12);
        const rim = state.omega[i] * radius;
        const slip = Math.abs(rim - vLong);
        const spinLoss = slip > 1 && !brakesLocked ? .34 * (1 - mudSlipCurve(slip, rim)) : 0;
        const burial = clamp01(sinkNow / radius) * .27;
        fMax *= contact * (.76 + .24 * depthK) * (1 - spinLoss - burial);
        if (water) {
          const flooded = THREE.MathUtils.smoothstep(surf.depth, wadeDepth, wadeDepth + .80);
          immersion += flooded / nWheels;
          fMax *= .84 * (1 - .82 * flooded);
        } else if (deepMud) fMax *= 1 - .33 * pressure * mud;
      }
      if (water) deepest = Math.max(deepest, surf.depth);

      let fLong, fLat;
      if (brakesLocked) {
        // Lock every wheel or track. Sliding still uses the local grip limit.
        const stopGain = MASS / nWheels * 26;
        fLong = -vLong * stopGain;
        fLat = -vLat * stopGain;
        state.omega[i] = 0;
        state.slipVel[i] = -vLong;
        brakeCapacity += fMax;
      } else {
        const loose = inSubstance || surf.id === 'snow';
        const lat = loose ? (spec.looseLat ?? .83) : 1;
        fLat = -vLat * spec.latGrip * lat * (.8 + .2 * depthK);
        fLong = drive - clamp(vLong * spec.rollResist, -spec.rollResistCap, spec.rollResistCap);
        fLong -= vLong * drag * 118;
        if (inSubstance) {
          // Soil builds up ahead of buried tires. Only the deepest clay
          // resists breakaway, leaving a firm line and a low-range escape.
          if (deepMud && !water) {
            const clay = clamp01((mud - .62) / .34);
            const rut = clamp01(sinkNow / .12);
            const plow = load * clay * (.11 + .19*pressure + .19*rut) *
              (state.lowRange ? .37 : 1) * (spec.kind === 'abrams' ? .65 : 1);
            fLong -= clamp(fLong + vLong * MASS / nWheels * 12, -plow, plow);
          }
          const submerged = Math.min(2 * radius, depth);
          const dragGain = SUBSTANCE_DRAG_SCALE * (state.lowRange ? .58 : 1);
          const resistance = substance.linResistance * submerged * dragGain * (1 + pressure * mud);
          fLong -= Math.sign(vLong) * tireWidth * softenedSpeed(vLong) * resistance;
          fLat -= Math.sign(vLat) * radius * Math.PI * softenedSpeed(vLat) * resistance * .55;
          fLong -= load * vLong * Math.abs(vLong) * Math.min(.019, depth * .029);
          const support = Math.min(1, depth / substance.fullPushDepth);
          _force.y += support * load * .03;
          mudSupportDamp = Math.max(mudSupportDamp, support * (2.4 + 4.6 * (1.05 - softScale)));

          // Let tread move a little faster than the soil under load, with
          // appreciable wheelspin only when asking for more than it can grip.
          const demand = Math.abs(drive) / Math.max(1, fMax);
          const slip = Math.min(state.lowRange ? LOW_RANGE_SLIP_CAP : 5.2,
            .75 * Math.min(1, demand) + 3.4 * Math.max(0, demand - .85));
          const target = vLong + Math.sign(drive) * slip;
          state.omega[i] += (target / radius - state.omega[i]) * Math.min(1, dt * 14);
          state.slipVel[i] = state.omega[i] * radius - vLong;
        } else {
          if (surf.firmBed && water) {
            const fraction = clamp(depth / (2 * radius), 0, 1);
            fLong -= load * vLong * Math.abs(vLong) * (.005 + .023 * fraction);
          }
          if (surf.id === 'light-mud') fLong -= vLong * (28 + (surf.depth ?? .3) * 70);
          state.omega[i] = vLong / radius;
          state.slipVel[i] = 0;
        }
      }

      if (spec.differentialSteer && !brakesLocked) {
        const turnCap = fMax * (1 - .27 * Math.abs(engine));
        const turn = clamp(steerMoment / c.zw, -turnCap, turnCap);
        // Keep some friction available for turning under full throttle.
        const budget = Math.max(0, fMax - Math.abs(turn));
        fLong = clamp(fLong * (1 - .52 * Math.abs(state.steer)), -budget, budget) + turn;
      }

      {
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
        const spinning = Math.abs(state.slipVel[i]) > 1.20 && Math.abs(engine) > 0.32;
        const crawl = state.lowRange ? 0.42 : 1;
        const water = surf.id === 'water';
        const dig = (spec.spinDig ?? 1) * crawl * (water ? 0.38 : 1);
        const sinkCap = water
          ? Math.min(spec.sinkCap ?? 0.18, .09)
          : (spec.sinkCap ?? 0.18);
        const idleCap = water
          ? Math.min(spec.idleSinkCap ?? 0.12, 0.06)
          : (spec.idleSinkCap ?? 0.15);
        if (spinning) {
          state.sink[i] = Math.min(sinkCap, sinkNow + dt * (0.045 + mud * 0.08) * dig * (1 + pressure * mud));
        } else if (Math.abs(vLong) > 0.55 && state.slip[i] < 0.42) {
          state.sink[i] = Math.max(0, sinkNow - dt * 0.06);
        } else {
          state.sink[i] = Math.min(idleCap, sinkNow + dt * mud * (0.012 + pressure*.036) * (spec.mudSink ?? 1) * (water ? 0.45 : 1));
        }
      } else {
        state.sink[i] = Math.max(0, sinkNow - dt * 0.28);
      }

      _tire.copy(_wheelFwd).multiplyScalar(fLong).addScaledVector(_wheelRight, fLat);
      _force.add(_tire);
      _torque.add(_pointVel.crossVectors(_r, _tire));
      if (brakesLocked) {
        state.spinRate[i] = 0;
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
    const bodySurf = sampleSurface(state.pos.x, state.pos.z);
    state.waterDepth = bodySurf.id === 'water' ? Math.max(deepest, bodySurf.depth) : deepest;
    state.deepWater = state.waterDepth > wadeDepth;
    // A ridge of wet soil between the ruts yields under the skid plate.
    // Treating it as rock high-centred the low car with all four tires in air.
    const compressible = bodySurf.deform && !bodySurf.firmBed;
    const under = contactHeight(state.pos.x, state.pos.z, 0, bodySurf) - (compressible ? bodySurf.sink * 1.8 : 0);
    if (skidY < under + 0.05) {
      const pen = under + 0.05 - skidY;
      const skidK = spec.skidStiffness ?? 220000;
      const skidD = spec.skidDamp ?? 9000;
      const support = pen * skidK + Math.max(0, -state.vel.y) * skidD;
      _force.y += compressible ? Math.min(support, MASS * G * .38) : support;
      if (!winchForce && ((bodySurf.mud || 0) > 0.42 || bodySurf.id === 'mud' || bodySurf.id === 'water')) {
        const mudSlow = spec.bodyMudSlow ?? .72;
        state.vel.x *= Math.exp(-dt * mudSlow);
        state.vel.z *= Math.exp(-dt * mudSlow);
      }
    }

    if (state.waterDepth > 0) {
      // The bow starts pushing water before the wheels lose their grip.
      // Drag rises with speed, so probing the bank at a crawl stays easy.
      const bow = THREE.MathUtils.smoothstep(state.waterDepth, wadeDepth - .45, wadeDepth + .05);
      const speed = Math.hypot(state.vel.x,state.vel.z);
      const drag = MASS * Math.min(1.45, (.17 * bow + .22 * immersion) * speed);
      _force.x -= drag * state.vel.x;
      _force.z -= drag * state.vel.z;

      // Balance the remaining drive against the silt under the chassis.
      // Apply the cable separately so a recovery can still break it free.
      const buried = clamp01((immersion - .30) / .70);
      if (buried > 0) {
        const resistance = MASS * G * (.26 + .07 * pressure) * buried * buried;
        const x = _force.x + state.vel.x * MASS * 10;
        const z = _force.z + state.vel.z * MASS * 10;
        const fraction = Math.min(1, resistance / Math.max(1, Math.hypot(x,z)));
        _force.x -= fraction * x;
        _force.z -= fraction * z;
      }
    }

    if (winchForce) {
      _force.x += winchForce.x;
      _force.y += winchForce.y || 0;
      _force.z += winchForce.z;
      _torque.y += winchForce.yawTorque || 0;
    }

    state.vel.addScaledVector(_force, dt / MASS);
    state.vel.multiplyScalar(Math.exp(-dt * 0.12));
    // Retain suspension/side damping. Rolling resistance acts along the hull.
    const forward = state.vel.dot(_fwd);
    const rolling = forward * Math.exp(dt * (0.12 - spec.rollingDamping));
    // Selecting low range at speed should slow a vehicle progressively.
    const limit = Math.max(topSpeed, speedAbs - 3.5 * dt);
    state.vel.addScaledVector(_fwd, clamp(rolling, -limit, limit) - forward);
    // Hold a stopped machine on a grade only while grounded with enough
    // traction. Leave vertical suspension travel, sliding and winching free.
    const holding = brakesLocked && canHold && brakeCapacity > anchorLoad && Math.hypot(state.vel.x, state.vel.z) < .26
      && brakeCapacity > MASS * G * Math.max(.25, Math.hypot(_up.x, _up.z));
    if (holding) state.vel.x = state.vel.z = 0;
    state.pos.addScaledVector(state.vel, dt);

    const invQ = state.quat.clone().invert();
    const localTorque = _torque.clone().applyQuaternion(invQ);
    const localAng = state.ang.clone().applyQuaternion(invQ);
    localAng.x += (localTorque.x / I_ROLL) * dt;
    localAng.y += (localTorque.y / I_YAW) * dt;
    localAng.z += (localTorque.z / I_PITCH) * dt;
    const damping = Math.exp(-dt * spec.angDamp);
    localAng.x *= damping;
    localAng.z *= damping;
    localAng.y *= spec.articulated ? Math.exp(-dt * spec.yawDamp) : damping;
    // Uneven wheel loads can slowly turn even a stationary truck. Stop
    // that residual yaw without freezing suspension pitch or roll.
    if (holding && Math.abs(localAng.y) < .04) localAng.y = 0;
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

    // Include the rotation from this step when testing the body and barrel.
    if (collideAt) {
      const hit = collideAt(state.pos.x, state.pos.z, spec.bodyRadius ?? 1.3, state, spec);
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

    const minY = contactHeight(state.pos.x, state.pos.z) + spec.minClearance;
    if (state.pos.y < minY) {
      state.pos.y = minY;
      if (state.vel.y < 0) state.vel.y *= -0.08;
    }

    state.speed = state.vel.length();
    state.yaw = new THREE.Euler().setFromQuaternion(state.quat, 'YXZ').y;
    state.surface = bodySurf.id;
    let slipSum = 0;
    let sinkSum = 0;
    let spinning = 0;
    for (let i = 0; i < state.slip.length; i++) {
      slipSum += state.slip[i];
      sinkSum += state.sink[i];
      if (state.grounded[i] && Math.abs(state.slipVel[i]) > 1.2) spinning++;
    }
    state.slipAvg = slipSum / Math.max(1, state.slip.length);
    const avgSink = sinkSum / Math.max(1, state.sink.length);
    const trying = !brakesLocked && Math.abs(state.throttle) > 0.4;
    const muddy = bodySurf.grade === 'deep' || bodySurf.id === 'mud' || bodySurf.id === 'water';
    // Force utilization can be low even when the tires are spinning in a rut.
    // Bound the timer so a long struggle doesn't leave the warning latched.
    // Plowing can balance the engine even without visible wheelspin.
    const bogged = Math.hypot(state.vel.x,state.vel.z)<.35 &&
      (spinning*2>=nWheels || (bodySurf.id==='mud' && bodySurf.mud>.65 && avgSink>.035));
    // A truck changing direction in water can spin its wheels while it
    // backs uphill. Only call it stuck if it has nearly stopped moving.
    const stalled = bodySurf.id === 'water' ? Math.hypot(state.vel.x,state.vel.z) < .28 : state.speed < .85;
    if (trying && stalled && muddy && (bogged || state.slipAvg > 0.48 || avgSink > 0.12)) {
      stuckTime = Math.min(1.4, stuckTime + dt);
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
  return { state, step, reset, park, wheelWorld, basis, spec, corners, setWinch, setPayload, get mass() { return MASS; }, get payload() { return payload; } };
}
