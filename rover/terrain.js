import * as THREE from 'three';
import { makeGroundTextures } from './materials.js';
import { obstacleHeight } from './obstacles.js';
import { carveWaterBed, waterSample } from './water.js';

export const TERRAIN_SIZE = 360;
export const TERRAIN_HALF = TERRAIN_SIZE * 0.5;

export const ZONES = {
  mud: { x: -56, z: 4, rx: 28, rz: 22 },
  spawnMud: { x: 11.5, z: 1.2, rx: 10.5, rz: 7.4 },
  snow: { x: 4, z: 64, rx: 34, rz: 26 },
  crawl: { x: 42, z: -2, rx: 20, rz: 14 },
  yard: { x: 34, z: -48, rx: 16, rz: 12 },
};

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
function ellipseMask(x, z, zone) {
  const dx = (x - zone.x) / zone.rx;
  const dz = (z - zone.z) / zone.rz;
  return Math.max(0, 1 - Math.hypot(dx, dz));
}

const ROCKS = [];
let deformSample = () => 0;

export function setDeformSampler(fn) {
  deformSample = fn || (() => 0);
}

export function mudMask(x, z) {
  return Math.max(ellipseMask(x, z, ZONES.mud), ellipseMask(x, z, ZONES.spawnMud));
}
export function snowMask(x, z) {
  return ellipseMask(x, z, ZONES.snow);
}

function baseHeight(x, z) {
  const r = Math.hypot(x, z);
  const bowl = smoothstep(130, 175, r) * (10 + 6 * Math.sin(x * 0.03) * Math.cos(z * 0.025));
  const snowCalm = 1 - snowMask(x, z) * 0.72;
  const hills =
    (2.4 * Math.sin(x * 0.018 + 0.4) * Math.cos(z * 0.015 - 0.2) +
    1.5 * Math.sin(x * 0.033 - z * 0.027 + 1.1) +
    0.9 * Math.cos(z * 0.041 + x * 0.012)) * snowCalm;
  const detail = (fbm(x * 0.035, z * 0.035, 5) - 0.5) * 0.55 + (fbm(x * 0.11, z * 0.11, 3) - 0.5) * 0.12;

  const north = smoothstep(18, 40, z) * (1 - smoothstep(95, 120, z));
  const hillN = north * snowCalm * (3.2 * Math.sin(x * 0.045) + 2.1 * Math.cos(z * 0.05 + x * 0.02));

  const south = smoothstep(-22, -42, z) * (1 - smoothstep(-100, -125, z));
  const ridge = south * (4.6 * Math.exp(-Math.pow((z + 70) / 16, 2)) * (0.7 + 0.3 * Math.sin(x * 0.07)));

  let moguls = 0;
  const east = smoothstep(22, 34, x) * (1 - smoothstep(95, 115, x));
  for (let i = 0; i < 9; i++) {
    const mx = 38 + i * 6.2;
    const mz = (i % 2 === 0 ? 1 : -1) * 1.35;
    moguls += 0.42 * gauss(x, z, mx, mz, 1.15, 1.05);
    moguls += 0.28 * gauss(x, z, mx + 2.4, -mz, 1.0, 0.95);
  }
  moguls *= east;

  const west = smoothstep(-22, -34, x) * (1 - smoothstep(-95, -115, x));
  const zoneCalm = Math.max(mudMask(x, z), snowMask(x, z), waterSample(x, z) ? 1 : 0);
  const wash = west * (1 - zoneCalm) * 0.11 * Math.sin(x * 2.4) * (0.65 + 0.35 * Math.cos(z * 0.4));
  const jump = 1.55 * gauss(x, z, 16, 28, 7.5, 4.2) - 0.35 * gauss(x, z, 16, 34, 6, 3.2);

  const mud = mudMask(x, z);
  const mudBowl = mud * mud * (-0.78 - 0.34 * fbm(x * 0.08, z * 0.08, 3));
  const mudClumps = mud * (fbm(x * 0.16, z * 0.16, 4) - 0.5) * 0.22;
  const mudBank = mud * (1 - mud) * 0.95;

  const snow = snowMask(x, z);
  const windRidge = 0.5 + 0.5 * Math.sin(x * 0.09 + z * 0.035 + fbm(x * 0.04, z * 0.04, 3) * 2.4);
  const drifts =
    snow * (0.22 + 0.95 * fbm(x * 0.048, z * 0.048, 4)) +
    snow * windRidge * 0.34 +
    snow * 0.72 * gauss(x, z, -8, 70, 8, 6) +
    snow * 0.62 * gauss(x, z, 16, 58, 7, 5) +
    snow * 0.54 * gauss(x, z, 2, 78, 9, 6);
  const packed = snow * -0.22 * gauss(x, z, 4, 62, 7, 22);

  const pad = 1 - smoothstep(10, 22, r);
  const trail =
    -0.10 * gauss(x, z, -28, 4, 18, 4.5) +
    -0.08 * gauss(x, z, 4, 40, 5, 16) +
    -0.08 * gauss(x, z, 2, -28, 5, 8);
  let h = hills + detail + hillN + ridge + moguls + wash + jump + bowl + mudBowl + mudClumps + mudBank + drifts + packed + trail;
  h = h * (1 - pad) + 0.02 * detail * pad;
  h = carveWaterBed(x, z, h);
  h += smoothstep(150, 178, r) * 18;
  return h;
}

function rockHeight(x, z) {
  let h = 0;
  for (let i = 0; i < ROCKS.length; i++) {
    const rk = ROCKS[i];
    if (rk.climb <= 0) continue;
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
      const plateau = rk.kind === 'scree' ? t * t * (3 - 2 * t) : THREE.MathUtils.smoothstep(t, 0.0, 0.46);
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
  if (water && water.depth > 0.08) {
    return {
      id: 'water',
      mu: 0.62,
      drag: 1.15 + water.depth * 1.8,
      sink: 0.04,
      deform: false,
      spray: 'water',
      depth: water.depth,
    };
  }
  const mud = mudMask(x, z);
  if (mud > 0.12) {
    const deep = THREE.MathUtils.clamp(mud, 0, 1);
    return {
      id: 'mud',
      mu: 0.50 - deep * 0.12,
      drag: 1.15 + deep * 1.55,
      sink: 0.05 + deep * 0.07,
      deform: true,
      spray: 'mud',
      depth: deep,
    };
  }
  const snow = snowMask(x, z);
  if (snow > 0.12) {
    const powder = THREE.MathUtils.clamp(snow, 0, 1);
    return {
      id: 'snow',
      mu: 0.46 - powder * 0.08,
      drag: 0.42 + powder * 0.55,
      sink: 0.04 + powder * 0.07,
      deform: true,
      spray: 'snow',
      depth: powder,
    };
  }
  const crawl = ellipseMask(x, z, ZONES.crawl);
  if (crawl > 0.2) {
    return { id: 'rock', mu: 0.92, drag: 0.18, sink: 0, deform: false, spray: 'dust', depth: 0 };
  }
  return { id: 'dirt', mu: 0.90, drag: 0.12, sink: 0, deform: false, spray: 'dust', depth: 0 };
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
  const visualH = sy * (kind === 'monolith' ? 1.55 : kind === 'scree' ? 0.16 : kind === 'slab' ? 0.72 : 0.78);
  const rx = sx * (kind === 'scree' ? 0.62 : 0.70);
  const rz = sz * (kind === 'scree' ? 0.58 : 0.66);
  const r = Math.max(rx, rz);
  let climb = 0;
  if (kind !== 'scree') {
    climb = Math.min(1.05, visualH * (kind === 'outcrop' ? 0.55 : 0.70) * climbScale);
    if (climb < 0.12) climb = 0;
  }
  ROCKS.push({
    x, z, r, rx, rz, climb, yaw, sx, sy, sz,
    archetype, kind,
    tint: Math.floor(rng() * 32),
  });
}

function inProtectedZone(x, z) {
  if (Math.hypot(x, z) < 20) return true;
  if (mudMask(x, z) > 0.18) return true;
  if (snowMask(x, z) > 0.22) return true;
  if (waterSample(x, z)) return true;
  return false;
}

function scatterRocks() {
  ROCKS.length = 0;
  const rng = mulberry32(19);

  const showcase = [
    [12.8, 6.6, 'jagged_boulder', 1.85],
    [15.4, 3.4, 'strata_slab', 1.70],
    [11.6, -7.8, 'fractured_block', 1.75],
    [16.8, -4.6, 'outcrop_plate', 1.90],
    [-13.6, 8.4, 'monolith_crag', 1.35],
    [-15.2, 4.8, 'cairn_stack', 1.55],
    [8.6, 13.8, 'ledge_shelf', 1.65],
    [-10.4, -12.6, 'bedrock_shelf', 1.80],
    [17.6, 0.8, 'scree_cluster', 1.85],
    [-17.2, -1.8, 'cobble_scatter', 1.90],
  ];
  for (const [x, z, id, size] of showcase) pushRock(rng, x, z, id, size, 0.85);

  const crawl = [
    [30.5, -6.4, 'jagged_boulder', 1.55],
    [33.8, -2.2, 'fractured_block', 1.45],
    [36.4, 2.6, 'strata_slab', 1.70],
    [39.2, -7.8, 'outcrop_plate', 1.85],
    [42.6, -1.4, 'ledge_shelf', 1.75],
    [45.8, 4.2, 'jagged_boulder', 1.60],
    [48.4, -5.6, 'fractured_block', 1.50],
    [51.6, 1.8, 'bedrock_shelf', 1.90],
    [54.2, -3.4, 'strata_slab', 1.65],
    [34.2, 6.8, 'cairn_stack', 1.35],
    [47.0, 8.4, 'monolith_crag', 1.45],
    [40.4, -11.2, 'outcrop_plate', 1.95],
    [56.8, 5.6, 'ledge_shelf', 1.70],
    [29.4, 1.2, 'scree_cluster', 1.70],
    [52.8, -9.4, 'cobble_scatter', 1.85],
    [37.6, -0.4, 'jagged_boulder', 1.25],
    [44.2, 1.6, 'fractured_block', 1.20],
    [49.8, -1.8, 'jagged_boulder', 1.30],
    [31.8, -3.6, 'outcrop_plate', 1.55],
    [35.2, 4.8, 'bedrock_shelf', 1.70],
    [41.8, -4.6, 'strata_slab', 1.45],
    [46.2, -8.2, 'ledge_shelf', 1.60],
    [53.4, 4.6, 'outcrop_plate', 1.75],
    [38.8, 8.6, 'fractured_block', 1.35],
    [50.2, -7.4, 'jagged_boulder', 1.40],
    [43.6, -10.4, 'bedrock_shelf', 1.80],
    [32.6, 8.2, 'cairn_stack', 1.25],
  ];
  for (const [x, z, id, size] of crawl) pushRock(rng, x, z, id, size, 1.15);

  const sculptedAsRocks = [
    [31.2, -4.8, 'jagged_boulder', 1.55],
    [35.6, 1.4, 'fractured_block', 1.40],
    [38.8, -5.2, 'jagged_boulder', 1.70],
    [43.4, 3.6, 'fractured_block', 1.45],
    [46.8, -2.8, 'jagged_boulder', 1.85],
    [50.6, 2.2, 'fractured_block', 1.55],
    [54.4, -6.4, 'jagged_boulder', 1.40],
    [41.0, -9.6, 'monolith_crag', 1.65],
    [28.8, 3.8, 'cairn_stack', 1.20],
    [57.2, 0.6, 'jagged_boulder', 1.60],
    [-18.5, -18.0, 'fractured_block', 1.70],
    [12.0, -20.5, 'strata_slab', 1.45],
    [-8.0, 22.0, 'jagged_boulder', 1.55],
    [22.0, 18.5, 'outcrop_plate', 1.50],
    [33.0, -8.8, 'ledge_shelf', 1.55],
    [48.2, 6.8, 'bedrock_shelf', 1.65],
    [39.6, 7.4, 'strata_slab', 1.35],
    [-42.0, -8.5, 'jagged_boulder', 1.45],
    [8.5, 52.0, 'cairn_stack', 1.25],
  ];
  for (const [x, z, id, size] of sculptedAsRocks) pushRock(rng, x, z, id, size, 1.05);

  const seeds = [
    [42, 4.6, 'fractured_block', 0.72],
    [63, 4.1, 'strata_slab', 0.70],
    [8, -48, 'jagged_boulder', 1.15],
    [-6, -62, 'monolith_crag', 1.05],
    [14, -74, 'ledge_shelf', 1.20],
    [-40, 8, 'outcrop_plate', 1.05],
    [20, 48, 'cairn_stack', 0.95],
    [28, -36, 'strata_slab', 1.25],
    [-22, 58, 'jagged_boulder', 1.30],
    [70, -18, 'monolith_crag', 1.15],
    [-68, 22, 'ledge_shelf', 1.18],
    [-48, -14, 'bedrock_shelf', 1.22],
    [18, 78, 'jagged_boulder', 1.05],
  ];
  for (const [x, z, id, size] of seeds) {
    if (!inProtectedZone(x, z) || ellipseMask(x, z, ZONES.crawl) > 0) pushRock(rng, x, z, id, size);
  }

  for (let i = 0; i < 150; i++) {
    const x = (rng() - 0.5) * 280;
    const z = (rng() - 0.5) * 280;
    const rad = Math.hypot(x, z);
    if (rad < 20) continue;
    if (rad > 145) continue;
    if (inProtectedZone(x, z)) continue;
    if (x > 30 && x < 92 && Math.abs(z) < 3.4 && rng() < 0.72) continue;
    if (x < -30 && x > -92 && Math.abs(z) < 3.2 && rng() < 0.65) continue;

    const roll = rng();
    let archetype;
    let size;
    if (roll < 0.28) {
      archetype = rng() < 0.5 ? 'scree_cluster' : 'cobble_scatter';
      size = 0.85 + rng() * 0.7;
    } else if (roll < 0.48) {
      archetype = rng() < 0.5 ? 'jagged_boulder' : 'fractured_block';
      size = 0.85 + rng() * 1.15;
    } else if (roll < 0.66) {
      archetype = rng() < 0.5 ? 'strata_slab' : 'ledge_shelf';
      size = 1.05 + rng() * 0.95;
    } else if (roll < 0.82) {
      archetype = rng() < 0.5 ? 'outcrop_plate' : 'bedrock_shelf';
      size = 1.10 + rng() * 0.95;
    } else {
      archetype = rng() < 0.55 ? 'cairn_stack' : 'monolith_crag';
      size = 0.95 + rng() * 0.75;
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
    const snow = snowMask(x, z);
    if (mud > 0.08 || snow > 0.08) y -= 0.52;
    pos.setY(i, y);
    const n = normalAt(x, z);
    const slope = 1 - Math.max(0, n.y);
    rockMask[i] = smoothstep(0.18, 0.48, slope) * 0.85 + smoothstep(0.55, 0.8, fbm(x * 0.04, z * 0.04, 3)) * 0.15;
    zoneMask[i * 3] = mud;
    zoneMask[i * 3 + 1] = snow;
    zoneMask[i * 3 + 2] = waterSample(x, z) ? 1 : 0;
  }
  geo.setAttribute('rockMask', new THREE.BufferAttribute(rockMask, 1));
  geo.setAttribute('zoneMask', new THREE.BufferAttribute(zoneMask, 3));
  geo.computeVertexNormals();

  const tex = makeGroundTextures(texSize);
  tex.map.repeat.set(48, 48);
  tex.normalMap.repeat.set(48, 48);
  tex.roughnessMap.repeat.set(48, 48);
  tex.rockMap.repeat.set(22, 22);
  tex.detailNormal.repeat.set(90, 90);

  const mat = new THREE.MeshStandardMaterial({
    map: tex.map,
    normalMap: tex.normalMap,
    roughnessMap: tex.roughnessMap,
    roughness: 0.94,
    metalness: 0.02,
    envMapIntensity: 0.42,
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
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.22, 0.13, 0.07), smoothstep(0.02, 0.38, vZone.x));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.82, 0.87, 0.92), smoothstep(0.02, 0.62, vZone.y));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.08, 0.09, 0.07), smoothstep(0.02, 0.40, vZone.z));
        float gravel = smoothstep(0.35, 0.75, fract(sin(dot(vWPos.xz, vec2(0.017, 0.023))) * 43758.5453));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.46, 0.40, 0.32), gravel * 0.16 * (1.0 - vZone.x) * (1.0 - vZone.y));
      `)
      .replace('#include <roughnessmap_fragment>', `
        #include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.42, smoothstep(0.12, 0.6, vZone.x));
        roughnessFactor = mix(roughnessFactor, 0.78, smoothstep(0.12, 0.6, vZone.y));
        roughnessFactor = mix(roughnessFactor, 0.55, smoothstep(0.12, 0.7, vZone.z));
      `)
      .replace('#include <normal_fragment_maps>', `
        #include <normal_fragment_maps>
        vec3 detailN = texture2D(detailNormal, vWPos.xz * 0.55).xyz * 2.0 - 1.0;
        normal = normalize(normal + vec3(detailN.x, detailN.y, 0.0) * 0.35);
      `);
  };
  mat.customProgramCacheKey = () => 'terrain-zones-v8';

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
