import * as THREE from 'three';

// Millions of neighbouring texels sample the same four integer lattice points.
// Retain exact double precision in a bounded 2 MiB window shared with the terrain.
const lattice = new Float64Array(512 * 512).fill(-1);
function hash2(x, y) {
  const inside = x >= -80 && y >= -80 && x < 432 && y < 432;
  const index = (y + 80) * 512 + x + 80;
  if (inside && lattice[index] >= 0) return lattice[index];
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  const result = s - Math.floor(s);
  if (inside) lattice[index] = result;
  return result;
}

export function noise2(x, y) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi);
  const b = hash2(xi + 1, yi);
  const c = hash2(xi, yi + 1);
  const d = hash2(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

function fbm(x, y, oct = 5) {
  let v = 0;
  let a = 0.5;
  let f = 1;
  for (let i = 0; i < oct; i++) {
    v += a * noise2(x * f, y * f);
    f *= 2.03;
    a *= 0.5;
  }
  return v;
}

function makeCanvas(size, paint) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  paint(img.data, size);
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

export function makeMicroMaps(kind = 'paint') {
  const size = 256;
  const rough = makeCanvas(size, (data, n) => {
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const i = (y * n + x) * 4;
        const f = fbm(x * 0.07, y * 0.07, 5);
        const scratch = Math.pow(Math.abs(noise2(x * 0.35, y * 0.02) - 0.5) * 2, 8);
        let r = 0.42 + (f - 0.5) * 0.22;
        if (kind === 'metal') r = 0.28 + (f - 0.5) * 0.18 + scratch * 0.25;
        if (kind === 'rubber') r = 0.78 + (f - 0.5) * 0.12;
        if (kind === 'paint') r = 0.40 + (f - 0.5) * 0.16 + scratch * 0.12;
        const v = Math.max(0, Math.min(255, r * 255));
        data[i] = data[i + 1] = data[i + 2] = v;
        data[i + 3] = 255;
      }
    }
  });
  const normal = makeCanvas(size, (data, n) => {
    const h = new Float32Array(n * n);
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        h[y * n + x] = fbm(x * 0.11, y * 0.11, 4);
      }
    }
    const strength = kind === 'rubber' ? 2.4 : kind === 'metal' ? 1.1 : 1.6;
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const i = (y * n + x) * 4;
        const xl = h[y * n + ((x - 1 + n) % n)];
        const xr = h[y * n + ((x + 1) % n)];
        const yd = h[((y - 1 + n) % n) * n + x];
        const yu = h[((y + 1) % n) * n + x];
        let nx = (xl - xr) * strength;
        let ny = (yd - yu) * strength;
        let nz = 1;
        const len = Math.hypot(nx, ny, nz) || 1;
        nx /= len; ny /= len; nz /= len;
        data[i] = (nx * 0.5 + 0.5) * 255;
        data[i + 1] = (ny * 0.5 + 0.5) * 255;
        data[i + 2] = (nz * 0.5 + 0.5) * 255;
        data[i + 3] = 255;
      }
    }
  });
  rough.repeat.set(kind === 'rubber' ? 6 : 3, kind === 'rubber' ? 6 : 3);
  normal.repeat.copy(rough.repeat);
  return { rough, normal };
}

const MAPS = {};
function mapsFor(kind) {
  if (!MAPS[kind]) MAPS[kind] = makeMicroMaps(kind);
  return MAPS[kind];
}

const SPECS = {
  Paint_Bone: { color: 0xb7b1a4, metalness: 0.03, roughness: 0.48, clearcoat: 0.10, kind: 'paint' },
  Paint_Orange: { color: 0xd24a0c, metalness: 0.05, roughness: 0.42, clearcoat: 0.12, kind: 'paint' },
  Paint_Graphite: { color: 0x161816, metalness: 0.12, roughness: 0.55, kind: 'paint' },
  Paint_Titanium: { color: 0x4d4f54, metalness: 0.35, roughness: 0.40, kind: 'metal' },
  Paint_Yellow: { color: 0xd9a00c, metalness: 0.18, roughness: 0.38, clearcoat: 0.08, kind: 'paint' },
  Steel_Gunmetal: { color: 0x1c1d20, metalness: 0.96, roughness: 0.34, kind: 'metal' },
  Core_Dark: { color: 0x070708, metalness: 0.2, roughness: 0.72, kind: 'paint' },
  Chrome: { color: 0xd9dbe0, metalness: 1.0, roughness: 0.10, kind: 'metal' },
  Alu_Anodized: { color: 0x2a2b2e, metalness: 0.95, roughness: 0.30, kind: 'metal' },
  Rubber: { color: 0x090909, metalness: 0.0, roughness: 0.92, kind: 'rubber' },
  Zinc_Bolts: { color: 0x8c8c84, metalness: 0.95, roughness: 0.34, kind: 'metal' },
  Lens_Glass: { color: 0x111318, metalness: 0.05, roughness: 0.04, clearcoat: 1.0, kind: 'metal' },
  Hose_Black: { color: 0x080808, metalness: 0.0, roughness: 0.42, kind: 'rubber' },
  Braided_Steel: { color: 0x6a6a70, metalness: 1.0, roughness: 0.48, kind: 'metal' },
  HV_Cable_Orange: { color: 0xd94a08, metalness: 0.0, roughness: 0.46, kind: 'rubber' },
  Brass: { color: 0xc08c40, metalness: 1.0, roughness: 0.30, kind: 'metal' },
  Emit_White: { color: 0xfff4e0, metalness: 0.0, roughness: 0.22, emissive: 0xffe6c2, emissiveIntensity: 3.2 },
  Emit_Red: { color: 0x6a0806, metalness: 0.0, roughness: 0.28, emissive: 0xff1408, emissiveIntensity: 1.6 },
  Emit_Amber: { color: 0x8a4a08, metalness: 0.0, roughness: 0.28, emissive: 0xff8a10, emissiveIntensity: 1.8 },
  Emit_Cyan: { color: 0x083848, metalness: 0.0, roughness: 0.22, emissive: 0x22d4ff, emissiveIntensity: 2.2 },
};

export function upgradeRoverMaterials(root) {
  const upgraded = {};
  root.traverse((obj) => {
    if (!obj.isMesh) return;
    obj.castShadow = true;
    obj.receiveShadow = true;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    const next = mats.map((mat) => {
      if (!mat) return mat;
      const name = mat.name || '';
      if (upgraded[name]) return upgraded[name];
      const spec = SPECS[name] || { color: 0x888888, metalness: 0.2, roughness: 0.5, kind: 'paint' };
      const phys = new THREE.MeshPhysicalMaterial({
        name,
        color: spec.color,
        metalness: spec.metalness,
        roughness: spec.roughness,
        clearcoat: spec.clearcoat || 0,
        clearcoatRoughness: 0.35,
        envMapIntensity: name === 'Chrome' ? 1.75 : 1.22,
      });
      if (spec.kind) {
        const maps = mapsFor(spec.kind);
        phys.roughnessMap = maps.rough;
        phys.normalMap = maps.normal;
        phys.normalScale = new THREE.Vector2(spec.kind === 'rubber' ? 0.55 : 0.28, spec.kind === 'rubber' ? 0.55 : 0.28);
      }
      if (spec.emissive) {
        phys.emissive = new THREE.Color(spec.emissive);
        phys.emissiveIntensity = spec.emissiveIntensity;
      }
      upgraded[name] = phys;
      mat.dispose?.();
      return phys;
    });
    obj.material = Array.isArray(obj.material) ? next : next[0];
  });
  return upgraded;
}

export function makeGroundTextures(size = 2048) {
  const albedo = document.createElement('canvas');
  albedo.width = albedo.height = size;
  const actx = albedo.getContext('2d');
  const aimg = actx.createImageData(size, size);

  const ncan = document.createElement('canvas');
  ncan.width = ncan.height = size;
  const nctx = ncan.getContext('2d');
  const nimg = nctx.createImageData(size, size);

  const rcan = document.createElement('canvas');
  rcan.width = rcan.height = size;
  const rctx = rcan.getContext('2d');
  const rimg = rctx.createImageData(size, size);

  const height = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const n = fbm(u * 6, v * 6, 6);
      const g = fbm(u * 22 + 8, v * 22, 5);
      const grit = noise2(u * 140, v * 140);
      const peb = Math.pow(Math.max(0, noise2(u * 90, v * 90) - 0.58) / 0.42, 1.15);
      const patch = fbm(u * 2.4 + 3.0, v * 2.4, 4);
      height[y * size + x] = n * 0.28 + g * 0.22 + peb * 0.38 + grit * 0.12;

      const dirt = [0.28 + n * 0.05 + patch * 0.04, 0.22 + n * 0.04 + patch * 0.03, 0.13 + n * 0.02];
      const moss = [0.16 + g * 0.05, 0.24 + g * 0.06, 0.12 + g * 0.03];
      const needles = [0.24 + n * 0.04, 0.18 + n * 0.03, 0.10 + n * 0.02];
      const mixM = Math.min(0.62, peb * 0.55 + patch * 0.25);
      const mixN = Math.min(0.45, grit * 0.35);
      let r = dirt[0] * (1 - mixM) + moss[0] * mixM;
      let gg = dirt[1] * (1 - mixM) + moss[1] * mixM;
      let b = dirt[2] * (1 - mixM) + moss[2] * mixM;
      r = r * (1 - mixN) + needles[0] * mixN;
      gg = gg * (1 - mixN) + needles[1] * mixN;
      b = b * (1 - mixN) + needles[2] * mixN;
      r *= 0.92 + grit * 0.10;
      gg *= 0.94 + grit * 0.10;
      b *= 0.90 + grit * 0.08;
      const i = (y * size + x) * 4;
      aimg.data[i] = Math.min(255, r * 255);
      aimg.data[i + 1] = Math.min(255, gg * 255);
      aimg.data[i + 2] = Math.min(255, b * 255);
      aimg.data[i + 3] = 255;
      rimg.data[i] = rimg.data[i + 1] = rimg.data[i + 2] = (0.78 + g * 0.12 - peb * 0.16) * 255;
      rimg.data[i + 3] = 255;
    }
  }

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const xl = height[y * size + ((x - 1 + size) % size)];
      const xr = height[y * size + ((x + 1) % size)];
      const yd = height[((y - 1 + size) % size) * size + x];
      const yu = height[((y + 1) % size) * size + x];
      let nx = (xl - xr) * 4.8;
      let ny = (yd - yu) * 4.8;
      let nz = 1;
      const len = Math.hypot(nx, ny, nz) || 1;
      nimg.data[i] = ((nx / len) * 0.5 + 0.5) * 255;
      nimg.data[i + 1] = ((ny / len) * 0.5 + 0.5) * 255;
      nimg.data[i + 2] = ((nz / len) * 0.5 + 0.5) * 255;
      nimg.data[i + 3] = 255;
    }
  }

  actx.putImageData(aimg, 0, 0);
  nctx.putImageData(nimg, 0, 0);
  rctx.putImageData(rimg, 0, 0);

  const map = new THREE.CanvasTexture(albedo);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;
  const normalMap = new THREE.CanvasTexture(ncan);
  normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.anisotropy = 8;
  const roughnessMap = new THREE.CanvasTexture(rcan);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;

  const rock = document.createElement('canvas');
  rock.width = rock.height = 1024;
  const rk = rock.getContext('2d');
  const rkim = rk.createImageData(1024, 1024);
  for (let y = 0; y < 1024; y++) {
    for (let x = 0; x < 1024; x++) {
      const n = fbm(x * 0.018, y * 0.018, 6);
      const strata = 0.5 + 0.5 * Math.sin(y * 0.045 + n * 4.0);
      const crack = Math.pow(1 - Math.abs(noise2(x * 0.05, y * 0.05) - 0.5) * 2, 5);
      const i = (y * 1024 + x) * 4;
      rkim.data[i] = (0.36 + n * 0.14 + strata * 0.05 - crack * 0.08) * 255;
      rkim.data[i + 1] = (0.29 + n * 0.10 + strata * 0.03 - crack * 0.06) * 255;
      rkim.data[i + 2] = (0.22 + n * 0.07 + strata * 0.02 - crack * 0.04) * 255;
      rkim.data[i + 3] = 255;
    }
  }
  rk.putImageData(rkim, 0, 0);
  const rockMap = new THREE.CanvasTexture(rock);
  rockMap.colorSpace = THREE.SRGBColorSpace;
  rockMap.wrapS = rockMap.wrapT = THREE.RepeatWrapping;
  rockMap.anisotropy = 8;

  const detail = makeCanvas(512, (data, n) => {
    const h = new Float32Array(n * n);
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) h[y * n + x] = fbm(x * 0.18, y * 0.18, 4) + noise2(x * 0.7, y * 0.7) * 0.35;
    }
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const i = (y * n + x) * 4;
        const xl = h[y * n + ((x - 1 + n) % n)];
        const xr = h[y * n + ((x + 1) % n)];
        const yd = h[((y - 1 + n) % n) * n + x];
        const yu = h[((y + 1) % n) * n + x];
        let nx = (xl - xr) * 2.8;
        let ny = (yd - yu) * 2.8;
        let nz = 1;
        const len = Math.hypot(nx, ny, nz) || 1;
        data[i] = ((nx / len) * 0.5 + 0.5) * 255;
        data[i + 1] = ((ny / len) * 0.5 + 0.5) * 255;
        data[i + 2] = ((nz / len) * 0.5 + 0.5) * 255;
        data[i + 3] = 255;
      }
    }
  });

  return { map, normalMap, roughnessMap, rockMap, detailNormal: detail };
}

export function makeAsphaltMaps(size = 512) {
  const albedo = document.createElement('canvas');
  albedo.width = albedo.height = size;
  const actx = albedo.getContext('2d');
  const aimg = actx.createImageData(size, size);
  const ncan = document.createElement('canvas');
  ncan.width = ncan.height = size;
  const nctx = ncan.getContext('2d');
  const nimg = nctx.createImageData(size, size);
  const rcan = document.createElement('canvas');
  rcan.width = rcan.height = size;
  const rctx = rcan.getContext('2d');
  const rimg = rctx.createImageData(size, size);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const grain = fbm(u * 28, v * 28, 5);
      const grit = noise2(u * 160, v * 160);
      const wear = fbm(u * 3.2, v * 3.2, 4);
      const track = Math.exp(-Math.pow((v - 0.32) * 7.5, 2)) + Math.exp(-Math.pow((v - 0.68) * 7.5, 2));
      const edge = Math.min(v, 1 - v);
      const shoulder = 1 - Math.min(1, edge / 0.12);
      height[y * size + x] = grain * 0.22 + grit * 0.10 - track * 0.05 + shoulder * 0.04;
      const i = (y * size + x) * 4;
      const tone = 0.09 + grain * 0.045 + grit * 0.02 - track * 0.028 + wear * 0.012;
      aimg.data[i] = Math.min(255, (tone + shoulder * 0.04) * 255);
      aimg.data[i + 1] = Math.min(255, (tone + 0.005) * 255);
      aimg.data[i + 2] = Math.min(255, (tone + 0.01 + shoulder * 0.02) * 255);
      aimg.data[i + 3] = 255;
      const rough = 0.62 + grain * 0.12 - track * 0.16 + shoulder * 0.10;
      rimg.data[i] = rimg.data[i + 1] = rimg.data[i + 2] = Math.max(0, Math.min(255, rough * 255));
      rimg.data[i + 3] = 255;
    }
  }

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const xl = height[y * size + ((x - 1 + size) % size)];
      const xr = height[y * size + ((x + 1) % size)];
      const yd = height[((y - 1 + size) % size) * size + x];
      const yu = height[((y + 1) % size) * size + x];
      let nx = (xl - xr) * 3.6;
      let ny = (yd - yu) * 3.6;
      let nz = 1;
      const len = Math.hypot(nx, ny, nz) || 1;
      nimg.data[i] = ((nx / len) * 0.5 + 0.5) * 255;
      nimg.data[i + 1] = ((ny / len) * 0.5 + 0.5) * 255;
      nimg.data[i + 2] = ((nz / len) * 0.5 + 0.5) * 255;
      nimg.data[i + 3] = 255;
    }
  }

  actx.putImageData(aimg, 0, 0);
  nctx.putImageData(nimg, 0, 0);
  rctx.putImageData(rimg, 0, 0);
  const map = new THREE.CanvasTexture(albedo);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(1, 18);
  map.anisotropy = 8;
  const normalMap = new THREE.CanvasTexture(ncan);
  normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.repeat.copy(map.repeat);
  const roughnessMap = new THREE.CanvasTexture(rcan);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.copy(map.repeat);
  return { map, normalMap, roughnessMap };
}
