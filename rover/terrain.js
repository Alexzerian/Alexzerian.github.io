import * as THREE from 'three';
import { makeGroundTextures } from './materials.js';

export const TERRAIN_SIZE = 360;
export const TERRAIN_HALF = TERRAIN_SIZE * 0.5;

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

const ROCKS = [];

function baseHeight(x, z) {
  // Broad highland bowl with a flatter proving pad at the origin.
  const r = Math.hypot(x, z);
  const bowl = smoothstep(130, 175, r) * (10 + 6 * Math.sin(x * 0.03) * Math.cos(z * 0.025));
  const hills =
    2.4 * Math.sin(x * 0.018 + 0.4) * Math.cos(z * 0.015 - 0.2) +
    1.5 * Math.sin(x * 0.033 - z * 0.027 + 1.1) +
    0.9 * Math.cos(z * 0.041 + x * 0.012);
  const detail = (fbm(x * 0.035, z * 0.035, 5) - 0.5) * 0.55 + (fbm(x * 0.11, z * 0.11, 3) - 0.5) * 0.12;

  // Rolling hills to the north.
  const north = smoothstep(18, 40, z) * (1 - smoothstep(95, 120, z));
  const hillN = north * (3.2 * Math.sin(x * 0.045) + 2.1 * Math.cos(z * 0.05 + x * 0.02));

  // Rocky ridge to the south.
  const south = smoothstep(-22, -42, z) * (1 - smoothstep(-100, -125, z));
  const ridge = south * (4.6 * Math.exp(-Math.pow((z + 70) / 16, 2)) * (0.7 + 0.3 * Math.sin(x * 0.07)));

  // Articulation moguls east: staggered left/right bumps.
  let moguls = 0;
  const east = smoothstep(22, 34, x) * (1 - smoothstep(95, 115, x));
  for (let i = 0; i < 9; i++) {
    const mx = 38 + i * 6.2;
    const mz = (i % 2 === 0 ? 1 : -1) * 1.35;
    moguls += 0.42 * gauss(x, z, mx, mz, 1.15, 1.05);
    moguls += 0.28 * gauss(x, z, mx + 2.4, -mz, 1.0, 0.95);
  }
  moguls *= east;

  // Washboard west.
  const west = smoothstep(-22, -34, x) * (1 - smoothstep(-95, -115, x));
  const wash = west * 0.11 * Math.sin(x * 2.4) * (0.65 + 0.35 * Math.cos(z * 0.4));

  // Dirt crest / jump north-east of spawn.
  const jump = 1.55 * gauss(x, z, 16, 28, 7.5, 4.2) - 0.35 * gauss(x, z, 16, 34, 6, 3.2);

  // Keep a driveable spawn pad.
  const pad = 1 - smoothstep(10, 22, r);
  let h = hills + detail + hillN + ridge + moguls + wash + jump + bowl;
  h = h * (1 - pad) + 0.02 * detail * pad;

  // Soft edge wall so the rover stays in the bowl.
  h += smoothstep(150, 178, r) * 18;
  return h;
}

export function heightAt(x, z) {
  let h = baseHeight(x, z);
  for (let i = 0; i < ROCKS.length; i++) {
    const rk = ROCKS[i];
    if (rk.climb <= 0) continue;
    const dx = x - rk.x;
    const dz = z - rk.z;
    const d2 = dx * dx + dz * dz;
    const rad = rk.r * 1.15;
    if (d2 < rad * rad) {
      const t = 1 - Math.sqrt(d2) / rad;
      h += rk.climb * t * t * (3 - 2 * t);
    }
  }
  return h;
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

function pushRock(rng, x, z, archetype, size) {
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
  const r = Math.max(sx, sz) * (kind === 'scree' ? 0.55 : 0.62);
  const climb = kind === 'scree' ? 0 : (kind === 'outcrop' ? r * 0.10 : (r > 0.55 ? r * 0.20 : 0));
  ROCKS.push({
    x, z, r, climb, yaw, sx, sy, sz,
    archetype, kind,
    tint: Math.floor(rng() * 32),
  });
}

function scatterRocks() {
  ROCKS.length = 0;
  const rng = mulberry32(19);

  // Showcase cluster just outside the spawn pad so several archetypes read beside the rover.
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
  for (const [x, z, id, size] of showcase) pushRock(rng, x, z, id, size);

  // Track rocks beside moguls, ridge and trails — large heroes sit off the driving line.
  const seeds = [
    [42, 4.6, 'fractured_block', 0.72],
    [51, -4.4, 'jagged_boulder', 0.85],
    [63, 4.1, 'strata_slab', 0.70],
    [8, -48, 'jagged_boulder', 1.15],
    [-6, -62, 'monolith_crag', 1.05],
    [14, -74, 'ledge_shelf', 1.20],
    [-40, 8, 'outcrop_plate', 1.05],
    [-55, -4, 'bedrock_shelf', 1.10],
    [20, 48, 'cairn_stack', 0.95],
    [28, -36, 'strata_slab', 1.25],
    [-22, 58, 'jagged_boulder', 1.30],
    [70, -18, 'monolith_crag', 1.15],
    [-68, 22, 'ledge_shelf', 1.18],
  ];
  for (const [x, z, id, size] of seeds) pushRock(rng, x, z, id, size);

  for (let i = 0; i < 168; i++) {
    const x = (rng() - 0.5) * 280;
    const z = (rng() - 0.5) * 280;
    const rad = Math.hypot(x, z);
    if (rad < 20) continue;
    if (rad > 145) continue;
    // Keep the east mogul lane and west washboard relatively open.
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
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = heightAt(x, z);
    pos.setY(i, y);
    const n = normalAt(x, z);
    const slope = 1 - Math.max(0, n.y);
    rockMask[i] = smoothstep(0.18, 0.48, slope) * 0.85 + smoothstep(0.55, 0.8, fbm(x * 0.04, z * 0.04, 3)) * 0.15;
  }
  geo.setAttribute('rockMask', new THREE.BufferAttribute(rockMask, 1));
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
      .replace('#include <common>', '#include <common>\nattribute float rockMask;\nvarying float vRock;\nvarying vec3 vWPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRock = rockMask;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D rockMap;\nuniform sampler2D detailNormal;\nvarying float vRock;\nvarying vec3 vWPos;')
      .replace('#include <map_fragment>', `
        #include <map_fragment>
        vec3 rockCol = texture2D(rockMap, vWPos.xz * 0.07).rgb;
        float slopeRock = smoothstep(0.16, 0.55, vRock);
        diffuseColor.rgb = mix(diffuseColor.rgb, rockCol, slopeRock);
      `)
      .replace('#include <normal_fragment_maps>', `
        #include <normal_fragment_maps>
        vec3 detailN = texture2D(detailNormal, vWPos.xz * 0.55).xyz * 2.0 - 1.0;
        normal = normalize(normal + vec3(detailN.x, detailN.y, 0.0) * 0.35);
      `);
  };
  mat.customProgramCacheKey = () => 'terrain-rock-blend-v2';

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  mesh.name = 'Terrain';
  scene.add(mesh);

  return { mesh, heightAt, normalAt, rocks: ROCKS, archetypes: ARCHETYPES };
}
