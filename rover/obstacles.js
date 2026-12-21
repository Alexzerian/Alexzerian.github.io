import * as THREE from 'three';
import { sawmill, bridgeWorks, wayfinding } from './yard.js';

function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function noise2(x, y) {
  const xi = Math.floor(x),
    yi = Math.floor(y);
  const xf = x - xi,
    yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi),
    b = hash2(xi + 1, yi),
    c = hash2(xi, yi + 1),
    d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y, oct = 5) {
  let v = 0,
    a = 0.5,
    f = 1;
  for (let i = 0; i < oct; i++) {
    v += a * noise2(x * f, y * f);
    f *= 2.03;
    a *= 0.5;
  }
  return v;
}

function makeCanvas(size, paint, srgb = true) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  paint(img.data, size);
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function barkMap() {
  return makeCanvas(512, (data, n) => {
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const grain = fbm(x * 0.035, y * 0.18, 5);
        const ridge = Math.abs(noise2(x * 0.08, y * 0.42) - 0.5) * 2;
        const crack = Math.pow(Math.abs(noise2(x * 0.16, y * 0.03) - 0.5) * 2, 5);
        const i = (y * n + x) * 4;
        data[i] = (0.26 + grain * 0.14 - ridge * 0.06 - crack * 0.08) * 255;
        data[i + 1] = (0.16 + grain * 0.08 - ridge * 0.04 - crack * 0.05) * 255;
        data[i + 2] = (0.09 + grain * 0.04 - crack * 0.02) * 255;
        data[i + 3] = 255;
      }
    }
  });
}

function woodEndMap() {
  return makeCanvas(256, (data, n) => {
    const cx = n * 0.5,
      cy = n * 0.5;
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const dx = x - cx,
          dy = y - cy;
        const r = Math.hypot(dx, dy) / (n * 0.48);
        const ring = 0.5 + 0.5 * Math.sin(r * 28 + fbm(x * 0.04, y * 0.04, 3) * 2);
        const i = (y * n + x) * 4;
        data[i] = (0.46 + ring * 0.12) * 255;
        data[i + 1] = (0.32 + ring * 0.08) * 255;
        data[i + 2] = (0.18 + ring * 0.04) * 255;
        data[i + 3] = 255;
      }
    }
  });
}

function plankMap() {
  return makeCanvas(512, (data, n) => {
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const board = Math.floor(y / 28);
        const seam = y % 28 < 2.2 ? 0.48 : 1;
        const grain = fbm(x * 0.08, board * 2.4, 4);
        const knot = Math.pow(Math.max(0, noise2(x * 0.05, board * 1.7) - 0.72) / 0.28, 1.6);
        const i = (y * n + x) * 4;
        data[i] = (0.4 + grain * 0.12 - knot * 0.1) * seam * 255;
        data[i + 1] = (0.28 + grain * 0.08 - knot * 0.07) * seam * 255;
        data[i + 2] = (0.16 + grain * 0.04) * seam * 255;
        data[i + 3] = 255;
      }
    }
  });
}

const LOGS = [
  { x: -8.4, z: 7.6, yaw: 0.18, length: 7.4, radius: 0.42 },
  { x: -9.6, z: 8.6, yaw: 0.16, length: 7.1, radius: 0.38 },
  { x: -8.2, z: 7.8, yaw: 0.2, length: 6.8, radius: 0.36 },
  { x: 11.3, z: -5.9, yaw: 1.22, length: 6.4, radius: 0.4 },
  { x: 12.1, z: -6.6, yaw: 1.18, length: 6.0, radius: 0.36 },
  { x: 31.4, z: -20.1, yaw: 0.42, length: 7.6, radius: 0.44 },
  { x: 33.8, z: -18.4, yaw: 0.38, length: 7.2, radius: 0.4 },
  { x: 30.7, z: -21.1, yaw: 0.46, length: 6.8, radius: 0.38 },
  { x: 41.6, z: -26.3, yaw: -0.7, length: 5.8, radius: 0.34 },
  { x: 20.8, z: 13.4, yaw: 0.55, length: 6.2, radius: 0.33 },
  { x: 46.1, z: 4.7, yaw: -0.3, length: 5.6, radius: 0.32 },
  { x: -21.4, z: -33.6, yaw: 1.05, length: 6.8, radius: 0.36 },
  { x: -36.2, z: 8.8, yaw: 0.22, length: 5.4, radius: 0.31 },
  { x: 48.9, z: 32.1, yaw: 0.8, length: 6.0, radius: 0.34 },
  { x: -6.2, z: -18.4, yaw: 0.12, length: 5.2, radius: 0.3 },
];

const BRIDGE = { x: 16.5, z: -44.2, yaw: 0, w: 5.8, length: 12.2, height: 0.82 };

function rot2(x, z, yaw) {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return { x: x * c - z * s, z: x * s + z * c };
}

// Solid scenery uses fixed world heights. Never feed the raised contact surface
// back into the mesh placement, or deformation can lift a bridge or a log twice.
const DECK_HALF = BRIDGE.length / 2;
const RAMP = 4.25;
let deckTop;
export function fitObstacles(ground) {
  const { x, z, w, height } = BRIDGE;
  deckTop = ground(x, z) + height;
  for (const dx of [-w / 2, 0, w / 2]) {
    for (const dz of [-DECK_HALF, DECK_HALF]) {
      deckTop = Math.max(deckTop, ground(x + dx, z + dz) + 0.14);
    }
  }
  for (const log of LOGS) {
    log.cos = Math.cos(log.yaw);
    log.sin = Math.sin(log.yaw);
    const at = (u) => ground(log.x + u * log.cos, log.z - u * log.sin);
    const h = log.length / 2;
    log.slope = (at(h) - at(-h)) / log.length;
    log.y = at(0) - 0.22 * log.radius;
    // Seat both ends in the ground even on a convex bank.
    for (let j = -4; j <= 4; j++) {
      const u = (h * j) / 4;
      log.y = Math.min(log.y, at(u) - u * log.slope + 0.32 * log.radius);
    }
  }
}

function logHeight(log, x, z, ground) {
  const dx = x - log.x,
    dz = z - log.z;
  if (Math.abs(dx) > log.length * 0.5 + log.radius || Math.abs(dz) > log.length * 0.5 + log.radius) return ground;
  // A Three.js positive Y rotation sends local +X toward negative world Z.
  const u = dx * log.cos - dz * log.sin;
  if (Math.abs(u) > log.length * 0.5) return ground;
  const lateral = dx * log.sin + dz * log.cos;
  const r = log.radius * (0.95 + (0.1 * u) / log.length);
  if (Math.abs(lateral) >= r) return ground;
  return log.y + u * log.slope + Math.sqrt(Math.max(0, r * r - lateral * lateral));
}

export function onBridge(x, z) {
  return Math.abs(x - BRIDGE.x) <= BRIDGE.w * 0.48 && Math.abs(z - BRIDGE.z) <= DECK_HALF;
}

function bridgeHeight(x, z, ground) {
  const v = Math.abs(z - BRIDGE.z);
  const u = Math.abs(x - BRIDGE.x);
  if (v >= DECK_HALF + RAMP || u >= BRIDGE.w * 0.5 + 0.55) return ground;
  const width = 1 - THREE.MathUtils.smoothstep(u, BRIDGE.w * 0.48, BRIDGE.w * 0.5 + 0.55);
  const length = 1 - THREE.MathUtils.smoothstep(v, DECK_HALF, DECK_HALF + RAMP);
  return THREE.MathUtils.lerp(ground, deckTop, width * length);
}

// The soil forms the approaches. Keep it below the visible planks and logs.
export function terrainBed(x, z, ground) {
  const approach = bridgeHeight(x, z, ground);
  const inset = THREE.MathUtils.smoothstep(DECK_HALF + 0.16 - Math.abs(z - BRIDGE.z), 0, 1.2);
  return Math.max(ground, approach - inset * 0.22);
}

export const SIGN_POSTS = [
  { x: 11.4, z: 9.1, r: 0.1 },
  { x: 40.5, z: 19.5, r: 0.1 },
  { x: 10.0, z: -36.5, r: 0.1 },
  { x: -1.2, z: -38.8, r: 0.1 },
  { x: -26.1, z: -31.7, r: 0.1 },
  { x: -34.9, z: 11.3, r: 0.1 },
  { x: 30.2, z: -18.4, r: 0.1 },
  { x: -4.8, z: -8.2, r: 0.1 },
];

const MILL = { x: 36, z: -24, hx: 3.7, hz: 2.6 };
const CHIMNEY = { x: 38.4, z: -25.4, r: 0.38 };

function railPosts() {
  const posts = [];
  for (const side of [-1, 1]) {
    const ox = Math.cos(BRIDGE.yaw) * side * (BRIDGE.w * 0.5 - 0.08);
    const oz = -Math.sin(BRIDGE.yaw) * side * (BRIDGE.w * 0.5 - 0.08);
    for (const end of [-1, 1]) {
      const along = end * (BRIDGE.length * 0.46);
      posts.push({
        x: BRIDGE.x + ox - Math.sin(BRIDGE.yaw) * along,
        z: BRIDGE.z + oz - Math.cos(BRIDGE.yaw) * along,
        r: 0.12,
      });
    }
  }
  return posts;
}

export const BRIDGE_POSTS = railPosts();

function pushCircle(x, z, radius, cx, cz, cr) {
  const dx = x - cx;
  const dz = z - cz;
  const d = Math.hypot(dx, dz);
  const min = radius + cr;
  if (d < min - 1e-4 && d > 1e-4) {
    const push = (min - d) / d;
    return { x: x + dx * push, z: z + dz * push, hit: true };
  }
  if (d <= 1e-4) return { x: x + min, z, hit: true };
  return { x, z, hit: false };
}

function pushBox(x, z, radius, box) {
  const local = rot2(x - box.x, z - box.z, box.yaw);
  const hx = box.hx + radius;
  const hz = box.hz + radius;
  if (Math.abs(local.x) >= hx || Math.abs(local.z) >= hz) return { x, z, hit: false };
  const px = hx - Math.abs(local.x);
  const pz = hz - Math.abs(local.z);
  let lx = local.x;
  let lz = local.z;
  if (px < pz) lx = Math.sign(local.x || 1) * hx;
  else lz = Math.sign(local.z || 1) * hz;
  const world = rot2(lx, lz, -box.yaw);
  return { x: box.x + world.x, z: box.z + world.z, hit: true };
}

export function obstacleHeight(x, z, ground) {
  let h = ground;
  for (const log of LOGS) h = Math.max(h, logHeight(log, x, z, ground));
  h = Math.max(h, bridgeHeight(x, z, ground));
  return h;
}

export function collideObstacles(x, z, radius = 1.3) {
  let nx = x;
  let nz = z;
  let hit = false;
  const apply = (next) => {
    if (next.hit) {
      nx = next.x;
      nz = next.z;
      hit = true;
    }
  };
  // Fallen logs are roll-over height obstacles via obstacleHeight / logHeight.
  for (const post of SIGN_POSTS) apply(pushCircle(nx, nz, radius, post.x, post.z, post.r));
  for (const post of BRIDGE_POSTS) apply(pushCircle(nx, nz, radius, post.x, post.z, post.r));
  apply(pushCircle(nx, nz, radius, CHIMNEY.x, CHIMNEY.z, CHIMNEY.r));
  apply(pushBox(nx, nz, radius, { x: MILL.x, z: MILL.z, yaw: 0, hx: MILL.hx, hz: MILL.hz }));
  for (const side of [-1, 1]) {
    apply(
      pushBox(nx, nz, radius * 0.55, {
        x: BRIDGE.x + Math.cos(BRIDGE.yaw) * side * (BRIDGE.w * 0.5 - 0.08),
        z: BRIDGE.z - Math.sin(BRIDGE.yaw) * side * (BRIDGE.w * 0.5 - 0.08),
        yaw: BRIDGE.yaw,
        hx: 0.08,
        hz: BRIDGE.length * 0.5,
      })
    );
  }
  return { x: nx, z: nz, hit };
}

export function getCollisionAudit() {
  return {
    logs: LOGS.map((l) => ({ x: l.x, z: l.z, r: l.radius })),
    signs: SIGN_POSTS,
    bridgePosts: BRIDGE_POSTS,
    mill: MILL,
    bridge: BRIDGE,
  };
}

function makeLogGeometry(log) {
  const radial = 32;
  const segs = 24;
  const geo = new THREE.CylinderGeometry(log.radius * 0.9, log.radius, log.length, radial, segs, false);
  geo.rotateZ(Math.PI / 2);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const along = v.x / log.length + 0.5;
    const ang = Math.atan2(v.z, v.y);
    const n = fbm(along * 4.2 + log.x, ang * 1.8 + log.z, 4);
    const ridge = Math.sin(ang * 7.0 + along * 9.0) * 0.028;
    const fissure = Math.pow(0.5 + 0.5 * Math.cos(ang * 13 + 2.1 * n + along * 4), 4);
    const knot = Math.pow(Math.max(0, noise2(along * 6.0 + log.z, ang * 1.4) - 0.62) / 0.38, 1.4);
    const rScale = 1 + (n - 0.5) * 0.16 + ridge + knot * 0.08 - fissure * 0.042;
    v.y *= rScale;
    v.z *= rScale;
    v.y += v.x * log.slope + Math.sin(along * 6.0 + log.yaw) * 0.015;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

function addLog(group, log, logMat, endMat) {
  const mesh = new THREE.Mesh(makeLogGeometry(log), logMat);
  mesh.name = 'FallenLog';
  const y = log.y;
  mesh.position.set(log.x, y, log.z);
  mesh.rotation.y = log.yaw;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  // Broken branch collars follow the log's local axis and its bank angle.
  const detail = new THREE.Group();
  detail.position.copy(mesh.position);
  detail.quaternion.copy(mesh.quaternion);
  for (let j = 0; j < 3; j++) {
    const u = log.length * (j - 1) * 0.274;
    const side = j % 2 ? 1 : -1;
    const stump = new THREE.Mesh(
      new THREE.CylinderGeometry(log.radius * 0.121, log.radius * 0.23, log.radius * 0.51, 7),
      logMat
    );
    stump.position.set(u, u * log.slope + 0.47 * log.radius, side * log.radius * 0.876);
    stump.rotation.x = side * 1.071;
    detail.add(stump);
  }
  group.add(detail);
  for (const side of [-1, 1]) {
    const cap = new THREE.Mesh(new THREE.CircleGeometry(log.radius * (side > 0 ? 0.89 : 0.791), 30), endMat);
    const ox = Math.cos(log.yaw) * side * (log.length * 0.5 + 0.004);
    const oz = -Math.sin(log.yaw) * side * (log.length * 0.5 + 0.004);
    cap.position.set(log.x + ox, y + side * log.length * 0.5 * log.slope, log.z + oz);
    cap.rotation.y = log.yaw + (side > 0 ? Math.PI / 2 : -Math.PI / 2);
    cap.castShadow = true;
    group.add(cap);
  }
}

export function createObstacles(scene, supportHeightAt) {
  const group = new THREE.Group();
  group.name = 'Obstacles';
  const bark = barkMap();
  const ends = woodEndMap();
  const plank = plankMap();

  const logMat = new THREE.MeshStandardMaterial({
    map: bark,
    roughness: 0.9,
    metalness: 0.02,
    envMapIntensity: 0.28,
  });
  const endMat = new THREE.MeshStandardMaterial({
    map: ends,
    roughness: 0.82,
    metalness: 0.02,
    envMapIntensity: 0.24,
  });
  const plankMat = new THREE.MeshStandardMaterial({
    map: plank,
    roughness: 0.78,
    metalness: 0.02,
    envMapIntensity: 0.3,
  });

  for (const log of LOGS) addLog(group, log, logMat, endMat);

  const deckY = deckTop - 0.05; // 10 cm planks are centred on the mesh origin.
  const plankCount = 16;
  for (let i = 0; i < plankCount; i++) {
    const along = -BRIDGE.length * 0.5 + (i + 0.5) * (BRIDGE.length / plankCount);
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(BRIDGE.w * 0.96, 0.1, BRIDGE.length / plankCount - 0.04),
      plankMat
    );
    const ox = -Math.sin(BRIDGE.yaw) * along;
    const oz = -Math.cos(BRIDGE.yaw) * along;
    board.name = `BridgeDeck_${i}`;
    board.position.set(BRIDGE.x + ox, deckY, BRIDGE.z + oz);
    board.rotation.y = BRIDGE.yaw;
    board.castShadow = true;
    board.receiveShadow = true;
    group.add(board);
  }
  bridgeWorks(group, BRIDGE, deckTop, plankMat);
  sawmill(group, MILL, supportHeightAt(MILL.x, MILL.z), plankMat);

  scene.add(group);
  return { group, logs: LOGS, bridge: BRIDGE };
}

export function createLandmarks(scene, supportHeightAt) {
  const group = new THREE.Group();
  group.name = 'Landmarks';
  const marks = SIGN_POSTS.map((post, i) => ({
    ...post,
    color: [0x6a3d22, 0x3a2a18, 0x3d5a46, 0x3d6a86, 0x8a8174, 0xdde6ee, 0xc45a22, 0xd08a4c][i],
    label: ['MUD ROAD', 'BOG', 'BRIDGE', 'FORD', 'RIDGE', 'SNOW', 'SAWMILL', 'YARD'][i],
    yaw: [0.15, 1.15, 1.72, 1.57, -0.55, 2.55, 0.5, 0.4][i],
  }));

  wayfinding(group, marks, supportHeightAt);
  scene.add(group);
  return group;
}
