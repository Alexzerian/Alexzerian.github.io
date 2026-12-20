import * as THREE from 'three';

function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function noise2(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi), b = hash2(xi + 1, yi), c = hash2(xi, yi + 1), d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y, oct = 5) {
  let v = 0, a = 0.5, f = 1;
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
    const cx = n * 0.5, cy = n * 0.5;
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const dx = x - cx, dy = y - cy;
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
        const seam = (y % 28) < 2.2 ? 0.48 : 1;
        const grain = fbm(x * 0.08, board * 2.4, 4);
        const knot = Math.pow(Math.max(0, noise2(x * 0.05, board * 1.7) - 0.72) / 0.28, 1.6);
        const i = (y * n + x) * 4;
        data[i] = (0.40 + grain * 0.12 - knot * 0.1) * seam * 255;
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
  { x: -7.2, z: 8.8, yaw: 0.20, length: 6.8, radius: 0.36 },
  { x: 9.8, z: -6.4, yaw: 1.22, length: 6.4, radius: 0.40 },
  { x: 10.8, z: -5.4, yaw: 1.18, length: 6.0, radius: 0.36 },
  { x: 32.4, z: -20.6, yaw: 0.42, length: 7.6, radius: 0.44 },
  { x: 34.8, z: -21.4, yaw: 0.38, length: 7.2, radius: 0.40 },
  { x: 33.2, z: -22.6, yaw: 0.46, length: 6.8, radius: 0.38 },
  { x: 41.6, z: -26.8, yaw: -0.7, length: 5.8, radius: 0.34 },
  { x: 22.8, z: 6.4, yaw: 0.55, length: 6.2, radius: 0.33 },
  { x: 48.6, z: 12.2, yaw: -0.3, length: 5.6, radius: 0.32 },
  { x: -18.4, z: -28.6, yaw: 1.05, length: 6.8, radius: 0.36 },
  { x: -36.2, z: 8.8, yaw: 0.22, length: 5.4, radius: 0.31 },
  { x: 54.4, z: 32.6, yaw: 0.8, length: 6.0, radius: 0.34 },
  { x: -6.2, z: -18.4, yaw: 0.12, length: 5.2, radius: 0.30 },
];

const BRIDGE = { x: 16.5, z: -44.2, yaw: Math.PI / 2, w: 4.2, length: 12.2, height: 0.82 };

function rot2(x, z, yaw) {
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return { x: x * c - z * s, z: x * s + z * c };
}

function logHeight(log, x, z, ground) {
  const local = rot2(x - log.x, z - log.z, -log.yaw);
  if (Math.abs(local.x) > log.length * 0.5) return ground;
  const d = Math.abs(local.z);
  if (d >= log.radius) return ground;
  const buried = log.radius * 0.22;
  const top = ground - buried + Math.sqrt(Math.max(0, log.radius * log.radius - d * d));
  return Math.max(ground, top);
}

function bridgeHeight(x, z, ground) {
  const local = rot2(x - BRIDGE.x, z - BRIDGE.z, -BRIDGE.yaw);
  if (Math.abs(local.x) > BRIDGE.w * 0.5 || Math.abs(local.z) > BRIDGE.length * 0.5) return ground;
  const edge = Math.min(BRIDGE.w * 0.5 - Math.abs(local.x), BRIDGE.length * 0.5 - Math.abs(local.z));
  const lip = THREE.MathUtils.smoothstep(edge, 0, 0.28);
  return Math.max(ground, ground + BRIDGE.height * lip);
}

export const SIGN_POSTS = [
  { x: 12.4, z: 3.6, r: 0.16 },
  { x: 50.5, z: 18.4, r: 0.16 },
  { x: 22.4, z: -38.6, r: 0.16 },
  { x: -4.2, z: -38.8, r: 0.16 },
  { x: -28.6, z: -24.2, r: 0.16 },
  { x: -36.4, z: 14.8, r: 0.16 },
  { x: 30.2, z: -18.4, r: 0.16 },
  { x: -4.8, z: -8.2, r: 0.16 },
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
        r: 0.16,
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
  if (d < min && d > 1e-4) {
    const push = (min - d) / d;
    return { x: x + dx * push, z: z + dz * push, hit: true };
  }
  if (d <= 1e-4) return { x: x + min, z, hit: true };
  return { x, z, hit: false };
}

function pushBox(x, z, radius, box) {
  const local = rot2(x - box.x, z - box.z, -box.yaw);
  const hx = box.hx + radius;
  const hz = box.hz + radius;
  if (Math.abs(local.x) >= hx || Math.abs(local.z) >= hz) return { x, z, hit: false };
  const px = hx - Math.abs(local.x);
  const pz = hz - Math.abs(local.z);
  let lx = local.x;
  let lz = local.z;
  if (px < pz) lx = Math.sign(local.x || 1) * hx;
  else lz = Math.sign(local.z || 1) * hz;
  const world = rot2(lx, lz, box.yaw);
  return { x: box.x + world.x, z: box.z + world.z, hit: true };
}

function logSideHit(log, x, z, radius) {
  const local = rot2(x - log.x, z - log.z, -log.yaw);
  const half = log.length * 0.5;
  const cx = THREE.MathUtils.clamp(local.x, -half, half);
  const dx = local.x - cx;
  const dz = local.z;
  const d = Math.hypot(dx, dz);
  const min = log.radius + radius * 0.72;
  if (d < min && d > 1e-4) {
    const push = (min - d) / d;
    const lx = cx + dx * push;
    const lz = dz * push;
    const world = rot2(lx, lz, log.yaw);
    return { x: log.x + world.x, z: log.z + world.z, hit: true };
  }
  return { x, z, hit: false };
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
  for (const log of LOGS) apply(logSideHit(log, nx, nz, radius));
  for (const post of SIGN_POSTS) apply(pushCircle(nx, nz, radius, post.x, post.z, post.r));
  for (const post of BRIDGE_POSTS) apply(pushCircle(nx, nz, radius, post.x, post.z, post.r));
  apply(pushCircle(nx, nz, radius, CHIMNEY.x, CHIMNEY.z, CHIMNEY.r));
  apply(pushBox(nx, nz, radius, { x: MILL.x, z: MILL.z, yaw: 0, hx: MILL.hx, hz: MILL.hz }));
  for (const side of [-1, 1]) {
    apply(pushBox(nx, nz, radius * 0.55, {
      x: BRIDGE.x + Math.cos(BRIDGE.yaw) * side * (BRIDGE.w * 0.5 - 0.08),
      z: BRIDGE.z - Math.sin(BRIDGE.yaw) * side * (BRIDGE.w * 0.5 - 0.08),
      yaw: BRIDGE.yaw,
      hx: 0.12,
      hz: BRIDGE.length * 0.5,
    }));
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
  const radial = 18;
  const segs = 14;
  const geo = new THREE.CylinderGeometry(log.radius * 0.90, log.radius, log.length, radial, segs, false);
  geo.rotateZ(Math.PI / 2);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const along = (v.x / log.length) + 0.5;
    const ang = Math.atan2(v.z, v.y);
    const n = fbm(along * 4.2 + log.x, ang * 1.8 + log.z, 4);
    const ridge = Math.sin(ang * 7.0 + along * 9.0) * 0.028;
    const knot = Math.pow(Math.max(0, noise2(along * 6.0 + log.z, ang * 1.4) - 0.62) / 0.38, 1.4);
    const rScale = 1 + (n - 0.5) * 0.16 + ridge + knot * 0.08;
    v.y *= rScale;
    v.z *= rScale;
    v.y += Math.sin(along * 6.0 + log.yaw) * 0.015;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

function addLog(group, log, logMat, endMat, supportHeightAt) {
  const mesh = new THREE.Mesh(makeLogGeometry(log), logMat);
  const y = supportHeightAt(log.x, log.z) + log.radius * 0.78;
  mesh.position.set(log.x, y, log.z);
  mesh.rotation.y = log.yaw;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  for (const side of [-1, 1]) {
    const cap = new THREE.Mesh(new THREE.CircleGeometry(log.radius * 0.88, 14), endMat);
    const ox = Math.cos(log.yaw) * side * log.length * 0.5;
    const oz = -Math.sin(log.yaw) * side * log.length * 0.5;
    cap.position.set(log.x + ox, y, log.z + oz);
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
    roughness: 0.90,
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
    envMapIntensity: 0.30,
  });

  for (const log of LOGS) addLog(group, log, logMat, endMat, supportHeightAt);

  const deckY = supportHeightAt(BRIDGE.x, BRIDGE.z) + BRIDGE.height;
  const plankCount = 16;
  for (let i = 0; i < plankCount; i++) {
    const along = -BRIDGE.length * 0.5 + (i + 0.5) * (BRIDGE.length / plankCount);
    const board = new THREE.Mesh(new THREE.BoxGeometry(BRIDGE.w * 0.96, 0.10, BRIDGE.length / plankCount - 0.04), plankMat);
    const ox = -Math.sin(BRIDGE.yaw) * along;
    const oz = -Math.cos(BRIDGE.yaw) * along;
    board.position.set(BRIDGE.x + ox, deckY, BRIDGE.z + oz);
    board.rotation.y = BRIDGE.yaw;
    board.castShadow = true;
    board.receiveShadow = true;
    group.add(board);
  }
  for (const side of [-1, 1]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.26, BRIDGE.length), logMat);
    const ox = Math.cos(BRIDGE.yaw) * side * (BRIDGE.w * 0.5 - 0.10);
    const oz = -Math.sin(BRIDGE.yaw) * side * (BRIDGE.w * 0.5 - 0.10);
    beam.position.set(BRIDGE.x + ox, deckY - 0.16, BRIDGE.z + oz);
    beam.rotation.y = BRIDGE.yaw;
    beam.castShadow = true;
    group.add(beam);
  }
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.42, BRIDGE.length), logMat);
    const ox = Math.cos(BRIDGE.yaw) * side * (BRIDGE.w * 0.5 - 0.08);
    const oz = -Math.sin(BRIDGE.yaw) * side * (BRIDGE.w * 0.5 - 0.08);
    rail.position.set(BRIDGE.x + ox, deckY + 0.28, BRIDGE.z + oz);
    rail.rotation.y = BRIDGE.yaw;
    rail.castShadow = true;
    group.add(rail);
    for (const end of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 1.25, 8), logMat);
      const along = end * (BRIDGE.length * 0.46);
      const px = BRIDGE.x + ox - Math.sin(BRIDGE.yaw) * along;
      const pz = BRIDGE.z + oz - Math.cos(BRIDGE.yaw) * along;
      post.position.set(px, supportHeightAt(px, pz) + 0.52, pz);
      post.castShadow = true;
      group.add(post);
    }
  }

  const millX = 36, millZ = -24;
  const millY = supportHeightAt(millX, millZ);
  const shed = new THREE.Mesh(new THREE.BoxGeometry(7.4, 3.4, 5.2), plankMat);
  shed.position.set(millX, millY + 1.7, millZ);
  shed.castShadow = true;
  shed.receiveShadow = true;
  group.add(shed);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(8.0, 0.18, 5.8), logMat);
  roof.position.set(millX, millY + 3.5, millZ);
  roof.rotation.z = 0.08;
  roof.castShadow = true;
  group.add(roof);
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.6, 0.55), logMat);
  chimney.position.set(millX + 2.4, millY + 4.2, millZ - 1.4);
  group.add(chimney);

  scene.add(group);
  return { group, logs: LOGS, bridge: BRIDGE };
}

export function createLandmarks(scene, supportHeightAt) {
  const group = new THREE.Group();
  group.name = 'Landmarks';
  const postMat = new THREE.MeshStandardMaterial({ color: 0x4a3828, roughness: 0.86 });
  const marks = SIGN_POSTS.map((post, i) => ({
    ...post,
    color: [0x6a3d22, 0x3a2a18, 0x3d5a46, 0x3d6a86, 0x8a8174, 0xdde6ee, 0xc45a22, 0xd08a4c][i],
    label: ['MUD ROAD', 'BOG', 'BRIDGE', 'FORD', 'RIDGE', 'SNOW', 'SAWMILL', 'YARD'][i],
    yaw: [0.2, 0.8, 0.1, 0.15, -0.8, 2.4, 0.5, 0.4][i],
  }));

  for (const mark of marks) {
    const y = supportHeightAt(mark.x, mark.z);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 2.1, 8), postMat);
    post.position.set(mark.x, y + 1.05, mark.z);
    post.castShadow = true;
    group.add(post);

    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 96;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#1a1612';
    ctx.fillRect(0, 0, 256, 96);
    ctx.strokeStyle = '#d08a4c';
    ctx.lineWidth = 8;
    ctx.strokeRect(6, 6, 244, 84);
    ctx.fillStyle = '#f0e2cf';
    ctx.font = '700 36px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(mark.label, 128, 50);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const board = new THREE.Mesh(
      new THREE.PlaneGeometry(1.9, 0.64),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7, side: THREE.DoubleSide }),
    );
    board.position.set(mark.x, y + 1.85, mark.z);
    board.rotation.y = mark.yaw;
    group.add(board);
  }

  scene.add(group);
  return group;
}
