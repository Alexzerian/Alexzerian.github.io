import { createRun } from './haul.js';
import { fitCarrier } from './cargo.js';
import { buildStops } from './stops.js';
import { createDispatch } from './dispatch.js';
import { speedGauge } from './instruments.js';
import { coating, collectClay, roadFilm, bindFilm } from './clay.js';
import { finishMarkings } from './finish.js';
import * as THREE from 'three';
import { createChart } from './chart.js';
import { landing, camps, inCamp, tracks, depots, bays, parking, HALF, CENTER_Z } from './crossing.js';
import { createFloodplain, makeGrain } from './floodplain.js';
import { bankShade, buildBanks } from './riverbank.js';
import { createRiver } from './river.js';
import { createRover } from './motorpool.js';
import { valleyDaylight, valleyRenderer } from './daylight.js';
import { surfacesReady } from './surfaces.js';
import { heightAt, supportHeightAt, surfaceAt, setDeformSampler,
  getRockPlacements, normalAt, groundHeightAt, travelwayClearance } from './river-ground.js';
import { loadBobRocks } from './rocks.js';
import { collectRig, applyCornerPose, makeBrakeLines, updateBrakeLine } from './rig.js';
import {
  createVehicle, ROVER_SPEC, K700_SPEC, ABRAMS_SPEC, AMX_SPEC,
  mudSlipCurve, mudDepthCurve, mudWidthWeightBonus, substanceTractionScale,
  SUBSTANCE_MUD, SUBSTANCE_WATER,
} from './physics.js';
import { createArmor } from './armor.js';
import { buildingContact, fleetContact } from './buildings.js';
import { createK700, k700WheelLabels } from './k700.js';
import { isTouchPlayDevice, setupTouchControls } from './touch.js';
import { createEngineAudio } from './audio.js';
import { createForest } from './forest.js';
import { createWinch, WINCH_RANGE } from './winch.js';
import {
  highQuality, createContactShadows, particleMap,
} from './graphics.js';

const canvas = document.getElementById('view');
const loaderEl = document.getElementById('loader');
const hudEl = document.getElementById('hud');
const speedEl = document.getElementById('speed');
const modeEl = document.getElementById('mode');
const camEl = document.getElementById('cam');
const compassEl = document.getElementById('compass');
const depthEl = document.getElementById('depth');
const guide = document.getElementById('guide');
const helpButton = document.getElementById('btn-help');
const rangeButton = document.getElementById('range');
const mapButton = document.getElementById('minimap');
const chartDir = new THREE.Vector3();
let overview = false;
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
renderer.toneMappingExposure = .91;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.08, 900);
camera.position.set(-8, 3.2, 7);

const grain = makeGrain();
const { follow, sunDir } = valleyDaylight(scene, grain, quality, renderer);
const renderView = valleyRenderer(renderer, scene, camera, touchPlay);
const rocks = getRockPlacements();
// Fit the rock contact surfaces before baking their soil shoulders.
loadBobRocks(scene, rocks, { mobile: touchPlay });
const forest = createForest(scene, { mobile: touchPlay, rocks });
const shade = bankShade(forest.trunks, rocks);
const deform = createFloodplain(scene, grain, touchPlay, shade.texture);
buildBanks(scene, touchPlay);
const yards=buildStops(scene);
setDeformSampler(deform.sample);
const edge = HALF - 2;
const water = createRiver(scene, touchPlay, grain);
const fleet = new Map();
const drawChart = createChart(document.getElementById('chart'), forest, rocks, fleet);
const winch = createWinch(scene, forest, fleet);
water.setSunDir(sunDir);
const contact = createContactShadows(scene);
function collideWorld(x, z, radius = 1.3, state = null, spec = null) {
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
    if (state) {
      apply(buildingContact(nx, nz, state, spec, armorRigs.get(spec.kind)));
      apply(fleetContact(nx,nz,state,spec,fleet));
    } else {
      // Map and placement probes still describe a circle.
      for (const c of camps) {
        const dx = nx-c.x, dz = nz-c.z;
        const sx = c.hx+radius-Math.abs(dx), sz = c.hz+radius-Math.abs(dz);
        if (sx > 0 && sz > 0) apply({ hit: true,
          x: nx + (sx < sz ? Math.sign(dx || 1)*sx : 0),
          z: nz + (sx >= sz ? Math.sign(dz || 1)*sz : 0) });
      }
    }
    if (Math.hypot(nx - beforeX, nz - beforeZ) < 1e-5) break;
  }
  // Leave room for the body at the playable boundary.
  const limit = edge - radius;
  const ex = THREE.MathUtils.clamp(nx, -limit, limit);
  const ez = THREE.MathUtils.clamp(nz, CENTER_Z-limit, CENTER_Z+limit);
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

const run=createRun(depots);
let vehicle, vehicleRoot;
const zUp = new THREE.Group();
zUp.rotation.x = -Math.PI / 2;
const k700Mount = new THREE.Group();
k700Mount.name = 'K700Mount';
k700Mount.position.y = -K700_SPEC.rideHeight;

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
  map: particleMap(false),
  size: 0.67,
  transparent: true,
  opacity: 0.135,
  depthWrite: false,
});
const dust = new THREE.Points(dustGeo, dustMat);
dust.frustumCulled = false;
scene.add(dust);
let dustCursor = 0;

const sprayCount = quality.spray;
const sprayPos = new Float32Array(sprayCount * 3);
const sprayVel = [];
const sprayLife = new Float32Array(sprayCount);
const sprayCol = new Float32Array(sprayCount * 4);
for (let i = 0; i < sprayCount; i++) {
  sprayPos[i * 3 + 1] = -999;
  sprayVel.push(new THREE.Vector3());
}
const sprayGeo = new THREE.BufferGeometry();
sprayGeo.setAttribute('position', new THREE.BufferAttribute(sprayPos, 3));
sprayGeo.setAttribute('color', new THREE.BufferAttribute(sprayCol, 4));
const sprayMat = new THREE.PointsMaterial({
  map: particleMap(true),
  size: 0.42,
  transparent: true,
  opacity: 0.74,
  depthWrite: false,
  vertexColors: true,
  sizeAttenuation: true,
});
const spray = new THREE.Points(sprayGeo, sprayMat);
spray.frustumCulled = false;
spray.renderOrder = 3;
scene.add(spray);
let sprayCursor = 0;

const keys = new Set();
const input = { throttle: 0, steer: 0, brake: 0, lowRange: false, winchPull: false };
let desktopPullHeld = false;
let winchMsgTimer = 0;
let camMode = 0;
const CAM_NAMES = ['Chase', 'Orbit', 'Suspension', 'Free'];
let hudOn = true;
let orbitDist = 9.5;
let camYaw = Math.PI / 2;
let camPitch = .34;
let lastCamInput = 0;
let dragging = false;
let lastX = 0;
let lastY = 0;
let aimedTree = null, aimedTruck = null;
const canvasPointers = new Map();
let pinchStartDist = 0;
let pinchStartOrbit = 9.5;
let touchControls = { enabled: false, getInput: () => ({ steer: 0, gas: false, rev: false, brake: false, pull: false }), setLowActive() {}, setWinchUi() {} };
let freePos = new THREE.Vector3(-8, 3, 7);
let freeYaw = 0.6;
let freePitch = -0.12;
let ready = false;
let mats = {};
let rig = null;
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

const pivot = new THREE.Vector3();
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
const rescueMarker = new THREE.Mesh(
  new THREE.RingGeometry(.32, .56, 4),
  new THREE.MeshBasicMaterial({ color:0xffbd52, transparent:true, depthWrite:false, fog:false }),
);
rescueMarker.visible = false;
rescueMarker.name = 'RecoveryTarget';
rescueMarker.renderOrder = 3;
scene.add(rescueMarker);

const VEHICLES = {
  abrams: {
    id: 'abrams', title: 'M1 ABRAMS', subtitle: 'Tracked heavy armor',
    spec: ABRAMS_SPEC, labels: ['1','2','3','4','5','6','7'],
    lookY: .84,
    chaseBack: 12.4, chaseBackPortrait: 16.6,
    suspCam: new THREE.Vector3(3.44, .17, -4.5),
    dustDrop: .42,
  },
  amx: {
    id: 'amx', title: 'AMX-10 RC', subtitle: '6×6 reconnaissance',
    spec: AMX_SPEC, labels: AMX_SPEC.corners.map(c => c.tag),
    lookY: .87,
    chaseBack: 10.84, chaseBackPortrait: 15.6,
    suspCam: new THREE.Vector3(3.35, .42, -3.86),
    dustDrop: .55,
  },
  rover: {
    id: 'rover',
    title: 'DRIVING',
    subtitle: 'M.E.C. 6x6',
    loader: 'Loading M.E.C. Rover',
    labels: ['FL', 'FR', 'ML', 'MR', 'RL', 'RR'],
    headlights: [
      new THREE.Vector3(2.35, 0.36, -0.70),
      new THREE.Vector3(2.35, 0.36, 0.70),
    ],
    lookY: 0.7,
    chaseBack: 8.2,
    chaseBackPortrait: 11.6,
    suspCam: new THREE.Vector3(2.05, -0.35, -3.85),
    dustDrop: 0.42,
  },
  k700: {
    id: 'k700',
    title: 'K-700',
    subtitle: 'Articulated 4x4 tractor',
    loader: 'Loading K-700 Tractor',
    labels: k700WheelLabels(),
    lookY: 1.15,
    chaseBack: 11.4,
    chaseBackPortrait: 14.2,
    suspCam: new THREE.Vector3(2.35, 0.15, -3.15),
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
  setLoader('Building M.E.C. Rover');
  const model = createRover();
  finishMarkings(model.root);
  zUp.add(model.root);
  mats = model.mats;
  rig = collectRig(model.root);
  brakeMeshes = makeBrakeLines(rig.rover);
}

function loadK700() {
  if (k700Rig) return k700Rig;
  setLoader('Loading K-700 Tractor');
  k700Rig = createK700();
  finishMarkings(k700Rig.root);
  k700Mount.add(k700Rig.root);
  return k700Rig;
}

function specFor(id) {
  if (VEHICLES[id]?.spec) return VEHICLES[id].spec;
  if (id === 'k700') return K700_SPEC;
  return ROVER_SPEC;
}

function applyVehicleChrome() {
  const info = vehicleInfo();
  titleEl.querySelector('strong').textContent = info.title;
  const armor = armorRigs.has(activeVehicle);
  turretDrag = false;
  aimButton.hidden = !armor;
  aimButton.setAttribute('aria-pressed', 'false');
  document.getElementById('turret-keys').hidden = !armor;
  document.title = activeVehicle === 'rover' ? 'Driving' : 'Driving — ' + info.title;
  for (const btn of switchEl.querySelectorAll('button')) {
    const on = btn.dataset.vehicle === activeVehicle;
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-selected', on ? 'true' : 'false');
  }
  buildBars(info.labels);
}

function settleVehicle() {
  const neutral = { throttle: 0, steer: 0, brake: 0, lowRange: lowRangeLatch, winchPull: false };
  for (let i = 0; i < 90; i++) vehicle.step(FIXED, neutral);
  syncVisual();
}

// Each truck has its own rig, cargo rack, suspension and persistent world pose.
// Only the selected vehicle and a vehicle being winched need physics steps.
function prepareFleet() {
  loadRover();
  loadK700();
  for(const id of Object.keys(bays)) {
    const spec=specFor(id), spawn=parking(id);
    const truck=createVehicle(heightAt,normalAt,spec,surfaceAt,collideWorld);
    const root=new THREE.Group();
    root.name='Fleet_'+id;
    if(id==='rover') root.add(zUp);
    else if(id==='k700') root.add(k700Mount);
    else {
      const model=createArmor(spec,()=>{
        const s=truck.state;
        return buildingContact(s.pos.x,s.pos.z,s,spec,model,true);
      });
      finishMarkings(model.root);
      root.add(model.root);
      armorRigs.set(id,model);
    }
    scene.add(root);
    bindFilm(root,truck);
    const lamps=[], lenses=new Map();
    root.traverse(node=>{
      if(node.isLight || node.isSprite) lamps.push(node);
      const mat=node.material;
      if(mat?.name==='lamp' || mat?.name==='light') lenses.set(mat,mat.emissiveIntensity);
    });
    const fit=fitCarrier(root,truck);
    const name = switchEl.querySelector('[data-vehicle="'+id+'"]').firstChild.textContent.trim();
    fleet.set(id,{truck,root,fit,lamps,lenses,name});
    truck.reset(spawn.x,spawn.z,spawn.yaw);
  }
  for (const id of fleet.keys()) {
    selectTruck(id);
    settleVehicle();
  }
  selectTruck('rover');
}

function selectTruck(id) {
  activeVehicle=id;
  for(const [key,{lamps,lenses}] of fleet) {
    for(const light of lamps) light.visible=key===id;
    for(const [lens,gain] of lenses) lens.emissiveIntensity=key===id?gain:0;
  }
  const slot=fleet.get(id);
  vehicle=slot.truck;
  vehicleRoot=slot.root;
  lowRangeLatch=vehicle.state.lowRange;
}

function switchVehicle(id) {
  if (!ready || switching || id===activeVehicle || !fleet.has(id)) return;
  releaseControls();
  winch.detach();
  vehicle.park();
  syncVisual();
  selectTruck(id);
  camYaw=vehicleHeadingYaw();
  if(camMode===3) camMode=0;
  camEl.textContent=CAM_NAMES[camMode];
  rangeButton.classList.toggle('active',lowRangeLatch);
  rangeButton.setAttribute('aria-pressed',String(lowRangeLatch));
  deform.treads.reset();
  applyVehicleChrome();
  engineAudio.setVehicle(id);
  syncVisual();
  updateCamera(.016);
  updateHud();
}

function moveHome() {
  const spawn=parking(activeVehicle);
  const blocked=(x,z)=>Array.from(fleet.values()).some(({truck})=>truck!==vehicle &&
    Math.abs(x-truck.state.pos.x)<5 && Math.abs(z-truck.state.pos.z)<11);
  if(blocked(spawn.x,spawn.z)){
    const bay=Object.values(bays).find(x=>!blocked(x,spawn.z));
    if(bay===undefined) return false;
    spawn.x=bay;
  }
  run.recover(activeVehicle);
  fleet.get(activeVehicle).fit(run.cargo[activeVehicle]);
  vehicle.reset(spawn.x,spawn.z,spawn.yaw);
  return true;
}

function cycleCamera() {
  camMode = (camMode + 1) % CAM_NAMES.length;
  camEl.textContent = CAM_NAMES[camMode];
}

function toggleHud() {
  hudOn = !hudOn;
  hudEl.classList.toggle('hidden', !hudOn);
  document.body.classList.toggle('clean', !hudOn && !touchPlay);
  if (!hudOn) setGuide(false);
}

function setGuide(show) {
  guide.hidden = !show;
  helpButton.setAttribute('aria-expanded', String(show));
}

function toggleMap() {
  if (!hudOn) toggleHud();
  setGuide(false);
  overview = !overview;
  mapButton.setAttribute('aria-expanded', String(overview));
  const label = overview ? 'Reduce minimap' : 'Expand minimap';
  mapButton.setAttribute('aria-label', label);
  mapButton.title = label + ' (G)';
  drawChart(vehicle.state, camera.getWorldDirection(chartDir), overview);
}

function returnToCamp() {
  if (!ready || switching) return;
  releaseControls();
  winch.detach();
  deform.treads.reset();
  if (!moveHome()) return;
  camMode = 0;
  camPitch = .34;
  orbitDist = 9.5;
  camEl.textContent = CAM_NAMES[0];
  camYaw = vehicleHeadingYaw();
  setGuide(false);
  settleVehicle();
  updateCamera(.016);
  updateHud();
}

function syncMuteButton() {
  if (!muteEl) return;
  const muted = engineAudio.isMuted();
  muteEl.title = muted ? 'Unmute engine (M)' : 'Mute engine (M)';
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
    braking: s.brake,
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
  const yaw = vehicle.state.yaw;
  deform.treads.reset();
  vehicle.reset(vehicle.state.pos.x, vehicle.state.pos.z, yaw);
  settleVehicle();
  updateCamera(0.016);
  updateHud();
}

function showWinchMessage(text, sticky = false) {
  if (!winchMsgEl) return;
  if (winchMsgEl.textContent !== text) winchMsgEl.textContent = text;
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

function refreshWinchTarget() {
  const target = winch.aim(vehicle, currentWinchAim());
  aimedTree = target.tree;
  aimedTruck = target.truck;
}

function updateAimMarker() {
  refreshWinchTarget();
  const tree = aimedTree;
  aimRing.visible = aimBeam.visible = !!tree;
  if (tree) {
    const y = supportHeightAt(tree.x, tree.z);
    aimRing.position.set(tree.x, y + .08, tree.z);
    aimBeam.position.set(tree.x, y + 1.35, tree.z);
  }
  rescueMarker.visible = !!aimedTruck && !winch.state.attached;
  if (rescueMarker.visible) {
    rescueMarker.position.copy(aimedTruck.state.pos);
    rescueMarker.position.y += aimedTruck.spec.kind === 'k700' ? 3.55 : 2.95;
    rescueMarker.quaternion.copy(camera.quaternion);
  }
}

function updateWinchHint() {
  if (!winchMsgEl || winchMsgTimer > 0) return;
  const { attached, pulling } = winch.state;
  if (overview || !guide.hidden || !hudOn) {
    winchMsgEl.hidden = true;
    return;
  }
  winchMsgEl.classList.toggle('recovery', !!aimedTruck);
  const anchor = aimedTruck ? aimedTruck.state.pos : aimedTree;
  if (!anchor || (attached && !aimedTruck)) {
    winchMsgEl.hidden = true;
    return;
  }
  const dist = Math.round(Math.hypot(anchor.x - vehicle.state.pos.x, anchor.z - vehicle.state.pos.z));
  if (aimedTruck) {
    if (winch.state.blocked) {
      const grip = winch.state.blocked === 'grip';
      showWinchMessage(grip ? 'Losing grip · find firm ground' :
        vehicle.state.lowRange ? 'Stalled · reposition the winch' : 'Stalled · try Low', true);
      return;
    }
    const name = fleet.get(aimedTruck.spec.kind).name;
    let action = 'Winch';
    if (attached) action = pulling ? 'Pulling' : touchPlay ? 'Hold Pull' : 'Hold E';
    else if (winch.tooClose(vehicle, aimedTruck)) action = 'Back up';
    showWinchMessage(action + ' · ' + name + ' · ' + dist + ' m', true);
  } else {
    showWinchMessage('Winch ' + dist + ' m', true);
  }
}

function toggleWinch() {
  if (!ready) return;
  const result = winch.toggle(vehicle, currentWinchAim());
  if (result.reason === 'too-close') {
    showWinchMessage('Back up to make room for the cable');
  } else if (result.reason === 'no-target') {
    showWinchMessage('Aim at a vehicle or tree within ' + WINCH_RANGE + ' m');
  } else {
    winchMsgTimer = 0;
    updateAimMarker();
    updateWinchHint();
    winch.draw(supportHeightAt);
  }
  syncWinchUi();
}

function syncWinchUi() {
  const attached = !!winch.state.attached;
  const pulling = !!winch.state.pulling;
  if (winchDeskEl) {
    winchDeskEl.classList.toggle('active', attached);
    winchDeskEl.setAttribute('aria-pressed', attached ? 'true' : 'false');
    const label = winchDeskEl.lastElementChild;
    const next = attached ? 'Detach' : 'Winch';
    if (label.textContent !== next) label.textContent = next;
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
  rangeButton.classList.toggle('active', lowRangeLatch);
  rangeButton.setAttribute('aria-pressed', String(lowRangeLatch));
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
  } else {
    camYaw -= dx * .005;
    camPitch = THREE.MathUtils.clamp(camPitch + dy * .0045, -.19, 1.48);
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
  mapButton.addEventListener('click', toggleMap);
  helpButton.addEventListener('click', () => {
    if (!hudOn) toggleHud();
    setGuide(guide.hidden);
  });
  document.getElementById('close-help').addEventListener('click', () => setGuide(false));
  document.getElementById('return-camp').addEventListener('click', returnToCamp);
  document.getElementById('change-cam').addEventListener('click', cycleCamera);
  rangeButton.addEventListener('click', toggleLowRange);
  document.addEventListener('click', e => {
    if (e.detail > 0) e.target.closest('button')?.blur();
  });
  canvas.addEventListener('pointerdown', () => setGuide(false));
  window.addEventListener('blur', releaseControls);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) releaseControls();
    last = performance.now();
  });
  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.altKey || e.ctrlKey) return;
    if (e.code === 'Space' && e.target.matches?.('button:focus-visible')) return;
    // After keyboard selection, driving returns Space to the all-wheel brake.
    if (e.target.matches?.('button') && /^(Key[WASD]|Arrow)/.test(e.code)) e.target.blur();
    keys.add(e.code);
    if (!e.repeat && e.code === 'KeyX') transferCargo();
    if (!e.repeat && e.code === 'KeyG') toggleMap();
    if (!e.repeat && e.code === 'Slash') {
      if (e.shiftKey && (keys.has('ShiftLeft') || keys.has('ShiftRight'))) toggleLowRange();
      if (!hudOn) toggleHud();
      setGuide(guide.hidden);
    }
    if (!e.repeat && e.code === 'Escape') {
      if (!guide.hidden) setGuide(false);
      else if (overview) toggleMap();
      else if (!hudOn) toggleHud();
    }
    if (!e.repeat && /^Digit[1-4]$/.test(e.code)) {
      switchVehicle(switchEl.children[Number(e.code[5])-1].dataset.vehicle);
    }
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
    lastCamInput = performance.now();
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
  input.brake = keys.has('Space') || !!touch.brake;
  input.lowRange = lowRangeLatch;
  input.winchPull = !!(winch.state.attached && (keys.has('KeyE') || touch.pull || desktopPullHeld));
}

function syncVisual() {
  for (const slot of fleet.values()) {
    const { truck, root } = slot;
    root.visible = truck === vehicle || truck.state.pos.distanceToSquared(vehicle.state.pos) < 175*175;
    if (truck === vehicle || slot.moved) syncTruck(truck, root);
    slot.moved = false;
  }
  winch.draw(supportHeightAt);
}

function syncTruck(truck, root) {
  roadFilm(truck);
  const s = truck.state, id = truck.spec.kind;
  root.position.copy(s.pos);
  root.quaternion.copy(s.quat);
  if (id === 'rover') {
    for (let i = 0; i < rig.corners.length; i++) {
      const c = rig.corners[i];
      const steer = s.steer * c.sd;
      const pose = applyCornerPose(c, s.dz[i], steer, s.spin[i]);
      updateBrakeLine(brakeMeshes[i], pose.brake);
    }
    const brakingNow = !!(s.brake || s.throttle < -0.05);
    if (mats.Emit_Red) {
      mats.Emit_Red.emissiveIntensity = brakingNow ? 8.2 : 1.5;
    }
    if (mats.Emit_White) {
      mats.Emit_White.emissiveIntensity = 0;
      mats.Emit_White.emissive.setHex(0x000000);
    }
  } else if (id === 'k700' && k700Rig) {
    k700Rig.applyPose(s.dz, s.steer, s.spin);
  } else {
    armorRigs.get(id)?.applyPose(s);
  }
}

function updateCamera(dt) {
  const info = vehicleInfo();
  const p = vehicle.state.pos;
  const q = vehicle.state.quat;
  if (!dragging && camMode === 0) {
    const idle = (performance.now() - lastCamInput) / 1000;
    if (idle > 2.6 && vehicle.state.speed > 2.0) {
      camYaw = lerpAngle(camYaw, vehicleHeadingYaw(), 1 - Math.exp(-dt * 0.55));
    }
  }

  if (camMode !== 3) {
    // Both mouse axes rotate the same boom. Pitch changes the horizontal
    // reach and the height together, with the vehicle fixed at the pivot.
    const close = camMode === 2;
    const base = camera.aspect < .85 ? info.chaseBackPortrait : info.chaseBack;
    const radius = (close ? info.suspCam.length() : base * 1.12) * orbitDist / 9.5;
    const yaw = camYaw + (close ? 1.22 : 0);
    const sx = -Math.sin(yaw), sz = -Math.cos(yaw);
    pivot.copy(p);
    pivot.y += close ? -.06 : info.lookY * .69;
    const clear = pitch => {
      const flat = radius * Math.cos(pitch);
      const lift = radius * Math.sin(pitch);
      for (let i=8; i>0; i--) {
        const t = i/8;
        const x = pivot.x + sx * flat * t, z = pivot.z + sz * flat * t;
        const floor = Math.max(yards.clearance(x,z),supportHeightAt(x,z));
        if (pivot.y + lift*t < floor + t*.38) return false;
      }
      return true;
    };
    let pitch = close ? camPitch-.23 : camPitch;
    if (!clear(pitch)) {
      // A hill raises the minimum angle, never just the Y coordinate.
      let high = 1.49;
      for (let i=0; i<9; i++) {
        const mid = (pitch+high)/2;
        if (clear(mid)) high = mid;
        else pitch = mid;
      }
      pitch = high;
    }
    const reach = Math.cos(pitch)*radius;
    camera.position.set(pivot.x + sx*reach, pivot.y + Math.sin(pitch)*radius, pivot.z + sz*reach);
    camera.lookAt(pivot);
  } else {
    const look = new THREE.Vector3(
      Math.sin(freeYaw) * Math.cos(freePitch),
      Math.sin(freePitch),
      Math.cos(freeYaw) * Math.cos(freePitch),
    );
    if (!manualFrames && freePos.distanceTo(p) > 40) freePos.copy(p).add(new THREE.Vector3(-8, 3, 6));
    camera.position.copy(freePos);
    camera.lookAt(freePos.clone().add(look));
    camYaw = freeYaw;
  }

  yards.sightline(camera.position,p);
  deform.setView(camera.position);
  forest.setView(camera.position);
  water.setView(camera);
  follow(p);
  contact.update(p, vehicle.state.yaw, vehicle.spec.kind, supportHeightAt(p.x, p.z), q);
}

const treadPoint = new THREE.Vector3();
function stampTracks(dt, truck) {
  const s = truck.state;
  const kind = truck.spec.kind;
  const w = treadPoint, treads = deform.treads;
  const layers = coating(truck);
  const travelSpeed = Math.hypot(s.vel.x, s.vel.z);
  treads.advance(truck === vehicle ? dt : 0, truck);
  for (let i = 0; i < truck.corners.length; i++) {
    const c = truck.corners[i];
    const radius = c.radius ?? truck.spec.restRadius;
    if (!s.grounded[i]) {
      treads.lift(i);
      collectClay(layers[i], null, 0, 0, dt);
      continue;
    }
    truck.wheelWorld(c, s.dz[i], s.steer * c.sd, w);
    const surf = surfaceAt(w.x, w.z);
    collectClay(layers[i], surf, travelSpeed, s.spinRate[i] * radius, dt);
    const yaw = s.yaw + s.steer * c.sd;
    // A continuous belt leaves one print per side, not seven copies.
    if (surf.id === 'water') treads.lift(i);
    else if (kind !== 'abrams' || Math.abs(c.xw) < .01) {
      treads.contact(i, w.x, w.z, yaw, kind, truck.spec.tireWidth, s.brake);
    }
    if (!surf.deform) continue;
    deform.stamp(w.x, w.z, Math.max(0.62, radius * 1.25), surf.id, kind, s.speed, dt, {
      yaw,
      slip: s.slip[i] || 0,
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
  const lift = (kind === 'water' ? 1.3 : .92) * (.62 + Math.random());
  sprayVel[idx].set((Math.random() - 0.5) * 3.5, lift + Math.random() * speed * .14, (Math.random() - 0.5) * 3.5);
  sprayVel[idx].addScaledVector(vehicle.state.vel,.18*Math.random());
  sprayLife[idx] = .32 + Math.random() * .23;
  sprayCol[idx * 4 + 3] = 1;
  if (kind === 'mud') {
    sprayCol[idx * 4] = 0.13; sprayCol[idx * 4 + 1] = 0.074; sprayCol[idx * 4 + 2] = 0.038;
  } else {
    sprayCol[idx * 4] = 0.55; sprayCol[idx * 4 + 1] = 0.72; sprayCol[idx * 4 + 2] = 0.76;
  }
}

function emitDust(dt) {
  const s = vehicle.state;
  const corners = vehicle.corners;
  const drop = vehicleInfo().dustDrop;
  const w = treadPoint;
  if (s.speed >= 0.6 || s.stuck) {
    for (let i = 0; i < corners.length; i++) {
      if (!s.grounded[i]) continue;
      const spin = Math.abs(s.slipVel[i]);
      if (s.speed < .6 && (spin < 1.2 || s.brake)) continue;
      const c = corners[i];
      vehicle.wheelWorld(c, s.dz[i], s.steer * c.sd, w);
      const surf = surfaceAt(w.x, w.z);
      if (surf.spray === 'dust' && (s.slip[i] || 0) < 0.55) {
        if (Math.random() > Math.min(.33, s.speed*.029)*dt*60) continue;
        const idx = dustCursor++ % dustCount;
        dustPos[idx * 3] = w.x + (Math.random() - 0.5) * 0.3;
        dustPos[idx * 3 + 1] = w.y - drop;
        dustPos[idx * 3 + 2] = w.z + (Math.random() - 0.5) * 0.3;
        dustVel[idx].set((Math.random() - 0.5) * 0.8, 0.4 + Math.random() * 0.8, (Math.random() - 0.5) * 0.8);
        dustLife[idx] = 0.7 + Math.random() * 0.5;
      } else if (Math.random() < 0.86 + Math.min(0.12, s.speed * 0.03) || (s.slip[i] || 0) > 0.6) {
        const river = surf.id === 'water';
        const sprayKind = river ? 'water' : 'mud';
        const origin = river ? .052 : w.y - drop * .79;
        emitSpray(w.x, origin, w.z, sprayKind, Math.max(spin, s.speed + (s.slip[i] || 0) * 4));
        if (s.speed > 2.2 && Math.random() < .62)
          emitSpray(w.x, origin, w.z, sprayKind, s.speed);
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
    sprayVel[i].y -= 9.81 * dt;
    sprayCol[i*4+3] = THREE.MathUtils.clamp(sprayLife[i]/.21,0,1);
    if (sprayLife[i] <= 0) sprayPos[i * 3 + 1] = -999;
  }
  sprayGeo.attributes.position.needsUpdate = true;
  sprayGeo.attributes.color.needsUpdate = true;
}

const dispatch = createDispatch(run,depots,transferCargo);
function transferCargo() {
  if(!ready || switching || !hudOn) return;
  const result = run.transfer(activeVehicle,vehicle.state);
  if (!result) return;
  fleet.get(activeVehicle).fit(run.cargo[activeVehicle]);
  dispatch.receipt(result);
  updateHud();
}

function updateHud() {
  camera.getWorldDirection(chartDir);
  dispatch.refresh(activeVehicle,vehicle,overview,chartDir);

  const s = vehicle.state;
  const spec = vehicle.spec;
  const speed = Math.hypot(s.vel.x,s.vel.z) * 3.6;
  const setText = (el, txt) => { if (el.textContent !== txt) el.textContent = txt; };
  setText(speedEl, String(Math.round(speed)));
  speedGauge(speed, spec.topSpeed * 3.6);
  const reverse = s.vel.x * Math.cos(s.yaw) - s.vel.z * Math.sin(s.yaw) < -.3;
  const mode = winch.state.pulling ? 'Pull' : winch.state.attached ? 'Winch' :
    s.autoHold ? 'Hold' : s.brake ? 'Brake' : s.stuck ? 'Stuck' : reverse ? 'Reverse' : s.lowRange ? 'Low' : 'Drive';
  setText(modeEl, mode);
  const surf = surfaceAt(s.pos.x,s.pos.z);
  const surface = s.waterDepth > 0 ? (s.deepWater ? 'Deep' : 'Water') :
    ({dirt:'Gravel', 'light-mud':'Wet soil', mud:'Mud', grass:'Grass', rock:'Rock'})[surf.id] || surf.id;
  setText(surfaceEl, surface);
  setText(depthEl, s.waterDepth > 0 ? s.waterDepth.toFixed(2) + ' m' : '');
  depthEl.classList.toggle('deep', s.deepWater);
  setText(compassEl, ['N','NE','E','SE','S','SW','W','NW'][Math.round(2 - s.yaw*4/Math.PI) & 7]);
  if (hudOn) drawChart(s, chartDir, overview);
  touchControls.setLowActive(!!s.lowRange);
  updateAimMarker();
  updateWinchHint();
  syncWinchUi();
  if (guide.hidden) return;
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
  if (activeVehicle === 'abrams') forest.hitTrees(vehicle.state, input);
  winch.update(input.winchPull, FIXED);
  forest.updateFalls(FIXED, shade.onFall);
  vehicle.step(FIXED, input);
  armorRigs.get(activeVehicle)?.aim(FIXED, keys);
  // Feed small, consistent cuts back to the suspension. Upload the affected
  // terrain and trail regions only once per rendered frame.
  stampTracks(FIXED, vehicle);
  const towed = winch.stepTowedVehicle(FIXED);
  if (towed) {
    fleet.get(towed.spec.kind).moved = true;
    stampTracks(FIXED, towed);
  }
}
let acc = 0;
let last = performance.now();
let frames = 0;
let fpsT = 0;
let fps = 0;

function updateCurrent(time) {
  const s = vehicle.state;
  const surf = surfaceAt(s.pos.x, s.pos.z);
  water.update(time, {
    x: s.pos.x, z: s.pos.z, yaw: s.yaw,
    width: activeVehicle === 'abrams' ? 1.88 : activeVehicle === 'k700' ? 1.6 : 1.24,
    reverse: s.vel.x * Math.cos(s.yaw) - s.vel.z * Math.sin(s.yaw) < 0,
    strength: surf.id === 'water' ? Math.min(1.25,s.speed * .34) : 0,
  });
}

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
      stepDrive();
      acc -= FIXED;
      steps++;
    }
    deform.updateMeshes();
    updateCurrent(now * .001);
    syncVisual();
    updateCamera(dt);
    emitDust(dt);
    if (winchMsgTimer > 0) {
      winchMsgTimer -= dt;
      if (winchMsgTimer <= 0 && winchMsgEl) winchMsgEl.hidden = true;
    }
    updateHud();
    frames++;
    fpsT += elapsed;
    if (fpsT > 0.5) {
      fps = frames / fpsT;
      frames = 0;
      fpsT = 0;
    }
  }
  if (ready) renderView();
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
    prepareFleet();
    applyVehicleChrome();
    setLoader('Lighting the valley');
    await surfacesReady();
    deform.treads.reset();
    syncVisual();
    camYaw = vehicleHeadingYaw();
    updateCamera(0.016);
    updateHud();
    ready = true;
    loaderEl.classList.add('done');
    window.__rover = {
      ready: true,
      // Headless checks measure the meshes used by this run, including the water.
      ...(manualFrames ? { testScene: scene } : {}),
      drawFrame() {
        updateCurrent(performance.now() * .001);
        updateHud();
        syncVisual();
        renderView();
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
          orbitYaw: camYaw,
          pivot: pivot.toArray(),
          viewDir: camera.getWorldDirection(new THREE.Vector3()).toArray(),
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
          autoHold: s.autoHold,
          dzSpread: Math.max(...s.dz) - Math.min(...s.dz),
          touch: touchControls.enabled,
          input: { ...input },
          vehicle: activeVehicle,
          mass:vehicle.mass, payload:vehicle.payload,
          cargo:{...run.cargo[activeVehicle]}, stocks:{...run.stock},
          depot:run.task(activeVehicle,s.pos).stop,

          wheelCount: s.dz.length,
          ...(manualFrames ? { film: coating(vehicle).map(v => v.toArray()) } : {}),
          velY: s.vel.y,
          spin: s.spin.slice(),
          spinRate: s.spinRate ? s.spinRate.slice() : [],
          heading: s.yaw,
          bodyPitch: new THREE.Euler().setFromQuaternion(s.quat, 'YXZ').z,
          surface: s.surface,
          waterDepth: s.waterDepth,
          deepWater: s.deepWater,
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
          winchTruck: winch.state.truck?.spec.kind ?? null,
          winchLength: winch.state.length,
          winchBlocked: winch.state.blocked,
          aimedTruck: aimedTruck?.spec.kind ?? null,
          winchMsg: winchMsgEl && !winchMsgEl.hidden ? winchMsgEl.textContent : '',
          winchTree: winch.state.tree ? { x: winch.state.tree.x, z: winch.state.tree.z } : null,
          aimedTree: aimedTree ? {
            x: aimedTree.x,
            z: aimedTree.z,
            dist: Math.hypot(aimedTree.x - s.pos.x, aimedTree.z - s.pos.z),
          } : null,
          forest: { ...forest.counts },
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
      landmarks: { ...depots, yard:depots.wood, landing, ford:{x:-18,z:46}, mud:{x:-22,z:100} },
      deformStats() { return deform.stats(); },
      toggleWinch() { toggleWinch(); return this.getState(); },
      nearestWinchTree() {
        const s = vehicle.state;
        const tree = forest.findWinchTree(s.pos.x, s.pos.z, WINCH_RANGE);
        return tree ? { x: tree.x, z: tree.z, dist: Math.hypot(tree.x - s.pos.x, tree.z - s.pos.z) } : null;
      },
      aimedWinchTree() {
        updateCamera(0.016);
        refreshWinchTarget();
        const tree = aimedTree;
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
          camps,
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
          const onRoad = clear < radius + .35;
          if (onRoad) {
            rocksOnRoad.push({
              archetype: rk.archetype, x: rk.x, z: rk.z, radius, clear,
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
          if (inCamp(x,z,pad)) return true;
          const hitTree = forest.collide(x, z, pad);
          if (hitTree.hit) return true;
          return false;
        };

        const invisibleWalls = [];
        const probeR = 0.38;
        for (const road of tracks.map((points,id) => ({points,id}))) {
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
        if (lowRangeLatch !== !!on) toggleLowRange();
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
          camYaw = yaw;
        }
        if (pitch != null) {
          camPitch = THREE.MathUtils.clamp(pitch, -.19, 1.48);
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
        updateCamera(0.016);
        if (!manualFrames) renderView();
      },
      setCamYaw(yaw) {
        if (yaw != null) camYaw = yaw;
        lastCamInput = performance.now();
        updateCamera(0.016);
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
        deform.treads.reset();
        if (!moveHome()) return;
        settleVehicle();
        camYaw = vehicleHeadingYaw();
        syncVisual();
        updateCamera(0.016);
      },
      teleport(x, z, yaw) {
        winch.detach();
        deform.treads.reset();
        vehicle.reset(x, z, yaw || 0);
        camYaw = vehicleHeadingYaw();
        syncVisual();
        updateCamera(0.016);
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
        for (const spec of [ROVER_SPEC, K700_SPEC]) {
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
            && vehicles.k700.peakMud > 0,
        };
      },
      headlightAudit() {
        let spots = 0;
        let parkedLights = 0;
        for(const [id,{lamps,lenses}] of fleet) {
          if(id===activeVehicle)continue;
          parkedLights+=lamps.filter(l=>l.visible).length;
          for(const lens of lenses.keys()) if(lens.emissiveIntensity>0)parkedLights++;
        }
        let spotIntensity = 0;
        let cones = 0;
        let visibleCones = 0;
        let glowMeshes = 0;
        const names = [];
        vehicleRoot.traverseVisible((obj) => {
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
          spots, parkedLights,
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
          mass:vehicle.mass, payload:vehicle.payload,
          cargo:{...run.cargo[activeVehicle]}, stocks:{...run.stock},
          depot:run.task(activeVehicle,s.pos).stop,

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
        return { map: 'river', ground: deform.stats(), render: { ...renderer.info.render } };
      },
      step(seconds = 1, keyList = []) {
        keys.clear();
        for (const c of keyList) keys.add(c);
        const n = Math.max(1, Math.round(seconds / FIXED));
        for (let i = 0; i < n; i++) {
          readInput();
          stepDrive();
          engineAudio.update(FIXED, audioDriveState());
        }
        deform.updateMeshes();
        syncVisual();
        updateCamera(0.016);
        updateHud();
        if (!manualFrames) renderView();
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
          stepDrive();
          engineAudio.update(FIXED, audioDriveState());
          if (i % 12 === 0 || i === n - 1) samples.push(this.getState());
        }
        deform.updateMeshes();
        updateCurrent(performance.now() * .001);
        keys.clear();
        switching = false;
        syncVisual();
        updateCamera(0.016);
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
