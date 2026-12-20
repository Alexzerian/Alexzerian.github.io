import * as THREE from 'three';
import { makeGroundTextures } from './materials.js';
import { obstacleHeight } from './obstacles.js';
import { carveWaterBed, waterSample } from './water.js';

export const TERRAIN_SIZE = 360;
export const TERRAIN_HALF = TERRAIN_SIZE * 0.5;

export const LANDMARKS = {
  yard: { x: 0, z: 0, r: 15.5 },
  mudStart: { x: 22, z: 1.2 },
  bog: { x: 58, z: 24 },
  sawmill: { x: 36, z: -24 },
  ford: { x: -8, z: -43.5 },
  bridge: { x: 16.5, z: -44.2 },
  ridge: { x: -40, z: 6 },
  clearing: { x: 8, z: 18 },
};

export const ROADS = [
  { id: 'exit', width: 6.6, points: [[11.5, 0.2], [18, 0.8], [26, 1.6], [34, 3.4]] },
  { id: 'bog-in', width: 6.2, points: [[34, 3.4], [44, 10], [52, 18], [58, 24]] },
  { id: 'bog-south', width: 5.8, points: [[58, 24], [54, 10], [46, -6], [38, -22]] },
  { id: 'mill-river', width: 6.0, points: [[38, -22], [30, -32], [22, -40], [16.5, -44.2]] },
  { id: 'bridge-ford', width: 5.6, points: [[16.5, -36.5], [16.5, -44.2], [16.5, -52], [4, -50], [-8, -48]] },
  { id: 'ford-cross', width: 6.4, points: [[-8, -34], [-8, -43.5], [-8, -52]] },
  { id: 'bridge-cross', width: 5.2, points: [[16.5, -34.5], [16.5, -44.2], [16.5, -53]] },
  { id: 'ridge-climb', width: 5.4, points: [[-20, -40], [-32, -30], [-40, -16], [-44, 2], [-42, 12], [-40, 16]] },
  { id: 'return', width: 5.6, points: [[-40, 16], [-26, 20], [-12, 16], [0, 10], [6, 4]] },
  { id: 'shortcut', width: 4.4, points: [[8, -10], [16, -22], [22, -34], [18, -42]] },
  { id: 'clearing', width: 4.6, points: [[4, 8], [8, 18], [18, 22], [30, 16], [40, 12]] },
];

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
    f *= 2.02;
    a *= 0.5;
  }
  return v;
}
function smoothstep(e0, e1, x) {
  const t = THREE.MathUtils.clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}
function gauss(x, z, cx, cz, rx, rz) {
  const dx = (x - cx) / rx;
  const dz = (z - cz) / rz;
  return Math.exp(-(dx * dx + dz * dz));
}

function distToSegment(px, pz, ax, az, bx, bz) {
  const abx = bx - ax;
  const abz = bz - az;
  const denom = abx * abx + abz * abz || 1;
  const t = THREE.MathUtils.clamp(((px - ax) * abx + (pz - az) * abz) / denom, 0, 1);
  return Math.hypot(px - (ax + abx * t), pz - (az + abz * t));
}

export function distToRoads(x, z) {
  let best = 1e9;
  let width = 6;
  for (const road of ROADS) {
    for (let i = 0; i < road.points.length - 1; i++) {
      const a = road.points[i];
      const b = road.points[i + 1];
      const d = distToSegment(x, z, a[0], a[1], b[0], b[1]);
      if (d < best) {
        best = d;
        width = road.width;
      }
    }
  }
  return { dist: best, width };
}

export function roadMask(x, z) {
  const { dist, width } = distToRoads(x, z);
  const half = width * 0.5;
  if (dist >= half + 1.6) return 0;
  return 1 - smoothstep(half * 0.55, half + 1.4, dist);
}

export function yardMask(x, z) {
  const dx = (x - LANDMARKS.yard.x) / 16.5;
  const dz = (z - LANDMARKS.yard.z) / 13.8;
  const d = Math.hypot(dx, dz);
  return 1 - smoothstep(0.48, 1.32, d);
}

export function bogMask(x, z) {
  const a = gauss(x, z, 58, 24, 16, 13);
  const b = gauss(x, z, 50, 16, 11, 9);
  const c = gauss(x, z, 64, 30, 10, 8);
  return THREE.MathUtils.clamp(Math.max(a, b * 0.92, c * 0.88), 0, 1);
}

export function ridgeMask(x, z) {
  return gauss(x, z, -42, 4, 22, 28);
}

export function mudMask(x, z) {
  const yard = yardMask(x, z);
  if (yard > 0.55) return 0;
  const road = roadMask(x, z);
  const bog = bogMask(x, z);
  const water = waterSample(x, z);
  const bank = water ? THREE.MathUtils.clamp(1.15 - water.cover, 0, 1) * 0.7 : 0;
  const wetForest = 0.18 + 0.16 * fbm(x * 0.035, z * 0.035, 3);
  const startMud = smoothstep(11, 16, Math.hypot(x, z)) * (1 - yard);
  const depth = Math.max(bog, road * 0.40, bank, wetForest * startMud, startMud * 0.36);
  return THREE.MathUtils.clamp(depth * (1 - yard * 0.92), 0, 1);
}

export function snowMask(x, z) {
  const ridge = ridgeMask(x, z);
  const cap = gauss(x, z, -44, 12, 16, 20);
  const north = gauss(x, z, -36, 22, 12, 10);
  return THREE.MathUtils.clamp(Math.max(cap, north * 0.9) * (0.35 + ridge * 0.75), 0, 1);
}

export function mudDepthMeters(x, z) {
  const m = mudMask(x, z);
  const bog = bogMask(x, z);
  return 0.06 + m * 0.22 + bog * 0.28;
}

const ROCKS = [];
let deformSample = () => 0;

export function setDeformSampler(fn) {
  deformSample = fn || (() => 0);
}

function baseHeight(x, z) {
  const r = Math.hypot(x, z);
  const bowl = smoothstep(128, 176, r) * (12 + 7 * Math.sin(x * 0.028) * Math.cos(z * 0.024));
  const hills =
    1.35 * Math.sin(x * 0.016 + 0.3) * Math.cos(z * 0.014 - 0.15) +
    0.85 * Math.sin(x * 0.031 - z * 0.026 + 1.0) +
    0.55 * Math.cos(z * 0.038 + x * 0.011);
  const detail = (fbm(x * 0.032, z * 0.032, 5) - 0.5) * 0.42 + (fbm(x * 0.10, z * 0.10, 3) - 0.5) * 0.10;

  const ridge = ridgeMask(x, z);
  const ridgeH = ridge * (7.4 + 2.2 * Math.sin(x * 0.07 + z * 0.04) + 1.4 * fbm(x * 0.05, z * 0.05, 3));
  const ridgeShoulder = gauss(x, z, -28, -18, 16, 14) * 3.2 + gauss(x, z, -34, 22, 14, 12) * 2.6;

  const yard = yardMask(x, z);
  const road = roadMask(x, z);
  const bog = bogMask(x, z);
  const bogBowl = bog * bog * (-1.35 - 0.42 * fbm(x * 0.07, z * 0.07, 3));
  const bogClumps = bog * (fbm(x * 0.15, z * 0.15, 4) - 0.5) * 0.28;
  const bogBank = bog * (1 - bog) * 0.72;

  const roadCut = road * (-0.16 - 0.06 * fbm(x * 0.2, z * 0.2, 2));
  const trailRuts = road * 0.045 * Math.sin(x * 1.7 + z * 0.4);
  const snow = snowMask(x, z);
  const drifts =
    snow * (0.18 + 0.72 * fbm(x * 0.05, z * 0.05, 4)) +
    snow * 0.28 * Math.sin(x * 0.11 + z * 0.04) +
    snow * 0.46 * gauss(x, z, -48, 8, 7, 6) +
    snow * 0.38 * gauss(x, z, -34, 18, 6, 5);
  const packedSnow = snow * -0.16 * road;

  let h = hills + detail + ridgeH + ridgeShoulder + bowl + bogBowl + bogClumps + bogBank + roadCut + trailRuts + drifts + packedSnow;
  const exitPad = gauss(x, z, 8, 0.4, 16, 7.5);
  const pad = Math.max(smoothstep(0.02, 0.92, yard), exitPad * 0.96);
  h = h * (1 - pad) + 0.03 * detail * pad;
  const roadBlend = road * (1 - pad);
  if (roadBlend > 0.05) {
    const roadBase = hills * 0.42 + ridgeH * 0.9 + ridgeShoulder * 0.7 + bowl + bogBowl * 0.85;
    h = h * (1 - roadBlend * 0.62) + roadBase * (roadBlend * 0.62);
  }
  h -= roadBlend * 0.05;
  h = carveWaterBed(x, z, h);
  h += smoothstep(150, 178, r) * 20;
  return h;
}

function rockHeight(x, z) {
  let h = 0;
  for (let i = 0; i < ROCKS.length; i++) {
    const rk = ROCKS[i];
    const dx = x - rk.x;
    const dz = z - rk.z;
    const c = Math.cos(-rk.yaw);
    const s = Math.sin(-rk.yaw);
    const lx = dx * c - dz * s;
    const lz = dx * s + dz * c;
    const nx = lx / Math.max(0.2, rk.rx);
    const nz = lz / Math.max(0.2, rk.rz);
    const d = Math.hypot(nx, nz);
    if (d < 1) {
      const t = 1 - d;
      const plateau = rk.kind === 'scree' ? t * t * (3 - 2 * t) : THREE.MathUtils.smoothstep(t, 0.0, 0.38);
      h = Math.max(h, rk.climb * plateau);
    }
  }
  return h;
}

export function supportHeightAt(x, z) {
  const ground = baseHeight(x, z) + deformSample(x, z);
  return obstacleHeight(x, z, ground);
}

export function heightAt(x, z) {
  return supportHeightAt(x, z) + rockHeight(x, z);
}

export function normalAt(x, z, out = new THREE.Vector3()) {
  const e = 0.35;
  const hL = heightAt(x - e, z);
  const hR = heightAt(x + e, z);
  const hD = heightAt(x, z - e);
  const hU = heightAt(x, z + e);
  out.set(hL - hR, 2 * e, hD - hU).normalize();
  return out;
}

export function surfaceAt(x, z) {
  const water = waterSample(x, z);
  const mud = mudMask(x, z);
  const bog = bogMask(x, z);
  const yard = yardMask(x, z);
  const road = roadMask(x, z);
  const ridge = ridgeMask(x, z);
  const snow = snowMask(x, z);

  if (water && water.depth > 0.07) {
    const muddy = 0.55 + bog * 0.3;
    return {
      id: 'water',
      mu: 0.50,
      drag: 1.25 + water.depth * 2.1,
      sink: 0.05 + water.depth * 0.08,
      deform: water.depth < 0.42,
      spray: 'water',
      depth: water.depth,
      wet: 1,
      mud: muddy,
    };
  }

  if ((yard > 0.58 || Math.hypot(x, z) < 12.2) && x < 13.4) {
    return {
      id: 'dirt',
      mu: 0.92,
      drag: 0.10,
      sink: 0.01,
      deform: yard < 0.78,
      spray: 'dust',
      depth: 0.03,
      wet: 0.08,
      mud: 0.04,
    };
  }

  if (bog > 0.18) {
    const deep = THREE.MathUtils.clamp(Math.max(bog, mud), 0, 1);
    return {
      id: 'mud',
      mu: 0.46 - deep * 0.14,
      drag: 1.25 + deep * 1.85,
      sink: 0.08 + deep * 0.16,
      deform: true,
      spray: 'mud',
      depth: deep,
      wet: 0.45 + deep * 0.5,
      mud: deep,
    };
  }

  if (snow > 0.16) {
    const powder = THREE.MathUtils.clamp(snow, 0, 1);
    return {
      id: 'snow',
      mu: 0.48 - powder * 0.08,
      drag: 0.48 + powder * 0.62,
      sink: 0.05 + powder * 0.08,
      deform: true,
      spray: 'snow',
      depth: powder,
      wet: 0.2,
      mud: 0.12,
    };
  }

  if (ridge > 0.42 && road < 0.35) {
    return {
      id: 'rock',
      mu: 0.88,
      drag: 0.20,
      sink: 0.01,
      deform: false,
      spray: 'dust',
      depth: 0,
      wet: 0.18,
      mud: 0.08,
    };
  }

  if (road > 0.2 || mud > 0.12) {
    const deep = THREE.MathUtils.clamp(Math.max(road * 0.7, mud), 0, 1);
    return {
      id: 'mud',
      mu: 0.58 - deep * 0.12,
      drag: 0.85 + deep * 1.15,
      sink: 0.03 + deep * 0.06,
      deform: true,
      spray: 'mud',
      depth: deep,
      wet: 0.35 + deep * 0.4,
      mud: deep,
    };
  }

  return {
    id: 'dirt',
    mu: 0.78,
    drag: 0.28,
    sink: 0.03,
    deform: true,
    spray: 'dust',
    depth: 0.10,
    wet: 0.22,
    mud: 0.16,
  };
}

const ARCHETYPES = [
  'jagged_boulder', 'fractured_block', 'strata_slab', 'ledge_shelf',
  'outcrop_plate', 'bedrock_shelf', 'monolith_crag', 'cairn_stack',
  'scree_cluster', 'cobble_scatter',
];

function kindOf(id) {
  if (id === 'scree_cluster' || id === 'cobble_scatter') return 'scree';
  if (id === 'outcrop_plate' || id === 'bedrock_shelf') return 'outcrop';
  if (id === 'strata_slab' || id === 'ledge_shelf') return 'slab';
  if (id === 'monolith_crag' || id === 'cairn_stack') return 'monolith';
  return 'boulder';
}

function pushRock(rng, x, z, archetype, size, climbScale = 1) {
  const kind = kindOf(archetype);
  const yaw = rng() * Math.PI * 2;
  let sx = size * (0.86 + rng() * 0.32);
  let sy = size * (0.78 + rng() * 0.28);
  let sz = size * (0.86 + rng() * 0.32);
  if (kind === 'slab' || kind === 'outcrop') {
    sy *= 0.72 + rng() * 0.18;
    sx *= 1.08 + rng() * 0.22;
    sz *= 0.92 + rng() * 0.18;
  } else if (kind === 'monolith') {
    sy *= 0.92 + rng() * 0.22;
    sx *= 0.82 + rng() * 0.18;
    sz *= 0.82 + rng() * 0.18;
  } else if (kind === 'scree') {
    sy *= 0.7 + rng() * 0.2;
  }
  const visualH = sy * (kind === 'monolith' ? 1.55 : kind === 'scree' ? 0.22 : kind === 'slab' ? 0.72 : 0.78);
  const rx = sx * (kind === 'scree' ? 0.78 : 0.88);
  const rz = sz * (kind === 'scree' ? 0.74 : 0.84);
  const r = Math.max(rx, rz);
  const climb = Math.max(
    kind === 'scree' ? 0.16 : 0.22,
    Math.min(1.45, visualH * (kind === 'outcrop' ? 0.62 : 0.78) * climbScale),
  );
  ROCKS.push({
    x, z, r, rx, rz, climb, yaw, sx, sy, sz,
    archetype, kind,
    tint: Math.floor(rng() * 32),
  });
}

function inProtectedZone(x, z) {
  if (yardMask(x, z) > 0.18) return true;
  if (roadMask(x, z) > 0.42) return true;
  if (bogMask(x, z) > 0.45) return true;
  const water = waterSample(x, z);
  if (water && water.cover > 0.18) return true;
  return false;
}

function scatterRocks() {
  ROCKS.length = 0;
  const rng = mulberry32(29);

  const roadside = [
    [20.5, 4.8, 'jagged_boulder', 1.15],
    [27.2, -2.6, 'scree_cluster', 1.35],
    [39.4, 8.6, 'fractured_block', 1.25],
    [49.8, 14.2, 'cobble_scatter', 1.40],
    [63.5, 18.4, 'outcrop_plate', 1.55],
    [41.2, -14.8, 'strata_slab', 1.20],
    [24.6, -36.4, 'jagged_boulder', 1.30],
    [-14.8, -38.6, 'cobble_scatter', 1.55],
    [-28.4, -34.2, 'ledge_shelf', 1.45],
    [-46.2, -8.4, 'bedrock_shelf', 1.70],
    [-48.8, 8.6, 'monolith_crag', 1.35],
    [-33.6, 22.4, 'cairn_stack', 1.20],
    [-8.4, 20.6, 'scree_cluster', 1.25],
    [12.8, 20.2, 'fractured_block', 1.10],
  ];
  for (const [x, z, id, size] of roadside) pushRock(rng, x, z, id, size, 0.9);

  const ridge = [
    [-36.5, -8.4, 'jagged_boulder', 1.55],
    [-41.8, -2.2, 'fractured_block', 1.45],
    [-46.4, 4.6, 'strata_slab', 1.70],
    [-39.2, 10.8, 'outcrop_plate', 1.65],
    [-50.6, -12.4, 'ledge_shelf', 1.75],
    [-33.8, 2.6, 'jagged_boulder', 1.40],
    [-44.2, 14.2, 'bedrock_shelf', 1.80],
    [-29.6, -18.8, 'monolith_crag', 1.45],
    [-52.4, 1.8, 'cairn_stack', 1.25],
    [-37.4, -22.6, 'scree_cluster', 1.60],
    [-43.8, -16.2, 'cobble_scatter', 1.70],
    [-48.2, 18.4, 'jagged_boulder', 1.35],
  ];
  for (const [x, z, id, size] of ridge) pushRock(rng, x, z, id, size, 1.12);

  const banks = [
    [-22.4, -48.2, 'cobble_scatter', 1.45],
    [-4.6, -49.4, 'scree_cluster', 1.35],
    [10.2, -49.8, 'jagged_boulder', 1.15],
    [28.8, -46.6, 'strata_slab', 1.25],
    [44.2, -44.8, 'outcrop_plate', 1.40],
    [-36.8, -46.4, 'ledge_shelf', 1.50],
    [8.4, -38.2, 'cobble_scatter', 1.20],
    [-12.6, -38.8, 'scree_cluster', 1.30],
  ];
  for (const [x, z, id, size] of banks) pushRock(rng, x, z, id, size, 0.85);

  for (let i = 0; i < 210; i++) {
    const x = (rng() - 0.5) * 280;
    const z = (rng() - 0.5) * 280;
    const rad = Math.hypot(x, z);
    if (rad < 18) continue;
    if (rad > 145) continue;
    if (inProtectedZone(x, z) && rng() < 0.82) continue;

    const roll = rng();
    let archetype;
    let size;
    if (roll < 0.34) {
      archetype = rng() < 0.5 ? 'scree_cluster' : 'cobble_scatter';
      size = 0.80 + rng() * 0.7;
    } else if (roll < 0.56) {
      archetype = rng() < 0.5 ? 'jagged_boulder' : 'fractured_block';
      size = 0.80 + rng() * 1.05;
    } else if (roll < 0.74) {
      archetype = rng() < 0.5 ? 'strata_slab' : 'ledge_shelf';
      size = 0.95 + rng() * 0.90;
    } else if (roll < 0.88) {
      archetype = rng() < 0.5 ? 'outcrop_plate' : 'bedrock_shelf';
      size = 1.00 + rng() * 0.90;
    } else {
      archetype = rng() < 0.55 ? 'cairn_stack' : 'monolith_crag';
      size = 0.90 + rng() * 0.70;
    }
    pushRock(rng, x, z, archetype, size);
  }
}

function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

export function getRockPlacements() {
  if (!ROCKS.length) scatterRocks();
  return ROCKS;
}

export function collideRocks(x, z, radius = 1.3) {
  if (!ROCKS.length) scatterRocks();
  let nx = x;
  let nz = z;
  let hit = false;
  for (let i = 0; i < ROCKS.length; i++) {
    const rk = ROCKS[i];
    if (rk.climb < 0.55) continue;
    const dx = nx - rk.x;
    const dz = nz - rk.z;
    const c = Math.cos(-rk.yaw);
    const s = Math.sin(-rk.yaw);
    const lx = dx * c - dz * s;
    const lz = dx * s + dz * c;
    const erx = rk.rx + radius * 0.72;
    const erz = rk.rz + radius * 0.72;
    const ex = lx / Math.max(0.2, erx);
    const ez = lz / Math.max(0.2, erz);
    const d = Math.hypot(ex, ez);
    if (d < 1 && d > 1e-4) {
      const push = (1 - d) / d;
      const plx = lx + lx * push;
      const plz = lz + lz * push;
      const wc = Math.cos(rk.yaw);
      const ws = Math.sin(rk.yaw);
      nx = rk.x + plx * wc - plz * ws;
      nz = rk.z + plx * ws + plz * wc;
      hit = true;
    }
  }
  return { x: nx, z: nz, hit };
}

export function createTerrain(scene, options = {}) {
  scatterRocks();

  const segs = options.segments || 384;
  const texSize = options.textureSize || 2048;
  const geo = new THREE.PlaneGeometry(TERRAIN_SIZE, TERRAIN_SIZE, segs, segs);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const rockMask = new Float32Array(pos.count);
  const zoneMask = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    let y = supportHeightAt(x, z);
    const mud = mudMask(x, z);
    const yard = yardMask(x, z);
    if (mud > 0.08 && yard < 0.7) y -= 0.05;
    pos.setY(i, y);
    const n = normalAt(x, z);
    const slope = 1 - Math.max(0, n.y);
    rockMask[i] = smoothstep(0.18, 0.48, slope) * 0.85 + smoothstep(0.55, 0.8, fbm(x * 0.04, z * 0.04, 3)) * 0.15;
    zoneMask[i * 3] = mud;
    zoneMask[i * 3 + 1] = snowMask(x, z);
    zoneMask[i * 3 + 2] = waterSample(x, z) ? 1 : 0;
  }
  geo.setAttribute('rockMask', new THREE.BufferAttribute(rockMask, 1));
  geo.setAttribute('zoneMask', new THREE.BufferAttribute(zoneMask, 3));
  geo.computeVertexNormals();

  const tex = makeGroundTextures(texSize);
  tex.map.repeat.set(56, 56);
  tex.normalMap.repeat.set(56, 56);
  tex.roughnessMap.repeat.set(56, 56);
  tex.rockMap.repeat.set(22, 22);
  tex.detailNormal.repeat.set(90, 90);

  const mat = new THREE.MeshStandardMaterial({
    map: tex.map,
    normalMap: tex.normalMap,
    roughnessMap: tex.roughnessMap,
    roughness: 0.94,
    metalness: 0.02,
    envMapIntensity: 0.28,
    normalScale: new THREE.Vector2(1.15, 1.15),
  });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.rockMap = { value: tex.rockMap };
    shader.uniforms.detailNormal = { value: tex.detailNormal };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float rockMask;\nattribute vec3 zoneMask;\nvarying float vRock;\nvarying vec3 vZone;\nvarying vec3 vWPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRock = rockMask;\nvZone = zoneMask;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D rockMap;\nuniform sampler2D detailNormal;\nvarying float vRock;\nvarying vec3 vZone;\nvarying vec3 vWPos;')
      .replace('#include <map_fragment>', `
        #include <map_fragment>
        vec3 rockCol = texture2D(rockMap, vWPos.xz * 0.07).rgb;
        float slopeRock = smoothstep(0.16, 0.55, vRock);
        diffuseColor.rgb = mix(diffuseColor.rgb, rockCol, slopeRock);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.18, 0.11, 0.06), smoothstep(0.04, 0.42, vZone.x));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.82, 0.86, 0.90), smoothstep(0.08, 0.55, vZone.y));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.07, 0.08, 0.06), smoothstep(0.02, 0.40, vZone.z));
        float moss = smoothstep(0.42, 0.78, fract(sin(dot(vWPos.xz, vec2(0.021, 0.017))) * 43758.5453));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.22, 0.12), moss * 0.22 * (1.0 - vZone.x) * (1.0 - vZone.y));
      `)
      .replace('#include <roughnessmap_fragment>', `
        #include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.38, smoothstep(0.12, 0.6, vZone.x));
        roughnessFactor = mix(roughnessFactor, 0.78, smoothstep(0.12, 0.6, vZone.y));
        roughnessFactor = mix(roughnessFactor, 0.42, smoothstep(0.12, 0.7, vZone.z));
      `)
      .replace('#include <normal_fragment_maps>', `
        #include <normal_fragment_maps>
        vec3 detailN = texture2D(detailNormal, vWPos.xz * 0.55).xyz * 2.0 - 1.0;
        normal = normalize(normal + vec3(detailN.x, detailN.y, 0.0) * 0.35);
      `);
  };
  mat.customProgramCacheKey = () => 'terrain-forest-snow-v2';

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  mesh.name = 'Terrain';
  scene.add(mesh);

  return {
    mesh,
    heightAt,
    supportHeightAt,
    normalAt,
    surfaceAt,
    rocks: ROCKS,
    archetypes: ARCHETYPES,
  };
}
