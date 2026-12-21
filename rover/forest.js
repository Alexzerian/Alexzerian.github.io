import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  asphaltMask,
  bogMask,
  distToRoads,
  meadowMask,
  mudPitMask,
  roadMask,
  ROADS,
  supportHeightAt,
  yardMask,
} from './terrain.js';
import { WATER_BODIES, waterSample } from './water.js';

function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function paintGeo(geo, color) {
  const count = geo.attributes.position.count;
  const colors = new Float32Array(count * 3);
  const c = new THREE.Color(color);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

// One repeatable spray of needles per pair of branches. The solid top
// connects to the trunk. Cutout edges write depth, avoiding alpha sorting.
function makeBoughMaterial() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const rng = mulberry32(705);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, 256, 55);
  function twig(x, y, endX, endY, width, shade) {
    ctx.lineWidth = width;
    ctx.strokeStyle = 'rgb(' + shade + ',' + shade + ',' + shade + ')';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(endX, endY);
    ctx.stroke();
  }
  for (let k = -1; k <= 8; k++) {
    const x = k * 32 + 16;
    const y = 173 + rng() * 69;
    const bend = rng() * 27 - 13;
    twig(x, 24, x + bend, y, 5, 165);
    for (let i = 0; i < 80; i++) {
      const t = i / 80;
      const a = x + bend * t,
        b = 37 + t * (y - 37);
      const reach = (i % 2 ? 1 : -1) * (8 + rng() * 38) * (1 - t * 0.8);
      const shade = Math.round(149 + 90 * rng() + 15 * t);
      twig(a, b, a + reach, b + 8 + rng() * 25, 4 * (1 - t) + 2, shade);
      twig(a + reach * 0.6, b + 9, a + reach * 1.04, b + 29, 1.8, Math.min(255, shade + 16));
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = THREE.RepeatWrapping;
  const mat = makeTrunkMaterial();
  mat.map = map;
  mat.alphaTest = 0.39;
  mat.side = THREE.DoubleSide;
  return mat;
}

function makePineGeometry(variant = 0) {
  const rng = mulberry32(1824 + variant);
  const h = [6.2, 5.4, 7.2][variant];
  const r = variant === 2 ? 0.22 : 0.18;
  const trunk = new THREE.CylinderGeometry(0.072, r, h + 0.6, 7, 1, true);
  trunk.translate(0, h * 0.5 + 0.16, 0);
  paintGeo(trunk, 0x644731);
  const tex = trunk.attributes.uv;
  for (let i = 0; i < tex.count; i++) tex.setXY(i, 0.5, 0.96);
  const layers = [trunk];
  const tint = new THREE.Color([0x416540, 0x365c4b, 0x426444][variant]);
  const count = variant === 1 ? 6 : 7;
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    const y = h * (0.19 + 0.82 * t);
    const radius = (variant === 1 ? 1.49 : 1.87) * (1 - 0.72 * t);
    const height = h * (0.444 - 0.24 * t);
    const n = 12;
    const layer = new THREE.CylinderGeometry(0.026, radius, height, n, 1, true);
    const { position, uv } = layer.attributes;
    const shade = tint.clone().multiplyScalar(0.74 + 0.72 * t);
    paintGeo(layer, shade);
    for (let j = 0; j <= n; j++) {
      const k = j + n + 1;
      const f = j === n ? 1 : j === 0 ? 1 : (j % 2 ? 0.79 : 1.02) + rng() * 0.14;
      position.setXYZ(k, position.getX(k) * f, -height * 0.5 + (1 - f) * 1.6, position.getZ(k) * f);
      const v = shade.clone().multiplyScalar(0.8 + rng() * 0.5);
      layer.attributes.color.setXYZ(k, v.r, v.g, v.b);
      layer.attributes.color.setXYZ(j, v.r * 0.58, v.g * 0.61, v.b * 0.58);
      uv.setX(j, (3 * j) / n);
      uv.setX(k, (3 * j) / n);
    }
    layer.rotateY(i * 2.391 + variant * 0.73);
    layer.translate(0, y + height * 0.5, 0);
    layers.push(layer);
  }
  const merged = mergeGeometries(layers, false);
  merged.computeVertexNormals();
  return merged;
}

// One textured spray per branch. A solid UV sample keeps the trunk and
// twig geometry opaque while the surrounding leaves use alpha cutouts.
function leafMaterial() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d'),
    rng = mulberry32(990);
  g.lineCap = 'round';
  for (let j = 0; j < 17; j++) {
    const x = 128 + (rng() - 0.5) * 193,
      y = 12 + rng() * 123;
    g.strokeStyle = '#99897a';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(128, 252);
    g.quadraticCurveTo(112, 142, x, y);
    g.stroke();
    for (let k = 0; k < 28; k++) {
      const a = rng() * 6.28,
        r = Math.sqrt(rng()) * 38,
        tone = 123 + rng() * 132;
      g.fillStyle = 'rgb(' + tone + ',' + tone + ',' + tone + ')';
      g.beginPath();
      g.ellipse(x + r * Math.cos(a), y + r * Math.sin(a), 4 + rng() * 4, 7 + rng() * 8, a, 0, 6.29);
      g.fill();
    }
  }
  g.fillStyle = '#fff';
  g.fillRect(118, 230, 20, 26);
  const mat = makeTrunkMaterial();
  mat.map = new THREE.CanvasTexture(c);
  mat.alphaTest = 0.34;
  mat.side = THREE.DoubleSide;
  return mat;
}

function scrubGeometry(birch) {
  const parts = [],
    rng = mulberry32(birch ? 44 : 64);
  function branch(a, b, w, w2, color) {
    const dir = b.clone().sub(a);
    const g = new THREE.CylinderGeometry(w2, w, dir.length(), birch ? 6 : 4, 1, true);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
    const mid = a.clone().lerp(b, 0.5);
    g.translate(mid.x, mid.y, mid.z);
    const uv = g.attributes.uv;
    for (let j = 0; j < uv.count; j++) uv.setXY(j, 0.5, 0.046);
    parts.push(paintGeo(g, color));
  }
  if (birch) {
    branch(new THREE.Vector3(0, -0.25, 0), new THREE.Vector3(0, 6.34, 0), 0.156, 0.046, 0xc9bba7);
    for (let j = 0; j < 6; j++) {
      const y = 0.21 + j * 0.463 + rng() * 0.13,
        r = 0.156 - y * 0.016;
      branch(new THREE.Vector3(0, y, 0), new THREE.Vector3(0, y + 0.043, 0), r + 0.004, r + 0.004, 0x4c443b);
    }
  }
  const n = birch ? 17 : 7;
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1),
      a = i * 2.391,
      extent = (0.81 + 0.36 * rng()) * (1 - 0.79 * t) * (birch ? 1.12 : 0.5);
    const start = new THREE.Vector3(0, birch ? 2.35 + t * 3.25 : 0, 0);
    const tip = start
      .clone()
      .add(new THREE.Vector3(Math.sin(a) * extent, birch ? 1.25 : 0.26, Math.cos(a) * extent));
    branch(start, tip, birch ? 0.054 : 0.022, 0.009, birch ? 0x978974 : 0x423426);
    for (const v of [-1, 1]) {
      const w = (birch ? 1.98 : 0.61) * (0.84 + rng() * 0.28);
      const spray = new THREE.PlaneGeometry(w, w);
      spray.translate(0, w * 0.5, 0);
      spray.rotateX(0.28 + rng() * 0.57);
      spray.rotateY(a + v * 0.91);
      const mid = start.clone().lerp(tip, 0.62);
      spray.translate(mid.x, mid.y, mid.z);
      const color = new THREE.Color(birch ? (i % 3 ? 0x839448 : 0xb8ad51) : 0x597141);
      parts.push(paintGeo(spray, color.multiplyScalar(0.68 + t * 0.48)));
    }
  }
  return mergeGeometries(parts);
}

function makeStumpGeometry() {
  const pieces = [],
    bark = new THREE.CylinderGeometry(0.261, 0.325, 0.63, 11, 3);
  const pos = bark.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      z = pos.getZ(i),
      y = pos.getY(i);
    const f = 1 + 0.063 * Math.sin(7 * Math.atan2(z, x));
    pos.setXYZ(i, x * f, 0.243 + y + x * 0.145, z * f);
  }
  bark.computeVertexNormals();
  pieces.push(paintGeo(bark, 0x533623));
  const cut = new THREE.CylinderGeometry(0.226, 0.233, 0.014, 13).rotateZ(0.144).translate(0, 0.564, 0);
  pieces.push(paintGeo(cut, 0xcda578));
  for (let j = 0; j < 6; j++) {
    const foot = new THREE.CylinderGeometry(0.045, 0.099, 0.43, 5);
    foot.rotateX(-0.64);
    foot.translate(0, 0.097, 0.318);
    foot.rotateY(j * 1.047);
    pieces.push(paintGeo(foot, 0x503623));
  }
  return mergeGeometries(pieces);
}

function makeFernTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  for (let i = -3; i <= 3; i++) {
    const endX = 64 + i * 18,
      endY = 4 + Math.abs(i) * 18;
    g.strokeStyle = '#cecc8e';
    g.lineWidth = 1.9;
    g.beginPath();
    g.moveTo(64, 128);
    g.lineTo(endX, endY);
    g.stroke();
    for (let j = 1; j <= 15; j++) {
      const t = j / 16;
      for (const side of [-1, 1]) {
        g.save();
        g.translate(64 + (endX - 64) * t, 128 + (endY - 128) * t);
        g.rotate(i * 0.241 + side * 1.04);
        g.fillStyle = j % 2 ? '#afce98' : '#e2edc7';
        g.beginPath();
        g.ellipse(0, -5, 1.85, 10 - t * 6, 0, 0, 6.29);
        g.fill();
        g.restore();
      }
    }
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

function makeFernGeometry() {
  const pieces = [];
  for (let j = 0; j < 3; j++) {
    const leaf = new THREE.PlaneGeometry(1, 0.704);
    leaf.translate(0, 0.352, 0);
    leaf.rotateX(0.49);
    leaf.rotateY(j * 2.094);
    pieces.push(leaf);
  }
  return mergeGeometries(pieces);
}

function blocked(x, z, clearance) {
  if (Math.hypot(x, z) > 148) return true;
  if (yardMask(x, z) > 0.12) return true;
  const road = distToRoads(x, z);
  if (road.dist < road.width * 0.5 + Math.max(clearance, 3.4)) return true;
  if (asphaltMask(x, z) > 0.22) return true;
  if (bogMask(x, z) > 0.28) return true;
  if (mudPitMask(x, z) > 0.42) return true;
  if (meadowMask(x, z) > 0.55) return true;
  const water = waterSample(x, z);
  if (water && water.cover > 0.04) return true;
  if (Math.abs(x - 36) < 6 && Math.abs(z + 24) < 5) return true;
  if (Math.abs(x - 16.5) < 4 && Math.abs(z + 44.2) < 8) return true;
  return false;
}

function makeTrunkMaterial() {
  return new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.02,
    envMapIntensity: 0.18,
  });
}

function makeFoliageMaterial(color) {
  return new THREE.MeshStandardMaterial({
    color,
    map: makeFernTexture(),
    alphaTest: 0.35,
    transparent: false,
    roughness: 0.88,
    metalness: 0.0,
    envMapIntensity: 0.12,
    side: THREE.DoubleSide,
  });
}

export function createForest(scene, options = {}) {
  const mobile = !!options.mobile;
  const rng = mulberry32(77);
  const pines = [];
  const spruces = [];
  const tall = [];
  const birches = [];
  const stumps = [];
  const ferns = [];
  const bushes = [];
  const trunks = [];

  function pushTree(px, pz, scale, kind) {
    const rec = {
      x: px,
      z: pz,
      y: supportHeightAt(px, pz),
      scale,
      lean: (rng() - 0.5) * 0.1,
      yaw: rng() * Math.PI * 2,
    };
    if (kind === 'birch') birches.push(rec);
    else if (kind === 'spruce') spruces.push(rec);
    else if (kind === 'tall') tall.push(rec);
    else pines.push(rec);
    const trunkR = (kind === 'birch' ? 0.12 : 0.2) * scale;
    if (trunkR >= 0.13) {
      trunks.push({ x: px, z: pz, r: trunkR + 0.04, h: 5.6 * scale, winch: true });
    }
  }

  const groves = [
    [-68, 46, 15, 11],
    [-82, -6, 13, 9],
    [-58, -64, 14, 10],
    [74, -22, 14, 10],
    [80, 50, 15, 11],
    [18, 70, 13, 9],
    [-22, 74, 14, 10],
    [68, -70, 14, 10],
    [-74, 16, 12, 8],
    [52, 72, 12, 8],
    [-46, -52, 13, 9],
    [86, 18, 12, 8],
    [-88, 38, 11, 7],
    [40, -72, 12, 8],
    [-30, -78, 13, 9],
    [88, -48, 11, 7],
  ];
  for (const [gx, gz, radius, count] of groves) {
    const n = mobile ? Math.max(7, Math.round(count * 0.9)) : Math.round(count * 1.7);
    for (let i = 0; i < n; i++) {
      const ang = rng() * Math.PI * 2;
      const rad = Math.sqrt(rng()) * radius;
      const px = gx + Math.cos(ang) * rad;
      const pz = gz + Math.sin(ang) * rad * 0.86;
      if (blocked(px, pz, 1.8)) continue;
      const roll = rng();
      const kind = roll < 0.48 ? 'pine' : roll < 0.76 ? 'spruce' : roll < 0.9 ? 'tall' : 'birch';
      pushTree(px, pz, 0.86 + rng() * 0.48, kind);
    }
  }

  const spacing = mobile ? 14.2 : 11.6;
  for (let z = -128; z <= 128; z += spacing) {
    for (let x = -128; x <= 128; x += spacing) {
      const px = x + (rng() - 0.5) * spacing * 0.72;
      const pz = z + (rng() - 0.5) * spacing * 0.72;
      if (blocked(px, pz, 2.2)) continue;
      if (meadowMask(px, pz) > 0.28 && rng() < 0.72) continue;
      if (rng() < (mobile ? 0.4 : 0.24)) continue;
      const roll = rng();
      const kind = roll < 0.44 ? 'pine' : roll < 0.72 ? 'spruce' : roll < 0.86 ? 'tall' : 'birch';
      pushTree(px, pz, 0.8 + rng() * 0.52, kind);
    }
  }

  const periCount = mobile ? 64 : 104;
  for (let i = 0; i < periCount; i++) {
    const ang = (i / periCount) * Math.PI * 2 + rng() * 0.08;
    const rad = 122 + rng() * 18;
    const px = Math.cos(ang) * rad;
    const pz = Math.sin(ang) * rad;
    if (Math.hypot(px, pz) > 146) continue;
    if (yardMask(px, pz) > 0.1) continue;
    const water = waterSample(px, pz);
    if (water && water.cover > 0.2) continue;
    const kind = rng() < 0.62 ? 'pine' : rng() < 0.7 ? 'spruce' : 'tall';
    pushTree(px, pz, 0.95 + rng() * 0.4, kind);
  }

  const shoreCount = mobile ? 10 : 16;
  for (let i = 0; i < shoreCount; i++) {
    const ang = (i / shoreCount) * Math.PI * 2 + rng() * 0.18;
    const rad = 15.2 + rng() * 4.2;
    const px = 58 + Math.cos(ang) * rad * 1.12;
    const pz = 24 + Math.sin(ang) * rad * 0.9;
    if (yardMask(px, pz) > 0.1) continue;
    if (waterSample(px, pz) && waterSample(px, pz).cover > 0.35) continue;
    const road = distToRoads(px, pz);
    if (road.dist < road.width * 0.5 + 2.2) continue;
    pushTree(px, pz, 1.05 + rng() * 0.32, 'pine');
  }

  function addWinchPine(px, pz, scale = 1.08) {
    if (yardMask(px, pz) > 0.16) return;
    if (Math.hypot(px, pz) > 146) return;
    const road = distToRoads(px, pz);
    if (road.dist < road.width * 0.5 + 1.8) return;
    const water = waterSample(px, pz);
    if (water && water.cover > 0.28) return;
    const rec = {
      x: px,
      z: pz,
      y: supportHeightAt(px, pz),
      scale,
      lean: (rng() - 0.5) * 0.07,
      yaw: rng() * Math.PI * 2,
    };
    pines.push(rec);
    trunks.push({ x: px, z: pz, r: 0.24 * scale + 0.04, h: 6.0 * scale, winch: true });
  }

  function nearestTrunkDist(x, z) {
    let best = 1e9;
    for (const t of trunks) {
      if (!t.winch) continue;
      best = Math.min(best, Math.hypot(t.x - x, t.z - z));
    }
    return best;
  }

  function tooCloseToTrunk(x, z, minDist) {
    return nearestTrunkDist(x, z) < minDist;
  }

  function ensureAnchor(x, z) {
    if (nearestTrunkDist(x, z) <= 22) return;
    const side = 6.4 + rng() * 1.6;
    const candidates = [
      [x + side, z],
      [x - side, z],
      [x, z + side],
      [x, z - side],
      [x + side, z + side * 0.4],
      [x - side, z - side * 0.4],
    ];
    for (const [px, pz] of candidates) {
      if (Math.hypot(px, pz) > 146) continue;
      if (yardMask(px, pz) > 0.2) continue;
      const water = waterSample(px, pz);
      if (water && water.cover > 0.22) continue;
      const road = distToRoads(px, pz);
      if (road.dist < road.width * 0.5 + 2.0) continue;
      if (tooCloseToTrunk(px, pz, 7.5)) continue;
      addWinchPine(px, pz, 1.05 + rng() * 0.3);
      return;
    }
    const fallbackX = x + side;
    const fallbackZ = z + 0.4;
    const fallbackRoad = distToRoads(fallbackX, fallbackZ);
    if (fallbackRoad.dist >= fallbackRoad.width * 0.5 + 2.0) {
      addWinchPine(fallbackX, fallbackZ, 1.1);
    }
  }

  for (const road of ROADS) {
    for (let i = 0; i < road.points.length - 1; i++) {
      const a = road.points[i];
      const b = road.points[i + 1];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const steps = Math.max(1, Math.ceil(len / 22));
      const nx = -(b[1] - a[1]) / len;
      const nz = (b[0] - a[0]) / len;
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const cx = a[0] + (b[0] - a[0]) * t;
        const cz = a[1] + (b[1] - a[1]) * t;
        const offset = road.width * 0.5 + 5.4;
        const side = (s + i) % 2 === 0 ? 1 : -1;
        if (!tooCloseToTrunk(cx + nx * offset * side, cz + nz * offset * side, 9)) {
          addWinchPine(cx + nx * offset * side, cz + nz * offset * side, 1.02 + rng() * 0.22);
        }
        ensureAnchor(cx, cz);
      }
    }
  }

  const river = WATER_BODIES.find((b) => b.id === 'river');
  if (river) {
    for (let i = 0; i < river.points.length - 1; i++) {
      const a = river.points[i];
      const b = river.points[i + 1];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const steps = Math.max(1, Math.ceil(len / 16));
      const nx = -(b[1] - a[1]) / len;
      const nz = (b[0] - a[0]) / len;
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const cx = a[0] + (b[0] - a[0]) * t;
        const cz = a[1] + (b[1] - a[1]) * t;
        const offset = river.width * 0.5 + 4.2;
        const side = s % 2 === 0 ? 1 : -1;
        addWinchPine(cx + nx * offset * side, cz + nz * offset * side, 1.08 + rng() * 0.22);
        ensureAnchor(cx, cz);
      }
    }
  }

  for (const body of WATER_BODIES) {
    if (body.kind !== 'pond') continue;
    const n = body.id === 'road-puddle' ? 3 : 6;
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * Math.PI * 2 + 0.3;
      addWinchPine(body.x + Math.cos(ang) * (body.rx + 3.6), body.z + Math.sin(ang) * (body.rz + 3.6), 1.1);
    }
    ensureAnchor(body.x, body.z);
  }

  const hazardAnchors = [
    [26.5, 11.2],
    [44, -5.5],
    [-18, 31.5],
    [7.5, -24],
    [68, 6],
    [58, 24],
    [52, 18],
    [50, 16],
    [64, 30],
    [16.5, -44.2],
    [-8, -43.5],
    [-8, -36],
    [16.5, -36],
    [-32, -28],
    [-42, 8],
    [34, 3.4],
    [38, -22],
  ];
  for (const [sx, sz] of hazardAnchors) ensureAnchor(sx, sz);

  for (let i = 0; i < (mobile ? 48 : 78); i++) {
    const x = (rng() - 0.5) * 240;
    const z = (rng() - 0.5) * 240;
    if (blocked(x, z, 1.1)) continue;
    if (yardMask(x, z) > 0.4) continue;
    if (roadMask(x, z) > 0.22) continue;
    stumps.push({
      x,
      z,
      y: supportHeightAt(x, z),
      scale: 0.7 + rng() * 0.7,
      lean: 0,
      yaw: rng() * Math.PI * 2,
    });
  }

  const fernCount = mobile ? 420 : 860;
  for (let i = 0; i < fernCount; i++) {
    const x = (rng() - 0.5) * 250;
    const z = (rng() - 0.5) * 250;
    if (yardMask(x, z) > 0.35) continue;
    if (roadMask(x, z) > 0.55) continue;
    if (meadowMask(x, z) > 0.62 && rng() < 0.55) continue;
    const water = waterSample(x, z);
    if (water && water.cover > 0.2) continue;
    ferns.push({
      x,
      z,
      y: supportHeightAt(x, z),
      scale: 0.7 + rng() * 0.8,
      lean: 0,
      yaw: rng() * Math.PI * 2,
    });
  }

  const bushCount = mobile ? 90 : 170;
  for (let i = 0; i < bushCount; i++) {
    const x = (rng() - 0.5) * 240;
    const z = (rng() - 0.5) * 240;
    if (blocked(x, z, 1.0)) continue;
    bushes.push({
      x,
      z,
      y: supportHeightAt(x, z),
      scale: 0.75 + rng() * 0.7,
      lean: 0,
      yaw: rng() * Math.PI * 2,
    });
  }

  const group = new THREE.Group();
  group.name = 'Forest';
  group.matrixAutoUpdate = false;
  group.updateMatrix();
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  function addInstances(geo, mat, list, name, shadows) {
    if (!list.length) return null;
    const mesh = new THREE.InstancedMesh(geo, mat, list.length);
    mesh.name = name;
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    mesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);
    list.forEach((t, i) => {
      dummy.position.set(t.x, t.y - 0.04, t.z);
      dummy.rotation.set(t.lean, t.yaw, t.lean * 0.6);
      dummy.scale.setScalar(t.scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      color.setRGB(0.72 + (i % 7) * 0.03, 0.88 + (i % 5) * 0.02, 0.62 + (i % 3) * 0.03);
      mesh.setColorAt(i, color);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    group.add(mesh);
    return mesh;
  }

  const pineMat = makeBoughMaterial();
  const woodMat = makeTrunkMaterial();
  addInstances(makePineGeometry(0), pineMat, pines, 'Pines', true);
  addInstances(makePineGeometry(1), pineMat, spruces, 'Spruces', true);
  addInstances(makePineGeometry(2), pineMat, tall, 'TallPines', true);
  const leafMat = leafMaterial();
  addInstances(scrubGeometry(true), leafMat, birches, 'Birches', true);
  addInstances(makeStumpGeometry(), woodMat, stumps, 'Stumps', true);
  for (const stump of stumps) {
    trunks.push({
      x: stump.x,
      z: stump.z,
      r: 0.34 * stump.scale + 0.03,
      h: 0.55 * stump.scale,
      winch: false,
    });
  }
  addInstances(makeFernGeometry(), makeFoliageMaterial(0x799554), ferns, 'Ferns', false);
  addInstances(scrubGeometry(false), leafMat, bushes, 'Bushes', false);

  const cell = 8;
  const hash = new Map();
  function key(ix, iz) {
    return `${ix},${iz}`;
  }
  trunks.forEach((t, i) => {
    const ix = Math.floor(t.x / cell);
    const iz = Math.floor(t.z / cell);
    const k = key(ix, iz);
    if (!hash.has(k)) hash.set(k, []);
    hash.get(k).push(i);
  });

  function nearby(x, z) {
    const ix = Math.floor(x / cell);
    const iz = Math.floor(z / cell);
    const out = [];
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const list = hash.get(key(ix + dx, iz + dz));
        if (!list) continue;
        for (const i of list) out.push(trunks[i]);
      }
    }
    return out;
  }

  function collide(x, z, radius = 1.3) {
    let nx = x;
    let nz = z;
    let hit = false;
    let nnx = 0;
    let nnz = 0;
    for (let iter = 0; iter < 4; iter++) {
      let moved = false;
      for (const t of nearby(nx, nz)) {
        const dx = nx - t.x;
        const dz = nz - t.z;
        const d = Math.hypot(dx, dz);
        const min = t.r + radius;
        if (d < min - 1e-4 && d > 1e-4) {
          const push = (min - d) / d;
          nx += dx * push;
          nz += dz * push;
          nnx += dx / d;
          nnz += dz / d;
          hit = true;
          moved = true;
        } else if (d <= 1e-4) {
          nx += min;
          nnx += 1;
          hit = true;
          moved = true;
        }
      }
      if (!moved) break;
    }
    const nlen = Math.hypot(nnx, nnz);
    return {
      x: nx,
      z: nz,
      hit,
      nx: nlen > 1e-8 ? nnx / nlen : 0,
      nz: nlen > 1e-8 ? nnz / nlen : 0,
    };
  }

  function findWinchTree(x, z, maxDist = 28, aim = null) {
    let best = null;
    let bestScore = -1e9;
    const ax = aim && Number.isFinite(aim.x) ? aim.x : 0;
    const az = aim && Number.isFinite(aim.z) ? aim.z : 0;
    const aimLen = Math.hypot(ax, az);
    const hasAim = aimLen > 1e-4;
    const nx = hasAim ? ax / aimLen : 0;
    const nz = hasAim ? az / aimLen : 0;
    const cone = aim && aim.cone != null ? aim.cone : 0.34;
    for (const t of trunks) {
      if (!t.winch) continue;
      const dx = t.x - x;
      const dz = t.z - z;
      const d = Math.hypot(dx, dz);
      if (d < 2.6 || d > maxDist) continue;
      if (!hasAim) {
        const score = -d;
        if (score > bestScore) {
          bestScore = score;
          best = t;
        }
        continue;
      }
      const align = (dx / d) * nx + (dz / d) * nz;
      if (align < cone) continue;
      let rayAlign = align;
      if (aim.camX != null && aim.camZ != null) {
        const cx = t.x - aim.camX;
        const cz = t.z - aim.camZ;
        const cd = Math.hypot(cx, cz) || 1;
        rayAlign = (cx / cd) * nx + (cz / cd) * nz;
      }
      const score = align * align * 5.4 + Math.max(0, rayAlign) * 3.6 - (d / maxDist) * 0.42;
      if (score > bestScore) {
        bestScore = score;
        best = t;
      }
    }
    return best;
  }

  function nearestWinchTree(x, z, maxDist = 28) {
    return findWinchTree(x, z, maxDist, null);
  }

  scene.add(group);
  return {
    group,
    trunks,
    collide,
    findWinchTree,
    nearestWinchTree,
    counts: {
      pines: pines.length,
      spruces: spruces.length,
      tall: tall.length,
      birches: birches.length,
      stumps: stumps.length,
      ferns: ferns.length,
      bushes: bushes.length,
      trunks: trunks.length,
    },
  };
}
