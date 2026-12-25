import { finishVehicle, finishWheel, headlights } from './finish.js';
import { decal } from './fabrication.js';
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
export const K700_WHEEL_Y = 0.7 + K700_LIFT;
export const K700_PIVOT_X = -0.013;
export const K700_PIVOT_Y = 1.08 + K700_LIFT;
export const K700_TWIST_X = -0.4425;
export const K700_TWIST_Y = 1.091 + K700_LIFT;
export const K700_MAX_ART = (30 * Math.PI) / 180;
export const K700_MAX_TWIST = (16 * Math.PI) / 180;

const HALF_TRACK = K700_TRACK * 0.5;

export const K700_CORNERS = [
  {
    tag: 'FL',
    xw: K700_FRONT_X,
    zw: -HALF_TRACK,
    restY: K700_WHEEL_Y,
    radius: K700_TIRE_RADIUS,
    sd: 1,
    s: 1,
    index: 0,
  },
  {
    tag: 'FR',
    xw: K700_FRONT_X,
    zw: HALF_TRACK,
    restY: K700_WHEEL_Y,
    radius: K700_TIRE_RADIUS,
    sd: 1,
    s: -1,
    index: 1,
  },
  {
    tag: 'RL',
    xw: K700_REAR_X,
    zw: -HALF_TRACK,
    restY: K700_WHEEL_Y,
    radius: K700_TIRE_RADIUS,
    sd: 0,
    s: 1,
    index: 2,
  },
  {
    tag: 'RR',
    xw: K700_REAR_X,
    zw: HALF_TRACK,
    restY: K700_WHEEL_Y,
    radius: K700_TIRE_RADIUS,
    sd: 0,
    s: -1,
    index: 3,
  },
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
        const dirt = Math.pow(y / n, 1.55) * 0.28 + hash2(x * 0.05, y * 0.08) * 0.1;
        const scratch = hash2(x * 0.9, y * 0.04) > 0.962 ? 0.16 : 0;
        const rust = hash2(x * 0.31, y * 0.27) > 0.986 ? 0.28 : 0;
        let r = 0.83 - dirt * 0.5 - scratch * 0.22 + rust * 0.1;
        let g = 0.65 - dirt * 0.44 - scratch * 0.2 - rust * 0.16;
        let b = 0.16 - dirt * 0.1 - scratch * 0.07 - rust * 0.08;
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
        data[i + 1] = v * 0.9 * 255;
        data[i + 2] = v * 0.78 * 255;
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
  mat.forceSinglePass = true;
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
      metalness: 0.1,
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
    steelDark: std(0x17181a, { metalness: 0.5, roughness: 0.54 }),
    charcoal: std(0x232528, { metalness: 0.4, roughness: 0.58 }),
    iron: std(0x3c3f44, { metalness: 0.7, roughness: 0.4, roughnessMap: metalMaps.rough }),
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
    bolt: std(0x9aa0a6, { metalness: 0.84, roughness: 0.3 }),
    grille: std(0x1a1b1e, { metalness: 0.36, roughness: 0.52 }),
    gasket: std(0x121314, { metalness: 0.02, roughness: 0.8 }),
    light: std(0xe3dac2, { metalness: 0.34, roughness: 0.22 }),
    amber: std(0xe67315, { roughness: 0.25 }),
    red: std(0x9f1f15, { roughness: 0.28 }),
    glass: glass(0x365562, 0.47),
    lampHousing: std(0x2a2c2f, { metalness: 0.56, roughness: 0.38 }),
    exhaust: std(0x3a332c, { metalness: 0.46, roughness: 0.64 }),
    rust: std(0x6a3a22, { metalness: 0.22, roughness: 0.74 }),
    seat: std(0x3a2a1c, { metalness: 0.04, roughness: 0.82 }),
    hyd: std(0x4a4e54, { metalness: 0.72, roughness: 0.32 }),
    hydRod: std(0xc8ccd0, { metalness: 0.88, roughness: 0.22 }),
    hose: std(0x1a1a1c, { metalness: 0.08, roughness: 0.64 }),
    interior: std(0x2a241c, { metalness: 0.06, roughness: 0.76 }),
    dash: std(0x3a3428, { metalness: 0.08, roughness: 0.7 }),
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
      // Keep smooth lathed normals and the hard edges of stamped panels.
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

function extrudeShape(shape, depth, bevel = 0.01, curveSegments = 3) {
  return new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 1,
    curveSegments,
  });
}

// Coordinates below are in metres above level ground. Keep the wheel envelope
// identical to the contact model even as the tread rotates.
const tau = Math.PI * 2;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

function panel(batch, key, x, y, z, w, h, d, radius = 0.035, axis = 'z', tilt = 0) {
  const depth = axis === 'x' ? w : d;
  const width = axis === 'x' ? d : w;
  const bevel = Math.min(0.012, radius * 0.35, depth * 0.24);
  const geo = extrudeShape(roundedRectShape(width - bevel * 2, h - bevel * 2, radius), depth - bevel * 2, bevel);
  geo.center();
  if (axis === 'x') geo.rotateY(Math.PI / 2);
  batch.add(key, geo, x, y, z, 0, 0, tilt);
}

function pipe(batch, key, radius, points, n = 6) {
  const path = points.map((pt) => V(...pt));
  for (let i = 1; i < path.length; i++) {
    const delta = path[i].clone().sub(path[i - 1]);
    const mid = path[i].clone().lerp(path[i - 1], 0.5);
    const geo = new THREE.CylinderGeometry(radius, radius, delta.length() + 0.005, n);
    geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), delta.normalize()));
    batch.add(key, geo, mid.x, mid.y, mid.z);
  }
}

function lathe(section, segments = 32) {
  return new THREE.LatheGeometry(
    section.map(([r, z]) => new THREE.Vector2(r, z)),
    segments
  ).rotateX(Math.PI / 2);
}

// Rounded shoulders, dished pressed rim and tapering agricultural chevrons.
// Sample the same radial profile for the tread roots as for the casing.
function makeTireGeometries() {
  const r = K700_TIRE_RADIUS;
  const w = K700_TIRE_WIDTH / 2;
  const profile = [
    [0.802, 0],
    [0.797, 0.12],
    [0.785, 0.23],
    [0.758, 0.294],
    [0.709, 0.335],
    [0.645, 0.367],
    [0.553, w],
    [0.469, 0.372],
    [0.411, 0.335],
    [0.391, 0.305],
  ];
  const section = profile
    .slice(1)
    .reverse()
    .map(([a, z]) => [a, -z])
    .concat(profile);
  const carcass = lathe(section, 40);
  const v = [];
  function quad(a, b, c, d) {
    v.push(...a, ...b, ...c, ...a, ...c, ...d);
  }
  for (let i = 0; i < 20; i++) {
    for (const side of [-1, 1]) {
      const base = (tau * (i + (side === 1 ? 0.34 : 0))) / 20;
      const rows = profile.slice(0, 6).map(([radius, z], j) => {
        const t = z / w,
          theta = base + 0.28 * t + 0.045 * t * t;
        const point = (angle, h) => [Math.cos(angle) * h, Math.sin(angle) * h, side * (z + 0.004)];
        const outer = Math.min(r, radius + [0.048, 0.052, 0.056, 0.056, 0.049, 0.02][j]);
        const half = 0.069 - 0.018 * t;
        // Order each ring the same way when traversing either shoulder.
        return [
          point(theta - side * half, radius - 0.012),
          point(theta - side * (half - 0.012), outer),
          point(theta + side * (half - 0.012), outer),
          point(theta + side * half, radius - 0.012),
        ];
      });
      for (let j = 1; j < rows.length; j++) {
        const a = rows[j - 1],
          b = rows[j];
        for (let k = 0; k < 4; k++) quad(a[k], a[(k + 1) % 4], b[(k + 1) % 4], b[k]);
      }
      const a = rows[0],
        b = rows[rows.length - 1];
      quad(a[3], a[2], a[1], a[0]);
      quad(...b);
    }
  }
  const tread = new THREE.BufferGeometry();
  tread.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  tread.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((v.length / 3) * 2), 2));
  tread.computeVertexNormals();
  // One outward-facing assembly is reused and turned around on the left side.
  const rim = lathe([
    [0, -0.25],
    [0.32, -0.25],
    [0.42, -0.318],
    [0.428, -0.338],
    [0.438, -0.328],
    [0.438, 0.322],
    [0.448, 0.335],
    [0.446, 0.356],
    [0.41, 0.355],
    [0.394, 0.333],
    [0.38, 0.236],
    [0.344, 0.219],
    [0.312, 0.234],
    [0.28, 0.29],
    [0.225, 0.29],
    [0.215, 0.33],
    [0, 0.33],
  ]);
  const hub = lathe(
    [
      [0.205, 0.312],
      [0.211, 0.336],
      [0.2, 0.36],
      [0.17, 0.361],
      [0.158, 0.392],
      [0.13, 0.41],
      [0, 0.41],
    ],
    24
  );
  const bolts = [];
  for (let i = 0; i < 10; i++) {
    const a = (tau * i) / 10;
    bolts.push(
      xform(
        new THREE.CylinderGeometry(0.025, 0.026, 0.038, 6),
        0.258 * Math.cos(a),
        0.258 * Math.sin(a),
        0.302,
        Math.PI / 2
      )
    );
  }
  const bead = lathe(
    [
      [0.47, 0.365],
      [0.477, 0.38],
      [0.49, 0.381],
      [0.495, 0.373],
    ],
    32
  ).toNonIndexed();
  return {
    carcass,
    lugs: mergeGeometries([tread, bead, bead.clone().rotateY(Math.PI)]),
    rim,
    hub,
    bolts: mergeGeometries(bolts),
  };
}

function makeWheel(tag, geos, mats, outward) {
  const spin = new THREE.Group();
  spin.name = 'K700WheelSpin_' + tag;
  function add(key, material, mirror = false) {
    const mesh = new THREE.Mesh(geos[key], mats[material]);
    mesh.name = tag + '_' + key;
    if (mirror && outward < 0) mesh.rotation.y = Math.PI;
    mesh.castShadow = key === 'carcass';
    mesh.receiveShadow = true;
    spin.add(mesh);
  }
  add('carcass', 'rubber');
  add('lugs', 'rubberDeep');
  add('rim', 'yellow', true);
  add('hub', 'steel', true);
  add('bolts', 'bolt', true);
  return finishWheel(spin);
}

function guards(batch, x, rear) {
  // Formed sheet guards leave space for full bump travel. No closed wheel skirts.
  const center = K700_WHEEL_Y;
  const arc = new THREE.Shape();
  arc.absarc(0, 0, 1.055, 0.58, Math.PI - 0.58, false);
  arc.absarc(0, 0, 1.0, Math.PI - 0.58, 0.58, true);
  arc.closePath();
  const skin = extrudeShape(arc, 0.86, 0.008, 15).translate(0, 0, -0.43);
  const lip = extrudeShape(arc, 0.028, 0.004, 15).translate(0, 0, -0.014);
  for (const side of [-1, 1]) {
    const z = side * HALF_TRACK;
    batch.add('yellow', skin, x, center, z);
    batch.add('yellowDark', lip, x, center, z + side * 0.445);
    for(const angle of [.69,1.13,1.57,2.01,2.45]) {
      batch.cyl('bolt',.017,.018,.037,6,x+Math.cos(angle)*1.027,center+Math.sin(angle)*1.027,z+side*.461,'z');
    }
    for (const dir of [-1, 1]) {
      const px = x + dir * 0.862;
      batch.box('yellowDark', 0.065, 0.16, 0.86, px, 1.37, z, 0, 0, dir * 0.35);
      if (dir < 0) batch.box('rubberDeep', 0.038, 0.42, 0.756, x - 0.922, 1.13, z, 0, 0, -0.09);
      pipe(batch, 'steel', 0.043, [
        [x + dir * 0.5, 1.27, side * 0.36],
        [x + dir * 0.54, 1.65, side * 0.61],
        [x + dir * 0.54, 1.7, z],
      ]);
    }
    if (rear) {
      panel(batch, 'steel', x - 0.85, 1.51, z, 0.09, 0.162, 0.36, 0.04, 'x');
      panel(batch, 'red', x - 0.901, 1.51, z, 0.022, 0.112, 0.27, 0.027, 'x');
    }
  }
}

function addCab(b) {
  // Glazing sits between actual pillars, with slim weatherstrips around it.
  panel(b, 'yellowDark', 0.6, 1.79, 0, 1.57, 0.19, 1.18, 0.065);
  panel(b, 'yellow', 0.6, 2.075, 0, 1.53, 0.39, 1.9, 0.075);
  panel(b, 'gasket', 0.6, 2.29, 0, 1.53, 0.055, 1.915, 0.023);
  panel(b, 'gasket', 0.6, 3.268, 0, 1.62, 0.06, 2.03, 0.021);
  panel(b, 'yellow', 0.6, 3.344, 0, 1.69, 0.115, 2.09, 0.05);
  panel(b, 'yellowDark', 0.6, 3.412, 0, 1.55, 0.04, 1.91, 0.017);
  panel(b, 'yellow', 0.51, 3.45, 0, 0.88, 0.04, 1.21, 0.018);
  for (const s of [-1, 1]) {
    const z = s * 0.929;
    for (const x of [-0.113, 1.313]) b.box('yellow', 0.085, 0.99, 0.082, x, 2.78, z);
    // Door, front quarter light and windscreen with divider and wiper.
    panel(b, 'glass', 0.6, 2.78, z, 1.37, 0.97, 0.015, 0.038);
    b.box('gasket', 0.043, 0.99, 0.037, 0.969, 2.78, z + s * 0.014);
    b.box('yellow', 0.038, 1.34, 0.035, 0.982, 2.592, z + s * 0.04);
    b.box('gasket', 1.04, 0.042, 0.038, 0.437, 2.321, z + s * 0.01);
    b.box('gasket', 1.04, 0.042, 0.038, 0.437, 3.225, z + s * 0.01);
    panel(b, 'yellowDark', 0.436, 2.095, s * 0.957, 1.008, 0.315, 0.021);
    panel(b, 'yellow', 0.436, 2.095, s * 0.973, 0.949, 0.26, 0.018);
    b.box('steel', 0.17, 0.035, 0.042, 0.096, 2.159, s * 1.006);
    for (const y of [2.04, 3.09]) b.cyl('iron', 0.022, 0.022, 0.105, 8, 0.981, y, s * 0.983);
    pipe(b, 'steel', 0.019, [
      [1.24, 3.16, z],
      [1.18, 3.19, s * 1.32],
      [1.14, 2.87, s * 1.32],
    ]);
    pipe(b, 'steel', 0.013, [
      [1.22, 3.01, z],
      [1.18, 3.16, s * 1.31],
    ]);
    panel(b, 'gasket', 1.14, 2.894, s * 1.32, 0.085, 0.325, 0.193, 0.042, 'x');
    panel(b, 'hubSteel', 1.094, 2.894, s * 1.32, 0.015, 0.294, 0.166, 0.037, 'x');
    for (const x of [-0.105, 1.313]) {
      panel(b, 'glass', x, 2.78, s * 0.46, 0.015, 0.951, 0.88, 0.03, 'x');
      b.box('gasket', 0.042, 0.964, 0.038, x, 2.78, s * 0.019);
    }
    pipe(b, 'gasket', 0.012, [
      [1.36, 2.28, s * 0.15],
      [1.361, 2.68, s * 0.51],
      [1.36, 2.78, s * 0.53],
    ]);
    b.box('gasket', 0.019, 0.026, 0.564, 1.369, 2.727, s * 0.523, 0.08 * s);
    b.cyl('steel', 0.105, 0.115, 0.104, 16, 1.38, 3.208, s * 0.791, 'x');
    b.cyl('light', 0.087, 0.087, 0.016, 16, 1.44, 3.208, s * 0.791, 'x');
    b.cyl('steel', 0.091, 0.103, 0.115, 14, -0.189, 3.199, s * 0.795, 'x');
    b.cyl('light', 0.078, 0.078, 0.012, 14, -0.25, 3.199, s * 0.795, 'x');
    // Boarding steps on the front frame, clear of the hinge and tire sweep.
    for (const x of [0.174, 0.45]) {
      pipe(b, 'steel', 0.023, [
        [x, 1.86, s * 0.89],
        [x, 1.63, s * 1.11],
        [x, 0.64, s * 1.11],
      ]);
    }
    for (const y of [0.65, 1.022, 1.394, 1.76]) {
      b.box('steel', 0.365, 0.044, 0.279, 0.31, y, s * 1.11);
      for (let j = 0; j < 4; j++) b.box('iron', 0.32, 0.016, 0.024, 0.31, y + 0.026, s * (1.02 + j * 0.06));
    }
    pipe(b, 'iron', 0.018, [
      [0.06, 1.86, s * 0.94],
      [0.023, 1.906, s * 1.049],
      [0.023, 2.72, s * 1.049],
      [0.06, 2.76, s * 0.942],
    ]);
  }
  panel(b, 'dash', 1.165, 2.36, 0, 0.249, 0.215, 1.55, 0.047);
  for (const z of [-0.376, 0.395]) {
    panel(b, 'seat', 0.4, 2.365, z, 0.5, 0.137, 0.554, 0.06);
    panel(b, 'seat', 0.17, 2.597, z, 0.142, 0.491, 0.54, 0.068, 'z', 0.1);
  }
  pipe(b, 'steel', 0.027, [
    [1.17, 2.28, -0.379],
    [0.851, 2.6, -0.379],
  ]);
  b.add('gasket', new THREE.TorusGeometry(0.192, 0.019, 5, 20), 0.844, 2.601, -0.379, Math.PI / 2, 0, 0.55);
  b.box('steel', 0.035, 0.032, 0.39, 0.844, 2.601, -0.379);
  b.cyl('steel', 0.11, 0.109, 0.05, 14, 0.243, 3.478, 0.76);
  b.cyl('amber', 0.072, 0.093, 0.145, 14, 0.243, 3.57, 0.76);
}

// Cross sections are laid along X. Raked nose, rolled edges and a stepped
// bonnet keep the sheet metal distinct from the cooling panels and frame.
function addFrontDetails(b) {
  for (const s of [-1, 1]) {
    b.box('steel', 3.32, 0.287, 0.157, 1.728, 0.92, s * 0.373);
    b.box('iron', 1.63, 0.159, 0.113, 0.938, 1.105, s * 0.376);
    pipe(b, 'steel', 0.083, [
      [0.137, 1.008, s * 0.31],
      [0.286, 1.63, s * 0.422],
      [0.91, 1.83, s * 0.413],
    ]);
  }
  panel(b, 'steel', 0.482, 1.408, 0, 0.784, 0.598, 1.114, 0.074);
  panel(b, 'yellowDark', 1.062, 1.5, 0, 0.706, 0.604, 1.12, 0.096);
  panel(b, 'steel', 2.24, 1.24, 0, 2.461, 0.432, 1.085, 0.087);
  panel(b, 'yellow', 2.543, 1.827, 0, 2.376, 1.094, 1.154, 0.16);
  panel(b, 'yellowDark', 2.638, 2.003, 0, 2.29, 0.057, 1.48, 0.023);
  panel(b, 'yellow', 2.552, 2.197, 0, 2.395, 0.347, 1.518, 0.102);
  panel(b, 'yellow', 2.56, 2.385, 0, 2.196, 0.059, 1.28, 0.026);
  panel(b, 'yellowDark', 2.478, 2.422, 0, 1.773, 0.026, 0.516, 0.009);
  for (const s of [-1, 1]) {
    panel(b, 'steelDark', 2.53, 2.186, s * 0.766, 1.846, 0.246, 0.032, 0.031);
    for (let j = 0; j < 22; j++)
      b.box('iron', 0.022, 0.192, 0.047, 1.741 + j * 0.075, 2.186, s * 0.793, 0, 0, -0.22);
    panel(b, 'yellow', 3.2, 1.672, s * 0.66, 0.811, 0.602, 0.212, 0.06);
    panel(b, 'grille', 3.217, 1.661, s * 0.781, 0.62, 0.429, 0.024, 0.034);
    for (let i = 0; i < 6; i++) b.box('yellowDark', 0.571, 0.022, 0.038, 3.22, 1.496 + i * 0.066, s * 0.804);
    for (const x of [1.496, 3.575]) b.box('steel', 0.048, 0.194, 0.032, x, 2.043, s * 0.768);
    b.box('iron', 0.618, 0.103, 0.113, 3.202, 1.08, s * 0.433);
    b.box('steel', 0.112, 0.277, 0.091, 3.52, 1.158, s * 0.445, 0, 0, 0.1);
  }
  panel(b, 'yellow', 3.696, 1.813, 0, 0.227, 1.143, 1.771, 0.129, 'x');
  panel(b, 'gasket', 3.821, 1.82, 0, 0.054, 0.993, 1.599, 0.097, 'x');
  panel(b, 'grille', 3.85, 1.82, 0, 0.028, 0.91, 1.513, 0.064, 'x');
  for (let i = 0; i < 23; i++) b.box('iron', 0.045, 0.819, 0.022, 3.876, 1.82, (i - 11) * 0.064);
  for (const y of [1.53, 1.82, 2.112]) b.box('steel', 0.042, 0.034, 1.45, 3.9, y, 0);
  panel(b, 'yellowDark', 3.91, 1.82, 0, 0.041, 0.223, 0.218, 0.036, 'x');
  b.box('yellow', 0.02, 0.098, 0.098, 3.945, 1.82, 0, Math.PI / 4);
  panel(b, 'steel', 3.587, 1.007, 0, 0.332, 0.278, 2.224, 0.051, 'x');
  panel(b, 'yellow', 3.706, 1.175, 0, 0.174, 0.095, 2.182, 0.037, 'x');
  for (const s of [-1, 1]) {
    b.cyl('gasket', 0.168, 0.17, 0.194, 18, 3.683, 1.374, s * 0.987, 'x');
    b.cyl('hubSteel', 0.144, 0.144, 0.035, 18, 3.789, 1.374, s * 0.987, 'x');
    b.cyl('light', 0.118, 0.118, 0.024, 18, 3.816, 1.374, s * 0.987, 'x');
    panel(b, 'amber', 3.763, 1.034, s * 0.949, 0.029, 0.085, 0.192, 0.02, 'x');
    for (let j = 0; j < 2; j++) b.cyl('bolt', 0.023, 0.025, 0.041, 6, 3.763, 0.996, s * (0.29 + j * 0.24), 'x');
    b.add('rust', new THREE.TorusGeometry(0.084, 0.025, 6, 16), 3.815, 0.964, s * 0.701);
  }
  // Offset stacks keep the centre of the windscreen clear.
  const x = 1.671;
  b.cyl('exhaust', 0.081, 0.091, 1.122, 14, x, 2.938, -0.525);
  b.cyl('steel', 0.115, 0.115, 0.705, 16, x, 2.803, -0.525);
  for (const y of [2.49, 3.107]) b.cyl('iron', 0.128, 0.128, 0.044, 16, x, y, -0.525);
  pipe(
    b,
    'exhaust',
    0.079,
    [
      [x, 3.47, -0.525],
      [x, 3.604, -0.525],
      [1.555, 3.708, -0.525],
    ],
    14
  );
  b.cyl('charcoal', 0.094, 0.108, 0.637, 16, x, 2.704, 0.48);
  b.cyl('iron', 0.17, 0.128, 0.122, 16, x, 3.004, 0.48);
  b.cyl('yellowDark', 0.139, 0.187, 0.062, 16, x, 3.094, 0.48);
  guards(b, K700_FRONT_X, false);
  addCab(b);
}

function addRearDetails(b) {
  for (const side of [-1, 1]) {
    const z = side * 0.36;
    b.box('steel', 2.11, 0.241, 0.164, -1.288, 0.926, z);
    b.box('iron', 1.958, 0.071, 0.189, -1.315, 1.075, z);
    b.box('steel', 0.183, 0.726, 0.135, -2.307, 1.219, z);
    pipe(b, 'steel', 0.072, [
      [-2.17, 0.913, z],
      [-2.564, 0.719, z],
      [-2.961, 0.694, z * 1.14],
    ]);
    pipe(b, 'hyd', 0.061, [
      [-2.287, 1.521, z],
      [-2.708, 1.31, z],
    ]);
    pipe(b, 'hydRod', 0.036, [
      [-2.68, 1.326, z],
      [-2.911, 0.719, z * 1.14],
    ]);
    b.cyl('bolt', 0.077, 0.077, 0.192, 10, -2.933, 0.706, z * 1.14, 'z');
    pipe(b, 'hose', 0.024, [
      [-0.273, 1.202, z],
      [-0.436, 1.419, z],
      [-0.958, 1.431, z],
      [-1.193, 1.301, z],
    ]);
  }
  panel(b, 'yellowDark', -1.471, 1.326, 0, 1.725, 0.431, 1.084, 0.058);
  panel(b, 'yellow', -1.6, 1.706, 0, 1.424, 0.485, 1.167, 0.119);
  for (const x of [-2.024, -1.169]) panel(b, 'steel', x, 1.714, 0, 0.066, 0.501, 1.185, 0.118, 'x');
  b.cyl('gasket', 0.113, 0.101, 0.059, 12, -1.791, 1.976, 0.285);
  b.cyl('iron', 0.121, 0.124, 0.047, 12, -1.791, 2.024, 0.285);
  panel(b, 'steel', -2.348, 1.514, 0, 0.128, 0.375, 1.011, 0.042, 'x');
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) b.cyl('bolt', 0.031, 0.033, 0.029, 8, -2.426, 1.417 + 0.085 * i, s * 0.291, 'x');
    pipe(b, 'iron', 0.039, [
      [-2.397, 1.625, s * 0.465],
      [-2.502, 1.823, s * 0.465],
      [-2.502, 1.826, s * 0.1],
      [-2.384, 1.652, s * 0.1],
    ]);
  }
  b.box('steel', 0.282, 0.193, 1.07, -2.234, 0.929, 0);
  b.box('iron', 0.604, 0.109, 0.192, -2.595, 0.851, 0);
  b.add('rust', new THREE.TorusGeometry(0.105, 0.041, 6, 16), -2.916, 0.852, 0, Math.PI / 2);
  guards(b, K700_REAR_X, true);
}

function addPivotDetails(batch) {
  batch.cyl('steel', 0.16, 0.18, 0.72, 12, K700_PIVOT_X, yy(0.92), 0);
  batch.cyl('iron', 0.24, 0.24, 0.1, 12, K700_PIVOT_X, yy(1.26), 0);
  batch.cyl('iron', 0.24, 0.24, 0.1, 12, K700_PIVOT_X, yy(0.58), 0);
  batch.box('steelDark', 0.46, 0.34, 0.62, K700_PIVOT_X, yy(0.92), 0);
  batch.cyl('bolt', 0.055, 0.055, 0.82, 8, K700_PIVOT_X, yy(0.92), 0);
  batch.box('steel', 0.38, 0.22, 0.28, K700_TWIST_X, yy(0.96), 0);
  batch.cyl('iron', 0.12, 0.12, 0.36, 10, K700_TWIST_X, yy(0.96), 0, 'x');
  batch.cyl('hose', 0.028, 0.028, 0.55, 6, -0.22, yy(1.18), -0.22, 'x');
  batch.cyl('hose', 0.028, 0.028, 0.55, 6, -0.22, yy(1.18), 0.22, 'x');
  batch.cyl('hose', 0.022, 0.022, 0.42, 6, -0.18, yy(1.08), -0.3, 'x');
  batch.cyl('hose', 0.022, 0.022, 0.42, 6, -0.18, yy(1.08), 0.3, 'x');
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
  ram.userData.barrel.scale.set(1, len * 0.6, 1);
  ram.userData.barrel.position.set(0, -len * 0.2, 0);
  ram.userData.rod.scale.set(1, len * 0.54, 1);
  ram.userData.rod.position.set(0, len * 0.23, 0);
}

function anchor(half, local, out) {
  // Both frame groups are one level below their moving pivot.
  out.copy(local).add(half.position).applyQuaternion(half.parent.quaternion).add(half.parent.position);
  return out;
}

export function createK700() {
  const mats = makeMats();
  finishVehicle(mats);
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

  // Axles follow suspension offsets, while steering and frame roll are
  // applied at their actual hinge origins. Tires share the physics centres.
  const axles = [K700_FRONT_X, K700_REAR_X].map((x, i) => {
    const axle = new THREE.Group();
    const parts = new Batch();
    parts.cyl('steel', 0.117, 0.117, 1.93, 12, 0, 0, 0, 'z');
    parts.cyl('iron', 0.253, 0.258, 0.482, 14, 0, 0, 0, 'z');
    parts.build(axle, mats, i ? 'RearAxle' : 'FrontAxle');
    axle.position.x = x;
    (i ? root : front).add(axle);
    return axle;
  });
  const rearWheels = new THREE.Group();
  rearWheels.name = 'K700RearWheels';

  const pivot = new THREE.Group();
  pivot.name = 'K700Pivot';

  const frontBatch = new Batch();
  addFrontDetails(frontBatch);
  headlights(front,3.83,1.374,.987);
  for (const s of [-1,1]) {
    frontBatch.box('steelDark',.602,.151,.044,3.1,2.185,s*.828);
    for (const d of [-1,1]) {
      frontBatch.cyl('bolt',.016,.016,.022,6,3.1+.259*d,2.185,s*.851,'z');
      frontBatch.cyl('steel',.009,.009,.224,8,3.84,1.374,s*.987+d*.049,'y');
    }
    decal(front,'K-700',.419,.102,[3.1,2.184,s*.852],[0,s<0?Math.PI:0,0],'#f7d689');
  }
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
    frontPivot.rotation.y = art;
    const twist = THREE.MathUtils.clamp(
      Math.atan2((dz[2] || 0) - (dz[3] || 0), K700_TRACK),
      -K700_MAX_TWIST,
      K700_MAX_TWIST
    );
    rearTwist.rotation.x = twist;
    for (let i = 0; i < 2; i++) {
      const l = dz[2 * i] || 0,
        r = dz[2 * i + 1] || 0;
      axles[i].position.y = K700_WHEEL_Y + (l + r) * 0.5;
      axles[i].rotation.x = Math.atan2(l - r, K700_TRACK);
    }

    poseRam(ramL, anchor(front, ramFrontL, _from), anchor(rear, ramRearL, _to));
    poseRam(ramR, anchor(front, ramFrontR, _from), anchor(rear, ramRearR, _to));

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
