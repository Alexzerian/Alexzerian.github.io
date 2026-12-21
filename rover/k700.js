import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeMicroMaps } from './materials.js';

// MudRunner kirovets700 model space is X forward, Y up, Z lateral, with wheel
// bottoms at Y ≈ -0.15. The rover world sits wheels on Y = 0, so every
// MudRunner height is lifted by LIFT.
export const K700_LIFT = 0.15;
export const K700_TIRE_RADIUS = 0.85;
export const K700_TIRE_WIDTH = 0.77;
export const K700_RIM_RADIUS = 0.42;
export const K700_TRACK = 2.02;
export const K700_FRONT_X = 1.597;
export const K700_REAR_X = -1.519;
export const K700_WHEELBASE = 3.116;
export const K700_WHEEL_Y = 0.70 + K700_LIFT;
export const K700_PIVOT_X = -0.013;
export const K700_PIVOT_Y = 1.080 + K700_LIFT;
export const K700_TWIST_X = -0.4425;
export const K700_TWIST_Y = 1.091 + K700_LIFT;
export const K700_MAX_ART = 30 * Math.PI / 180;
export const K700_MAX_TWIST = 16 * Math.PI / 180;

const HALF_TRACK = K700_TRACK * 0.5;

export const K700_CORNERS = [
  { tag: 'FL', xw: K700_FRONT_X, zw: -HALF_TRACK, restY: K700_WHEEL_Y, radius: K700_TIRE_RADIUS, sd: 1, s: 1, index: 0 },
  { tag: 'FR', xw: K700_FRONT_X, zw: HALF_TRACK, restY: K700_WHEEL_Y, radius: K700_TIRE_RADIUS, sd: 1, s: -1, index: 1 },
  { tag: 'RL', xw: K700_REAR_X, zw: -HALF_TRACK, restY: K700_WHEEL_Y, radius: K700_TIRE_RADIUS, sd: 0, s: 1, index: 2 },
  { tag: 'RR', xw: K700_REAR_X, zw: HALF_TRACK, restY: K700_WHEEL_Y, radius: K700_TIRE_RADIUS, sd: 0, s: -1, index: 3 },
];

function yy(mudY) {
  return mudY + K700_LIFT;
}

function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function makeCanvasTex(size, paint, srgb = true) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  paint(img.data, size);
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function makePaintAlbedo() {
  return makeCanvasTex(256, (data, n) => {
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const i = (y * n + x) * 4;
        const f = hash2(x * 0.17, y * 0.13);
        const dirt = Math.pow(y / n, 1.55) * 0.28 + hash2(x * 0.05, y * 0.08) * 0.10;
        const scratch = hash2(x * 0.9, y * 0.04) > 0.962 ? 0.16 : 0;
        const rust = hash2(x * 0.31, y * 0.27) > 0.986 ? 0.28 : 0;
        let r = 0.83 - dirt * 0.50 - scratch * 0.22 + rust * 0.10;
        let g = 0.65 - dirt * 0.44 - scratch * 0.20 - rust * 0.16;
        let b = 0.16 - dirt * 0.10 - scratch * 0.07 - rust * 0.08;
        r += (f - 0.5) * 0.045;
        g += (f - 0.5) * 0.035;
        data[i] = Math.max(0, Math.min(255, r * 255));
        data[i + 1] = Math.max(0, Math.min(255, g * 255));
        data[i + 2] = Math.max(0, Math.min(255, b * 255));
        data[i + 3] = 255;
      }
    }
  });
}

function makeRubberAlbedo() {
  return makeCanvasTex(256, (data, n) => {
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const i = (y * n + x) * 4;
        const f = hash2(x * 0.21, y * 0.19);
        const mud = hash2(x * 0.07, y * 0.05) * 0.14;
        const v = 0.075 + f * 0.045 + mud;
        data[i] = v * 255;
        data[i + 1] = (v * 0.90) * 255;
        data[i + 2] = (v * 0.78) * 255;
        data[i + 3] = 255;
      }
    }
  });
}

function std(color, extras = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    metalness: extras.metalness ?? 0.12,
    roughness: extras.roughness ?? 0.55,
    envMapIntensity: extras.envMapIntensity ?? 0.95,
    map: extras.map || null,
    roughnessMap: extras.roughnessMap || null,
    normalMap: extras.normalMap || null,
    normalScale: extras.normalScale || new THREE.Vector2(0.35, 0.35),
    transparent: extras.transparent ?? false,
    opacity: extras.opacity ?? 1,
    side: extras.side ?? THREE.FrontSide,
    depthWrite: extras.depthWrite ?? true,
  });
}

function glass(color, opacity) {
  const mat = new THREE.MeshPhysicalMaterial({
    color,
    metalness: 0.02,
    roughness: 0.12,
    clearcoat: 0.55,
    clearcoatRoughness: 0.18,
    transparent: true,
    opacity,
    transmission: 0,
    ior: 1.45,
    thickness: 0,
    envMapIntensity: 1.05,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  mat.transmission = 0;
  return mat;
}

function makeMats() {
  const paintMaps = makeMicroMaps('paint');
  const metalMaps = makeMicroMaps('metal');
  const rubberMaps = makeMicroMaps('rubber');
  const paintMap = makePaintAlbedo();
  paintMap.repeat.set(2.6, 2.6);
  const rubberMap = makeRubberAlbedo();
  rubberMap.repeat.set(3.4, 3.4);
  return {
    yellow: std(0xffffff, {
      map: paintMap,
      metalness: 0.08,
      roughness: 0.56,
      roughnessMap: paintMaps.rough,
      normalMap: paintMaps.normal,
      normalScale: new THREE.Vector2(0.26, 0.26),
    }),
    yellowDark: std(0xc59624, {
      map: paintMap,
      metalness: 0.10,
      roughness: 0.62,
      roughnessMap: paintMaps.rough,
      normalMap: paintMaps.normal,
    }),
    steel: std(0x2a2c2e, {
      metalness: 0.62,
      roughness: 0.48,
      roughnessMap: metalMaps.rough,
      normalMap: metalMaps.normal,
      normalScale: new THREE.Vector2(0.22, 0.22),
    }),
    steelDark: std(0x17181a, { metalness: 0.50, roughness: 0.54 }),
    charcoal: std(0x232528, { metalness: 0.40, roughness: 0.58 }),
    iron: std(0x3c3f44, { metalness: 0.70, roughness: 0.40, roughnessMap: metalMaps.rough }),
    rubber: std(0xffffff, {
      map: rubberMap,
      metalness: 0.0,
      roughness: 0.94,
      roughnessMap: rubberMaps.rough,
      normalMap: rubberMaps.normal,
      normalScale: new THREE.Vector2(0.72, 0.72),
      envMapIntensity: 0.26,
    }),
    rubberDeep: std(0x101112, { metalness: 0.0, roughness: 0.96, envMapIntensity: 0.22 }),
    hub: std(0xd4a62a, { metalness: 0.28, roughness: 0.46, map: paintMap }),
    hubSteel: std(0x6d7178, { metalness: 0.78, roughness: 0.34 }),
    bolt: std(0x9aa0a6, { metalness: 0.84, roughness: 0.30 }),
    grille: std(0x1a1b1e, { metalness: 0.36, roughness: 0.52 }),
    gasket: std(0x121314, { metalness: 0.02, roughness: 0.80 }),
    lens: glass(0xd7dee3, 0.48),
    glass: glass(0x152026, 0.46),
    lampHousing: std(0x2a2c2f, { metalness: 0.56, roughness: 0.38 }),
    exhaust: std(0x3a332c, { metalness: 0.46, roughness: 0.64 }),
    rust: std(0x6a3a22, { metalness: 0.22, roughness: 0.74 }),
    seat: std(0x3a2a1c, { metalness: 0.04, roughness: 0.82 }),
    hyd: std(0x4a4e54, { metalness: 0.72, roughness: 0.32 }),
    hydRod: std(0xc8ccd0, { metalness: 0.88, roughness: 0.22 }),
    hose: std(0x1a1a1c, { metalness: 0.08, roughness: 0.64 }),
    interior: std(0x2a241c, { metalness: 0.06, roughness: 0.76 }),
    dash: std(0x3a3428, { metalness: 0.08, roughness: 0.70 }),
  };
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

function xform(geo, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  _e.set(rx, ry, rz);
  _q.setFromEuler(_e);
  _p.set(x, y, z);
  _s.set(sx, sy, sz);
  _m.compose(_p, _q, _s);
  g.applyMatrix4(_m);
  if (!g.attributes.normal) g.computeVertexNormals();
  return g;
}

class Batch {
  constructor() {
    this.buckets = new Map();
  }

  add(matKey, geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    if (!this.buckets.has(matKey)) this.buckets.set(matKey, []);
    this.buckets.get(matKey).push(xform(geo, x, y, z, rx, ry, rz, sx, sy, sz));
  }

  box(matKey, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) {
    this.add(matKey, new THREE.BoxGeometry(w, h, d), x, y, z, rx, ry, rz);
  }

  cyl(matKey, rTop, rBot, h, segs, x, y, z, axis = 'y') {
    const geo = new THREE.CylinderGeometry(rTop, rBot, h, segs);
    if (axis === 'x') this.add(matKey, geo, x, y, z, 0, 0, Math.PI / 2);
    else if (axis === 'z') this.add(matKey, geo, x, y, z, Math.PI / 2, 0, 0);
    else this.add(matKey, geo, x, y, z);
  }

  build(parent, mats, prefix) {
    for (const [key, geos] of this.buckets) {
      if (!geos.length) continue;
      const merged = geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
      if (!merged) continue;
      merged.computeVertexNormals();
      const mesh = new THREE.Mesh(merged, mats[key]);
      mesh.name = `${prefix}_${key}`;
      mesh.castShadow = key !== 'glass' && key !== 'lens';
      mesh.receiveShadow = true;
      parent.add(mesh);
      for (const g of geos) {
        if (g !== merged) g.dispose();
      }
    }
  }
}

function roundedRectShape(w, h, r) {
  const s = new THREE.Shape();
  const x = -w * 0.5;
  const y = -h * 0.5;
  const rr = Math.min(r, w * 0.45, h * 0.45);
  s.moveTo(x + rr, y);
  s.lineTo(x + w - rr, y);
  s.quadraticCurveTo(x + w, y, x + w, y + rr);
  s.lineTo(x + w, y + h - rr);
  s.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  s.lineTo(x + rr, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - rr);
  s.lineTo(x, y + rr);
  s.quadraticCurveTo(x, y, x + rr, y);
  return s;
}

function extrudeShape(shape, depth, bevel = 0.01) {
  return new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 1,
    curveSegments: 6,
  });
}

function hoodGeometry() {
  const s = new THREE.Shape();
  s.moveTo(1.48, yy(1.20));
  s.lineTo(3.62, yy(1.18));
  s.lineTo(3.78, yy(1.26));
  s.lineTo(3.85, yy(1.42));
  s.lineTo(3.858, yy(1.62));
  s.lineTo(3.858, yy(2.00));
  s.lineTo(3.76, yy(2.12));
  s.lineTo(3.40, yy(2.16));
  s.lineTo(2.20, yy(2.175));
  s.lineTo(1.54, yy(2.15));
  s.lineTo(1.46, yy(2.02));
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 2.12,
    bevelEnabled: true,
    bevelThickness: 0.010,
    bevelSize: 0.012,
    bevelSegments: 1,
    curveSegments: 3,
  });
  geo.translate(0, 0, -1.06);
  return geo;
}

function hoodCrownGeometry() {
  const s = new THREE.Shape();
  s.moveTo(1.54, yy(2.12));
  s.lineTo(2.40, yy(2.22));
  s.lineTo(3.30, yy(2.20));
  s.lineTo(3.52, yy(2.14));
  s.lineTo(3.52, yy(2.10));
  s.lineTo(1.54, yy(2.10));
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 1.78,
    bevelEnabled: true,
    bevelThickness: 0.010,
    bevelSize: 0.016,
    bevelSegments: 1,
    curveSegments: 4,
  });
  geo.translate(0, 0, -0.89);
  return geo;
}

function cabShellGeometry() {
  const s = new THREE.Shape();
  s.moveTo(-0.08, yy(1.78));
  s.lineTo(1.40, yy(1.78));
  s.lineTo(1.45, yy(1.92));
  s.lineTo(1.43, yy(3.14));
  s.lineTo(1.28, yy(3.274));
  s.lineTo(0.04, yy(3.274));
  s.lineTo(-0.116, yy(3.14));
  s.lineTo(-0.10, yy(1.92));
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 1.96,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.014,
    bevelSegments: 1,
    curveSegments: 3,
  });
  geo.translate(0, 0, -0.98);
  return geo;
}

function fenderGeometry(innerR, outerR, width, a0, a1) {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, outerR, a0, a1, false);
  shape.absarc(0, 0, innerR, a1, a0, true);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.016,
    bevelSegments: 1,
    curveSegments: 18,
  });
  geo.translate(0, 0, -width * 0.5);
  return geo;
}

function fenderLipGeometry(radius, width, a0, a1) {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, radius + 0.055, a0, a1, false);
  shape.absarc(0, 0, radius - 0.008, a1, a0, true);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.07,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 1,
    curveSegments: 16,
  });
  geo.translate(0, 0, -0.035);
  return geo;
}

function makeTireGeometries() {
  const r = K700_TIRE_RADIUS;
  const w = K700_TIRE_WIDTH;
  const carcassR = r - 0.055;
  const pts = [
    new THREE.Vector2(K700_RIM_RADIUS - 0.02, -w * 0.50),
    new THREE.Vector2(K700_RIM_RADIUS + 0.04, -w * 0.48),
    new THREE.Vector2(0.62, -w * 0.44),
    new THREE.Vector2(carcassR * 0.96, -w * 0.24),
    new THREE.Vector2(carcassR, 0),
    new THREE.Vector2(carcassR * 0.96, w * 0.24),
    new THREE.Vector2(0.62, w * 0.44),
    new THREE.Vector2(K700_RIM_RADIUS + 0.04, w * 0.48),
    new THREE.Vector2(K700_RIM_RADIUS - 0.02, w * 0.50),
  ];
  const carcass = new THREE.LatheGeometry(pts, 28);
  carcass.rotateX(Math.PI / 2);

  const lugBatch = [];
  const lugs = 18;
  for (let i = 0; i < lugs; i++) {
    const a = (i / lugs) * Math.PI * 2;
    const chev = 0.62;
    const lugA = new THREE.BoxGeometry(0.26, 0.092, w * 0.48);
    const lugB = new THREE.BoxGeometry(0.26, 0.092, w * 0.48);
    lugBatch.push(xform(lugA, Math.cos(a) * (r - 0.022), Math.sin(a) * (r - 0.022), -w * 0.19, 0, chev, a));
    lugBatch.push(xform(lugB, Math.cos(a) * (r - 0.022), Math.sin(a) * (r - 0.022), w * 0.19, 0, -chev, a));
    const a2 = a + Math.PI / lugs;
    const mid = new THREE.BoxGeometry(0.14, 0.062, w * 0.24);
    lugBatch.push(xform(mid, Math.cos(a2) * (r - 0.030), Math.sin(a2) * (r - 0.030), 0, 0, 0, a2));
  }
  const lugsMerged = mergeGeometries(lugBatch, false);
  lugsMerged.computeVertexNormals();

  const rim = new THREE.CylinderGeometry(K700_RIM_RADIUS, K700_RIM_RADIUS, w * 0.46, 20);
  rim.rotateX(Math.PI / 2);
  const dish = new THREE.CylinderGeometry(0.30, 0.36, w * 0.16, 16);
  dish.rotateX(Math.PI / 2);
  const planet = new THREE.CylinderGeometry(0.20, 0.23, 0.12, 14);
  planet.rotateX(Math.PI / 2);
  const hubCap = new THREE.CylinderGeometry(0.11, 0.12, 0.06, 12);
  hubCap.rotateX(Math.PI / 2);
  const bolts = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const b = new THREE.CylinderGeometry(0.028, 0.028, 0.055, 6);
    b.rotateX(Math.PI / 2);
    bolts.push(xform(b, Math.cos(a) * 0.27, Math.sin(a) * 0.27, w * 0.30));
  }
  const boltMerged = mergeGeometries(bolts, false);

  return { carcass, lugs: lugsMerged, rim, dish, planet, hubCap, bolts: boltMerged };
}

function makeWheel(tag, geos, mats, outward) {
  const spin = new THREE.Group();
  spin.name = 'K700WheelSpin_' + tag;
  const add = (geo, mat, name, z = 0) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = name;
    mesh.position.z = z;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    spin.add(mesh);
  };
  add(geos.carcass, mats.rubber, tag + '_carcass');
  add(geos.lugs, mats.rubberDeep, tag + '_lugs');
  add(geos.rim, mats.hub, tag + '_rim');
  add(geos.dish, mats.hubSteel, tag + '_dish', outward * 0.10);
  add(geos.planet, mats.hub, tag + '_planet', outward * K700_TIRE_WIDTH * 0.30);
  add(geos.hubCap, mats.hubSteel, tag + '_hubcap', outward * K700_TIRE_WIDTH * 0.38);
  add(geos.bolts, mats.bolt, tag + '_bolts', outward * 0.02);
  return spin;
}

function addWindow(batch, w, h, x, y, z, rx, ry) {
  const gasket = extrudeShape(roundedRectShape(w + 0.07, h + 0.07, 0.06), 0.028, 0.004);
  const pane = extrudeShape(roundedRectShape(w, h, 0.05), 0.016, 0.003);
  batch.add('gasket', gasket, x, y, z, rx, ry, 0);
  const gx = x + (Math.abs(ry) > 0.1 ? Math.sign(Math.cos(ry) || 1) * 0.012 : 0);
  const gz = z + (Math.abs(ry) < 0.1 ? Math.sign(z || 1) * 0.012 : 0);
  batch.add('glass', pane, gx, y, gz, rx, ry, 0);
}

function addFrontDetails(batch) {
  batch.add('yellow', hoodGeometry());
  batch.add('yellow', hoodCrownGeometry());
  batch.box('yellowDark', 1.85, 0.04, 1.70, 2.55, yy(2.20), 0);

  batch.box('steelDark', 0.10, 0.78, 1.78, 3.78, yy(1.68), 0);
  batch.box('grille', 0.06, 0.72, 1.64, 3.835, yy(1.70), 0);
  for (let i = 0; i < 12; i++) {
    batch.box('steel', 0.04, 0.70, 0.042, 3.868, yy(1.70), -0.77 + i * 0.140);
  }
  batch.box('yellow', 0.07, 0.08, 1.86, 3.82, yy(2.08), 0);
  batch.box('yellowDark', 0.06, 0.06, 1.74, 3.83, yy(1.30), 0);

  for (const z of [-1.075, 1.075]) {
    batch.box('yellow', 1.42, 0.46, 0.03, 2.48, yy(1.64), z);
    batch.box('steelDark', 1.28, 0.38, 0.02, 2.48, yy(1.64), z + Math.sign(z) * 0.012);
    for (let i = 0; i < 6; i++) {
      batch.box('grille', 1.18, 0.022, 0.028, 2.48, yy(1.48) + i * 0.058, z + Math.sign(z) * 0.02);
    }
    batch.box('steel', 0.16, 0.07, 0.04, 1.70, yy(1.82), z);
  }

  batch.add('yellow', cabShellGeometry());
  batch.box('yellow', 1.50, 0.06, 2.00, 0.66, yy(3.268), 0);
  batch.box('yellowDark', 1.54, 0.035, 2.02, 0.66, yy(3.248), 0);
  batch.box('steel', 1.28, 0.05, 1.70, 0.66, yy(1.82), 0);
  batch.box('yellow', 1.46, 0.38, 1.98, 0.66, yy(1.98), 0);

  addWindow(batch, 0.70, 0.58, 1.458, yy(2.78), -0.42, 0, Math.PI / 2);
  addWindow(batch, 0.70, 0.58, 1.458, yy(2.78), 0.42, 0, Math.PI / 2);
  addWindow(batch, 0.58, 0.46, -0.128, yy(2.76), -0.42, 0, Math.PI / 2);
  addWindow(batch, 0.58, 0.46, -0.128, yy(2.76), 0.42, 0, Math.PI / 2);
  addWindow(batch, 0.50, 0.52, 0.42, yy(2.78), -0.995, 0, 0);
  addWindow(batch, 0.50, 0.52, 0.42, yy(2.78), 0.995, 0, 0);
  addWindow(batch, 0.38, 0.52, 1.16, yy(2.77), -0.995, 0, 0);
  addWindow(batch, 0.38, 0.52, 1.16, yy(2.77), 0.995, 0, 0);
  batch.box('yellow', 0.12, 0.64, 0.05, 0.82, yy(2.78), -1.00);
  batch.box('yellow', 0.12, 0.64, 0.05, 0.82, yy(2.78), 1.00);

  batch.box('interior', 0.46, 0.10, 0.48, 0.48, yy(2.18), -0.22);
  batch.box('seat', 0.42, 0.40, 0.46, 0.40, yy(2.40), -0.22);
  batch.box('seat', 0.10, 0.46, 0.46, 0.18, yy(2.58), -0.22);
  batch.cyl('steelDark', 0.17, 0.17, 0.03, 14, 0.81, yy(2.67), -0.25, 'x');
  batch.cyl('steel', 0.025, 0.025, 0.16, 8, 0.74, yy(2.67), -0.25, 'x');
  batch.box('dash', 0.22, 0.18, 0.86, 1.18, yy(2.28), 0);
  batch.box('interior', 0.18, 0.08, 0.70, 1.16, yy(2.40), 0);

  batch.cyl('exhaust', 0.055, 0.062, 1.28, 10, 1.58, yy(2.92), -0.28);
  batch.cyl('exhaust', 0.072, 0.058, 0.10, 10, 1.58, yy(3.58), -0.28);
  batch.cyl('steelDark', 0.078, 0.078, 0.035, 10, 1.58, yy(3.52), -0.28);
  batch.cyl('exhaust', 0.048, 0.048, 0.42, 8, 1.58, yy(2.22), -0.28);

  batch.cyl('yellowDark', 0.10, 0.11, 0.38, 12, 1.56, yy(2.42), 0.30);
  batch.cyl('charcoal', 0.145, 0.12, 0.10, 12, 1.56, yy(2.66), 0.30);
  batch.cyl('steel', 0.042, 0.042, 0.62, 8, 1.56, yy(2.98), 0.30);
  batch.cyl('steelDark', 0.078, 0.055, 0.08, 10, 1.56, yy(3.32), 0.30);

  batch.box('yellowDark', 0.08, 0.92, 0.08, 1.42, yy(2.28), -0.92);
  batch.box('yellowDark', 0.08, 0.92, 0.08, 1.42, yy(2.28), 0.92);

  const mirror = (x, z, side) => {
    batch.box('steel', 0.16, 0.035, 0.08, x, yy(2.66), z);
    batch.box('steel', 0.03, 0.22, 0.03, x + 0.06, yy(2.54), z + side * 0.10);
    batch.box('hubSteel', 0.025, 0.20, 0.14, x + 0.08, yy(2.66), z + side * 0.16);
  };
  mirror(2.058, 0.82, 1);
  mirror(1.789, -0.62, -1);

  batch.box('yellow', 0.22, 0.28, 2.28, 3.62, yy(0.92), 0);
  batch.box('steel', 0.16, 0.18, 2.42, 3.74, yy(0.78), 0);
  batch.box('steelDark', 0.10, 0.12, 2.50, 3.82, yy(0.68), 0);
  batch.box('yellowDark', 0.10, 0.22, 0.18, 3.70, yy(0.96), -1.08);
  batch.box('yellowDark', 0.10, 0.22, 0.18, 3.70, yy(0.96), 1.08);
  for (const z of [-0.92, 0.92]) {
    batch.box('lampHousing', 0.10, 0.16, 0.22, 3.78, yy(0.96), z);
    batch.box('lens', 0.03, 0.12, 0.18, 3.84, yy(0.96), z);
  }
  batch.cyl('steel', 0.032, 0.032, 0.14, 8, 3.86, yy(0.82), -0.42, 'x');
  batch.cyl('steel', 0.032, 0.032, 0.14, 8, 3.86, yy(0.82), 0.42, 'x');
  batch.add('steel', new THREE.TorusGeometry(0.065, 0.014, 6, 10), 3.92, yy(0.82), -0.42, 0, Math.PI / 2, 0);
  batch.add('steel', new THREE.TorusGeometry(0.065, 0.014, 6, 10), 3.92, yy(0.82), 0.42, 0, Math.PI / 2, 0);

  for (const side of [-1, 1]) {
    const z = side * 1.02;
    batch.box('steel', 0.52, 0.055, 0.28, 2.92, yy(0.92), z);
    batch.box('steel', 0.52, 0.055, 0.28, 2.92, yy(0.68), z);
    batch.box('steel', 0.05, 0.48, 0.05, 2.68, yy(0.80), z);
    batch.box('steel', 0.05, 0.48, 0.05, 3.16, yy(0.80), z);
    batch.box('steel', 0.08, 0.22, 0.08, 2.92, yy(1.08), z);
    batch.cyl('steel', 0.018, 0.018, 0.70, 6, 1.48, yy(1.58), side * 1.06);
  }

  const fender = fenderGeometry(0.90, 1.14, 0.90, -0.42, Math.PI + 0.28);
  const lip = fenderLipGeometry(1.14, 0.90, -0.36, Math.PI + 0.22);
  for (const z of [-HALF_TRACK, HALF_TRACK]) {
    batch.add('yellow', fender, K700_FRONT_X, K700_WHEEL_Y, z);
    batch.add('yellowDark', lip, K700_FRONT_X, K700_WHEEL_Y, z + Math.sign(z) * 0.43);
    batch.box('yellow', 0.72, 0.08, 0.86, K700_FRONT_X, yy(1.78), z);
    batch.box('yellow', 0.16, 0.55, 0.82, K700_FRONT_X - 1.02, yy(1.22), z);
    batch.box('steelDark', 0.08, 0.42, 0.74, K700_FRONT_X - 1.08, yy(1.16), z);
  }

  batch.cyl('iron', 0.10, 0.10, 1.78, 10, K700_FRONT_X, yy(0.70), 0, 'z');
  batch.box('steel', 0.34, 0.26, 0.52, K700_FRONT_X, yy(0.68), 0);
  batch.box('steel', 2.55, 0.14, 0.14, 1.55, yy(0.58), -0.38);
  batch.box('steel', 2.55, 0.14, 0.14, 1.55, yy(0.58), 0.38);
  batch.box('steel', 0.18, 0.16, 0.92, 0.28, yy(0.58), 0);
  batch.box('steel', 0.18, 0.16, 0.92, 3.20, yy(0.58), 0);
  batch.box('charcoal', 2.40, 0.07, 0.82, 1.70, yy(0.53), 0);

  batch.cyl('yellow', 0.24, 0.24, 0.52, 12, 0.32, yy(1.29), -0.80, 'x');
  batch.cyl('yellow', 0.24, 0.24, 0.52, 12, 0.32, yy(1.29), 0.80, 'x');
  batch.cyl('yellowDark', 0.25, 0.25, 0.05, 12, 0.56, yy(1.29), -0.80, 'x');
  batch.cyl('yellowDark', 0.25, 0.25, 0.05, 12, 0.56, yy(1.29), 0.80, 'x');
}

function addRearDetails(batch) {
  batch.box('steel', 1.85, 0.14, 0.14, -1.35, yy(0.62), -0.36);
  batch.box('steel', 1.85, 0.14, 0.14, -1.35, yy(0.62), 0.36);
  batch.box('steel', 0.18, 0.16, 0.92, -0.52, yy(0.62), 0);
  batch.box('steel', 0.18, 0.16, 0.92, -2.18, yy(0.62), 0);
  batch.box('charcoal', 1.70, 0.07, 0.82, -1.40, yy(0.70), 0);

  batch.box('yellow', 1.15, 0.18, 1.05, -1.55, yy(1.02), 0);
  batch.box('yellowDark', 1.08, 0.08, 0.98, -1.55, yy(1.14), 0);
  batch.box('steel', 0.55, 0.28, 0.72, -1.72, yy(1.22), 0);
  batch.box('yellow', 0.72, 0.55, 1.18, -2.05, yy(1.18), 0);
  batch.box('yellowDark', 0.08, 0.42, 1.05, -2.38, yy(1.16), 0);

  const fender = fenderGeometry(0.90, 1.16, 0.92, -0.48, Math.PI + 0.34);
  const lip = fenderLipGeometry(1.16, 0.92, -0.42, Math.PI + 0.28);
  for (const z of [-HALF_TRACK, HALF_TRACK]) {
    batch.add('yellow', fender, K700_REAR_X, K700_WHEEL_Y, z);
    batch.add('yellowDark', lip, K700_REAR_X, K700_WHEEL_Y, z + Math.sign(z) * 0.44);
    batch.box('yellow', 0.86, 0.09, 0.88, K700_REAR_X, yy(1.80), z);
    batch.box('yellow', 0.22, 0.58, 0.84, K700_REAR_X + 1.02, yy(1.18), z);
    batch.box('yellow', 0.18, 0.50, 0.80, K700_REAR_X - 1.00, yy(1.16), z);
    batch.box('steelDark', 0.08, 0.40, 0.74, K700_REAR_X + 1.08, yy(1.08), z);
  }

  batch.cyl('iron', 0.10, 0.10, 1.78, 10, K700_REAR_X, yy(0.70), 0, 'z');
  batch.box('steel', 0.34, 0.26, 0.52, K700_REAR_X, yy(0.68), 0);

  batch.box('steel', 0.18, 0.70, 0.14, -2.30, yy(1.10), -0.38);
  batch.box('steel', 0.18, 0.70, 0.14, -2.30, yy(1.10), 0.38);
  batch.box('iron', 0.62, 0.09, 0.11, -2.62, yy(0.88), -0.38, 0, 0, 0.28);
  batch.box('iron', 0.62, 0.09, 0.11, -2.62, yy(0.88), 0.38, 0, 0, 0.28);
  batch.box('iron', 0.48, 0.08, 0.09, -2.58, yy(1.32), -0.22, 0, 0, -0.38);
  batch.box('iron', 0.48, 0.08, 0.09, -2.58, yy(1.32), 0.22, 0, 0, -0.38);
  batch.box('steel', 0.36, 0.12, 0.18, -2.52, yy(0.80), 0);
  batch.cyl('bolt', 0.052, 0.052, 0.16, 8, -2.70, yy(0.80), 0, 'x');
  batch.cyl('steelDark', 0.10, 0.10, 0.08, 10, -2.70, yy(0.90), 0);
  batch.box('steel', 0.10, 0.08, 0.92, -2.36, yy(0.96), 0);
  batch.box('lampHousing', 0.06, 0.16, 0.20, -2.30, yy(1.28), -0.52);
  batch.box('lampHousing', 0.06, 0.16, 0.20, -2.30, yy(1.28), 0.52);
  batch.box('lens', 0.02, 0.10, 0.14, -2.34, yy(1.28), -0.52);
  batch.box('lens', 0.02, 0.10, 0.14, -2.34, yy(1.28), 0.52);

  for (const side of [-1, 1]) {
    const z = side * 1.05;
    batch.box('steel', 0.36, 0.04, 0.18, -0.85, yy(0.92), z);
    batch.box('steel', 0.04, 0.32, 0.04, -0.70, yy(1.08), z);
  }
}

function addPivotDetails(batch) {
  batch.cyl('steel', 0.16, 0.18, 0.72, 12, K700_PIVOT_X, yy(0.92), 0);
  batch.cyl('iron', 0.24, 0.24, 0.10, 12, K700_PIVOT_X, yy(1.26), 0);
  batch.cyl('iron', 0.24, 0.24, 0.10, 12, K700_PIVOT_X, yy(0.58), 0);
  batch.box('steelDark', 0.46, 0.34, 0.62, K700_PIVOT_X, yy(0.92), 0);
  batch.cyl('bolt', 0.055, 0.055, 0.82, 8, K700_PIVOT_X, yy(0.92), 0);
  batch.box('steel', 0.38, 0.22, 0.28, K700_TWIST_X, yy(0.96), 0);
  batch.cyl('iron', 0.12, 0.12, 0.36, 10, K700_TWIST_X, yy(0.96), 0, 'x');
  batch.cyl('hose', 0.028, 0.028, 0.55, 6, -0.22, yy(1.18), -0.22, 'x');
  batch.cyl('hose', 0.028, 0.028, 0.55, 6, -0.22, yy(1.18), 0.22, 'x');
  batch.cyl('hose', 0.022, 0.022, 0.42, 6, -0.18, yy(1.08), -0.30, 'x');
  batch.cyl('hose', 0.022, 0.022, 0.42, 6, -0.18, yy(1.08), 0.30, 'x');
}

function makeRam(mats, name) {
  const g = new THREE.Group();
  g.name = name;
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 1, 8), mats.hyd);
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 1, 8), mats.hydRod);
  barrel.castShadow = rod.castShadow = true;
  g.add(barrel, rod);
  g.userData.barrel = barrel;
  g.userData.rod = rod;
  return g;
}

const _from = new THREE.Vector3();
const _to = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _mid = new THREE.Vector3();
const _yAxis = new THREE.Vector3(0, 1, 0);

function poseRam(ram, from, to) {
  _dir.subVectors(to, from);
  const len = Math.max(0.18, _dir.length());
  _dir.multiplyScalar(1 / len);
  _mid.copy(from).add(to).multiplyScalar(0.5);
  ram.position.copy(_mid);
  ram.quaternion.setFromUnitVectors(_yAxis, _dir);
  ram.userData.barrel.scale.set(1, len * 0.58, 1);
  ram.userData.barrel.position.set(0, -len * 0.18, 0);
  ram.userData.rod.scale.set(1, len * 0.52, 1);
  ram.userData.rod.position.set(0, len * 0.22, 0);
}

function worldOn(root, half, local, out) {
  out.copy(local);
  half.localToWorld(out);
  root.worldToLocal(out);
  return out;
}

export function createK700() {
  const mats = makeMats();
  const root = new THREE.Group();
  root.name = 'K700Root';

  const frontPivot = new THREE.Group();
  frontPivot.name = 'K700FrontPivot';
  frontPivot.position.set(K700_PIVOT_X, 0, 0);
  const front = new THREE.Group();
  front.name = 'K700Front';
  front.position.set(-K700_PIVOT_X, 0, 0);
  frontPivot.add(front);

  const rearTwist = new THREE.Group();
  rearTwist.name = 'K700RearTwist';
  rearTwist.position.set(K700_TWIST_X, K700_TWIST_Y, 0);
  const rear = new THREE.Group();
  rear.name = 'K700Rear';
  rear.position.set(-K700_TWIST_X, -K700_TWIST_Y, 0);
  rearTwist.add(rear);

  const rearWheels = new THREE.Group();
  rearWheels.name = 'K700RearWheels';

  const pivot = new THREE.Group();
  pivot.name = 'K700Pivot';

  const frontBatch = new Batch();
  addFrontDetails(frontBatch);
  frontBatch.build(front, mats, 'K700Front');

  const rearBatch = new Batch();
  addRearDetails(rearBatch);
  rearBatch.build(rear, mats, 'K700Rear');

  const pivotBatch = new Batch();
  addPivotDetails(pivotBatch);
  pivotBatch.build(pivot, mats, 'K700Pivot');

  const ramL = makeRam(mats, 'K700RamL');
  const ramR = makeRam(mats, 'K700RamR');
  root.add(frontPivot, rearTwist, rearWheels, pivot, ramL, ramR);

  const tireGeos = makeTireGeometries();
  const wheels = [];
  for (const c of K700_CORNERS) {
    const parent = c.xw > 0 ? front : rearWheels;
    const pivotG = new THREE.Group();
    pivotG.name = 'K700WheelPivot_' + c.tag;
    pivotG.position.set(c.xw, c.restY, c.zw);
    const spin = makeWheel(c.tag, tireGeos, mats, Math.sign(c.zw) || 1);
    pivotG.add(spin);
    parent.add(pivotG);
    wheels.push({ ...c, pivot: pivotG, spin, half: parent });
  }

  const ramFrontL = new THREE.Vector3(0.22, yy(0.96), -0.34);
  const ramRearL = new THREE.Vector3(-0.48, yy(0.96), -0.46);
  const ramFrontR = new THREE.Vector3(0.22, yy(0.96), 0.34);
  const ramRearR = new THREE.Vector3(-0.48, yy(0.96), 0.46);

  function applyPose(dz, steer, spinAngles) {
    const art = THREE.MathUtils.clamp(steer, -K700_MAX_ART, K700_MAX_ART);
    front.rotation.y = art;
    const twist = THREE.MathUtils.clamp(
      Math.atan2((dz[2] || 0) - (dz[3] || 0), K700_TRACK),
      -K700_MAX_TWIST,
      K700_MAX_TWIST,
    );
    rear.rotation.x = twist;
    front.updateMatrixWorld(true);
    rear.updateMatrixWorld(true);
    root.updateMatrixWorld(true);

    poseRam(ramL, worldOn(root, front, ramFrontL, _from), worldOn(root, rear, ramRearL, _to));
    poseRam(ramR, worldOn(root, front, ramFrontR, _from), worldOn(root, rear, ramRearR, _to));

    for (let i = 0; i < wheels.length; i++) {
      const w = wheels[i];
      w.pivot.position.set(w.xw, w.restY + (dz[i] || 0), w.zw);
      w.spin.rotation.set(0, 0, -(spinAngles[i] || 0));
    }
  }

  applyPose([0, 0, 0, 0], 0, [0, 0, 0, 0]);

  root.traverse((o) => {
    if (!o.isMesh) return;
    const matsList = Array.isArray(o.material) ? o.material : [o.material];
    for (const mat of matsList) {
      if (mat && 'transmission' in mat) mat.transmission = 0;
    }
  });

  return { root, corners: wheels, applyPose, mats };
}

export function k700WheelLabels() {
  return K700_CORNERS.map((c) => c.tag);
}
