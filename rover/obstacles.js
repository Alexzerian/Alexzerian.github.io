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

function concreteMap() {
  return makeCanvas(512, (data, n) => {
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const g = fbm(x * 0.04, y * 0.04, 5);
        const pit = noise2(x * 0.22, y * 0.22);
        const stain = fbm(x * 0.012 + 3, y * 0.012, 3);
        const i = (y * n + x) * 4;
        const v = 0.50 + g * 0.10 - pit * 0.06 - stain * 0.05;
        data[i] = v * 255;
        data[i + 1] = (v * 0.97) * 255;
        data[i + 2] = (v * 0.90) * 255;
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
  { x: 34.5, z: -41.5, yaw: 0.18, length: 7.4, radius: 0.42 },
  { x: 41.8, z: -44.2, yaw: -0.42, length: 6.2, radius: 0.38 },
  { x: 28.6, z: -47.0, yaw: 1.22, length: 5.6, radius: 0.36 },
  { x: -18.4, z: -16.6, yaw: 1.18, length: 7.4, radius: 0.40 },
  { x: -48.5, z: 16.5, yaw: 0.55, length: 6.8, radius: 0.34 },
  { x: 18.4, z: 48.2, yaw: -0.8, length: 5.4, radius: 0.33 },
  { x: 46.2, z: -8.6, yaw: 0.64, length: 4.8, radius: 0.31 },
  { x: -8.6, z: -42.4, yaw: 0.28, length: 6.1, radius: 0.36 },
];

const BARRIERS = [
  { x: 24.0, z: -52.5, yaw: 0.08, w: 3.4, h: 0.86, d: 0.68 },
  { x: 28.2, z: -52.8, yaw: 0.08, w: 3.4, h: 0.86, d: 0.68 },
  { x: 36.8, z: -53.4, yaw: -0.12, w: 3.4, h: 0.86, d: 0.68 },
  { x: 41.0, z: -53.0, yaw: -0.12, w: 3.4, h: 0.86, d: 0.68 },
];

const RAMPS = [
  { x: 32.4, z: -49.6, yaw: 0.0, w: 4.6, length: 6.4, height: 0.92 },
  { x: 46.5, z: -47.8, yaw: 0.35, w: 3.8, length: 5.2, height: 0.74 },
];

const BRIDGE = { x: 2.4, z: -34.6, yaw: 0.22, w: 4.4, length: 9.2, height: 0.62 };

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

function boxHeight(box, x, z, ground) {
  const local = rot2(x - box.x, z - box.z, -box.yaw);
  const ax = Math.abs(local.x) - box.w * 0.5;
  const az = Math.abs(local.z) - box.d * 0.5;
  const outside = Math.max(ax, az);
  if (outside > 0.42) return ground;
  const rise = outside <= 0 ? 1 : 1 - outside / 0.42;
  return Math.max(ground, ground + box.h * rise * rise);
}

function rampHeight(ramp, x, z, ground) {
  const local = rot2(x - ramp.x, z - ramp.z, -ramp.yaw);
  if (Math.abs(local.x) > ramp.w * 0.5 + 0.12) return ground;
  const t = (local.z + ramp.length * 0.5) / ramp.length;
  if (t < -0.06 || t > 1.06) return ground;
  const along = THREE.MathUtils.clamp(t, 0, 1);
  const side = 1 - THREE.MathUtils.smoothstep(Math.abs(local.x), ramp.w * 0.5, ramp.w * 0.5 + 0.28);
  return Math.max(ground, ground + ramp.height * along * side);
}

function bridgeHeight(x, z, ground) {
  const local = rot2(x - BRIDGE.x, z - BRIDGE.z, -BRIDGE.yaw);
  if (Math.abs(local.x) > BRIDGE.w * 0.5 || Math.abs(local.z) > BRIDGE.length * 0.5) return ground;
  const edge = Math.min(BRIDGE.w * 0.5 - Math.abs(local.x), BRIDGE.length * 0.5 - Math.abs(local.z));
  const lip = THREE.MathUtils.smoothstep(edge, 0, 0.28);
  return Math.max(ground, ground + BRIDGE.height * lip);
}

export function obstacleHeight(x, z, ground) {
  let h = ground;
  for (const log of LOGS) h = Math.max(h, logHeight(log, x, z, ground));
  for (const box of BARRIERS) h = Math.max(h, boxHeight(box, x, z, ground));
  for (const ramp of RAMPS) h = Math.max(h, rampHeight(ramp, x, z, ground));
  h = Math.max(h, bridgeHeight(x, z, ground));
  return h;
}

function makeLogGeometry(log) {
  const radial = 22;
  const segs = 18;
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
    const r = Math.hypot(v.y, v.z) || 1;
    v.y *= rScale;
    v.z *= rScale;
    v.y += Math.sin(along * 6.0 + log.yaw) * 0.015;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

function makeJerseyGeometry(box) {
  const hw = box.d * 0.5;
  const hh = box.h;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  shape.lineTo(hw, 0);
  shape.lineTo(hw * 0.70, hh * 0.16);
  shape.lineTo(hw * 0.34, hh * 0.70);
  shape.lineTo(hw * 0.18, hh);
  shape.lineTo(-hw * 0.18, hh);
  shape.lineTo(-hw * 0.34, hh * 0.70);
  shape.lineTo(-hw * 0.70, hh * 0.16);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: box.w, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 1 });
  geo.translate(0, 0, -box.w * 0.5);
  geo.rotateY(Math.PI / 2);
  return geo;
}

function makeRampGeometry(ramp) {
  const shape = new THREE.Shape();
  shape.moveTo(-ramp.length * 0.5, 0);
  shape.lineTo(ramp.length * 0.5, 0);
  shape.lineTo(ramp.length * 0.5, ramp.height);
  shape.lineTo(ramp.length * 0.5 - 0.18, ramp.height);
  shape.lineTo(-ramp.length * 0.5, 0.05);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: ramp.w, bevelEnabled: false });
  geo.translate(0, 0, -ramp.w * 0.5);
  geo.rotateY(Math.PI / 2);
  return geo;
}

export function createObstacles(scene, supportHeightAt) {
  const group = new THREE.Group();
  group.name = 'Obstacles';
  const bark = barkMap();
  const ends = woodEndMap();
  const concrete = concreteMap();
  const plank = plankMap();

  const logMat = new THREE.MeshStandardMaterial({
    map: bark,
    roughness: 0.90,
    metalness: 0.02,
    envMapIntensity: 0.38,
  });
  const endMat = new THREE.MeshStandardMaterial({
    map: ends,
    roughness: 0.82,
    metalness: 0.02,
    envMapIntensity: 0.34,
  });
  const concreteMat = new THREE.MeshStandardMaterial({
    map: concrete,
    roughness: 0.90,
    metalness: 0.02,
    color: 0xc4bdb0,
    envMapIntensity: 0.28,
  });
  const plankMat = new THREE.MeshStandardMaterial({
    map: plank,
    roughness: 0.78,
    metalness: 0.02,
    envMapIntensity: 0.40,
  });
  const stripeMat = new THREE.MeshStandardMaterial({
    color: 0xd26528,
    roughness: 0.58,
    metalness: 0.05,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x2a2622,
    roughness: 0.7,
    metalness: 0.08,
  });

  for (const log of LOGS) {
    const mesh = new THREE.Mesh(makeLogGeometry(log), logMat);
    const y = supportHeightAt(log.x, log.z) + log.radius * 0.78;
    mesh.position.set(log.x, y, log.z);
    mesh.rotation.y = log.yaw;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    for (const side of [-1, 1]) {
      const cap = new THREE.Mesh(new THREE.CircleGeometry(log.radius * 0.88, 16), endMat);
      const ox = Math.cos(log.yaw) * side * log.length * 0.5;
      const oz = -Math.sin(log.yaw) * side * log.length * 0.5;
      cap.position.set(log.x + ox, y, log.z + oz);
      cap.rotation.y = log.yaw + (side > 0 ? Math.PI / 2 : -Math.PI / 2);
      cap.castShadow = true;
      group.add(cap);
    }
  }

  for (const box of BARRIERS) {
    const mesh = new THREE.Mesh(makeJerseyGeometry(box), concreteMat);
    const y = supportHeightAt(box.x, box.z);
    mesh.position.set(box.x, y, box.z);
    mesh.rotation.y = box.yaw;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    for (const face of [-1, 1]) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(box.w * 0.94, 0.11, 0.07), stripeMat);
      const localZ = face * box.d * 0.22;
      const ox = Math.sin(box.yaw) * localZ;
      const oz = Math.cos(box.yaw) * localZ;
      stripe.position.set(box.x + ox, y + box.h * 0.62, box.z + oz);
      stripe.rotation.y = box.yaw;
      group.add(stripe);
    }
    for (const side of [-1, 1]) {
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.10, box.d * 0.92), darkMat);
      const ox = Math.cos(box.yaw) * side * (box.w * 0.42);
      const oz = -Math.sin(box.yaw) * side * (box.w * 0.42);
      foot.position.set(box.x + ox, y + 0.05, box.z + oz);
      foot.rotation.y = box.yaw;
      group.add(foot);
    }
  }

  for (const ramp of RAMPS) {
    const mesh = new THREE.Mesh(makeRampGeometry(ramp), concreteMat);
    mesh.position.set(ramp.x, supportHeightAt(ramp.x, ramp.z), ramp.z);
    mesh.rotation.y = ramp.yaw;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    for (const side of [-1, 1]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.16, ramp.height * 0.72, ramp.length * 0.92), concreteMat);
      const localX = side * (ramp.w * 0.5 + 0.02);
      const ox = Math.cos(ramp.yaw) * localX;
      const oz = -Math.sin(ramp.yaw) * localX;
      wall.position.set(ramp.x + ox, supportHeightAt(ramp.x, ramp.z) + ramp.height * 0.28, ramp.z + oz);
      wall.rotation.y = ramp.yaw;
      wall.castShadow = true;
      group.add(wall);
      const lip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.05, ramp.length * 0.90), stripeMat);
      lip.position.set(ramp.x + ox, supportHeightAt(ramp.x, ramp.z) + ramp.height * 0.62, ramp.z + oz);
      lip.rotation.y = ramp.yaw;
      group.add(lip);
    }
  }

  const deckY = supportHeightAt(BRIDGE.x, BRIDGE.z) + BRIDGE.height;
  const plankCount = 14;
  for (let i = 0; i < plankCount; i++) {
    const along = -BRIDGE.length * 0.5 + (i + 0.5) * (BRIDGE.length / plankCount);
    const plank = new THREE.Mesh(new THREE.BoxGeometry(BRIDGE.w * 0.96, 0.10, BRIDGE.length / plankCount - 0.04), plankMat);
    const ox = -Math.sin(BRIDGE.yaw) * along;
    const oz = -Math.cos(BRIDGE.yaw) * along;
    plank.position.set(BRIDGE.x + ox, deckY, BRIDGE.z + oz);
    plank.rotation.y = BRIDGE.yaw;
    plank.castShadow = true;
    plank.receiveShadow = true;
    group.add(plank);
  }
  for (const side of [-1, 1]) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, BRIDGE.length), logMat);
    const ox = Math.cos(BRIDGE.yaw) * side * (BRIDGE.w * 0.5 - 0.10);
    const oz = -Math.sin(BRIDGE.yaw) * side * (BRIDGE.w * 0.5 - 0.10);
    beam.position.set(BRIDGE.x + ox, deckY - 0.14, BRIDGE.z + oz);
    beam.rotation.y = BRIDGE.yaw;
    beam.castShadow = true;
    group.add(beam);
  }
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.46, BRIDGE.length), logMat);
    const ox = Math.cos(BRIDGE.yaw) * side * (BRIDGE.w * 0.5 - 0.08);
    const oz = -Math.sin(BRIDGE.yaw) * side * (BRIDGE.w * 0.5 - 0.08);
    rail.position.set(BRIDGE.x + ox, deckY + 0.30, BRIDGE.z + oz);
    rail.rotation.y = BRIDGE.yaw;
    rail.castShadow = true;
    group.add(rail);
    for (const end of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 1.15, 8), logMat);
      const along = end * (BRIDGE.length * 0.46);
      const px = BRIDGE.x + ox - Math.sin(BRIDGE.yaw) * along;
      const pz = BRIDGE.z + oz - Math.cos(BRIDGE.yaw) * along;
      post.position.set(px, supportHeightAt(px, pz) + 0.45, pz);
      post.castShadow = true;
      group.add(post);
    }
  }

  scene.add(group);
  return { group, logs: LOGS, barriers: BARRIERS, ramps: RAMPS, bridge: BRIDGE };
}

export function createLandmarks(scene, supportHeightAt) {
  const group = new THREE.Group();
  group.name = 'Landmarks';
  const postMat = new THREE.MeshStandardMaterial({ color: 0x5a4634, roughness: 0.86 });
  const marks = [
    { x: -28, z: 4, color: 0x6a3d22, label: 'MUD', yaw: 0.4 },
    { x: 4, z: 38, color: 0xdde6ee, label: 'SNOW', yaw: 3.3 },
    { x: -10, z: -24, color: 0x3d7ea6, label: 'CREEK', yaw: 0.2 },
    { x: 26, z: -2, color: 0x8a8174, label: 'CRAWL', yaw: -1.2 },
    { x: 22, z: -46, color: 0xc45a22, label: 'YARD', yaw: 0.6 },
  ];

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
    ctx.font = '700 42px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(mark.label, 128, 50);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const board = new THREE.Mesh(
      new THREE.PlaneGeometry(1.7, 0.64),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7, side: THREE.DoubleSide }),
    );
    board.position.set(mark.x, y + 1.85, mark.z);
    board.rotation.y = mark.yaw;
    group.add(board);

    const cap = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.12, 0.28),
      new THREE.MeshStandardMaterial({ color: mark.color, roughness: 0.55 }),
    );
    cap.position.set(mark.x, y + 2.16, mark.z);
    group.add(cap);
  }

  scene.add(group);
  return group;
}
