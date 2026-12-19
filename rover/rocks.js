import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { heightAt, normalAt } from './terrain.js';

export const ROCK_ARCHETYPES = [
  { id: 'jagged_boulder', file: './rover/rocks/jagged_boulder.glb', kind: 'boulder' },
  { id: 'fractured_block', file: './rover/rocks/fractured_block.glb', kind: 'boulder' },
  { id: 'strata_slab', file: './rover/rocks/strata_slab.glb', kind: 'slab' },
  { id: 'ledge_shelf', file: './rover/rocks/ledge_shelf.glb', kind: 'slab' },
  { id: 'outcrop_plate', file: './rover/rocks/outcrop_plate.glb', kind: 'outcrop' },
  { id: 'bedrock_shelf', file: './rover/rocks/bedrock_shelf.glb', kind: 'outcrop' },
  { id: 'monolith_crag', file: './rover/rocks/monolith_crag.glb', kind: 'monolith' },
  { id: 'cairn_stack', file: './rover/rocks/cairn_stack.glb', kind: 'monolith' },
  { id: 'scree_cluster', file: './rover/rocks/scree_cluster.glb', kind: 'scree' },
  { id: 'cobble_scatter', file: './rover/rocks/cobble_scatter.glb', kind: 'scree' },
];

const PALETTE = [
  new THREE.Color(0xb08962),
  new THREE.Color(0x8d6a48),
  new THREE.Color(0x6f675c),
  new THREE.Color(0x9a7a52),
  new THREE.Color(0x5c5852),
  new THREE.Color(0xa56b3c),
  new THREE.Color(0x7a6a58),
  new THREE.Color(0xc2a078),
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
    f *= 2.03;
    a *= 0.5;
  }
  return v;
}

function makeCanvas(size, paint, srgb = false) {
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

function makeRockMaps() {
  const size = 512;
  const map = makeCanvas(size, (data, n) => {
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const u = x / n, v = y / n;
        const grain = fbm(u * 8, v * 8, 6);
        const strata = 0.5 + 0.5 * Math.sin(v * 38 + grain * 5.5);
        const crack = Math.pow(1 - Math.abs(noise2(u * 18, v * 18) - 0.5) * 2, 6);
        const dust = fbm(u * 3.2 + 4, v * 3.2, 4);
        const i = (y * n + x) * 4;
        data[i] = (0.40 + grain * 0.16 + strata * 0.07 - crack * 0.10 + dust * 0.04) * 255;
        data[i + 1] = (0.32 + grain * 0.11 + strata * 0.04 - crack * 0.07 + dust * 0.03) * 255;
        data[i + 2] = (0.24 + grain * 0.08 + strata * 0.02 - crack * 0.05 + dust * 0.02) * 255;
        data[i + 3] = 255;
      }
    }
  }, true);

  const height = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      height[y * size + x] = fbm(x * 0.045, y * 0.045, 5) + noise2(x * 0.22, y * 0.22) * 0.28;
    }
  }
  const normalMap = makeCanvas(size, (data, n) => {
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const i = (y * n + x) * 4;
        const xl = height[y * n + ((x - 1 + n) % n)];
        const xr = height[y * n + ((x + 1) % n)];
        const yd = height[((y - 1 + n) % n) * n + x];
        const yu = height[((y + 1) % n) * n + x];
        let nx = (xl - xr) * 3.4;
        let ny = (yd - yu) * 3.4;
        let nz = 1;
        const len = Math.hypot(nx, ny, nz) || 1;
        data[i] = ((nx / len) * 0.5 + 0.5) * 255;
        data[i + 1] = ((ny / len) * 0.5 + 0.5) * 255;
        data[i + 2] = ((nz / len) * 0.5 + 0.5) * 255;
        data[i + 3] = 255;
      }
    }
  });

  const roughnessMap = makeCanvas(size, (data, n) => {
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const i = (y * n + x) * 4;
        const g = fbm(x * 0.05, y * 0.05, 4);
        const v = (0.78 + g * 0.16) * 255;
        data[i] = data[i + 1] = data[i + 2] = v;
        data[i + 3] = 255;
      }
    }
  });

  return { map, normalMap, roughnessMap };
}

function makeRockMaterial(maps) {
  const mat = new THREE.MeshStandardMaterial({
    map: maps.map,
    normalMap: maps.normalMap,
    roughnessMap: maps.roughnessMap,
    color: 0xffffff,
    roughness: 0.92,
    metalness: 0.03,
    envMapIntensity: 0.46,
    normalScale: new THREE.Vector2(0.85, 0.85),
  });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.rockScale = { value: 0.55 };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRockWPos;\nvarying vec3 vRockWN;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 rockWorld = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          rockWorld = instanceMatrix * rockWorld;
        #endif
        rockWorld = modelMatrix * rockWorld;
        vRockWPos = rockWorld.xyz;
        vec3 rockN = objectNormal;
        #ifdef USE_INSTANCING
          rockN = mat3(instanceMatrix) * rockN;
        #endif
        vRockWN = normalize(mat3(modelMatrix) * rockN);
      `);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float rockScale;
        varying vec3 vRockWPos;
        varying vec3 vRockWN;
        vec3 triBlend(vec3 n) {
          vec3 b = abs(n);
          b = max(b, vec3(0.0001));
          b = pow(b, vec3(4.0));
          return b / (b.x + b.y + b.z);
        }
        vec4 triSample(sampler2D tex, vec3 p, vec3 b, float s) {
          vec4 x = texture2D(tex, p.zy * s);
          vec4 y = texture2D(tex, p.xz * s);
          vec4 z = texture2D(tex, p.xy * s);
          return x * b.x + y * b.y + z * b.z;
        }
      `)
      .replace('#include <map_fragment>', `
        vec3 blend = triBlend(normalize(vRockWN));
        vec4 sampledDiffuseColor = triSample(map, vRockWPos, blend, rockScale);
        diffuseColor *= sampledDiffuseColor;
        float dust = smoothstep(0.15, 0.85, vRockWPos.y * 0.08 + 0.45);
        diffuseColor.rgb = mix(diffuseColor.rgb * vec3(0.92, 0.86, 0.76), diffuseColor.rgb, dust);
      `)
      .replace('#include <roughnessmap_fragment>', `
        float roughnessFactor = roughness;
        vec4 texelRoughness = triSample(roughnessMap, vRockWPos, triBlend(normalize(vRockWN)), rockScale);
        roughnessFactor *= texelRoughness.g;
      `)
      .replace('#include <normal_fragment_maps>', `
        vec3 nBlend = triBlend(normalize(vRockWN));
        vec3 mapN = triSample(normalMap, vRockWPos, nBlend, rockScale * 1.35).xyz * 2.0 - 1.0;
        mapN.xy *= normalScale;
        normal = normalize(normal + vec3(mapN.x, mapN.y, 0.0) * 0.55);
      `);
  };
  mat.customProgramCacheKey = () => 'bob-rock-triplanar-v1';
  return mat;
}

function extractGeometry(root) {
  let found = null;
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!found && o.isMesh && o.geometry) {
      const geo = o.geometry.clone();
      geo.applyMatrix4(o.matrixWorld);
      if (!geo.attributes.normal) geo.computeVertexNormals();
      geo.computeBoundingBox();
      geo.computeBoundingSphere();
      found = geo;
    }
  });
  return found;
}

function minHeightAround(x, z, radius) {
  let minH = heightAt(x, z);
  const samples = 8;
  for (let i = 0; i < samples; i++) {
    const a = (i / samples) * Math.PI * 2;
    const px = x + Math.cos(a) * radius * 0.72;
    const pz = z + Math.sin(a) * radius * 0.72;
    minH = Math.min(minH, heightAt(px, pz));
  }
  return minH;
}

function seatMatrix(rk, geo, dummy, nrm, quatAlign, quatYaw, scale) {
  const box = geo.boundingBox;
  const size = new THREE.Vector3();
  box.getSize(size);
  const radius = Math.max(size.x, size.z) * 0.5 * Math.max(scale.x, scale.z);
  const sink = rk.kind === 'scree' ? 0.035 : rk.kind === 'outcrop' ? 0.10 : 0.08;
  const y = minHeightAround(rk.x, rk.z, Math.max(0.25, radius)) - sink * Math.max(scale.y, 0.4);

  nrm.copy(normalAt(rk.x, rk.z));
  quatAlign.setFromUnitVectors(new THREE.Vector3(0, 1, 0), nrm);
  quatYaw.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rk.yaw);
  dummy.position.set(rk.x, y - box.min.y * scale.y, rk.z);
  dummy.quaternion.copy(quatAlign).multiply(quatYaw);
  dummy.scale.copy(scale);
  dummy.updateMatrix();
  return dummy.matrix;
}

export async function loadBobRocks(scene, placements, options = {}) {
  const loader = new GLTFLoader();
  const maps = makeRockMaps();
  const material = makeRockMaterial(maps);
  const group = new THREE.Group();
  group.name = 'BobRocks';

  const geos = {};
  for (const arch of ROCK_ARCHETYPES) {
    const gltf = await loader.loadAsync(arch.file);
    const geo = extractGeometry(gltf.scene);
    if (!geo) throw new Error(`No mesh in ${arch.file}`);
    geos[arch.id] = geo;
  }

  const byArch = new Map();
  for (const rk of placements) {
    if (!byArch.has(rk.archetype)) byArch.set(rk.archetype, []);
    byArch.get(rk.archetype).push(rk);
  }

  const dummy = new THREE.Object3D();
  const nrm = new THREE.Vector3();
  const quatAlign = new THREE.Quaternion();
  const quatYaw = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const color = new THREE.Color();
  const meshes = [];

  for (const arch of ROCK_ARCHETYPES) {
    const list = byArch.get(arch.id) || [];
    if (!list.length) continue;
    const geo = geos[arch.id];
    const mesh = new THREE.InstancedMesh(geo, material, list.length);
    mesh.name = `Rock_${arch.id}`;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);
    list.forEach((rk, i) => {
      scale.set(rk.sx, rk.sy, rk.sz);
      mesh.setMatrixAt(i, seatMatrix(rk, geo, dummy, nrm, quatAlign, quatYaw, scale));
      color.copy(PALETTE[rk.tint % PALETTE.length]);
      color.offsetHSL((rk.tint * 0.017) % 0.04 - 0.02, 0.02, (rk.tint % 5) * 0.015 - 0.03);
      mesh.setColorAt(i, color);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    group.add(mesh);
    meshes.push(mesh);
  }

  scene.add(group);
  return { group, meshes, archetypes: ROCK_ARCHETYPES.length, count: placements.length };
}
