import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeMicroMaps } from './materials.js';

export const K700_TIRE_RADIUS = 0.80;
export const K700_TIRE_WIDTH = 0.62;
export const K700_TRACK = 2.16;
export const K700_WHEELBASE = 3.20;

const HALF_TRACK = K700_TRACK * 0.5;
const HALF_WB = K700_WHEELBASE * 0.5;

export const K700_CORNERS = [
  { tag: 'FL', xw: HALF_WB, zw: -HALF_TRACK, restY: K700_TIRE_RADIUS, radius: K700_TIRE_RADIUS, sd: 1, s: 1, index: 0 },
  { tag: 'FR', xw: HALF_WB, zw: HALF_TRACK, restY: K700_TIRE_RADIUS, radius: K700_TIRE_RADIUS, sd: 1, s: -1, index: 1 },
  { tag: 'RL', xw: -HALF_WB, zw: -HALF_TRACK, restY: K700_TIRE_RADIUS, radius: K700_TIRE_RADIUS, sd: 0, s: 1, index: 2 },
  { tag: 'RR', xw: -HALF_WB, zw: HALF_TRACK, restY: K700_TIRE_RADIUS, radius: K700_TIRE_RADIUS, sd: 0, s: -1, index: 3 },
];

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
        const dirt = Math.pow(y / n, 1.6) * 0.22 + hash2(x * 0.05, y * 0.08) * 0.08;
        const scratch = hash2(x * 0.9, y * 0.04) > 0.965 ? 0.18 : 0;
        const rust = hash2(x * 0.31, y * 0.27) > 0.985 ? 0.35 : 0;
        let r = 0.78 - dirt * 0.55 - scratch * 0.25 + rust * 0.12;
        let g = 0.62 - dirt * 0.48 - scratch * 0.22 - rust * 0.18;
        let b = 0.16 - dirt * 0.12 - scratch * 0.08 - rust * 0.10;
        r += (f - 0.5) * 0.05;
        g += (f - 0.5) * 0.04;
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
        const mud = hash2(x * 0.07, y * 0.05) * 0.12;
        const v = 0.07 + f * 0.05 + mud;
        data[i] = v * 255;
        data[i + 1] = (v * 0.92) * 255;
        data[i + 2] = (v * 0.82) * 255;
        data[i + 3] = 255;
      }
    }
  });
}

function std(color, extras = {}) {
  const mat = new THREE.MeshStandardMaterial({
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
  return mat;
}

function glass(color, opacity) {
  const mat = new THREE.MeshPhysicalMaterial({
    color,
    metalness: 0.04,
    roughness: 0.10,
    clearcoat: 0.7,
    clearcoatRoughness: 0.16,
    transparent: true,
    opacity,
    transmission: 0,
    ior: 1.45,
    thickness: 0,
    envMapIntensity: 1.15,
    side: THREE.DoubleSide,
  });
  mat.transmission = 0;
  return mat;
}

function makeMats() {
  const paintMaps = makeMicroMaps('paint');
  const metalMaps = makeMicroMaps('metal');
  const rubberMaps = makeMicroMaps('rubber');
  const paintMap = makePaintAlbedo();
  paintMap.repeat.set(2.4, 2.4);
  const rubberMap = makeRubberAlbedo();
  rubberMap.repeat.set(3.2, 3.2);
  return {
    yellow: std(0xffffff, {
      map: paintMap,
      metalness: 0.10,
      roughness: 0.54,
      roughnessMap: paintMaps.rough,
      normalMap: paintMaps.normal,
      normalScale: new THREE.Vector2(0.28, 0.28),
    }),
    yellowDark: std(0xd7b24a, {
      map: paintMap,
      metalness: 0.12,
      roughness: 0.60,
      roughnessMap: paintMaps.rough,
      normalMap: paintMaps.normal,
    }),
    steel: std(0x2c2e31, {
      metalness: 0.64,
      roughness: 0.46,
      roughnessMap: metalMaps.rough,
      normalMap: metalMaps.normal,
      normalScale: new THREE.Vector2(0.22, 0.22),
    }),
    steelDark: std(0x17181a, { metalness: 0.52, roughness: 0.52 }),
    charcoal: std(0x232528, { metalness: 0.42, roughness: 0.55 }),
    iron: std(0x3c3f44, { metalness: 0.72, roughness: 0.38, roughnessMap: metalMaps.rough }),
    rubber: std(0xffffff, {
      map: rubberMap,
      metalness: 0.0,
      roughness: 0.93,
      roughnessMap: rubberMaps.rough,
      normalMap: rubberMaps.normal,
      normalScale: new THREE.Vector2(0.7, 0.7),
      envMapIntensity: 0.28,
    }),
    rubberDeep: std(0x0d0e0f, { metalness: 0.0, roughness: 0.95, envMapIntensity: 0.24 }),
    hub: std(0xc9a433, { metalness: 0.32, roughness: 0.42, map: paintMap }),
    hubSteel: std(0x6d7178, { metalness: 0.80, roughness: 0.32 }),
    bolt: std(0x9aa0a6, { metalness: 0.86, roughness: 0.28 }),
    grille: std(0x1a1b1e, { metalness: 0.38, roughness: 0.50 }),
    gasket: std(0x121314, { metalness: 0.02, roughness: 0.78 }),
    lens: glass(0xd7dee3, 0.52),
    glass: glass(0x10181c, 0.58),
    lampHousing: std(0x2a2c2f, { metalness: 0.58, roughness: 0.36 }),
    exhaust: std(0x3a332c, { metalness: 0.48, roughness: 0.62 }),
    rust: std(0x6a3a22, { metalness: 0.22, roughness: 0.72 }),
    seat: std(0x3a2a1c, { metalness: 0.04, roughness: 0.80 }),
    hyd: std(0x4a4e54, { metalness: 0.74, roughness: 0.30 }),
    hydRod: std(0xc8ccd0, { metalness: 0.90, roughness: 0.20 }),
    hose: std(0x1a1a1c, { metalness: 0.08, roughness: 0.62 }),
    beacon: std(0x8a4a10, { metalness: 0.08, roughness: 0.42 }),
    interior: std(0x2a241c, { metalness: 0.06, roughness: 0.74 }),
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

function extrudeShape(shape, depth) {
  return new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 1,
    curveSegments: 6,
  });
}

function hoodGeometry() {
  const s = new THREE.Shape();
  s.moveTo(1.08, 1.10);
  s.lineTo(3.42, 1.10);
  s.lineTo(3.50, 1.20);
  s.lineTo(3.50, 1.78);
  s.lineTo(3.40, 1.92);
  s.lineTo(1.14, 1.94);
  s.lineTo(1.06, 1.84);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 1.28,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.018,
    bevelSegments: 2,
    curveSegments: 4,
  });
  geo.translate(0, 0, -0.64);
  return geo;
}

function cabGeometry() {
  const s = new THREE.Shape();
  s.moveTo(0.08, 1.18);
  s.lineTo(1.18, 1.18);
  s.lineTo(1.22, 1.28);
  s.lineTo(1.20, 2.62);
  s.lineTo(1.08, 2.74);
  s.lineTo(0.14, 2.74);
  s.lineTo(0.04, 2.62);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 1.52,
    bevelEnabled: true,
    bevelThickness: 0.016,
    bevelSize: 0.016,
    bevelSegments: 2,
    curveSegments: 4,
  });
  geo.translate(0, 0, -0.76);
  return geo;
}

function fenderGeometry() {
  const shape = new THREE.Shape();
  const rOut = 1.12;
  const rIn = 0.98;
  shape.absarc(0, 0, rOut, 0.18, Math.PI - 0.18, false);
  shape.absarc(0, 0, rIn, Math.PI - 0.18, 0.18, true);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.74,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 1,
    curveSegments: 14,
  });
  geo.translate(0, 0, -0.37);
  return geo;
}

function makeTireGeometries() {
  const r = K700_TIRE_RADIUS;
  const w = K700_TIRE_WIDTH;
  const pts = [
    new THREE.Vector2(0.38, -w * 0.50),
    new THREE.Vector2(0.46, -w * 0.48),
    new THREE.Vector2(0.68, -w * 0.42),
    new THREE.Vector2(r * 0.97, -w * 0.22),
    new THREE.Vector2(r, 0),
    new THREE.Vector2(r * 0.97, w * 0.22),
    new THREE.Vector2(0.68, w * 0.42),
    new THREE.Vector2(0.46, w * 0.48),
    new THREE.Vector2(0.38, w * 0.50),
  ];
  const carcass = new THREE.LatheGeometry(pts, 22);
  carcass.rotateX(Math.PI / 2);

  const lugBatch = [];
  const lugs = 18;
  for (let i = 0; i < lugs; i++) {
    const a = (i / lugs) * Math.PI * 2;
    const chev = i % 2 === 0 ? 0.52 : -0.52;
    const lug = new THREE.BoxGeometry(0.20, 0.145, w * 0.78);
    lugBatch.push(xform(lug, Math.cos(a) * r * 0.97, Math.sin(a) * r * 0.97, 0, 0, chev, a));
    const lugB = new THREE.BoxGeometry(0.15, 0.11, w * 0.34);
    const a2 = a + Math.PI / lugs;
    lugBatch.push(xform(lugB, Math.cos(a2) * r * 0.955, Math.sin(a2) * r * 0.955, (i % 2 === 0 ? 1 : -1) * w * 0.18, 0, -chev * 0.75, a2));
  }
  const lugsMerged = mergeGeometries(lugBatch, false);
  lugsMerged.computeVertexNormals();

  const rim = new THREE.CylinderGeometry(0.40, 0.40, w * 0.42, 16);
  rim.rotateX(Math.PI / 2);
  const dish = new THREE.CylinderGeometry(0.28, 0.34, w * 0.18, 14);
  dish.rotateX(Math.PI / 2);
  const planet = new THREE.CylinderGeometry(0.18, 0.20, 0.10, 12);
  planet.rotateX(Math.PI / 2);
  const bolts = [];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const b = new THREE.CylinderGeometry(0.026, 0.026, 0.05, 6);
    b.rotateX(Math.PI / 2);
    bolts.push(xform(b, Math.cos(a) * 0.24, Math.sin(a) * 0.24, w * 0.28));
  }
  const boltMerged = mergeGeometries(bolts, false);

  return { carcass, lugs: lugsMerged, rim, dish, planet, bolts: boltMerged };
}

function makeWheel(tag, geos, mats) {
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
  add(geos.dish, mats.hubSteel, tag + '_dish', 0.08);
  add(geos.planet, mats.hub, tag + '_planet', K700_TIRE_WIDTH * 0.28);
  add(geos.bolts, mats.bolt, tag + '_bolts');
  return spin;
}

function addFrontDetails(batch, mats) {
  batch.add('yellow', hoodGeometry());
  batch.box('yellowDark', 2.18, 0.06, 1.22, 2.32, 1.95, 0);
  batch.box('steelDark', 0.10, 0.78, 1.18, 3.46, 1.48, 0);
  batch.box('grille', 0.04, 0.42, 1.08, 3.52, 1.62, 0);
  for (let i = 0; i < 9; i++) {
    batch.box('steel', 0.03, 0.38, 0.028, 3.545, 1.62, -0.46 + i * 0.115);
  }
  batch.box('grille', 0.05, 0.28, 1.10, 3.51, 1.28, 0);
  for (let i = 0; i < 6; i++) {
    batch.box('steelDark', 0.03, 0.028, 1.04, 3.54, 1.16 + i * 0.042, 0);
  }
  batch.box('yellow', 0.08, 0.10, 1.22, 3.50, 1.86, 0);

  for (const z of [-0.66, 0.66]) {
    for (let i = 0; i < 7; i++) {
      batch.box('grille', 0.46, 0.028, 0.03, 2.15, 1.28 + i * 0.07, z);
    }
    batch.box('yellowDark', 1.70, 0.58, 0.03, 2.20, 1.50, z);
  }

  batch.add('yellow', cabGeometry());
  batch.box('yellowDark', 1.18, 0.08, 1.56, 0.66, 2.76, 0);
  batch.box('steel', 1.08, 0.06, 1.40, 0.66, 1.22, 0);

  const win = (w, h, d, x, y, z, rx, ry) => {
    const gasket = extrudeShape(roundedRectShape(w + 0.06, h + 0.06, 0.07), 0.03);
    const pane = extrudeShape(roundedRectShape(w, h, 0.06), 0.02);
    batch.add('gasket', gasket, x, y, z, rx, ry, 0);
    batch.add('glass', pane, x + (ry ? 0 : 0.012), y, z + (ry ? 0.012 : 0), rx, ry, 0);
  };
  win(1.18, 0.70, 0.03, 1.25, 2.12, 0, 0, Math.PI / 2);
  win(1.10, 0.58, 0.03, 0.07, 2.10, 0, 0, Math.PI / 2);
  win(0.78, 0.58, 0.03, 0.70, 2.12, -0.77, 0, 0);
  win(0.78, 0.58, 0.03, 0.70, 2.12, 0.77, 0, 0);
  win(0.28, 0.50, 0.03, 1.10, 2.10, -0.77, 0, 0);
  win(0.28, 0.50, 0.03, 1.10, 2.10, 0.77, 0, 0);

  batch.box('interior', 0.42, 0.10, 0.46, 0.58, 1.42, 0.08);
  batch.box('seat', 0.40, 0.38, 0.44, 0.50, 1.64, 0.08);
  batch.cyl('steelDark', 0.16, 0.16, 0.035, 12, 0.92, 1.58, 0.10, 'x');
  batch.box('interior', 0.28, 0.16, 0.70, 1.05, 1.48, 0);
  batch.box('yellowDark', 0.04, 0.92, 0.04, 1.22, 1.78, -0.70);
  batch.box('yellowDark', 0.04, 0.92, 0.04, 1.22, 1.78, 0.70);
  batch.box('steel', 0.03, 0.10, 0.04, 0.78, 1.72, -0.78);
  batch.box('steel', 0.03, 0.10, 0.04, 0.78, 1.72, 0.78);

  batch.cyl('exhaust', 0.065, 0.075, 1.62, 10, 1.28, 2.62, -0.58);
  batch.cyl('exhaust', 0.085, 0.07, 0.10, 10, 1.28, 3.46, -0.58);
  batch.cyl('steelDark', 0.09, 0.09, 0.04, 10, 1.28, 3.40, -0.58);
  batch.cyl('exhaust', 0.078, 0.078, 0.55, 10, 1.28, 2.05, -0.58);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    batch.box('steelDark', 0.012, 0.42, 0.012, 1.28 + Math.cos(a) * 0.09, 2.05, -0.58 + Math.sin(a) * 0.09);
  }
  batch.box('rust', 0.16, 0.08, 0.16, 1.28, 1.78, -0.58);

  batch.cyl('yellowDark', 0.11, 0.12, 0.42, 12, 1.30, 2.18, 0.58);
  batch.cyl('charcoal', 0.13, 0.11, 0.12, 12, 1.30, 2.44, 0.58);
  batch.cyl('steel', 0.05, 0.05, 0.55, 8, 1.30, 2.55, 0.58);
  batch.cyl('steelDark', 0.07, 0.05, 0.10, 8, 1.30, 2.86, 0.58);

  const tube = (x1, y1, z1, x2, y2, z2, r = 0.035) => {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dy, dz);
    const geo = new THREE.CylinderGeometry(r, r, len, 8);
    const midX = (x1 + x2) * 0.5;
    const midY = (y1 + y2) * 0.5;
    const midZ = (z1 + z2) * 0.5;
    const dir = new THREE.Vector3(dx, dy, dz).normalize();
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    const eul = new THREE.Euler().setFromQuaternion(quat);
    batch.add('yellow', geo, midX, midY, midZ, eul.x, eul.y, eul.z);
  };
  tube(1.18, 2.72, -0.78, 1.18, 3.18, -0.78);
  tube(1.18, 2.72, 0.78, 1.18, 3.18, 0.78);
  tube(0.12, 2.72, -0.78, 0.12, 3.18, -0.78);
  tube(0.12, 2.72, 0.78, 0.12, 3.18, 0.78);
  tube(1.18, 3.18, -0.78, 0.12, 3.18, -0.78);
  tube(1.18, 3.18, 0.78, 0.12, 3.18, 0.78);
  tube(1.18, 3.18, -0.78, 1.18, 3.18, 0.78);
  tube(0.12, 3.18, -0.78, 0.12, 3.18, 0.78);
  tube(1.18, 2.55, -0.78, 1.55, 1.95, -0.70, 0.03);
  tube(1.18, 2.55, 0.78, 1.55, 1.95, 0.70, 0.03);
  tube(0.12, 2.55, -0.78, -0.05, 1.55, -0.62, 0.03);
  tube(0.12, 2.55, 0.78, -0.05, 1.55, 0.62, 0.03);

  batch.cyl('lampHousing', 0.07, 0.07, 0.08, 10, 1.18, 3.24, -0.78, 'x');
  batch.cyl('lampHousing', 0.07, 0.07, 0.08, 10, 1.18, 3.24, 0.78, 'x');
  batch.cyl('lampHousing', 0.07, 0.07, 0.08, 10, 0.12, 3.24, -0.78, 'x');
  batch.cyl('lampHousing', 0.07, 0.07, 0.08, 10, 0.12, 3.24, 0.78, 'x');
  batch.cyl('beacon', 0.055, 0.06, 0.10, 10, 0.66, 2.86, 0);

  batch.box('steel', 0.22, 0.26, 1.78, 3.58, 0.78, 0);
  batch.box('steelDark', 0.14, 0.16, 1.92, 3.64, 0.62, 0);
  batch.box('steel', 0.10, 0.38, 0.16, 3.56, 0.92, -0.82);
  batch.box('steel', 0.10, 0.38, 0.16, 3.56, 0.92, 0.82);
  for (const z of [-0.58, 0.58]) {
    batch.cyl('lampHousing', 0.12, 0.12, 0.10, 12, 3.58, 1.08, z, 'x');
    batch.cyl('lens', 0.095, 0.095, 0.035, 12, 3.64, 1.08, z, 'x');
  }
  batch.cyl('steel', 0.035, 0.035, 0.16, 8, 3.68, 0.70, -0.28, 'x');
  batch.cyl('steel', 0.035, 0.035, 0.16, 8, 3.68, 0.70, 0.28, 'x');
  batch.add('steel', new THREE.TorusGeometry(0.07, 0.016, 6, 10), 3.74, 0.70, -0.28, 0, Math.PI / 2, 0);
  batch.add('steel', new THREE.TorusGeometry(0.07, 0.016, 6, 10), 3.74, 0.70, 0.28, 0, Math.PI / 2, 0);

  batch.box('steel', 0.58, 0.06, 0.26, 1.08, 0.86, -0.92);
  batch.box('steel', 0.58, 0.06, 0.26, 1.08, 0.86, 0.92);
  batch.box('steel', 0.06, 0.38, 0.06, 0.84, 1.06, -0.92);
  batch.box('steel', 0.06, 0.38, 0.06, 0.84, 1.06, 0.92);
  batch.cyl('steel', 0.018, 0.018, 0.55, 6, 1.22, 1.55, -0.86);
  batch.cyl('steel', 0.018, 0.018, 0.55, 6, 1.22, 1.55, 0.86);

  batch.box('steel', 0.18, 0.04, 0.10, 1.22, 2.22, -0.92);
  batch.box('steel', 0.18, 0.04, 0.10, 1.22, 2.22, 0.92);
  batch.box('hubSteel', 0.02, 0.16, 0.12, 1.32, 2.22, -0.98);
  batch.box('hubSteel', 0.02, 0.16, 0.12, 1.32, 2.22, 0.98);

  const fender = fenderGeometry();
  batch.add('yellow', fender, HALF_WB, 0.86, -HALF_TRACK);
  batch.add('yellow', fender, HALF_WB, 0.86, HALF_TRACK);
  batch.box('yellowDark', 0.78, 0.06, 0.70, HALF_WB, 1.90, -HALF_TRACK);
  batch.box('yellowDark', 0.78, 0.06, 0.70, HALF_WB, 1.90, HALF_TRACK);
  batch.box('steelDark', 0.08, 0.42, 0.62, HALF_WB - 0.92, 1.42, -HALF_TRACK);
  batch.box('steelDark', 0.08, 0.42, 0.62, HALF_WB - 0.92, 1.42, HALF_TRACK);

  batch.cyl('iron', 0.09, 0.09, 1.96, 10, HALF_WB, 0.80, 0, 'z');
  batch.box('steel', 0.30, 0.24, 0.58, HALF_WB, 0.78, 0);
  batch.box('steel', 3.10, 0.16, 0.16, 1.70, 0.64, -0.40);
  batch.box('steel', 3.10, 0.16, 0.16, 1.70, 0.64, 0.40);
  batch.box('steel', 0.20, 0.18, 0.96, 0.30, 0.64, 0);
  batch.box('steel', 0.20, 0.18, 0.96, 3.10, 0.64, 0);
  batch.box('charcoal', 2.70, 0.08, 0.88, 1.72, 0.54, 0);
}

function addRearDetails(batch) {
  batch.box('steel', 2.90, 0.16, 0.16, -1.55, 0.64, -0.40);
  batch.box('steel', 2.90, 0.16, 0.16, -1.55, 0.64, 0.40);
  batch.box('steel', 0.20, 0.18, 0.96, -0.30, 0.64, 0);
  batch.box('steel', 0.20, 0.18, 0.96, -2.85, 0.64, 0);
  batch.box('charcoal', 2.45, 0.08, 0.88, -1.58, 0.54, 0);

  batch.cyl('yellow', 0.28, 0.28, 1.15, 14, -1.15, 1.05, -0.78, 'x');
  batch.cyl('yellow', 0.28, 0.28, 1.15, 14, -1.15, 1.05, 0.78, 'x');
  batch.cyl('yellowDark', 0.29, 0.29, 0.06, 14, -0.60, 1.05, -0.78, 'x');
  batch.cyl('yellowDark', 0.29, 0.29, 0.06, 14, -0.60, 1.05, 0.78, 'x');
  batch.cyl('steel', 0.05, 0.05, 0.10, 8, -0.58, 1.28, -0.78);
  batch.cyl('steel', 0.05, 0.05, 0.10, 8, -0.58, 1.28, 0.78);
  batch.box('steel', 1.20, 0.08, 0.18, -1.15, 0.78, -0.78);
  batch.box('steel', 1.20, 0.08, 0.18, -1.15, 0.78, 0.78);

  batch.box('yellow', 1.55, 0.12, 1.18, -1.85, 0.84, 0);
  batch.box('yellowDark', 1.48, 0.08, 1.10, -1.85, 0.94, 0);
  batch.box('steel', 0.70, 0.32, 0.88, -1.70, 1.08, 0);
  batch.box('charcoal', 0.62, 0.06, 0.80, -1.70, 1.26, 0);
  batch.box('yellow', 0.92, 0.42, 1.12, -2.35, 1.08, 0);
  batch.box('grille', 0.06, 0.28, 0.96, -2.80, 1.08, 0);

  const fender = fenderGeometry();
  batch.add('yellow', fender, -HALF_WB, 0.86, -HALF_TRACK);
  batch.add('yellow', fender, -HALF_WB, 0.86, HALF_TRACK);
  batch.box('yellowDark', 0.70, 0.06, 0.70, -HALF_WB, 1.90, -HALF_TRACK);
  batch.box('yellowDark', 0.70, 0.06, 0.70, -HALF_WB, 1.90, HALF_TRACK);
  batch.box('steelDark', 0.08, 0.42, 0.62, -HALF_WB + 0.92, 1.42, -HALF_TRACK);
  batch.box('steelDark', 0.08, 0.42, 0.62, -HALF_WB + 0.92, 1.42, HALF_TRACK);

  batch.cyl('iron', 0.09, 0.09, 1.96, 10, -HALF_WB, 0.80, 0, 'z');
  batch.box('steel', 0.30, 0.24, 0.58, -HALF_WB, 0.78, 0);

  batch.box('steel', 0.18, 0.55, 0.12, -2.95, 0.95, -0.38);
  batch.box('steel', 0.18, 0.55, 0.12, -2.95, 0.95, 0.38);
  batch.box('iron', 0.55, 0.08, 0.10, -3.22, 0.78, -0.38, 0, 0, 0.35);
  batch.box('iron', 0.55, 0.08, 0.10, -3.22, 0.78, 0.38, 0, 0, 0.35);
  batch.box('iron', 0.42, 0.07, 0.08, -3.18, 1.18, -0.22, 0, 0, -0.45);
  batch.box('iron', 0.42, 0.07, 0.08, -3.18, 1.18, 0.22, 0, 0, -0.45);
  batch.box('steel', 0.36, 0.10, 0.16, -3.28, 0.62, 0);
  batch.cyl('bolt', 0.05, 0.05, 0.14, 8, -3.46, 0.62, 0);
  batch.cyl('steelDark', 0.10, 0.10, 0.07, 10, -3.46, 0.70, 0);
  batch.box('lampHousing', 0.06, 0.14, 0.18, -2.72, 1.18, -0.52);
  batch.box('lampHousing', 0.06, 0.14, 0.18, -2.72, 1.18, 0.52);
}

function addPivotDetails(batch) {
  batch.cyl('steel', 0.15, 0.17, 0.78, 12, 0, 0.80, 0);
  batch.cyl('iron', 0.22, 0.22, 0.10, 12, 0, 1.16, 0);
  batch.cyl('iron', 0.22, 0.22, 0.10, 12, 0, 0.46, 0);
  batch.box('steelDark', 0.40, 0.30, 0.58, 0, 0.80, 0);
  batch.cyl('bolt', 0.05, 0.05, 0.86, 8, 0, 0.80, 0);
}

function makeRam(mats, name) {
  const g = new THREE.Group();
  g.name = name;
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1, 8), mats.hyd);
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 1, 8), mats.hydRod);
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

function worldOn(half, local, out) {
  out.copy(local);
  half.localToWorld(out);
  half.parent.worldToLocal(out);
  return out;
}

export function createK700() {
  const mats = makeMats();
  const root = new THREE.Group();
  root.name = 'K700Root';

  const front = new THREE.Group();
  front.name = 'K700Front';
  const rear = new THREE.Group();
  rear.name = 'K700Rear';
  const pivot = new THREE.Group();
  pivot.name = 'K700Pivot';

  const frontBatch = new Batch();
  addFrontDetails(frontBatch, mats);
  frontBatch.build(front, mats, 'K700Front');

  const rearBatch = new Batch();
  addRearDetails(rearBatch);
  rearBatch.build(rear, mats, 'K700Rear');

  const pivotBatch = new Batch();
  addPivotDetails(pivotBatch);
  pivotBatch.build(pivot, mats, 'K700Pivot');

  const ramL = makeRam(mats, 'K700RamL');
  const ramR = makeRam(mats, 'K700RamR');
  root.add(front, rear, pivot, ramL, ramR);

  const tireGeos = makeTireGeometries();
  const wheels = [];
  for (const c of K700_CORNERS) {
    const half = c.xw > 0 ? front : rear;
    const pivotG = new THREE.Group();
    pivotG.name = 'K700WheelPivot_' + c.tag;
    pivotG.position.set(c.xw, c.restY, c.zw);
    const spin = makeWheel(c.tag, tireGeos, mats);
    pivotG.add(spin);
    half.add(pivotG);
    wheels.push({ ...c, pivot: pivotG, spin, half });
  }

  const ramFrontL = new THREE.Vector3(0.38, 0.78, -0.38);
  const ramRearL = new THREE.Vector3(-0.42, 0.78, -0.52);
  const ramFrontR = new THREE.Vector3(0.38, 0.78, 0.38);
  const ramRearR = new THREE.Vector3(-0.42, 0.78, 0.52);

  function applyPose(dz, steer, spinAngles) {
    const art = THREE.MathUtils.clamp(steer, -0.62, 0.62);
    front.rotation.y = art;
    rear.rotation.y = -art * 0.92;
    front.updateMatrixWorld(true);
    rear.updateMatrixWorld(true);
    root.updateMatrixWorld(true);

    poseRam(ramL, worldOn(front, ramFrontL, _from), worldOn(rear, ramRearL, _to));
    poseRam(ramR, worldOn(front, ramFrontR, _from), worldOn(rear, ramRearR, _to));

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
