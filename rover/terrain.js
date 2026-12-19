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

function scatterRocks() {
  ROCKS.length = 0;
  const rng = mulberry32(19);
  // Track rocks near moguls and ridge.
  const seeds = [
    [42, 3.4, 0.55], [51, -3.2, 0.7], [63, 2.8, 0.48],
    [8, -48, 0.9], [-6, -62, 1.1], [14, -74, 0.8],
    [-40, 8, 0.6], [-55, -4, 0.75], [20, 48, 0.65],
  ];
  for (const [x, z, r] of seeds) {
    ROCKS.push({ x, z, r, climb: r * 0.55, yaw: rng() * Math.PI * 2, flat: 0.55 + rng() * 0.25 });
  }
  for (let i = 0; i < 140; i++) {
    const x = (rng() - 0.5) * 280;
    const z = (rng() - 0.5) * 280;
    if (Math.hypot(x, z) < 16) continue;
    if (Math.hypot(x, z) > 145) continue;
    const r = [0.12, 0.18, 0.28, 0.42, 0.7, 1.05][Math.floor(rng() * 6)];
    ROCKS.push({
      x, z, r,
      climb: r > 0.35 ? r * 0.42 : 0,
      yaw: rng() * Math.PI * 2,
      flat: 0.5 + rng() * 0.35,
    });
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

function rockGeometry(r, flat, seed) {
  const geo = new THREE.IcosahedronGeometry(r, r > 0.55 ? 4 : r > 0.25 ? 3 : 2);
  const pos = geo.attributes.position;
  const rng = mulberry32(seed);
  const ox = rng() * 10, oy = rng() * 10, oz = rng() * 10;
  for (let i = 0; i < pos.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(pos, i);
    const d = v.clone().normalize();
    const f = 1
      + 0.34 * (fbm(d.x * 1.4 + ox, d.y * 1.4 + oy, 4) - 0.5) * 2
      + 0.16 * (fbm(d.z * 3.2 + oz, d.x * 3.2 + oy, 3) - 0.5) * 2
      + 0.07 * (noise2(d.y * 8 + ox, d.z * 8) - 0.5);
    v.copy(d.multiplyScalar(r * f));
    v.y *= flat;
    if (v.y < 0) v.y *= 0.72;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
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

  const rockMat = new THREE.MeshStandardMaterial({
    map: tex.rockMap,
    roughness: 0.92,
    metalness: 0.04,
    color: 0xb09a82,
    envMapIntensity: 0.38,
    normalMap: tex.detailNormal,
    normalScale: new THREE.Vector2(0.7, 0.7),
  });
  const rockGroup = new THREE.Group();
  rockGroup.name = 'Rocks';
  ROCKS.forEach((rk, i) => {
    const g = rockGeometry(rk.r, rk.flat, 100 + i);
    const m = new THREE.Mesh(g, rockMat);
    const y = baseHeight(rk.x, rk.z) - rk.r * rk.flat * 0.22;
    m.position.set(rk.x, y, rk.z);
    m.rotation.y = rk.yaw;
    m.castShadow = true;
    m.receiveShadow = true;
    rockGroup.add(m);
  });
  scene.add(rockGroup);

  return { mesh, heightAt, normalAt, rocks: ROCKS };
}
