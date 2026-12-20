import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { createTerrain, heightAt, supportHeightAt, surfaceAt, setDeformSampler } from './terrain.js';
import { loadBobRocks } from './rocks.js';
import { upgradeRoverMaterials } from './materials.js';
import { collectRig, applyCornerPose, makeBrakeLines, updateBrakeLine } from './rig.js';
import { createVehicle, ROVER_SPEC, RACER_SPEC } from './physics.js';
import { prepareRacer, racerWheelLabels } from './racer.js';
import { normalAt } from './terrain.js';
import { isTouchPlayDevice, setupTouchControls } from './touch.js';
import { createDeformSystem } from './deform.js';
import { createObstacles, createLandmarks } from './obstacles.js';
import { createWater } from './water.js';
import { createEngineAudio } from './audio.js';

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
const engineAudio = createEngineAudio();

const touchPlay = isTouchPlayDevice();
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: !touchPlay,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.92;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = touchPlay ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0xcbb49a, 0.0048);

const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.08, 900);
camera.position.set(-8, 3.2, 7);

const hemi = new THREE.HemisphereLight(0xe7f0f8, 0x7a5c42, 0.72);
scene.add(hemi);

const sun = new THREE.DirectionalLight(0xffe2bc, 3.15);
sun.castShadow = true;
sun.shadow.mapSize.set(touchPlay ? 2048 : 4096, touchPlay ? 2048 : 4096);
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 70;
sun.shadow.camera.left = -14;
sun.shadow.camera.right = 14;
sun.shadow.camera.top = 14;
sun.shadow.camera.bottom = -14;
sun.shadow.bias = -0.00018;
sun.shadow.normalBias = 0.018;
sun.shadow.radius = 1.6;
scene.add(sun);
scene.add(sun.target);

const sky = new Sky();
sky.scale.setScalar(4500);
scene.add(sky);
const skyU = sky.material.uniforms;
skyU.turbidity.value = 5.2;
skyU.rayleigh.value = 1.85;
skyU.mieCoefficient.value = 0.006;
skyU.mieDirectionalG.value = 0.78;
const sunDir = new THREE.Vector3();
const elevation = THREE.MathUtils.degToRad(28);
const azimuth = THREE.MathUtils.degToRad(140);
sunDir.setFromSphericalCoords(1, Math.PI / 2 - elevation, azimuth);
skyU.sunPosition.value.copy(sunDir);

const pmrem = new THREE.PMREMGenerator(renderer);
const envRT = pmrem.fromScene(sky, 0.04);
scene.environment = envRT.texture;

const terrain = createTerrain(scene, touchPlay ? { segments: 192, textureSize: 1024 } : {});
const deform = createDeformSystem({ mobile: touchPlay });
setDeformSampler((x, z) => deform.sample(x, z));
deform.attach(scene, (x, z) => supportHeightAt(x, z) - deform.sample(x, z));
createObstacles(scene, supportHeightAt);
createLandmarks(scene, supportHeightAt);
const water = createWater(scene, (x, z) => supportHeightAt(x, z));
let vehicle = createVehicle(heightAt, normalAt, ROVER_SPEC, surfaceAt);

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

const headL = new THREE.SpotLight(0xfff1d2, 0, 28, 0.48, 0.4, 1.2);
const headR = headL.clone();
headL.castShadow = false;
scene.add(headL, headR, headL.target, headR.target);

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

const sprayCount = touchPlay ? 180 : 320;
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
const input = { throttle: 0, steer: 0, brake: 0, handbrake: false, lowRange: false };
let camMode = 0;
const CAM_NAMES = ['Chase', 'Orbit', 'Suspension', 'Free'];
let hudOn = true;
let orbitYaw = 0.7;
let orbitPitch = 0.28;
let orbitDist = 9.5;
let dragging = false;
let lastX = 0;
let lastY = 0;
const canvasPointers = new Map();
let pinchStartDist = 0;
let pinchStartOrbit = 9.5;
let touchControls = { enabled: false, getInput: () => ({ steer: 0, gas: false, rev: false, handbrake: false }), setLowActive() {} };
let freePos = new THREE.Vector3(-8, 3, 7);
let freeYaw = 0.6;
let freePitch = -0.12;
let ready = false;
let mats = {};
let rig = null;
let racerRig = null;
let racerSpec = RACER_SPEC;
let brakeMeshes = [];
let lowRangeLatch = false;
let brakeTick = 0;
let activeVehicle = 'rover';
let switching = false;
let loader = null;

const chasePos = new THREE.Vector3();
const chaseTarget = new THREE.Vector3();

const VEHICLES = {
  rover: {
    id: 'rover',
    title: 'IRONSTRIDER',
    subtitle: 'M.E.C. 6x6 proving ground',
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
    labels: racerWheelLabels(),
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
};

function vehicleInfo() {
  return VEHICLES[activeVehicle];
}

function setLoader(text) {
  loaderEl.querySelector('span').textContent = text;
}

function makeLoader() {
  if (!loader) {
    loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
  }
  return loader;
}

async function loadRover() {
  setLoader('Loading Ironstrider');
  const gltf = await makeLoader().loadAsync('./rover/rover.glb');
  zUp.add(gltf.scene);
  mats = upgradeRoverMaterials(gltf.scene);
  rig = collectRig(gltf.scene);
  brakeMeshes = makeBrakeLines(rig.rover);
  gltf.scene.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
}

async function loadRacer() {
  if (racerRig) return racerRig;
  setLoader('Loading #55 Racer');
  const gltf = await makeLoader().loadAsync('./rover/racer.glb');
  racerRig = prepareRacer(gltf.scene);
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

function applyVehicleChrome() {
  const info = vehicleInfo();
  titleEl.querySelector('strong').textContent = info.title;
  titleEl.querySelector('span').textContent = info.subtitle;
  document.title = activeVehicle === 'racer'
    ? '#55 Armored Racer — proving ground'
    : 'Ironstrider — M.E.C. Rover';
  for (const btn of switchEl.querySelectorAll('button')) {
    const on = btn.dataset.vehicle === activeVehicle;
    btn.classList.toggle('active', on);
    btn.setAttribute('aria-selected', on ? 'true' : 'false');
  }
  buildBars(info.labels);
}

function settleVehicle() {
  for (let i = 0; i < 90; i++) vehicle.step(FIXED, input);
  syncVisual();
}

async function switchVehicle(id) {
  if (!ready || switching || id === activeVehicle) return;
  if (id !== 'rover' && id !== 'racer') return;
  switching = true;
  for (const btn of switchEl.querySelectorAll('button')) btn.disabled = true;
  const prev = {
    x: vehicle.state.pos.x,
    z: vehicle.state.pos.z,
  };
  try {
    if (id === 'racer' && !racerRig) {
      loaderEl.classList.remove('done');
      setLoader('Loading #55 Racer');
    }
    if (id === 'racer') await loadRacer();
    activeVehicle = id;
    zUp.visible = id === 'rover';
    racerMount.visible = id === 'racer';
    vehicle = createVehicle(heightAt, normalAt, id === 'racer' ? racerSpec : ROVER_SPEC, surfaceAt);
    vehicle.reset(prev.x, prev.z);
    applyVehicleChrome();
    settleVehicle();
    engineAudio.setVehicle(id);
    updateCamera(0.016, true);
    updateHud();
  } catch (err) {
    console.error(err);
    setLoader('Failed to switch vehicle');
    loaderEl.classList.remove('done');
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
  let wheelSpeed = 0;
  const n = Math.max(1, s.spin.length);
  for (let i = 0; i < s.spin.length; i++) {
    const radius = vehicle.corners[i].radius != null ? vehicle.corners[i].radius : spec.restRadius;
    const rate = s.spinRate ? s.spinRate[i] : 0;
    wheelSpeed += Math.abs(rate) * radius;
  }
  wheelSpeed /= n;
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(s.quat);
  const grade = clamp01((0.96 - up.y) * 1.4);
  return {
    speed: s.speed,
    wheelSpeed,
    throttle: s.throttle,
    surface: s.surface,
    slip: s.slipAvg || 0,
    lowRange: s.lowRange,
    grade,
  };
}

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function resetRover() {
  vehicle.reset(vehicle.state.pos.x, vehicle.state.pos.z);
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
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(w, h);
}

function pointerDistance() {
  const pts = [...canvasPointers.values()];
  if (pts.length < 2) return 0;
  return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
}

function applyOrbitDelta(dx, dy) {
  if (camMode === 3) {
    freeYaw -= dx * 0.005;
    freePitch = THREE.MathUtils.clamp(freePitch - dy * 0.004, -1.2, 1.2);
  } else {
    orbitYaw -= dx * 0.005;
    orbitPitch = THREE.MathUtils.clamp(orbitPitch + dy * 0.004, -0.15, 1.15);
  }
}

function bindVehicleSwitch() {
  switchEl.addEventListener('pointerdown', (e) => { e.stopPropagation(); });
  switchEl.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-vehicle]');
    if (!btn) return;
    switchVehicle(btn.dataset.vehicle);
  });
}

function bindInput() {
  window.addEventListener('keydown', (e) => {
    keys.add(e.code);
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if (e.code === 'KeyC' && !e.repeat) cycleCamera();
    if (e.code === 'KeyH' && !e.repeat) toggleHud();
    if (e.code === 'KeyR' && !e.repeat) resetRover();
    if (e.code === 'KeyM' && !e.repeat) toggleMute();
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      if (!e.repeat) toggleLowRange();
    }
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));

  canvas.addEventListener('pointerdown', (e) => {
    canvasPointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try { canvas.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
    if (canvasPointers.size === 1) {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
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
  input.brake = keys.has('Space') ? 0 : 0;
  input.handbrake = keys.has('Space') || !!touch.handbrake;
  input.lowRange = lowRangeLatch;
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
      if ((brakeTick++ & 1) === 0) updateBrakeLine(brakeMeshes[i], pose.brake);
    }
    if (mats.Emit_Red) {
      mats.Emit_Red.emissiveIntensity = s.brake || s.handbrake ? 6.5 : 1.5;
    }
    if (mats.Emit_White) {
      mats.Emit_White.emissiveIntensity = 3.4;
    }
  } else if (racerRig) {
    racerRig.applyPose(s.dz, s.steer, s.spin);
  }
}

function updateCamera(dt, snap = false) {
  const info = vehicleInfo();
  const p = vehicle.state.pos;
  const q = vehicle.state.quat;
  const fwd = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q);

  if (camMode === 0) {
    const portrait = camera.aspect < 0.85;
    const chaseBack = (portrait ? info.chaseBackPortrait : info.chaseBack) + vehicle.state.speed * 0.12;
    const chaseLift = portrait ? info.chaseLiftPortrait : info.chaseLift;
    const back = fwd.clone().multiplyScalar(-chaseBack * (orbitDist / 9.5));
    back.applyAxisAngle(new THREE.Vector3(0, 1, 0), orbitYaw - 0.7);
    const desired = p.clone().add(back).add(new THREE.Vector3(0, chaseLift + (orbitPitch - 0.28) * 5.5, 0));
    const chaseAlpha = snap ? 1 : 1 - Math.exp(-dt * 3.2);
    chasePos.lerp(desired, chaseAlpha);
    chaseTarget.lerp(p.clone().add(fwd.clone().multiplyScalar(2.2)).add(new THREE.Vector3(0, info.chaseLookY, 0)), snap ? 1 : 1 - Math.exp(-dt * 4));
    const chaseGround = supportHeightAt(chasePos.x, chasePos.z);
    if (chasePos.y < chaseGround + 1.15) chasePos.y = chaseGround + 1.15;
    camera.position.copy(chasePos);
    camera.lookAt(chaseTarget);
  } else if (camMode === 1) {
    const cp = new THREE.Vector3(
      Math.sin(orbitYaw) * Math.cos(orbitPitch),
      Math.sin(orbitPitch),
      Math.cos(orbitYaw) * Math.cos(orbitPitch),
    ).multiplyScalar(orbitDist);
    camera.position.copy(p).add(cp).add(new THREE.Vector3(0, 0.6, 0));
    const orbitGround = supportHeightAt(camera.position.x, camera.position.z);
    if (camera.position.y < orbitGround + 0.85) camera.position.y = orbitGround + 0.85;
    camera.lookAt(p.x, p.y + info.lookY, p.z);
  } else if (camMode === 2) {
    const local = info.suspCam.clone();
    local.applyAxisAngle(new THREE.Vector3(0, 1, 0), orbitYaw - 0.7);
    local.y += (orbitPitch - 0.28) * 2.4;
    local.multiplyScalar(orbitDist / 9.5);
    local.applyQuaternion(q);
    const desired = p.clone().add(local);
    camera.position.lerp(desired, snap ? 1 : 1 - Math.exp(-dt * 5));
    const look = info.suspLook.clone().applyQuaternion(q).add(p);
    camera.lookAt(look);
  } else {
    const look = new THREE.Vector3(
      Math.sin(freeYaw) * Math.cos(freePitch),
      Math.sin(freePitch),
      Math.cos(freeYaw) * Math.cos(freePitch),
    );
    if (freePos.distanceTo(p) > 40) freePos.copy(p).add(new THREE.Vector3(-8, 3, 6));
    camera.position.copy(freePos);
    camera.lookAt(freePos.clone().add(look));
  }

  sun.position.copy(p).addScaledVector(sunDir, 40);
  sun.target.position.copy(p);
  sun.target.updateMatrixWorld();

  const headOriginL = info.headlights[0].clone().applyQuaternion(q).add(p);
  const headOriginR = info.headlights[1].clone().applyQuaternion(q).add(p);
  headL.position.copy(headOriginL);
  headR.position.copy(headOriginR);
  headL.target.position.copy(headOriginL).add(fwd.clone().multiplyScalar(12)).add(up.clone().multiplyScalar(-0.4));
  headR.target.position.copy(headOriginR).add(fwd.clone().multiplyScalar(12)).add(up.clone().multiplyScalar(-0.4));
  headL.intensity = 18;
  headR.intensity = 18;
}

function stampTracks(dt = 1 / 60) {
  const s = vehicle.state;
  const kind = vehicle.spec.kind;
  for (let i = 0; i < vehicle.corners.length; i++) {
    if (!s.grounded[i]) continue;
    const c = vehicle.corners[i];
    const w = new THREE.Vector3();
    vehicle.wheelWorld(c, s.dz[i], s.steer * c.sd, w);
    const surf = surfaceAt(w.x, w.z);
    if (!surf.deform) continue;
    const radius = c.radius != null ? c.radius : vehicle.spec.restRadius;
    deform.stamp(w.x, w.z, Math.max(0.58, radius * 1.05), surf.id, kind, Math.max(s.speed, 0.8), dt);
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
      if (surf.spray === 'dust') {
        if (Math.random() > 0.45) continue;
        const idx = dustCursor++ % dustCount;
        dustPos[idx * 3] = w.x + (Math.random() - 0.5) * 0.3;
        dustPos[idx * 3 + 1] = w.y - drop;
        dustPos[idx * 3 + 2] = w.z + (Math.random() - 0.5) * 0.3;
        dustVel[idx].set((Math.random() - 0.5) * 0.8, 0.4 + Math.random() * 0.8, (Math.random() - 0.5) * 0.8);
        dustLife[idx] = 0.7 + Math.random() * 0.5;
      } else if (Math.random() < 0.86 + Math.min(0.12, s.speed * 0.03)) {
        emitSpray(w.x, w.y - drop * 0.35, w.z, surf.spray, s.speed);
        if (s.speed > 2.2 && Math.random() < 0.55) {
          emitSpray(w.x, w.y - drop * 0.2, w.z, surf.spray, s.speed);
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
  modeEl.textContent = s.lowRange ? 'LOW RANGE' : 'DRIVE';
  if (surfaceEl) surfaceEl.textContent = (s.surface || 'dirt').toUpperCase();
  touchControls.setLowActive(!!s.lowRange);
  const bars = barsEl.children;
  const span = Math.max(0.001, spec.dzMax - spec.dzMin);
  for (let i = 0; i < bars.length; i++) {
    const t = (s.dz[i] - spec.dzMin) / span;
    const fill = bars[i].querySelector('i');
    fill.style.height = `${THREE.MathUtils.clamp(t, 0, 1) * 100}%`;
    fill.style.background = s.grounded[i] ? '#e07a2f' : '#7aa0b8';
  }
}

const FIXED = 1 / 120;
let acc = 0;
let last = performance.now();
let frames = 0;
let fpsT = 0;
let fps = 0;

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (ready) engineAudio.update(dt, audioDriveState());
  if (ready && !switching) {
    readInput();
    acc += dt;
    let steps = 0;
    while (acc >= FIXED && steps < 6) {
      vehicle.step(FIXED, input);
      acc -= FIXED;
      steps++;
    }
    stampTracks(dt);
    deform.updateMeshes();
    const surfNow = surfaceAt(vehicle.state.pos.x, vehicle.state.pos.z);
    water.update(now * 0.001, {
      x: vehicle.state.pos.x,
      z: vehicle.state.pos.z,
      strength: surfNow.id === 'water' ? Math.min(1.4, 0.25 + vehicle.state.speed * 0.12) : 0,
    });
    syncVisual();
    updateCamera(dt);
    emitDust(dt);
    updateHud();
    frames++;
    fpsT += dt;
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
  });
  bindInput();
  bindVehicleSwitch();
  bindAudioUnlock();
  engineAudio.load().catch(() => {});
  try {
    await loadRover();
    setLoader('Placing highland rocks');
    await loadBobRocks(scene, terrain.rocks, { mobile: touchPlay });
    settleVehicle();
    chasePos.copy(camera.position);
    ready = true;
    loaderEl.classList.add('done');
      window.__rover = {
      ready: true,
      getState() {
        const s = vehicle.state;
        return {
          x: s.pos.x, y: s.pos.y, z: s.pos.z,
          speed: s.speed,
          dz: s.dz.slice(),
          grounded: s.grounded.slice(),
          pitch: new THREE.Euler().setFromQuaternion(s.quat, 'YXZ').z,
          roll: new THREE.Euler().setFromQuaternion(s.quat, 'YXZ').x,
          cam: CAM_NAMES[camMode],
          yaw: orbitYaw,
          pitch: orbitPitch,
          dist: orbitDist,
          camX: camera.position.x,
          camY: camera.position.y,
          camZ: camera.position.z,
          fps,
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
          audio: engineAudio.getState(),
        };
      },
      unlockAudio() {
        return engineAudio.unlock();
      },
      setMuted(muted) {
        engineAudio.setMuted(muted);
        syncMuteButton();
        return engineAudio.getState();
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
        if (yaw != null) orbitYaw = yaw;
        if (pitch != null) orbitPitch = pitch;
        if (dist != null) orbitDist = dist;
      },
      async setVehicle(id) {
        await switchVehicle(id);
        return this.getState();
      },
      reset() { vehicle.reset(0, 0); syncVisual(); updateCamera(0.016, true); },
      teleport(x, z) { vehicle.reset(x, z); syncVisual(); updateCamera(0.016, true); },
      sampleDeform(x, z) {
        return {
          depth: deform.sample(x, z),
          rut: deform.rutDepth(x, z),
          wet: deform.wetness(x, z),
          surface: surfaceAt(x, z).id,
        };
      },
      step(seconds = 1, keyList = []) {
        keys.clear();
        for (const c of keyList) keys.add(c);
        const n = Math.max(1, Math.round(seconds / FIXED));
        for (let i = 0; i < n; i++) {
          readInput();
          vehicle.step(FIXED, input);
          stampTracks(FIXED);
          engineAudio.update(FIXED, audioDriveState());
        }
        deform.updateMeshes();
        syncVisual();
        updateCamera(0.016, true);
        updateHud();
        renderer.render(scene, camera);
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
          vehicle.step(FIXED, input);
          stampTracks(FIXED);
          engineAudio.update(FIXED, audioDriveState());
          if (i % 12 === 0 || i === n - 1) samples.push(this.getState());
        }
        deform.updateMeshes();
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

requestAnimationFrame(frame);
boot();
