import * as THREE from 'three';
import { createRover, createRacer } from './motorpool.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { createTerrain, heightAt, supportHeightAt, surfaceAt, setDeformSampler, collideRocks, getRockPlacements, ASPHALT_LOOP, ASPHALT_SPUR, ROADS, asphaltMask, distToRoads, asphaltQuery, asphaltQueryScan, groundHeightAt, groundHeightScan, terrainHeightAt, travelwayClearance } from './terrain.js';
import { loadBobRocks } from './rocks.js';
import { collectRig, applyCornerPose, makeBrakeLines, updateBrakeLine } from './rig.js';
import {
  createVehicle, ROVER_SPEC, RACER_SPEC, K700_SPEC, ABRAMS_SPEC, AMX_SPEC,
  mudSlipCurve, mudDepthCurve, mudWidthWeightBonus, substanceTractionScale,
  SUBSTANCE_MUD, SUBSTANCE_WATER,
} from './physics.js';
import { createArmor } from './armor.js';
import { createK700, k700WheelLabels } from './k700.js';
import { normalAt, TERRAIN_HALF } from './terrain.js';
import { valleyEdge } from './yard.js';
import { isTouchPlayDevice, setupTouchControls } from './touch.js';
import { createDeformSystem } from './deform.js';
import { createObstacles, createLandmarks, collideObstacles, getCollisionAudit } from './obstacles.js';
import { createWater } from './water.js';
import { createEngineAudio } from './audio.js';
import { createForest } from './forest.js';
import { createWinch, WINCH_RANGE } from './winch.js';
import { LANDMARKS } from './terrain.js';
import {
  highQuality, buildValleyEnvironment, createContactShadows,
  createTrunkAo, createHeadlightCones,
} from './graphics.js';

const canvas = document.getElementById('view');
const loaderEl = document.getElementById('loader');
const hudEl = document.getElementById('hud');
const speedEl = document.getElementById('speed');
const modeEl = document.getElementById('mode');
const camEl = document.getElementById('cam');
const surfaceEl = document.getElementById('surface');
const barsEl = document.getElementById('bars');
const titleEl = document.getElementById('title');
const switchEl = document.getElementById('vehicle-switch');
const muteEl = document.getElementById('btn-mute');
const winchMsgEl = document.getElementById('winch-msg');
const winchDeskEl = document.getElementById('btn-winch-desk');
const pullDeskEl = document.getElementById('btn-pull-desk');
const engineAudio = createEngineAudio();

const touchPlay = isTouchPlayDevice();
const quality = highQuality(touchPlay);
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: false,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(quality.pixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.92;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0xb3c1c6, 0.0046);

const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.08, 900);
camera.position.set(-8, 3.2, 7);

const hemi = new THREE.HemisphereLight(0xd8cbb4, 0x2f3428, 0.70);
scene.add(hemi);

const sun = new THREE.DirectionalLight(0xffc48a, 2.55);
sun.castShadow = true;
sun.shadow.mapSize.set(quality.shadowSize, quality.shadowSize);
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 90;
sun.shadow.camera.left = -22;
sun.shadow.camera.right = 22;
sun.shadow.camera.top = 22;
sun.shadow.camera.bottom = -22;
sun.shadow.bias = -0.00018;
sun.shadow.normalBias = 0.018;
sun.shadow.radius = 1.8;
scene.add(sun);
scene.add(sun.target);

const sky = new Sky();
sky.scale.setScalar(4500);
scene.add(sky);
const skyU = sky.material.uniforms;
skyU.turbidity.value = 6.6;
skyU.rayleigh.value = 1.62;
skyU.mieCoefficient.value = 0.0075;
skyU.mieDirectionalG.value = 0.88;
const sunDir = new THREE.Vector3();
const elevation = THREE.MathUtils.degToRad(11.5);
const azimuth = THREE.MathUtils.degToRad(132);
sunDir.setFromSphericalCoords(1, Math.PI / 2 - elevation, azimuth);
skyU.sunPosition.value.copy(sunDir);

scene.environment = buildValleyEnvironment(renderer, sunDir);

const terrain = createTerrain(scene, touchPlay ? { segments: 200, textureSize: 1024 } : { segments: 320, textureSize: 1536 });
const deform = createDeformSystem({ mobile: touchPlay });
setDeformSampler((x, z) => deform.sample(x, z));
deform.attach(scene, terrainHeightAt);
createObstacles(scene, supportHeightAt);
createLandmarks(scene, supportHeightAt);
const edge = TERRAIN_HALF - 2;
valleyEdge(scene, edge, groundHeightAt);
// Water follows the riverbed. Wheel support also includes the bridge and logs.
const water = createWater(scene, groundHeightAt);
const forest = createForest(scene, { mobile: touchPlay });
const winch = createWinch(scene);
water.setSunDir(sunDir);
const contact = createContactShadows(scene);
if (quality.trunkAo) createTrunkAo(scene, forest.trunks, touchPlay, supportHeightAt);
const headCones = createHeadlightCones(scene);
function collideWorld(x, z, radius = 1.3) {
  let nx = x;
  let nz = z;
  let hit = false;
  let nnx = 0;
  let nnz = 0;
  const apply = (next) => {
    if (next && next.hit) {
      const dx = next.x - nx;
      const dz = next.z - nz;
      nx = next.x;
      nz = next.z;
      hit = true;
      if (next.nx || next.nz) {
        nnx += next.nx;
        nnz += next.nz;
      } else {
        nnx += dx;
        nnz += dz;
      }
    }
  };
  for (let iter = 0; iter < 6; iter++) {
    const beforeX = nx;
    const beforeZ = nz;
    apply(forest.collide(nx, nz, radius));
    apply(collideRocks(nx, nz, radius));
    apply(collideObstacles(nx, nz, radius));
    if (Math.hypot(nx - beforeX, nz - beforeZ) < 1e-5) break;
  }
  // Beyond the fence the height function continues, but the terrain mesh ends.
  const limit = edge - radius;
  const ex = THREE.MathUtils.clamp(nx, -limit, limit);
  const ez = THREE.MathUtils.clamp(nz, -limit, limit);
  if (ex !== nx || ez !== nz) apply({ hit: true, x: ex, z: ez });
  const push = Math.hypot(nx - x, nz - z);
  if (push < 2e-4) {
    return { x, z, hit: false, nx: 0, nz: 0 };
  }
  const nlen = Math.hypot(nnx, nnz);
  return {
    x: nx,
    z: nz,
    hit: true,
    nx: nlen > 1e-8 ? nnx / nlen : (nx - x) / push,
    nz: nlen > 1e-8 ? nnz / nlen : (nz - z) / push,
  };
}

let vehicle = createVehicle(heightAt, normalAt, ROVER_SPEC, surfaceAt, collideWorld);

const vehicleRoot = new THREE.Group();
vehicleRoot.name = 'VehicleRoot';
scene.add(vehicleRoot);
const zUp = new THREE.Group();
zUp.rotation.x = -Math.PI / 2;
vehicleRoot.add(zUp);
const racerMount = new THREE.Group();
racerMount.name = 'RacerMount';
racerMount.position.y = -RACER_SPEC.rideHeight;
racerMount.visible = false;
vehicleRoot.add(racerMount);
const k700Mount = new THREE.Group();
k700Mount.name = 'K700Mount';
k700Mount.position.y = -K700_SPEC.rideHeight;
k700Mount.visible = false;
vehicleRoot.add(k700Mount);

const dustCount = 280;
const dustPos = new Float32Array(dustCount * 3);
const dustVel = [];
const dustLife = new Float32Array(dustCount);
for (let i = 0; i < dustCount; i++) {
  dustPos[i * 3 + 1] = -999;
  dustVel.push(new THREE.Vector3());
}
const dustGeo = new THREE.BufferGeometry();
dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
const dustMat = new THREE.PointsMaterial({
  color: 0xc2ae92,
  size: 0.28,
  transparent: true,
  opacity: 0.38,
  depthWrite: false,
});
const dust = new THREE.Points(dustGeo, dustMat);
scene.add(dust);
let dustCursor = 0;

const sprayCount = quality.spray;
const sprayPos = new Float32Array(sprayCount * 3);
const sprayVel = [];
const sprayLife = new Float32Array(sprayCount);
const sprayCol = new Float32Array(sprayCount * 3);
for (let i = 0; i < sprayCount; i++) {
  sprayPos[i * 3 + 1] = -999;
  sprayVel.push(new THREE.Vector3());
}
const sprayGeo = new THREE.BufferGeometry();
sprayGeo.setAttribute('position', new THREE.BufferAttribute(sprayPos, 3));
sprayGeo.setAttribute('color', new THREE.BufferAttribute(sprayCol, 3));
const sprayMat = new THREE.PointsMaterial({
  size: 0.58,
  transparent: true,
  opacity: 0.92,
  depthWrite: false,
  vertexColors: true,
  sizeAttenuation: true,
});
const spray = new THREE.Points(sprayGeo, sprayMat);
scene.add(spray);
let sprayCursor = 0;

const keys = new Set();
const input = { throttle: 0, steer: 0, brake: 0, handbrake: false, lowRange: false, winchPull: false };
let desktopPullHeld = false;
let winchMsgTimer = 0;
let camMode = 0;
const CAM_NAMES = ['Chase', 'Orbit', 'Suspension', 'Free'];
let hudOn = true;
let orbitYaw = 0.7;
let orbitPitch = 0.28;
let orbitDist = 9.5;
let camYaw = Math.PI / 2;
let camPitch = 0.18;
let lastCamInput = 0;
let dragging = false;
let lastX = 0;
let lastY = 0;
let aimedTree = null;
const canvasPointers = new Map();
let pinchStartDist = 0;
let pinchStartOrbit = 9.5;
let touchControls = { enabled: false, getInput: () => ({ steer: 0, gas: false, rev: false, handbrake: false, pull: false }), setLowActive() {}, setWinchUi() {} };
let freePos = new THREE.Vector3(-8, 3, 7);
let freeYaw = 0.6;
let freePitch = -0.12;
let ready = false;
let mats = {};
let rig = null;
let racerRig = null;
let racerSpec = RACER_SPEC;
let k700Rig = null;
const armorRigs = new Map();
const aimButton = document.getElementById('btn-aim');
let turretDrag = false;
aimButton.addEventListener('click', () => {
  turretDrag = !turretDrag;
  aimButton.setAttribute('aria-pressed', String(turretDrag));
});
let brakeMeshes = [];
let lowRangeLatch = false;
let activeVehicle = 'rover';
let switching = false;

const chasePos = new THREE.Vector3();
const chaseTarget = new THREE.Vector3();
const aimDir = new THREE.Vector3();
const aimRing = new THREE.Mesh(
  new THREE.RingGeometry(0.72, 1.08, 28),
  new THREE.MeshBasicMaterial({
    color: 0xffc56a,
    transparent: true,
    opacity: 0.88,
    side: THREE.DoubleSide,
    depthWrite: false,
  }),
);
aimRing.rotation.x = -Math.PI / 2;
aimRing.visible = false;
aimRing.name = 'WinchAimRing';
scene.add(aimRing);
const aimBeam = new THREE.Mesh(
  new THREE.CylinderGeometry(0.045, 0.045, 2.4, 8),
  new THREE.MeshBasicMaterial({ color: 0xffd089, transparent: true, opacity: 0.42, depthWrite: false }),
);
aimBeam.visible = false;
aimBeam.name = 'WinchAimBeam';
scene.add(aimBeam);

const VEHICLES = {
  abrams: {
    id: 'abrams', title: 'M1 ABRAMS', subtitle: 'Tracked heavy armor',
    spec: ABRAMS_SPEC, labels: ['1','2','3','4','5','6','7'],
    lookY: .84, chaseLookY: .96, chaseLift: 4.33, chaseLiftPortrait: 5.12,
    chaseBack: 12.4, chaseBackPortrait: 16.6,
    suspCam: new THREE.Vector3(3.44, .17, -4.5),
    suspLook: new THREE.Vector3(1.28, -.39, -1.37), dustDrop: .42,
  },
  amx: {
    id: 'amx', title: 'AMX-10 RC', subtitle: '6×6 reconnaissance',
    spec: AMX_SPEC, labels: AMX_SPEC.corners.map(c => c.tag),
    lookY: .87, chaseLookY: .95, chaseLift: 3.97, chaseLiftPortrait: 4.8,
    chaseBack: 10.84, chaseBackPortrait: 15.6,
    suspCam: new THREE.Vector3(3.35, .42, -3.86),
    suspLook: new THREE.Vector3(1.52, -.38, -1.14), dustDrop: .55,
  },
  rover: {
    id: 'rover',
    title: 'IRONSTRIDER',
    subtitle: 'M.E.C. 6x6 logging valley',
    loader: 'Loading Ironstrider',
    labels: ['FL', 'FR', 'ML', 'MR', 'RL', 'RR'],
    headlights: [
      new THREE.Vector3(2.35, 0.36, -0.70),
      new THREE.Vector3(2.35, 0.36, 0.70),
    ],
    lookY: 0.7,
    chaseLookY: 0.8,
    chaseLift: 3.1,
    chaseLiftPortrait: 3.7,
    chaseBack: 8.2,
    chaseBackPortrait: 11.6,
    suspCam: new THREE.Vector3(2.05, -0.35, -3.85),
    suspLook: new THREE.Vector3(1.25, -0.18, -0.72),
    dustDrop: 0.42,
  },
  racer: {
    id: 'racer',
    title: '#55 RACER',
    subtitle: 'Armored street / rally',
    loader: 'Loading #55 Racer',
    labels: RACER_SPEC.corners.map(c => c.tag),
    headlights: [
      new THREE.Vector3(2.18, 0.03, -0.48),
      new THREE.Vector3(2.18, 0.03, 0.48),
    ],
    lookY: 0.38,
    chaseLookY: 0.38,
    chaseLift: 2.55,
    chaseLiftPortrait: 3.15,
    chaseBack: 7.6,
    chaseBackPortrait: 10.8,
    suspCam: new THREE.Vector3(1.55, 0.18, -2.35),
    suspLook: new THREE.Vector3(1.42, -0.02, -0.90),
    dustDrop: 0.34,
  },
  k700: {
    id: 'k700',
    title: 'K-700',
    subtitle: 'Articulated 4x4 tractor',
    loader: 'Loading K-700 Tractor',
    labels: k700WheelLabels(),
    lookY: 1.15,
    chaseLookY: 1.05,
    chaseLift: 3.85,
    chaseLiftPortrait: 4.55,
    chaseBack: 11.4,
    chaseBackPortrait: 14.2,
    suspCam: new THREE.Vector3(2.35, 0.15, -3.15),
    suspLook: new THREE.Vector3(1.55, 0.35, -1.05),
    dustDrop: 0.72,
  },
};

function vehicleInfo() {
  return VEHICLES[activeVehicle];
}

function setLoader(text) {
  loaderEl.querySelector('span').textContent = text;
}

function loadRover() {
  setLoader('Building Ironstrider');
  const model = createRover();
  zUp.add(model.root);
  mats = model.mats;
  rig = collectRig(model.root);
  brakeMeshes = makeBrakeLines(rig.rover);
}

function loadRacer() {
  if (racerRig) return racerRig;
  setLoader('Building #55 Racer');
  racerRig = createRacer();
  racerMount.add(racerRig.root);
  racerSpec = {
    ...RACER_SPEC,
    corners: racerRig.corners.map((c, index) => ({
      tag: c.tag,
      xw: c.xw,
      zw: c.zw,
      restY: c.restY,
      radius: c.radius,
      sd: c.sd,
      s: c.s,
      index,
    })),
  };
  return racerRig;
}

function loadK700() {
  if (k700Rig) return k700Rig;
  setLoader('Loading K-700 Tractor');
  k700Rig = createK700();
  k700Mount.add(k700Rig.root);
  return k700Rig;
}

function specFor(id) {
  if (VEHICLES[id]?.spec) return VEHICLES[id].spec;
  if (id === 'racer') return racerSpec;
  if (id === 'k700') return K700_SPEC;
  return ROVER_SPEC;
}

function applyVehicleChrome() {
  const info = vehicleInfo();
  titleEl.querySelector('strong').textContent = info.title;
  titleEl.querySelector('span').textContent = info.subtitle;
  const armor = armorRigs.has(activeVehicle);
  turretDrag = false;
  aimButton.hidden = !armor;
  aimButton.setAttribute('aria-pressed', 'false');
  document.getElementById('turret-keys').hidden = !armor;
  document.title = armor ? info.title + ' — Ironstrider' : activeVehicle === 'racer'
    ? '#55 Armored Racer — logging valley'
    : activeVehicle === 'k700'
      ? 'K-700 — Articulated 4x4 tractor'
      : 'Ironstrider — M.E.C. Rover';
  for (const btn of switchEl.querySelectorAll('button')) {
    const on = btn.dataset.vehicle === activeVehicle;
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-selected', on ? 'true' : 'false');
  }
  buildBars(info.labels);
}

function settleVehicle() {
  const neutral = { throttle: 0, steer: 0, brake: 0, handbrake: false, lowRange: lowRangeLatch, winchPull: false };
  for (let i = 0; i < 90; i++) vehicle.step(FIXED, neutral);
  syncVisual();
}

async function switchVehicle(id) {
  if (!ready || switching || id === activeVehicle) return;
  if (!Object.hasOwn(VEHICLES, id)) return;
  switching = true;
  for (const btn of switchEl.querySelectorAll('button')) btn.disabled = true;
  const prev = {
    x: vehicle.state.pos.x,
    z: vehicle.state.pos.z,
    yaw: vehicle.state.yaw,
    quat: vehicle.state.quat.clone(),
  };
  try {
    if (id === 'racer' && !racerRig) {
      loaderEl.classList.remove('done');
      setLoader('Loading #55 Racer');
    }
    if (id === 'k700' && !k700Rig) {
      loaderEl.classList.remove('done');
      setLoader('Loading K-700 Tractor');
    }
    if (id === 'racer') loadRacer();
    if (id === 'k700') loadK700();
    const spec = specFor(id);
    if (spec.differentialSteer && !armorRigs.has(id)) {
      const model = createArmor(spec);
      vehicleRoot.add(model.root);
      armorRigs.set(id, model);
    }
    const next = createVehicle(heightAt, normalAt, spec, surfaceAt, collideWorld);
    armorRigs.forEach((model, key) => { model.root.visible = id === key; });
    activeVehicle = id;
    zUp.visible = id === 'rover';
    racerMount.visible = id === 'racer';
    k700Mount.visible = id === 'k700';
    vehicle = next;
    vehicle.reset(prev.x, prev.z, prev.yaw);
    vehicle.state.quat.copy(prev.quat);
    vehicle.state.yaw = prev.yaw;
    vehicle.state.pos.y += 0.34;
    winch.detach();
    applyVehicleChrome();
    settleVehicle();
    // Keep the new suspension pose instead of reapplying the previous vehicle’s tilt.
    engineAudio.setVehicle(id);
    updateCamera(0.016, true);
    updateHud();
  } catch (err) {
    console.error(err);
    setLoader('Failed to switch vehicle');
    loaderEl.classList.remove('done');
    showWinchMessage('Vehicle unavailable. Select it again to retry.');
    window.__roverError = String(err && err.stack || err);
  } finally {
    switching = false;
    for (const btn of switchEl.querySelectorAll('button')) btn.disabled = false;
    if (ready) loaderEl.classList.add('done');
  }
}

function cycleCamera() {
  camMode = (camMode + 1) % CAM_NAMES.length;
  camEl.textContent = CAM_NAMES[camMode];
}

function toggleHud() {
  hudOn = !hudOn;
  hudEl.classList.toggle('hidden', !hudOn);
}

function syncMuteButton() {
  if (!muteEl) return;
  const muted = engineAudio.isMuted();
  muteEl.textContent = muted ? 'Unmute' : 'Mute';
  muteEl.classList.toggle('muted', muted);
  muteEl.setAttribute('aria-pressed', muted ? 'true' : 'false');
  muteEl.setAttribute('aria-label', muted ? 'Unmute engine audio' : 'Mute engine audio');
}

function unlockEngineAudio() {
  engineAudio.unlock().then(() => syncMuteButton()).catch(() => {});
}

function toggleMute() {
  unlockEngineAudio();
  engineAudio.toggleMute();
  syncMuteButton();
}

function bindAudioUnlock() {
  const unlock = () => unlockEngineAudio();
  window.addEventListener('keydown', unlock, { passive: true });
  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('touchstart', unlock, { passive: true });
  if (muteEl) {
    muteEl.addEventListener('pointerdown', (e) => { e.stopPropagation(); });
    muteEl.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      toggleMute();
    });
  }
  syncMuteButton();
}

function audioDriveState() {
  const s = vehicle.state;
  const spec = vehicle.spec;
  let wheelSpeed = 0, left = 0, right = 0;
  const n = Math.max(1, s.spin.length);
  for (let i = 0; i < s.spin.length; i++) {
    const radius = vehicle.corners[i].radius != null ? vehicle.corners[i].radius : spec.restRadius;
    const rate = s.spinRate ? s.spinRate[i] : 0;
    const rim = Math.abs(rate) * radius;
    wheelSpeed += rim;
    if (vehicle.corners[i].zw < 0) left += rim;
    else right += rim;
  }
  wheelSpeed /= n;
  const forward = new THREE.Vector3(1, 0, 0).applyQuaternion(s.quat);
  const grade = forward.y * (s.throttle < 0 ? -1 : 1);
  return {
    speed: Math.hypot(s.vel.x, s.vel.z),
    wheelSpeed,
    leftTrack: left * 2 / n,
    rightTrack: right * 2 / n,
    braking: s.handbrake || s.brake,
    reverse: s.vel.dot(forward) < -0.1,
    throttle: s.power,
    surface: s.surface,
    slip: s.slipAvg || 0,
    lowRange: s.lowRange,
    grade,
    airborne: Array.isArray(s.grounded) ? s.grounded.every((g) => !g) : false,
  };
}

function resetRover() {
  armorRigs.get(activeVehicle)?.center();
  winch.detach();
  vehicle.setWinch(null);
  const yaw = vehicle.state.yaw;
  vehicle.reset(vehicle.state.pos.x, vehicle.state.pos.z, yaw);
  settleVehicle();
  updateCamera(0.016, true);
  updateHud();
}

function showWinchMessage(text, sticky = false) {
  if (!winchMsgEl) return;
  winchMsgEl.textContent = text;
  winchMsgEl.hidden = false;
  winchMsgTimer = sticky ? 0 : 2.2;
}

function vehicleHeadingYaw() {
  const fwd = new THREE.Vector3(1, 0, 0).applyQuaternion(vehicle.state.quat);
  return Math.atan2(fwd.x, fwd.z);
}

function cameraLookDir() {
  camera.getWorldDirection(aimDir);
  aimDir.y = 0;
  if (aimDir.lengthSq() < 1e-6) {
    aimDir.set(Math.sin(camYaw), 0, Math.cos(camYaw));
  }
  return aimDir.normalize();
}

function currentWinchAim() {
  const dir = cameraLookDir();
  return {
    x: dir.x,
    z: dir.z,
    camX: camera.position.x,
    camZ: camera.position.z,
    cone: 0.32,
  };
}

function refreshAimedTree() {
  if (winch.state.attached && winch.state.tree) {
    aimedTree = winch.state.tree;
    return aimedTree;
  }
  const s = vehicle.state;
  aimedTree = forest.findWinchTree(s.pos.x, s.pos.z, WINCH_RANGE, currentWinchAim());
  return aimedTree;
}

function updateAimMarker() {
  const tree = refreshAimedTree();
  if (!tree) {
    aimRing.visible = false;
    aimBeam.visible = false;
    return;
  }
  const y = supportHeightAt(tree.x, tree.z);
  aimRing.position.set(tree.x, y + 0.08, tree.z);
  aimRing.visible = true;
  aimBeam.position.set(tree.x, y + 1.35, tree.z);
  aimBeam.visible = true;
}

function updateWinchHint() {
  if (!winchMsgEl) return;
  if (winch.state.attached) {
    if (winchMsgTimer <= 0) winchMsgEl.hidden = true;
    return;
  }
  if (winchMsgTimer > 0) return;
  const tree = aimedTree;
  if (tree) {
    const dist = Math.hypot(tree.x - vehicle.state.pos.x, tree.z - vehicle.state.pos.z);
    showWinchMessage(`Winch ${dist.toFixed(0)} m`, true);
  } else {
    showWinchMessage(`Aim camera at a tree (${WINCH_RANGE} m)`, true);
  }
}

function toggleWinch() {
  const result = winch.toggle(vehicle, forest, currentWinchAim());
  if (!result.attached && result.reason === 'no-tree') {
    showWinchMessage(`Aim camera at a tree (${WINCH_RANGE} m)`);
  } else if (winchMsgEl) {
    winchMsgEl.hidden = true;
    winchMsgTimer = 0;
  }
  syncWinchUi();
}

function syncWinchUi() {
  const attached = !!winch.state.attached;
  const pulling = !!winch.state.pulling;
  if (winchDeskEl) {
    winchDeskEl.classList.toggle('active', attached);
    winchDeskEl.setAttribute('aria-pressed', attached ? 'true' : 'false');
    winchDeskEl.textContent = attached ? 'Retract' : 'Winch';
  }
  if (pullDeskEl) {
    pullDeskEl.disabled = !attached;
    pullDeskEl.classList.toggle('active', pulling);
    pullDeskEl.setAttribute('aria-pressed', pulling ? 'true' : 'false');
    if (!attached) desktopPullHeld = false;
  }
  touchControls.setWinchUi(attached, pulling);
}

function toggleLowRange() {
  lowRangeLatch = !lowRangeLatch;
  input.lowRange = lowRangeLatch;
  touchControls.setLowActive(lowRangeLatch);
}

function applyViewSize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const aspect = w / Math.max(1, h);
  camera.aspect = aspect;
  if (aspect < 0.72) camera.fov = 70;
  else if (aspect < 1.05) camera.fov = 58;
  else camera.fov = 50;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(quality.pixelRatio);
  renderer.setSize(w, h);
}

function pointerDistance() {
  const pts = [...canvasPointers.values()];
  if (pts.length < 2) return 0;
  return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
}

function applyOrbitDelta(dx, dy) {
  lastCamInput = performance.now();
  if (turretDrag && armorRigs.has(activeVehicle)) {
    armorRigs.get(activeVehicle).drag(dx, dy);
    return;
  }
  if (camMode === 3) {
    freeYaw -= dx * 0.005;
    freePitch = THREE.MathUtils.clamp(freePitch - dy * 0.004, -1.2, 1.2);
    camYaw = freeYaw;
    camPitch = freePitch;
  } else {
    orbitYaw -= dx * 0.005;
    camYaw -= dx * 0.005;
    orbitPitch = THREE.MathUtils.clamp(orbitPitch + dy * 0.004, -0.15, 1.15);
    camPitch = THREE.MathUtils.clamp(camPitch - dy * 0.0035, -0.35, 0.72);
  }
}

function lerpAngle(a, b, t) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

function bindVehicleSwitch() {
  switchEl.addEventListener('pointerdown', (e) => { e.stopPropagation(); });
  switchEl.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-vehicle]');
    if (!btn) return;
    if (e.detail > 0) btn.blur();
    switchVehicle(btn.dataset.vehicle);
  });
}

function releaseControls() {
  keys.clear();
  canvasPointers.clear();
  dragging = false;
  pinchStartDist = 0;
  desktopPullHeld = false;
  pullDeskEl?.classList.remove('active');
  canvas.classList.remove('dragging');
  touchControls.release?.();
  readInput();
  acc = 0;
  last = performance.now();
}

function bindInput() {
  window.addEventListener('blur', releaseControls);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) releaseControls();
    last = performance.now();
  });
  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.altKey || e.ctrlKey) return;
    if (e.code === 'Space' && e.target.matches?.('button:focus-visible')) return;
    // After keyboard selection, driving returns Space to the handbrake.
    if (e.target.matches?.('button') && /^(Key[WASD]|Arrow)/.test(e.code)) e.target.blur();
    keys.add(e.code);
    if (e.code === 'KeyU' && !e.repeat) armorRigs.get(activeVehicle)?.center();
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyE', 'KeyF'].includes(e.code)) e.preventDefault();
    if (e.code === 'KeyC' && !e.repeat) cycleCamera();
    if (e.code === 'KeyH' && !e.repeat) toggleHud();
    if (e.code === 'KeyR' && !e.repeat) resetRover();
    if (e.code === 'KeyM' && !e.repeat) toggleMute();
    if (e.code === 'KeyF' && !e.repeat) toggleWinch();
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      if (!e.repeat) toggleLowRange();
    }
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));

  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    canvasPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
    if (canvasPointers.size === 1) {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      canvas.classList.add('dragging');
      lastCamInput = performance.now();
    } else if (canvasPointers.size === 2) {
      dragging = false;
      pinchStartDist = pointerDistance();
      pinchStartOrbit = orbitDist;
    }
  });
  const endCanvasPointer = (e) => {
    canvasPointers.delete(e.pointerId);
    if (canvasPointers.size === 0) {
      dragging = false;
      pinchStartDist = 0;
      canvas.classList.remove('dragging');
    } else if (canvasPointers.size === 1) {
      const remaining = [...canvasPointers.values()][0];
      dragging = true;
      lastX = remaining.x;
      lastY = remaining.y;
      pinchStartDist = 0;
    }
  };
  canvas.addEventListener('pointerup', endCanvasPointer);
  canvas.addEventListener('pointercancel', endCanvasPointer);
  canvas.addEventListener('lostpointercapture', endCanvasPointer);
  canvas.addEventListener('pointermove', (e) => {
    if (!canvasPointers.has(e.pointerId)) return;
    canvasPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (canvasPointers.size >= 2) {
      const dist = pointerDistance();
      if (pinchStartDist > 8 && dist > 8) {
        orbitDist = THREE.MathUtils.clamp(pinchStartOrbit * (pinchStartDist / dist), 3.2, 28);
      }
      return;
    }
    if (!dragging) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    applyOrbitDelta(dx, dy);
  });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    orbitDist = THREE.MathUtils.clamp(orbitDist + e.deltaY * 0.01, 3.2, 28);
  }, { passive: false });

  window.addEventListener('resize', applyViewSize);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', applyViewSize);
  applyViewSize();
}

function readInput() {
  const up = keys.has('KeyW') || keys.has('ArrowUp');
  const down = keys.has('KeyS') || keys.has('ArrowDown');
  const left = keys.has('KeyA') || keys.has('ArrowLeft');
  const right = keys.has('KeyD') || keys.has('ArrowRight');
  const touch = touchControls.getInput();
  input.throttle = (up ? 1 : 0) + (down ? -1 : 0);
  input.steer = (left ? 1 : 0) + (right ? -1 : 0);
  if (!up && !down) {
    if (touch.rev) input.throttle = -1;
    else if (touch.gas) input.throttle = 1;
  }
  if (!left && !right && touch.steerActive) input.steer = touch.steer;
  input.brake = 0;
  input.handbrake = keys.has('Space') || !!touch.handbrake;
  input.lowRange = lowRangeLatch;
  input.winchPull = !!(winch.state.attached && (keys.has('KeyE') || touch.pull || desktopPullHeld));
}

function syncVisual() {
  const s = vehicle.state;
  vehicleRoot.position.copy(s.pos);
  vehicleRoot.quaternion.copy(s.quat);
  if (activeVehicle === 'rover') {
    for (let i = 0; i < rig.corners.length; i++) {
      const c = rig.corners[i];
      const steer = s.steer * c.sd;
      const pose = applyCornerPose(c, s.dz[i], steer, s.spin[i]);
      updateBrakeLine(brakeMeshes[i], pose.brake);
    }
    const brakingNow = !!(s.brake || s.handbrake || s.throttle < -0.05);
    if (mats.Emit_Red) {
      mats.Emit_Red.emissiveIntensity = brakingNow ? 8.2 : 1.5;
    }
    if (mats.Emit_White) {
      mats.Emit_White.emissiveIntensity = 0;
      mats.Emit_White.emissive.setHex(0x000000);
    }
  } else if (activeVehicle === 'racer' && racerRig) {
    racerRig.applyPose(s.dz, s.steer, s.spin);
    const brakingNow = !!(s.brake || s.handbrake || s.throttle < -0.05);
    racerRig.brakeMaterial.emissiveIntensity = brakingNow ? 7.4 : 0.55;
  } else if (activeVehicle === 'k700' && k700Rig) {
    k700Rig.applyPose(s.dz, s.steer, s.spin);
  } else {
    armorRigs.get(activeVehicle)?.applyPose(s);
  }
}

function updateCamera(dt, snap = false) {
  const info = vehicleInfo();
  const p = vehicle.state.pos;
  const q = vehicle.state.quat;
  if (!dragging && camMode !== 3) {
    const idle = (performance.now() - lastCamInput) / 1000;
    if (idle > 2.6 && vehicle.state.speed > 2.0) {
      camYaw = lerpAngle(camYaw, vehicleHeadingYaw(), 1 - Math.exp(-dt * 0.55));
    }
  }

  const lookFlat = new THREE.Vector3(Math.sin(camYaw), 0, Math.cos(camYaw));

  if (camMode === 0) {
    const portrait = camera.aspect < 0.85;
    const chaseBack = (portrait ? info.chaseBackPortrait : info.chaseBack) + vehicle.state.speed * 0.12;
    const chaseLift = portrait ? info.chaseLiftPortrait : info.chaseLift;
    const desired = p.clone()
      .addScaledVector(lookFlat, -chaseBack * (orbitDist / 9.5))
      .add(new THREE.Vector3(0, chaseLift + camPitch * 4.4, 0));
    const chaseAlpha = snap || dragging ? 1 : 1 - Math.exp(-dt * 5.4);
    chasePos.lerp(desired, chaseAlpha);
    const lookAt = p.clone()
      .addScaledVector(lookFlat, Math.min(5.3, chaseBack * .45 + vehicle.state.speed * .04))
      .add(new THREE.Vector3(0, info.chaseLookY - .23 + camPitch * 2.0, 0));
    chaseTarget.lerp(lookAt, snap || dragging ? 1 : 1 - Math.exp(-dt * 7.2));
    const chaseGround = supportHeightAt(chasePos.x, chasePos.z);
    if (chasePos.y < chaseGround + 1.8) chasePos.y = chaseGround + 1.8;
    const camHit = forest.collide(chasePos.x, chasePos.z, 2.2);
    if (camHit.hit) {
      chasePos.x = camHit.x;
      chasePos.z = camHit.z;
      chasePos.y = Math.max(chasePos.y, supportHeightAt(chasePos.x, chasePos.z) + 2.6);
    }
    camera.position.copy(chasePos);
    camera.lookAt(chaseTarget);
  } else if (camMode === 1) {
    const cp = lookFlat.clone().multiplyScalar(-orbitDist);
    cp.y = 0.85 + orbitPitch * 4.2;
    camera.position.copy(p).add(cp);
    const orbitGround = supportHeightAt(camera.position.x, camera.position.z);
    if (camera.position.y < orbitGround + 0.85) camera.position.y = orbitGround + 0.85;
    camera.lookAt(
      p.x + lookFlat.x * 6.4,
      p.y + info.lookY + camPitch * 1.6,
      p.z + lookFlat.z * 6.4,
    );
  } else if (camMode === 2) {
    const local = info.suspCam.clone();
    local.applyAxisAngle(new THREE.Vector3(0, 1, 0), camYaw - vehicleHeadingYaw());
    local.y += camPitch * 2.2;
    local.multiplyScalar(orbitDist / 9.5);
    local.applyQuaternion(q);
    const desired = p.clone().add(local);
    camera.position.lerp(desired, snap || dragging ? 1 : 1 - Math.exp(-dt * 5));
    camera.lookAt(
      p.x + lookFlat.x * 5.5,
      p.y + info.lookY,
      p.z + lookFlat.z * 5.5,
    );
  } else {
    const look = new THREE.Vector3(
      Math.sin(freeYaw) * Math.cos(freePitch),
      Math.sin(freePitch),
      Math.cos(freeYaw) * Math.cos(freePitch),
    );
    if (freePos.distanceTo(p) > 40) freePos.copy(p).add(new THREE.Vector3(-8, 3, 6));
    camera.position.copy(freePos);
    camera.lookAt(freePos.clone().add(look));
    camYaw = freeYaw;
  }

  sun.position.copy(p).addScaledVector(sunDir, 40);
  sun.target.position.copy(p);
  sun.target.updateMatrixWorld();

  headCones.left.visible = false;
  headCones.right.visible = false;
  contact.update(p, vehicle.state.yaw, vehicle.spec.kind, supportHeightAt(p.x, p.z), q);
}

function stampTracks(dt = 1 / 60) {
  const s = vehicle.state;
  const kind = vehicle.spec.kind;
  for (let i = 0; i < vehicle.corners.length; i++) {
    const c = vehicle.corners[i];
    const w = new THREE.Vector3();
    vehicle.wheelWorld(c, s.dz[i], s.steer * c.sd, w);
    const ground = heightAt(w.x, w.z);
    if (!s.grounded[i] && w.y - ground > 0.55) continue;
    const surf = surfaceAt(w.x, w.z);
    if (!surf.deform) continue;
    const radius = c.radius != null ? c.radius : vehicle.spec.restRadius;
    deform.stamp(w.x, w.z, Math.max(0.62, radius * 1.25), surf.id, kind, Math.max(s.speed, 0.8), dt, {
      slip: s.slip[i] || 0,
      spin: s.spinRate ? s.spinRate[i] || 0 : s.spin[i] || 0,
      throttle: s.throttle,
      lowRange: s.lowRange,
    });
  }
}

function emitSpray(x, y, z, kind, speed) {
  const idx = sprayCursor++ % sprayCount;
  sprayPos[idx * 3] = x + (Math.random() - 0.5) * 0.25;
  sprayPos[idx * 3 + 1] = y;
  sprayPos[idx * 3 + 2] = z + (Math.random() - 0.5) * 0.25;
  const lift = kind === 'water' ? 1.8 : kind === 'mud' ? 1.35 : 1.05;
  sprayVel[idx].set((Math.random() - 0.5) * 1.8, lift + Math.random() * speed * 0.10, (Math.random() - 0.5) * 1.8);
  sprayLife[idx] = 0.55 + Math.random() * 0.45;
  if (kind === 'mud') {
    sprayCol[idx * 3] = 0.28; sprayCol[idx * 3 + 1] = 0.16; sprayCol[idx * 3 + 2] = 0.08;
  } else if (kind === 'snow') {
    sprayCol[idx * 3] = 0.92; sprayCol[idx * 3 + 1] = 0.95; sprayCol[idx * 3 + 2] = 0.98;
  } else {
    sprayCol[idx * 3] = 0.55; sprayCol[idx * 3 + 1] = 0.72; sprayCol[idx * 3 + 2] = 0.76;
  }
}

function emitDust(dt) {
  const s = vehicle.state;
  const corners = vehicle.corners;
  const drop = vehicleInfo().dustDrop;
  if (s.speed >= 0.6) {
    for (let i = 0; i < corners.length; i++) {
      if (!s.grounded[i]) continue;
      const c = corners[i];
      const w = new THREE.Vector3();
      vehicle.wheelWorld(c, s.dz[i], s.steer * c.sd, w);
      const surf = surfaceAt(w.x, w.z);
      if (surf.spray === 'dust' && (s.slip[i] || 0) < 0.55) {
        if (Math.random() > 0.45) continue;
        const idx = dustCursor++ % dustCount;
        dustPos[idx * 3] = w.x + (Math.random() - 0.5) * 0.3;
        dustPos[idx * 3 + 1] = w.y - drop;
        dustPos[idx * 3 + 2] = w.z + (Math.random() - 0.5) * 0.3;
        dustVel[idx].set((Math.random() - 0.5) * 0.8, 0.4 + Math.random() * 0.8, (Math.random() - 0.5) * 0.8);
        dustLife[idx] = 0.7 + Math.random() * 0.5;
      } else if (Math.random() < 0.86 + Math.min(0.12, s.speed * 0.03) || (s.slip[i] || 0) > 0.6) {
        const sprayKind = (surf.id === 'water' || (deform.rutDepth(w.x, w.z) < -0.08 && deform.wetness(w.x, w.z) > 0.3))
          ? (Math.random() < 0.45 ? 'water' : 'mud')
          : (surf.spray === 'dust' ? 'mud' : surf.spray);
        emitSpray(w.x, w.y - drop * 0.35, w.z, sprayKind, s.speed + (s.slip[i] || 0) * 4);
        if ((s.speed > 2.2 || (s.slip[i] || 0) > 0.55) && Math.random() < 0.62) {
          emitSpray(w.x, w.y - drop * 0.2, w.z, sprayKind, s.speed);
        }
      }
    }
  }
  for (let i = 0; i < dustCount; i++) {
    if (dustLife[i] <= 0) continue;
    dustLife[i] -= dt;
    dustPos[i * 3] += dustVel[i].x * dt;
    dustPos[i * 3 + 1] += dustVel[i].y * dt;
    dustPos[i * 3 + 2] += dustVel[i].z * dt;
    dustVel[i].y -= 0.4 * dt;
    if (dustLife[i] <= 0) dustPos[i * 3 + 1] = -999;
  }
  dustGeo.attributes.position.needsUpdate = true;

  for (let i = 0; i < sprayCount; i++) {
    if (sprayLife[i] <= 0) continue;
    sprayLife[i] -= dt;
    sprayPos[i * 3] += sprayVel[i].x * dt;
    sprayPos[i * 3 + 1] += sprayVel[i].y * dt;
    sprayPos[i * 3 + 2] += sprayVel[i].z * dt;
    sprayVel[i].y -= (sprayCol[i * 3] > 0.8 ? 1.6 : 3.4) * dt;
    if (sprayLife[i] <= 0) sprayPos[i * 3 + 1] = -999;
  }
  sprayGeo.attributes.position.needsUpdate = true;
  sprayGeo.attributes.color.needsUpdate = true;
}

function updateHud() {
  const s = vehicle.state;
  const spec = vehicle.spec;
  speedEl.innerHTML = `${(s.speed * 3.6).toFixed(0)}<small>km/h</small>`;
  modeEl.textContent = winch.state.pulling ? 'PULL' : (winch.state.attached ? 'WINCH' : (s.stuck ? 'STUCK' : (s.lowRange ? 'LOW RANGE' : 'DRIVE')));
  if (surfaceEl) surfaceEl.textContent = (s.surface || 'dirt').toUpperCase();
  touchControls.setLowActive(!!s.lowRange);
  syncWinchUi();
  const bars = barsEl.children;
  const span = Math.max(0.001, spec.dzMax - spec.dzMin);
  for (let i = 0; i < bars.length; i++) {
    // A tracked vehicle gets one suspension indicator per left/right pair.
    const pair = spec.id === 'abrams';
    const dz = pair ? (s.dz[i * 2] + s.dz[i * 2 + 1]) / 2 : s.dz[i];
    const grounded = pair ? s.grounded[i * 2] && s.grounded[i * 2 + 1] : s.grounded[i];
    const t = (dz - spec.dzMin) / span;
    const fill = bars[i].querySelector('i');
    fill.style.height = `${THREE.MathUtils.clamp(t, 0, 1) * 100}%`;
    fill.style.background = grounded ? '#e07a2f' : '#7aa0b8';
  }
}

const FIXED = 1 / 120;
function stepDrive() {
  vehicle.step(FIXED, input);
  armorRigs.get(activeVehicle)?.aim(FIXED, keys);
}
let acc = 0;
let last = performance.now();
let frames = 0;
let fpsT = 0;
let fps = 0;

function frame(now) {
  const elapsed = Math.max(0, (now - last) / 1000);
  const dt = Math.min(0.05, elapsed);
  last = now;
  if (ready) engineAudio.update(dt, audioDriveState());
  if (ready && !switching) {
    readInput();
    acc += dt;
    let steps = 0;
    while (acc >= FIXED && steps < 6) {
      winch.update(vehicle, supportHeightAt, input.winchPull, FIXED);
      stepDrive();
      acc -= FIXED;
      steps++;
    }
    stampTracks(dt);
    deform.updateMeshes();
    const surfNow = surfaceAt(vehicle.state.pos.x, vehicle.state.pos.z);
    water.update(now * 0.001, {
      x: vehicle.state.pos.x,
      z: vehicle.state.pos.z,
      strength: (surfNow.id === 'water' || deform.wetness(vehicle.state.pos.x, vehicle.state.pos.z) > 0.25)
        ? Math.min(1.4, 0.25 + vehicle.state.speed * 0.12)
        : 0,
    }, {
      deform,
      heightFn: (x, z) => supportHeightAt(x, z),
    });
    syncVisual();
    updateCamera(dt);
    updateAimMarker();
    emitDust(dt);
    if (winchMsgTimer > 0) {
      winchMsgTimer -= dt;
      if (winchMsgTimer <= 0 && winchMsgEl) winchMsgEl.hidden = true;
    }
    updateWinchHint();
    updateHud();
    frames++;
    fpsT += elapsed;
    if (fpsT > 0.5) {
      fps = frames / fpsT;
      frames = 0;
      fpsT = 0;
    }
  }
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

function buildBars(labels = VEHICLES.rover.labels) {
  barsEl.innerHTML = labels.map((n) => `<div class="bar"><b>${n}</b><span><i></i></span></div>`).join('');
}

async function boot() {
  buildBars();
  touchControls = setupTouchControls({
    onCam: cycleCamera,
    onLow: toggleLowRange,
    onReset: resetRover,
    onHud: toggleHud,
    onWinch: toggleWinch,
  });
  if (winchDeskEl) {
    winchDeskEl.addEventListener('pointerdown', (e) => { e.stopPropagation(); });
    winchDeskEl.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      toggleWinch();
    });
  }
  if (pullDeskEl) {
    const setPull = (held) => {
      desktopPullHeld = held && !pullDeskEl.disabled;
      pullDeskEl.classList.toggle('active', desktopPullHeld);
    };
    pullDeskEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      try { pullDeskEl.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
      setPull(true);
    });
    pullDeskEl.addEventListener('pointerup', () => setPull(false));
    pullDeskEl.addEventListener('pointercancel', () => setPull(false));
    pullDeskEl.addEventListener('lostpointercapture', () => setPull(false));
  }
  bindInput();
  bindVehicleSwitch();
  bindAudioUnlock();
  engineAudio.load().catch(() => {});
  try {
    loadRover();
    setLoader('Planting the logging forest');
    await loadBobRocks(scene, terrain.rocks, { mobile: touchPlay });
    settleVehicle();
    camYaw = vehicleHeadingYaw();
    chasePos.copy(camera.position);
    updateCamera(0.016, true);
    ready = true;
    loaderEl.classList.add('done');
    window.__rover = {
      ready: true,
      // Headless checks measure the meshes used by this run, including the water.
      ...(manualFrames ? { testScene: scene } : {}),
      drawFrame() {
        updateHud();
        syncVisual();
        renderer.render(scene, camera);
      },
      getState() {
        const s = vehicle.state;
        return {
          x: s.pos.x, y: s.pos.y, z: s.pos.z,
          speed: s.speed,
          dz: s.dz.slice(),
          grounded: s.grounded.slice(),
          roll: new THREE.Euler().setFromQuaternion(s.quat, 'YXZ').x,
          cam: CAM_NAMES[camMode],
          yaw: camYaw,
          pitch: camPitch,
          orbitYaw,
          camYaw,
          dist: orbitDist,
          camX: camera.position.x,
          camY: camera.position.y,
          camZ: camera.position.z,
          fps,
          graphics: quality.name,
          lowRange: s.lowRange,
          steer: s.steer,
          throttle: s.throttle,
          dzSpread: Math.max(...s.dz) - Math.min(...s.dz),
          touch: touchControls.enabled,
          input: { ...input },
          vehicle: activeVehicle,
          wheelCount: s.dz.length,
          velY: s.vel.y,
          spin: s.spin.slice(),
          spinRate: s.spinRate ? s.spinRate.slice() : [],
          heading: s.yaw,
          bodyPitch: new THREE.Euler().setFromQuaternion(s.quat, 'YXZ').z,
          surface: s.surface,
          stuck: !!s.stuck,
          slipAvg: s.slipAvg || 0,
          slipVel: s.slipVel ? s.slipVel.slice() : [],
          omega: s.omega ? s.omega.slice() : [],
          diffShare: s.diffShare ? s.diffShare.slice() : [],
          mudDepth: s.mudDepth ? s.mudDepth.slice() : [],
          sink: s.sink ? s.sink.slice() : [],
          winch: !!winch.state.attached,
          winchPull: !!winch.state.pulling,
          winchRange: WINCH_RANGE,
          winchMsg: winchMsgEl && !winchMsgEl.hidden ? winchMsgEl.textContent : '',
          winchTree: winch.state.tree ? { x: winch.state.tree.x, z: winch.state.tree.z } : null,
          aimedTree: aimedTree ? {
            x: aimedTree.x,
            z: aimedTree.z,
            dist: Math.hypot(aimedTree.x - s.pos.x, aimedTree.z - s.pos.z),
          } : null,
          forest: forest.counts,
          deform: deform.stats(),
          rut: (() => {
            let deepest = 0;
            for (let i = 0; i < vehicle.corners.length; i++) {
              const c = vehicle.corners[i];
              const w = new THREE.Vector3();
              vehicle.wheelWorld(c, s.dz[i], s.steer * c.sd, w);
              deepest = Math.min(deepest, deform.rutDepth(w.x, w.z));
            }
            return deepest;
          })(),
          wet: deform.wetness(s.pos.x, s.pos.z),
          ground: heightAt(s.pos.x, s.pos.z),
          support: supportHeightAt(s.pos.x, s.pos.z),
          wheels: vehicle.corners.map((c, i) => {
            const w = new THREE.Vector3();
            vehicle.wheelWorld(c, s.dz[i], s.steer * c.sd, w);
            return { x: w.x, y: w.y, z: w.z, g: heightAt(w.x, w.z), dz: s.dz[i], load: s.load[i] };
          }),
          audio: engineAudio.getState(),
        };
      },
      landmarks: LANDMARKS,
      asphaltLoop: ASPHALT_LOOP.points,
      deformStats() { return deform.stats(); },
      toggleWinch() { toggleWinch(); return this.getState(); },
      nearestWinchTree() {
        const s = vehicle.state;
        const tree = forest.findWinchTree(s.pos.x, s.pos.z, WINCH_RANGE);
        return tree ? { x: tree.x, z: tree.z, dist: Math.hypot(tree.x - s.pos.x, tree.z - s.pos.z) } : null;
      },
      aimedWinchTree() {
        updateCamera(0.016, true);
        const tree = refreshAimedTree();
        if (!tree) return null;
        const s = vehicle.state;
        return {
          x: tree.x,
          z: tree.z,
          dist: Math.hypot(tree.x - s.pos.x, tree.z - s.pos.z),
          aim: currentWinchAim(),
        };
      },
      collisionAudit() {
        return {
          rocks: getRockPlacements().map((r) => ({
            x: r.x, z: r.z, climb: r.climb, rx: r.rx, rz: r.rz, hx: r.hx, hz: r.hz,
            kind: r.kind, archetype: r.archetype, yaw: r.yaw, sx: r.sx, sy: r.sy, sz: r.sz,
          })),
          ...getCollisionAudit(),
          trunks: forest.counts.trunks,
        };
      },
      collideAt(x, z, radius = 1.3) {
        return collideWorld(x, z, radius);
      },
      auditPlacement() {
        const rocks = getRockPlacements();
        const group = scene.getObjectByName('BobRocks');
        const byArch = new Map();
        for (const rk of rocks) {
          if (!byArch.has(rk.archetype)) byArch.set(rk.archetype, []);
          byArch.get(rk.archetype).push(rk);
        }
        const visual = [];
        const v = new THREE.Vector3();
        const mat = new THREE.Matrix4();
        if (group) {
          for (const mesh of group.children) {
            const arch = mesh.name.replace(/^Rock_/, '');
            const list = byArch.get(arch) || [];
            const pos = mesh.geometry.attributes.position;
            list.forEach((rk, i) => {
              mesh.getMatrixAt(i, mat);
              const c = Math.cos(-rk.yaw);
              const s = Math.sin(-rk.yaw);
              let hx = 0;
              let hz = 0;
              let minY = Infinity;
              let maxY = -Infinity;
              let maxR = 0;
              for (let p = 0; p < pos.count; p++) {
                v.fromBufferAttribute(pos, p).applyMatrix4(mat);
                const dx = v.x - rk.x;
                const dz = v.z - rk.z;
                hx = Math.max(hx, Math.abs(dx * c - dz * s));
                hz = Math.max(hz, Math.abs(dx * s + dz * c));
                maxR = Math.max(maxR, Math.hypot(dx, dz));
                minY = Math.min(minY, v.y);
                maxY = Math.max(maxY, v.y);
              }
              visual.push({ rk, hx, hz, minY, maxY, maxR });
            });
          }
        }

        const rocksOnRoad = [];
        const colliderMismatches = [];
        const floatingRocks = [];
        for (const item of visual) {
          const rk = item.rk;
          const radius = Math.max(item.hx, item.hz, item.maxR, rk.hx || 0, rk.hz || 0);
          const clear = travelwayClearance(rk.x, rk.z);
          const asphalt = asphaltQuery(rk.x, rk.z);
          const onRoad = clear < radius + 0.35
            || asphalt.cover > 0.08
            || asphalt.dist < (asphalt.half || 0) + 0.4 + radius;
          if (onRoad) {
            rocksOnRoad.push({
              archetype: rk.archetype, x: rk.x, z: rk.z, radius, clear,
              asphaltCover: asphalt.cover,
            });
          }
          const hx = rk.hx ?? rk.rx;
          const hz = rk.hz ?? rk.rz;
          if (Math.abs(hx - item.hx) > 0.06 || Math.abs(hz - item.hz) > 0.06) {
            colliderMismatches.push({
              archetype: rk.archetype, x: rk.x, z: rk.z,
              hx, hz, visHx: item.hx, visHz: item.hz,
              oversized: hx - item.hx > 0.08 || hz - item.hz > 0.08,
            });
          }
          const ground = groundHeightAt(rk.x, rk.z);
          if (item.minY - ground > 0.10) {
            floatingRocks.push({
              archetype: rk.archetype, x: rk.x, z: rk.z,
              float: item.minY - ground,
            });
          }
        }

        const densify = (road, stepM) => {
          const src = road.closed ? [...road.points, road.points[0]] : road.points;
          const out = [];
          for (let i = 0; i < src.length - 1; i++) {
            const a = src[i], b = src[i + 1];
            const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
            const n = Math.max(1, Math.ceil(len / stepM));
            for (let s = 0; s < n; s++) {
              const t = s / n;
              out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
            }
          }
          if (!road.closed) out.push(src[src.length - 1]);
          return out;
        };

        const visibleNear = (x, z, pad) => {
          for (const item of visual) {
            if (Math.hypot(x - item.rk.x, z - item.rk.z) <= item.maxR + pad) return true;
          }
          const audit = getCollisionAudit();
          for (const s of audit.signs) {
            if (Math.hypot(x - s.x, z - s.z) <= 0.18 + pad) return true;
          }
          for (const p of audit.bridgePosts) {
            if (Math.hypot(x - p.x, z - p.z) <= 0.16 + pad) return true;
          }
          const mill = audit.mill;
          if (Math.abs(x - mill.x) <= mill.hx + pad && Math.abs(z - mill.z) <= mill.hz + pad) return true;
          const bridge = audit.bridge;
          const localC = Math.cos(-bridge.yaw);
          const localS = Math.sin(-bridge.yaw);
          const bx = x - bridge.x;
          const bz = z - bridge.z;
          const lx = bx * localC - bz * localS;
          const lz = bx * localS + bz * localC;
          if (Math.abs(lz) <= bridge.length * 0.5 + pad && Math.abs(Math.abs(lx) - bridge.w * 0.5) <= 0.28 + pad) {
            return true;
          }
          const hitTree = forest.collide(x, z, pad);
          if (hitTree.hit) return true;
          return false;
        };

        const invisibleWalls = [];
        const probeR = 0.38;
        for (const road of [ASPHALT_LOOP, ASPHALT_SPUR, ...ROADS]) {
          for (const [x, z] of densify(road, 1.35)) {
            const hit = collideWorld(x, z, probeR);
            if (!hit.hit) continue;
            if (visibleNear(x, z, probeR + 0.55)) continue;
            invisibleWalls.push({ x, z, road: road.id, kind: 'road' });
          }
        }
        for (let x = -70; x <= 70; x += 7) {
          for (let z = -70; z <= 70; z += 7) {
            if (travelwayClearance(x, z) < 1.2) continue;
            if (Math.hypot(x, z) < 14) continue;
            const hit = collideWorld(x, z, probeR);
            if (!hit.hit) continue;
            if (visibleNear(x, z, probeR + 0.55)) continue;
            invisibleWalls.push({ x, z, kind: 'terrain' });
          }
        }

        return {
          rockCount: rocks.length,
          visualCount: visual.length,
          rocksOnRoad: rocksOnRoad.length,
          rocksOnRoadSample: rocksOnRoad.slice(0, 12),
          colliderMismatches: colliderMismatches.length,
          colliderMismatchSample: colliderMismatches.slice(0, 12),
          floatingRocks: floatingRocks.length,
          floatingSample: floatingRocks.slice(0, 8),
          invisibleWalls: invisibleWalls.length,
          invisibleWallSample: invisibleWalls.slice(0, 12),
        };
      },
      winchCoverage(points) {
        return points.map(([x, z]) => {
          const tree = forest.findWinchTree(x, z, WINCH_RANGE);
          return { x, z, dist: tree ? Math.hypot(tree.x - x, tree.z - z) : null, ok: !!tree };
        });
      },
      setWinch(on) {
        if (!!on !== !!winch.state.attached) toggleWinch();
        return this.getState();
      },
      unlockAudio() {
        return engineAudio.unlock();
      },
      setMuted(muted) {
        engineAudio.setMuted(muted);
        syncMuteButton();
        return engineAudio.getState();
      },
      setLowRange(on) {
        lowRangeLatch = !!on;
        input.lowRange = lowRangeLatch;
        touchControls.setLowActive(lowRangeLatch);
        return lowRangeLatch;
      },
      setKeys(list) {
        keys.clear();
        for (const c of list) keys.add(c);
      },
      setCamera(name) {
        const i = CAM_NAMES.indexOf(name);
        if (i >= 0) camMode = i;
        camEl.textContent = CAM_NAMES[camMode];
      },
      setOrbit(yaw, pitch, dist) {
        if (yaw != null) {
          orbitYaw = yaw;
          camYaw = yaw;
        }
        if (pitch != null) {
          orbitPitch = pitch;
          camPitch = pitch;
        }
        if (dist != null) orbitDist = dist;
        lastCamInput = performance.now();
      },
      setLook(x, y, z, lx, ly, lz) {
        camMode = 3;
        camEl.textContent = CAM_NAMES[camMode];
        freePos.set(x, y, z);
        const dx = lx - x;
        const dy = ly - y;
        const dz = lz - z;
        freeYaw = Math.atan2(dx, dz);
        freePitch = Math.atan2(dy, Math.hypot(dx, dz));
        updateCamera(0.016, true);
        if (!manualFrames) renderer.render(scene, camera);
      },
      setCamYaw(yaw) {
        if (yaw != null) camYaw = yaw;
        lastCamInput = performance.now();
        updateCamera(0.016, true);
        updateAimMarker();
        updateWinchHint();
        return { camYaw, aimed: aimedTree ? { x: aimedTree.x, z: aimedTree.z } : null };
      },
      async setVehicle(id) {
        await switchVehicle(id);
        return this.getState();
      },
      reset() {
        winch.detach();
        vehicle.setWinch(null);
        vehicle.reset(0, 0, 0);
        camYaw = vehicleHeadingYaw();
        syncVisual();
        updateCamera(0.016, true);
      },
      teleport(x, z, yaw) {
        winch.detach();
        vehicle.setWinch(null);
        vehicle.reset(x, z, yaw || 0);
        camYaw = vehicleHeadingYaw();
        syncVisual();
        updateCamera(0.016, true);
      },
      setSpeed(speed) {
        const fwd = new THREE.Vector3(1, 0, 0).applyQuaternion(vehicle.state.quat);
        vehicle.state.vel.copy(fwd.multiplyScalar(speed));
        vehicle.state.speed = Math.abs(speed);
        const spec = vehicle.spec;
        for (let i = 0; i < vehicle.state.omega.length; i++) {
          const radius = vehicle.corners[i].radius != null ? vehicle.corners[i].radius : spec.restRadius;
          vehicle.state.omega[i] = speed / Math.max(0.08, radius);
          vehicle.state.spinRate[i] = vehicle.state.omega[i];
        }
        syncVisual();
        return this.getState();
      },
      sampleDeform(x, z) {
        return {
          depth: deform.sample(x, z),
          rut: deform.rutDepth(x, z),
          wet: deform.wetness(x, z),
          surface: surfaceAt(x, z).id,
        };
      },
      sampleSurface(x, z) {
        return surfaceAt(x, z);
      },
      vehicleSpec() {
        const spec = vehicle.spec;
        return {
          id: spec.id,
          kind: spec.kind,
          mass: spec.mass,
          topSpeed: spec.topSpeed,
          topSpeedLow: spec.topSpeedLow,
          reverseSpeed: spec.reverseSpeed,
          driveGain: spec.driveGain,
          driveGainLow: spec.driveGainLow,
          mu: spec.mu,
          mudGrip: spec.mudGrip,
          lightMudGrip: spec.lightMudGrip,
          asphaltGrip: spec.asphaltGrip,
          waterGrip: spec.waterGrip ?? Math.min(spec.mu, 0.70),
          snowGrip: spec.snowGrip,
          mudDrag: spec.mudDrag,
          waterDrag: spec.waterDrag,
          minClearance: spec.minClearance,
          rideHeight: spec.rideHeight,
          tireWidth: spec.tireWidth,
          substanceFriction: spec.substanceFriction,
          softForceScale: spec.softForceScale,
          radiusOffset: spec.radiusOffset,
          diffLock: spec.diffLock,
        };
      },
      mudPhysicsAudit() {
        const slip1 = mudSlipCurve(1.0, 2.0);
        const slip10 = mudSlipCurve(10.0, 11.0);
        const vehicles = {};
        for (const spec of [ROVER_SPEC, RACER_SPEC, K700_SPEC]) {
          const radius = spec.restRadius;
          const depth = 0.5 * radius;
          const common = {
            depth,
            radius,
            width: spec.tireWidth,
            mass: spec.mass,
            numWheels: spec.corners.length,
            tireFriction: spec.substanceFriction,
          };
          vehicles[spec.id] = {
            peakMud: substanceTractionScale({ ...common, slip: 1.0, vRim: 2.0, substanceFriction: SUBSTANCE_MUD.friction }),
            overspinMud: substanceTractionScale({ ...common, slip: 10.0, vRim: 11.0, substanceFriction: SUBSTANCE_MUD.friction }),
            peakWater: substanceTractionScale({ ...common, slip: 1.0, vRim: 2.0, substanceFriction: SUBSTANCE_WATER.friction }),
            widthWeight: mudWidthWeightBonus(spec.tireWidth, spec.mass, spec.corners.length),
            depthPeak: mudDepthCurve(depth, radius),
            depthBuried: mudDepthCurve(2.0 * radius, radius),
            substanceFriction: spec.substanceFriction,
            softForceScale: spec.softForceScale,
            diffLock: spec.diffLock,
            mudGrip: spec.mudGrip,
          };
        }
        return {
          slip1,
          slip10,
          slip1BeatsSlip10: slip1 > slip10 * 1.35,
          vehicles,
          k700HighestMud: vehicles.k700.peakMud > vehicles.rover.peakMud
            && vehicles.k700.peakMud > vehicles.racer.peakMud,
        };
      },
      headlightAudit() {
        let spots = 0;
        let spotIntensity = 0;
        let cones = 0;
        let visibleCones = 0;
        let glowMeshes = 0;
        const names = [];
        scene.traverse((obj) => {
          if (obj.isSpotLight) {
            spots++;
            spotIntensity = Math.max(spotIntensity, obj.intensity || 0);
            if ((obj.intensity || 0) > 0.01) names.push(obj.name || 'SpotLight');
          }
          if (obj.name === 'HeadlightCone' || (obj.isMesh && obj.material && obj.material.blending === THREE.AdditiveBlending && obj.geometry && obj.geometry.type === 'ConeGeometry')) {
            cones++;
            if (obj.visible) {
              visibleCones++;
              names.push(obj.name || 'cone');
            }
          }
          if (!obj.isMesh) return;
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const mat of mats) {
            if (!mat) continue;
            const emit = mat.emissiveIntensity || 0;
            const e = mat.emissive;
            const lit = e && (e.r + e.g + e.b) > 0.05 && emit > 0.2;
            const n = (obj.name || mat.name || '').toLowerCase();
            const headish = n.includes('head') || n.includes('lamp') || n.includes('hl_') || mat.name === 'Emit_White';
            if (lit && headish) {
              glowMeshes++;
              names.push(obj.name || mat.name);
            }
          }
        });
        const emitWhite = mats.Emit_White ? mats.Emit_White.emissiveIntensity : 0;
        return {
          spots,
          spotIntensity,
          cones,
          visibleCones,
          glowMeshes,
          emitWhite,
          graphics: quality.name,
          names,
        };
      },
      gripProbe(seconds = 2.2, keys = ['KeyW']) {
        const start = { x: vehicle.state.pos.x, z: vehicle.state.pos.z };
        this.step(seconds, keys);
        const s = vehicle.state;
        return {
          vehicle: activeVehicle,
          surface: s.surface,
          speed: s.speed,
          dist: Math.hypot(s.pos.x - start.x, s.pos.z - start.z),
          slip: s.slipAvg || 0,
          slipVel: s.slipVel ? s.slipVel.reduce((a, b) => a + Math.abs(b), 0) / Math.max(1, s.slipVel.length) : 0,
          stuck: !!s.stuck,
          y: s.pos.y,
          lowRange: !!s.lowRange,
          mudDepth: s.mudDepth ? s.mudDepth.reduce((a, b) => a + b, 0) / Math.max(1, s.mudDepth.length) : 0,
          spec: this.vehicleSpec(),
        };
      },
      transmissionAudit() {
        let maxTransmission = 0;
        let transmissive = 0;
        const names = [];
        scene.traverse((obj) => {
          if (!obj.isMesh) return;
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const mat of mats) {
            if (!mat) continue;
            const t = mat.transmission || 0;
            if (t > maxTransmission) maxTransmission = t;
            if (t > 0) {
              transmissive++;
              names.push(obj.name || mat.name || 'mesh');
            }
          }
        });
        return { maxTransmission, transmissive, names };
      },
      perfAudit() {
        const queries = 12000;
        let sink = 0;
        const pts = [];
        for (let i = 0; i < queries; i++) {
          const x = ((i * 17) % 320) - 160;
          const z = ((i * 29) % 320) - 160;
          pts.push(x, z);
        }
        const roadPts = [];
        for (const p of ASPHALT_LOOP.points) {
          roadPts.push(p[0], p[1], p[0] + 1.4, p[1] - 0.8);
        }

        let maxQuery = 0;
        let maxGround = 0;
        const compare = (x, z) => {
          const a = asphaltQuery(x, z);
          const b = asphaltQueryScan(x, z);
          maxQuery = Math.max(
            maxQuery,
            Math.abs(a.dist - b.dist),
            Math.abs(a.deck - b.deck),
            Math.abs(a.cover - b.cover),
            Math.abs(a.height - b.height),
            Math.abs(a.lateral - b.lateral),
            Math.abs(a.s - b.s),
          );
          maxGround = Math.max(maxGround, Math.abs(groundHeightAt(x, z) - groundHeightScan(x, z)));
        };
        for (let i = 0; i < pts.length; i += 2) compare(pts[i], pts[i + 1]);
        for (let i = 0; i < roadPts.length; i += 2) compare(roadPts[i], roadPts[i + 1]);
        for (let x = -160; x <= 160; x += 4) {
          for (let z = -160; z <= 160; z += 4) compare(x, z);
        }

        const timeFn = (fn, n) => {
          const t0 = performance.now();
          for (let i = 0; i < n; i++) sink += fn(pts[(i * 2) % pts.length], pts[(i * 2 + 1) % pts.length]);
          return performance.now() - t0;
        };
        timeFn((x, z) => asphaltQuery(x, z).deck, 400);
        timeFn((x, z) => asphaltQueryScan(x, z).deck, 80);
        const fastQueryMs = timeFn((x, z) => asphaltQuery(x, z).deck, queries);
        const scanQueryMs = timeFn((x, z) => asphaltQueryScan(x, z).deck, queries);
        const fastGroundMs = timeFn((x, z) => groundHeightAt(x, z), queries);
        const scanGroundMs = timeFn((x, z) => groundHeightScan(x, z), queries);

        const heightFn = (x, z) => supportHeightAt(x, z);
        water.updateFloodedRuts(heightFn, deform);
        const idle = [];
        for (let i = 0; i < 24; i++) {
          water.updateFloodedRuts(heightFn, deform);
          idle.push(water.rutStats().lastRutMs);
        }
        const idleMs = idle.reduce((a, b) => a + b, 0) / idle.length;

        const legacyMs = water.updateFloodedRutsLegacy(heightFn, deform);

        this.teleport(26.5, 11.2, 0.4);
        this.step(1.4, ['KeyW']);
        water.updateFloodedRuts(heightFn, deform);
        const dirtyMs = water.rutStats().lastRutMs;
        const dirtyVerts = water.rutStats().lastRutVerts;

        return {
          sink,
          queries,
          maxQuery,
          maxGround,
          fastQueryMs,
          scanQueryMs,
          fastGroundMs,
          scanGroundMs,
          idleMs,
          idleMaxMs: Math.max(...idle),
          legacyMs,
          dirtyMs,
          dirtyVerts,
          transmission: this.transmissionAudit(),
        };
      },
      auditRoads() {
        const terrainMesh = scene.getObjectByName('Terrain');
        const loopMesh = scene.getObjectByName('asphalt-loop');
        const spurMesh = scene.getObjectByName('asphalt-spur');
        const pos = terrainMesh.geometry.attributes.position;
        const segs = Math.round(Math.sqrt(pos.count) - 1);
        const step = 360 / segs;
        const half = 180;
        const sampleTerrain = (x, z) => {
          const gx = (x + half) / step;
          const gz = (z + half) / step;
          const ix = Math.max(0, Math.min(segs - 1, Math.floor(gx)));
          const iz = Math.max(0, Math.min(segs - 1, Math.floor(gz)));
          const tx = gx - ix;
          const tz = gz - iz;
          const i00 = iz * (segs + 1) + ix;
          const y00 = pos.getY(i00);
          const y10 = pos.getY(i00 + 1);
          const y01 = pos.getY(i00 + segs + 1);
          const y11 = pos.getY(i00 + segs + 2);
          if (tx + tz <= 1) return y00 + (y10 - y00) * tx + (y01 - y00) * tz;
          return y11 + (y01 - y11) * (1 - tx) + (y10 - y11) * (1 - tz);
        };
        const sampleMesh = (mesh, x, z) => {
          if (!mesh) return null;
          const p = mesh.geometry.attributes.position;
          const idx = mesh.geometry.index;
          let best = null;
          for (let t = 0; t < idx.count / 3; t++) {
            const i0 = idx.getX(t * 3);
            const i1 = idx.getX(t * 3 + 1);
            const i2 = idx.getX(t * 3 + 2);
            const ax = p.getX(i0), ay = p.getY(i0), az = p.getZ(i0);
            const bx = p.getX(i1), by = p.getY(i1), bz = p.getZ(i1);
            const cx = p.getX(i2), cy = p.getY(i2), cz = p.getZ(i2);
            const v0x = cx - ax, v0z = cz - az;
            const v1x = bx - ax, v1z = bz - az;
            const v2x = x - ax, v2z = z - az;
            const dot00 = v0x * v0x + v0z * v0z;
            const dot01 = v0x * v1x + v0z * v1z;
            const dot02 = v0x * v2x + v0z * v2z;
            const dot11 = v1x * v1x + v1z * v1z;
            const dot12 = v1x * v2x + v1z * v2z;
            const inv = 1 / (dot00 * dot11 - dot01 * dot01 || 1e-12);
            const u = (dot11 * dot02 - dot01 * dot12) * inv;
            const v = (dot00 * dot12 - dot01 * dot02) * inv;
            if (u < -0.01 || v < -0.01 || u + v > 1.01) continue;
            const y = ay + v * (by - ay) + u * (cy - ay);
            if (best == null || y > best) best = y;
          }
          return best;
        };
        const densify = (road, stepM) => {
          const src = road.closed ? [...road.points, road.points[0]] : road.points;
          const out = [];
          for (let i = 0; i < src.length - 1; i++) {
            const a = src[i], b = src[i + 1];
            const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
            const n = Math.max(1, Math.ceil(len / stepM));
            for (let s = 0; s < n; s++) {
              const t = s / n;
              out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
            }
          }
          if (!road.closed) out.push(src[src.length - 1]);
          return out;
        };
        let asphaltSamples = 0;
        let maxAbs = 0;
        let visualAbove = 0;
        let dirtOver = 0;
        let maxDirtOver = 0;
        const roads = [ASPHALT_LOOP, ASPHALT_SPUR];
        for (const road of roads) {
          const pts = densify(road, 1.2);
          for (let i = 0; i < pts.length; i++) {
            const prev = pts[Math.max(0, i - 1)];
            const next = pts[Math.min(pts.length - 1, i + 1)];
            const tx = next[0] - prev[0], tz = next[1] - prev[1];
            const len = Math.hypot(tx, tz) || 1;
            const nx = -tz / len, nz = tx / len;
            for (const frac of [-0.85, -0.4, 0, 0.4, 0.85]) {
              const x = pts[i][0] + nx * road.width * 0.5 * frac;
              const z = pts[i][1] + nz * road.width * 0.5 * frac;
              const visualLoop = sampleMesh(loopMesh, x, z);
              const visualSpur = sampleMesh(spurMesh, x, z);
              const visual = visualLoop == null ? visualSpur : (visualSpur == null ? visualLoop : Math.max(visualLoop, visualSpur));
              if (visual == null) continue;
              const phys = supportHeightAt(x, z);
              const dirt = sampleTerrain(x, z);
              asphaltSamples++;
              maxAbs = Math.max(maxAbs, Math.abs(visual - phys));
              if (visual - phys > 0.03) visualAbove++;
              if (dirt > visual + 0.005) {
                dirtOver++;
                maxDirtOver = Math.max(maxDirtOver, dirt - visual);
              }
            }
          }
        }
        let dirtSamples = 0;
        let maxDirtMeshPhys = 0;
        for (const road of ROADS) {
          const pts = densify(road, 1.5);
          for (const p of pts) {
            if (asphaltMask(p[0], p[1]) > 0.34) continue;
            const dirt = sampleTerrain(p[0], p[1]);
            const phys = supportHeightAt(p[0], p[1]);
            dirtSamples++;
            maxDirtMeshPhys = Math.max(maxDirtMeshPhys, Math.abs(dirt - phys));
          }
        }
        const signs = getCollisionAudit().signs.map((s) => {
          const road = distToRoads(s.x, s.z);
          return {
            x: s.x,
            z: s.z,
            dist: road.dist,
            half: road.width * 0.5,
            onRoad: road.dist < road.width * 0.5,
            onShoulder: road.dist < road.width * 0.5 + 1.6,
          };
        });
        return { asphaltSamples, maxAbs, visualAbove, dirtOver, maxDirtOver, dirtSamples, maxDirtMeshPhys, signs };
      },
      step(seconds = 1, keyList = []) {
        keys.clear();
        for (const c of keyList) keys.add(c);
        const n = Math.max(1, Math.round(seconds / FIXED));
        for (let i = 0; i < n; i++) {
          readInput();
          winch.update(vehicle, supportHeightAt, input.winchPull, FIXED);
          stepDrive();
          stampTracks(FIXED);
          engineAudio.update(FIXED, audioDriveState());
        }
        deform.updateMeshes();
        syncVisual();
        updateCamera(0.016, true);
        updateHud();
        if (!manualFrames) renderer.render(scene, camera);
        keys.clear();
        return this.getState();
      },
      simulate(seconds = 1, keyList = []) {
        switching = true;
        keys.clear();
        for (const c of keyList) keys.add(c);
        const n = Math.max(1, Math.round(seconds / FIXED));
        const samples = [];
        for (let i = 0; i < n; i++) {
          readInput();
          winch.update(vehicle, supportHeightAt, input.winchPull, FIXED);
          stepDrive();
          stampTracks(FIXED);
          engineAudio.update(FIXED, audioDriveState());
          if (i % 12 === 0 || i === n - 1) samples.push(this.getState());
        }
        deform.updateMeshes();
        water.update(performance.now() * 0.001, {
          x: vehicle.state.pos.x,
          z: vehicle.state.pos.z,
          strength: 0.4,
        }, { deform, heightFn: (x, z) => supportHeightAt(x, z), forceRuts: true });
        keys.clear();
        switching = false;
        syncVisual();
        updateCamera(0.016, true);
        updateHud();
        return samples;
      },
    };
  } catch (err) {
    console.error(err);
    setLoader('Failed to load rover');
    window.__roverError = String(err && err.stack || err);
  }
}

// The headless audits advance the physics explicitly. Let them render only
// when taking a picture so different GPU speeds cannot change the results.
const manualFrames = new URLSearchParams(location.search).get('manualFrames') === '1';
if (!manualFrames) requestAnimationFrame(frame);
boot();
