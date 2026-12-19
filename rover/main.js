import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { Sky } from 'three/addons/objects/Sky.js';
import { createTerrain, heightAt } from './terrain.js';
import { loadBobRocks } from './rocks.js';
import { upgradeRoverMaterials } from './materials.js';
import { collectRig, applyCornerPose, makeBrakeLines, updateBrakeLine, CORNERS } from './rig.js';
import { createVehicle } from './physics.js';
import { normalAt } from './terrain.js';
import { isTouchPlayDevice, setupTouchControls } from './touch.js';

const canvas = document.getElementById('view');
const loaderEl = document.getElementById('loader');
const hudEl = document.getElementById('hud');
const speedEl = document.getElementById('speed');
const modeEl = document.getElementById('mode');
const camEl = document.getElementById('cam');
const barsEl = document.getElementById('bars');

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
const vehicle = createVehicle(heightAt, normalAt);

const vehicleRoot = new THREE.Group();
vehicleRoot.name = 'VehicleRoot';
scene.add(vehicleRoot);
const zUp = new THREE.Group();
zUp.rotation.x = -Math.PI / 2;
vehicleRoot.add(zUp);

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
let brakeMeshes = [];
let lowRangeLatch = false;
let brakeTick = 0;

const chasePos = new THREE.Vector3();
const chaseTarget = new THREE.Vector3();

function setLoader(text) {
  loaderEl.querySelector('span').textContent = text;
}

async function loadRover() {
  setLoader('Loading Ironstrider');
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync('./rover/rover.glb');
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

function cycleCamera() {
  camMode = (camMode + 1) % CAM_NAMES.length;
  camEl.textContent = CAM_NAMES[camMode];
}

function toggleHud() {
  hudOn = !hudOn;
  hudEl.classList.toggle('hidden', !hudOn);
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

function bindInput() {
  window.addEventListener('keydown', (e) => {
    keys.add(e.code);
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if (e.code === 'KeyC' && !e.repeat) cycleCamera();
    if (e.code === 'KeyH' && !e.repeat) toggleHud();
    if (e.code === 'KeyR' && !e.repeat) resetRover();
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
}

function updateCamera(dt, snap = false) {
  const p = vehicle.state.pos;
  const q = vehicle.state.quat;
  const fwd = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(q);

  if (camMode === 0) {
    const portrait = camera.aspect < 0.85;
    const chaseBack = (portrait ? 11.6 : 8.2) + vehicle.state.speed * 0.12;
    const chaseLift = portrait ? 3.7 : 3.1;
    const back = fwd.clone().multiplyScalar(-chaseBack * (orbitDist / 9.5));
    back.applyAxisAngle(new THREE.Vector3(0, 1, 0), orbitYaw - 0.7);
    const desired = p.clone().add(back).add(new THREE.Vector3(0, chaseLift + (orbitPitch - 0.28) * 5.5, 0));
    const chaseAlpha = snap ? 1 : 1 - Math.exp(-dt * 3.2);
    chasePos.lerp(desired, chaseAlpha);
    chaseTarget.lerp(p.clone().add(fwd.clone().multiplyScalar(2.2)).add(new THREE.Vector3(0, 0.8, 0)), snap ? 1 : 1 - Math.exp(-dt * 4));
    camera.position.copy(chasePos);
    camera.lookAt(chaseTarget);
  } else if (camMode === 1) {
    const cp = new THREE.Vector3(
      Math.sin(orbitYaw) * Math.cos(orbitPitch),
      Math.sin(orbitPitch),
      Math.cos(orbitYaw) * Math.cos(orbitPitch),
    ).multiplyScalar(orbitDist);
    camera.position.copy(p).add(cp).add(new THREE.Vector3(0, 0.6, 0));
    camera.lookAt(p.x, p.y + 0.7, p.z);
  } else if (camMode === 2) {
    // Low outboard view of the front-left wheel well. Blender +Y (left) is local -Z.
    // Low outboard view into the front-left wheel well.
    const local = new THREE.Vector3(2.05, -0.35, -3.85);
    local.applyAxisAngle(new THREE.Vector3(0, 1, 0), orbitYaw - 0.7);
    local.y += (orbitPitch - 0.28) * 2.4;
    local.multiplyScalar(orbitDist / 9.5);
    local.applyQuaternion(q);
    const desired = p.clone().add(local);
    camera.position.lerp(desired, snap ? 1 : 1 - Math.exp(-dt * 5));
    const look = new THREE.Vector3(1.25, -0.18, -0.72).applyQuaternion(q).add(p);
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

  const headOriginL = new THREE.Vector3(2.35, 0.36, -0.70).applyQuaternion(q).add(p);
  const headOriginR = new THREE.Vector3(2.35, 0.36, 0.70).applyQuaternion(q).add(p);
  headL.position.copy(headOriginL);
  headR.position.copy(headOriginR);
  headL.target.position.copy(headOriginL).add(fwd.clone().multiplyScalar(12)).add(up.clone().multiplyScalar(-0.4));
  headR.target.position.copy(headOriginR).add(fwd.clone().multiplyScalar(12)).add(up.clone().multiplyScalar(-0.4));
  headL.intensity = 18;
  headR.intensity = 18;
}

function emitDust(dt) {
  const s = vehicle.state;
  if (s.speed < 0.6) return;
  for (let i = 0; i < CORNERS.length; i++) {
    if (!s.grounded[i] || Math.random() > 0.45) continue;
    const c = rig.corners[i];
    const w = new THREE.Vector3();
    vehicle.wheelWorld(c, s.dz[i], s.steer * c.sd, w);
    const idx = dustCursor++ % dustCount;
    dustPos[idx * 3] = w.x + (Math.random() - 0.5) * 0.3;
    dustPos[idx * 3 + 1] = w.y - 0.42;
    dustPos[idx * 3 + 2] = w.z + (Math.random() - 0.5) * 0.3;
    dustVel[idx].set((Math.random() - 0.5) * 0.8, 0.4 + Math.random() * 0.8, (Math.random() - 0.5) * 0.8);
    dustLife[idx] = 0.7 + Math.random() * 0.5;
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
}

function updateHud() {
  const s = vehicle.state;
  speedEl.innerHTML = `${(s.speed * 3.6).toFixed(0)}<small>km/h</small>`;
  modeEl.textContent = s.lowRange ? 'LOW RANGE' : 'DRIVE';
  touchControls.setLowActive(!!s.lowRange);
  const bars = barsEl.children;
  for (let i = 0; i < 6; i++) {
    const t = (s.dz[i] - (-0.15)) / (0.22 - (-0.15));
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
  if (ready) {
    readInput();
    acc += dt;
    let steps = 0;
    while (acc >= FIXED && steps < 6) {
      vehicle.step(FIXED, input);
      acc -= FIXED;
      steps++;
    }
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

function buildBars() {
  const labels = ['FL', 'FR', 'ML', 'MR', 'RL', 'RR'];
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
  try {
    await loadRover();
    setLoader('Placing highland rocks');
    await loadBobRocks(scene, terrain.rocks);
    // Settle suspension on the spawn pad.
    for (let i = 0; i < 90; i++) vehicle.step(FIXED, input);
    syncVisual();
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
        };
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
      reset() { vehicle.reset(0, 0); syncVisual(); },
      teleport(x, z) { vehicle.reset(x, z); syncVisual(); },
      step(seconds = 1, keyList = []) {
        keys.clear();
        for (const c of keyList) keys.add(c);
        const n = Math.max(1, Math.round(seconds / FIXED));
        for (let i = 0; i < n; i++) {
          readInput();
          vehicle.step(FIXED, input);
        }
        syncVisual();
        updateCamera(0.016, true);
        updateHud();
        renderer.render(scene, camera);
        keys.clear();
        return this.getState();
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
