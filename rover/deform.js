import * as THREE from 'three';

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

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

function makePatch(cfg) {
  const cols = cfg.res;
  const rows = cfg.res;
  const width = cfg.x1 - cfg.x0;
  const depth = cfg.z1 - cfg.z0;
  const cellX = width / (cols - 1);
  const cellZ = depth / (rows - 1);
  const offset = new Float32Array(cols * rows);
  const wet = new Float32Array(cols * rows);
  return {
    ...cfg,
    cols,
    rows,
    cellX,
    cellZ,
    offset,
    wet,
    dirty: true,
    mesh: null,
    baseY: null,
  };
}

function idx(patch, ix, iz) {
  return iz * patch.cols + ix;
}

function sampleGrid(patch, x, z) {
  if (x < patch.x0 || x > patch.x1 || z < patch.z0 || z > patch.z1) return 0;
  const u = (x - patch.x0) / patch.cellX;
  const v = (z - patch.z0) / patch.cellZ;
  const x0 = clamp(Math.floor(u), 0, patch.cols - 2);
  const z0 = clamp(Math.floor(v), 0, patch.rows - 2);
  const tx = u - x0;
  const tz = v - z0;
  const a = patch.offset[idx(patch, x0, z0)];
  const b = patch.offset[idx(patch, x0 + 1, z0)];
  const c = patch.offset[idx(patch, x0, z0 + 1)];
  const d = patch.offset[idx(patch, x0 + 1, z0 + 1)];
  return (a * (1 - tx) + b * tx) * (1 - tz) + (c * (1 - tx) + d * tx) * tz;
}

function sampleWet(patch, x, z) {
  if (x < patch.x0 || x > patch.x1 || z < patch.z0 || z > patch.z1) return 0;
  const u = (x - patch.x0) / patch.cellX;
  const v = (z - patch.z0) / patch.cellZ;
  const x0 = clamp(Math.floor(u), 0, patch.cols - 2);
  const z0 = clamp(Math.floor(v), 0, patch.rows - 2);
  const tx = u - x0;
  const tz = v - z0;
  const a = patch.wet[idx(patch, x0, z0)];
  const b = patch.wet[idx(patch, x0 + 1, z0)];
  const c = patch.wet[idx(patch, x0, z0 + 1)];
  const d = patch.wet[idx(patch, x0 + 1, z0 + 1)];
  return (a * (1 - tx) + b * tx) * (1 - tz) + (c * (1 - tx) + d * tx) * tz;
}

function stampPatch(patch, x, z, radius, depth, berm, wetness) {
  if (x < patch.x0 - radius || x > patch.x1 + radius || z < patch.z0 - radius || z > patch.z1 + radius) {
    return false;
  }
  const r = Math.max(radius, patch.cellX * 2.4, patch.cellZ * 2.4);
  const ix0 = clamp(Math.floor((x - r - patch.x0) / patch.cellX), 0, patch.cols - 1);
  const ix1 = clamp(Math.ceil((x + r - patch.x0) / patch.cellX), 0, patch.cols - 1);
  const iz0 = clamp(Math.floor((z - r - patch.z0) / patch.cellZ), 0, patch.rows - 1);
  const iz1 = clamp(Math.ceil((z + r - patch.z0) / patch.cellZ), 0, patch.rows - 1);
  const maxSink = patch.maxSink;
  const maxBerm = patch.maxBerm;
  let changed = false;
  for (let iz = iz0; iz <= iz1; iz++) {
    const pz = patch.z0 + iz * patch.cellZ;
    for (let ix = ix0; ix <= ix1; ix++) {
      const px = patch.x0 + ix * patch.cellX;
      const d = Math.hypot(px - x, pz - z);
      if (d > r) continue;
      const t = d / r;
      const i = idx(patch, ix, iz);
      if (t < 0.58) {
        const w = 1 - t / 0.58;
        const target = -Math.min(maxSink, depth * w * w);
        const next = clamp(Math.min(patch.offset[i], target), -maxSink, maxBerm);
        if (next < patch.offset[i] - 1e-4) {
          patch.offset[i] = next;
          changed = true;
        }
      } else {
        const w = 1 - Math.abs(t - 0.78) / 0.22;
        if (w > 0) {
          const target = Math.min(maxBerm, berm * w * w);
          const next = clamp(Math.max(patch.offset[i], target), -maxSink, maxBerm);
          if (next > patch.offset[i] + 1e-4) {
            patch.offset[i] = next;
            changed = true;
          }
        }
      }
      patch.wet[i] = Math.max(patch.wet[i], wetness * (1 - t * 0.85));
    }
  }
  if (changed) patch.dirty = true;
  return changed;
}

function makeSurfaceMaps(kind) {
  const size = 512;
  const albedo = document.createElement('canvas');
  const normal = document.createElement('canvas');
  const rough = document.createElement('canvas');
  albedo.width = albedo.height = size;
  normal.width = normal.height = size;
  rough.width = rough.height = size;
  const actx = albedo.getContext('2d');
  const nctx = normal.getContext('2d');
  const rctx = rough.getContext('2d');
  const aimg = actx.createImageData(size, size);
  const nimg = nctx.createImageData(size, size);
  const rimg = rctx.createImageData(size, size);
  const height = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const clump = fbm(u * 7.5, v * 7.5, 6);
      const grain = fbm(u * 28, v * 28, 4);
      const grit = noise2(u * 120, v * 120);
      const puddle = Math.pow(Math.max(0, fbm(u * 3.2 + 2.1, v * 3.2, 4) - 0.52) / 0.48, 1.4);
      const i = (y * size + x) * 4;
      if (kind === 'mud') {
        height[y * size + x] = clump * 0.16 + grain * 0.05 + grit * 0.02 - puddle * 0.06;
        const wet = 0.35 + puddle * 0.40 + clump * 0.06;
        aimg.data[i] = (0.34 + clump * 0.10 - wet * 0.08 + grain * 0.03) * 255;
        aimg.data[i + 1] = (0.20 + clump * 0.06 - wet * 0.05 + grain * 0.02) * 255;
        aimg.data[i + 2] = (0.11 + clump * 0.03 - wet * 0.025) * 255;
        const rv = 0.78 + (1 - wet) * 0.12 + grain * 0.04;
        rimg.data[i] = rimg.data[i + 1] = rimg.data[i + 2] = Math.min(255, rv * 255);
      } else {
        const sparkle = Math.pow(Math.max(0, grit - 0.72) / 0.28, 2.2);
        const drift = fbm(u * 2.4 + 1.4, v * 2.4, 4);
        height[y * size + x] = clump * 0.22 + grain * 0.08 + sparkle * 0.08 + drift * 0.08;
        aimg.data[i] = (0.86 + clump * 0.06 + sparkle * 0.06 + drift * 0.04) * 255;
        aimg.data[i + 1] = (0.90 + clump * 0.05 + sparkle * 0.05 + drift * 0.03) * 255;
        aimg.data[i + 2] = (0.94 + clump * 0.03 + sparkle * 0.04 + drift * 0.02) * 255;
        const rv = 0.82 + grain * 0.08 - sparkle * 0.10;
        rimg.data[i] = rimg.data[i + 1] = rimg.data[i + 2] = rv * 255;
      }
      aimg.data[i + 3] = 255;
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
      const strength = kind === 'mud' ? 0.28 : 0.85;
      let nx = (xl - xr) * strength;
      let ny = (yd - yu) * strength;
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
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(kind === 'mud' ? 9 : 7, kind === 'mud' ? 7 : 7);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const normalMap = new THREE.CanvasTexture(normal);
  normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.repeat.copy(map.repeat);
  normalMap.anisotropy = 4;

  const roughnessMap = new THREE.CanvasTexture(rough);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.copy(map.repeat);

  return { map, normalMap, roughnessMap };
}

function makeOverlayMaterial(kind, patch) {
  const maps = makeSurfaceMaps(kind);
  const mat = kind === 'mud'
    ? new THREE.MeshStandardMaterial({
      map: maps.map,
      normalMap: maps.normalMap,
      roughnessMap: maps.roughnessMap,
      color: 0xffffff,
      roughness: 0.78,
      metalness: 0.0,
      envMapIntensity: 0.08,
      transparent: true,
      depthWrite: true,
      vertexColors: true,
      normalScale: new THREE.Vector2(0.62, 0.62),
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
    })
    : new THREE.MeshStandardMaterial({
      map: maps.map,
      normalMap: maps.normalMap,
      roughnessMap: maps.roughnessMap,
      color: 0xf4f7fb,
      roughness: 0.80,
      metalness: 0.0,
      envMapIntensity: 0.10,
      transparent: true,
      depthWrite: true,
      vertexColors: true,
      normalScale: new THREE.Vector2(0.70, 0.70),
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
    });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uZone = { value: new THREE.Vector4(patch.zoneX, patch.zoneZ, patch.zoneRX, patch.zoneRZ) };
    shader.uniforms.uMud = { value: kind === 'mud' ? 1 : 0 };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float wetness;\nattribute float rut;\nvarying float vWet;\nvarying float vRut;\nvarying vec3 vPatchPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWet = wetness;\nvRut = rut;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvPatchPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform vec4 uZone;
        uniform float uMud;
        varying float vWet;
        varying float vRut;
        varying vec3 vPatchPos;
      `)
      .replace('#include <map_fragment>', `
        #include <map_fragment>
        float zx = (vPatchPos.x - uZone.x) / uZone.z;
        float zz = (vPatchPos.z - uZone.y) / uZone.w;
        float edgeNoise = sin(vPatchPos.x * 0.37 + vPatchPos.z * 0.21) * 0.08
          + cos(vPatchPos.x * 0.19 - vPatchPos.z * 0.33) * 0.06;
        float mask = 1.0 - length(vec2(zx, zz)) + edgeNoise;
        if (mask < 0.0) discard;
        float grain = fract(sin(dot(vPatchPos.xz, vec2(12.9898, 78.233))) * 43758.5453);
        if (uMud > 0.5) {
          float blot = sin(vPatchPos.x * 0.31 + vPatchPos.z * 0.17) * 0.5 + 0.5;
          diffuseColor.rgb *= 0.90 + grain * 0.06 + blot * 0.06;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.09, 0.05), 0.10 + blot * 0.06);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.07, 0.035, 0.018), clamp(vWet, 0.0, 1.0) * 0.78);
          float cavity = clamp(-vRut / 0.18, 0.0, 1.0);
          float berm = clamp(vRut / 0.09, 0.0, 1.0);
          diffuseColor.rgb *= 1.0 - cavity * 0.55;
          diffuseColor.rgb += vec3(0.11, 0.07, 0.04) * berm;
        } else {
          float sparkle = step(0.978, grain);
          float packed = smoothstep(8.5, 1.4, abs(vPatchPos.x - 4.0));
          diffuseColor.rgb *= 0.96 + grain * 0.03;
          diffuseColor.rgb += vec3(sparkle * 0.08);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.70, 0.76, 0.82), packed * 0.16);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.38, 0.46, 0.56), clamp(vWet, 0.0, 1.0) * 0.62);
          float cavity = clamp(-vRut / 0.14, 0.0, 1.0);
          float berm = clamp(vRut / 0.07, 0.0, 1.0);
          diffuseColor.rgb *= 1.0 - cavity * 0.48;
          diffuseColor.rgb += vec3(0.10, 0.11, 0.12) * berm;
        }
        diffuseColor.a *= smoothstep(0.0, 0.34, mask);
      `)
      .replace('#include <roughnessmap_fragment>', `
        #include <roughnessmap_fragment>
        if (uMud > 0.5) roughnessFactor = mix(roughnessFactor, 0.34, clamp(vWet, 0.0, 1.0) * 0.82);
        else roughnessFactor = mix(roughnessFactor, 0.48, clamp(vWet, 0.0, 1.0) * 0.70);
      `);
  };
  mat.customProgramCacheKey = () => `deform-overlay-${kind}-v12`;
  return mat;
}

function buildOverlay(patch, heightFn, kind) {
  const geo = new THREE.PlaneGeometry(
    patch.x1 - patch.x0,
    patch.z1 - patch.z0,
    patch.cols - 1,
    patch.rows - 1,
  );
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const baseY = new Float32Array(pos.count);
  const colors = new Float32Array(pos.count * 3);
  const wetness = new Float32Array(pos.count);
  const rut = new Float32Array(pos.count);
  const cx = (patch.x0 + patch.x1) * 0.5;
  const cz = (patch.z0 + patch.z1) * 0.5;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + cx;
    const z = pos.getZ(i) + cz;
    const lump = (fbm(x * 0.21, z * 0.21, 4) - 0.5) * (kind === 'mud' ? 0.07 : 0.05);
    const y = heightFn(x, z) + lump;
    baseY[i] = y;
    pos.setY(i, y + 0.045);
    colors[i * 3] = colors[i * 3 + 1] = colors[i * 3 + 2] = 1;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('wetness', new THREE.BufferAttribute(wetness, 1));
  geo.setAttribute('rut', new THREE.BufferAttribute(rut, 1));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, makeOverlayMaterial(kind, patch));
  mesh.position.set(cx, 0, cz);
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  mesh.name = patch.name || (kind === 'mud' ? 'MudPatch' : 'SnowPatch');
  patch.mesh = mesh;
  patch.baseY = baseY;
  patch.dirty = true;
  return mesh;
}

function refreshOverlay(patch) {
  if (!patch.mesh || !patch.dirty) return;
  const pos = patch.mesh.geometry.attributes.position;
  const col = patch.mesh.geometry.attributes.color;
  const nrm = patch.mesh.geometry.attributes.normal;
  const wetAttr = patch.mesh.geometry.attributes.wetness;
  const rutAttr = patch.mesh.geometry.attributes.rut;
  const mud = patch.id === 'mud';
  const cx = patch.mesh.position.x;
  const cz = patch.mesh.position.z;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + cx;
    const z = pos.getZ(i) + cz;
    const off = sampleGrid(patch, x, z);
    pos.setY(i, patch.baseY[i] + off + 0.045);
    wetAttr.setX(i, sampleWet(patch, x, z));
    rutAttr.setX(i, off);
    if (mud) {
      const wet = off < 0 ? Math.min(1, -off / 0.16) : 0;
      const berm = off > 0 ? Math.min(1, off / 0.08) : 0;
      col.setXYZ(
        i,
        0.98 - wet * 0.72 + berm * 0.12,
        0.88 - wet * 0.74 + berm * 0.07,
        0.76 - wet * 0.70 + berm * 0.04,
      );
    } else {
      const track = off < 0 ? Math.min(1, -off / 0.12) : 0;
      const berm = off > 0 ? Math.min(1, off / 0.07) : 0;
      col.setXYZ(i, 0.96 - track * 0.62 + berm * 0.05, 0.97 - track * 0.52 + berm * 0.04, 0.99 - track * 0.34);
    }
  }
  pos.needsUpdate = true;
  col.needsUpdate = true;
  wetAttr.needsUpdate = true;
  rutAttr.needsUpdate = true;
  patch.mesh.geometry.computeVertexNormals();
  nrm.needsUpdate = true;
  patch.dirty = false;
}

export function createDeformSystem(options = {}) {
  const mobile = !!options.mobile;
  const mud = makePatch({
    id: 'mud',
    name: 'MudPatch',
    x0: -86,
    z0: -20,
    x1: -26,
    z1: 28,
    zoneX: -56,
    zoneZ: 4,
    zoneRX: 28,
    zoneRZ: 22,
    res: mobile ? 113 : 193,
    maxSink: 0.35,
    maxBerm: 0.13,
  });
  const spawnMud = makePatch({
    id: 'mud',
    name: 'SpawnMudPatch',
    x0: -1,
    z0: -8,
    x1: 24,
    z1: 11,
    zoneX: 11.5,
    zoneZ: 1.2,
    zoneRX: 10.5,
    zoneRZ: 7.4,
    res: mobile ? 97 : 161,
    maxSink: 0.34,
    maxBerm: 0.13,
  });
  const snow = makePatch({
    id: 'snow',
    name: 'SnowPatch',
    x0: -34,
    z0: 36,
    x1: 42,
    z1: 94,
    zoneX: 4,
    zoneZ: 64,
    zoneRX: 34,
    zoneRZ: 26,
    res: mobile ? 113 : 193,
    maxSink: 0.28,
    maxBerm: 0.11,
  });
  const mudPatches = [mud, spawnMud];

  function sampleMud(x, z) {
    return sampleGrid(mud, x, z) + sampleGrid(spawnMud, x, z);
  }

  return {
    mud,
    spawnMud,
    snow,
    sample(x, z) {
      return sampleMud(x, z) + sampleGrid(snow, x, z);
    },
    stamp(x, z, radius, surface, vehicleKind, speed = 0, dt = 1 / 60) {
      const motion = 0.72 + 0.28 * clamp(Math.abs(speed) / 3.0, 0, 1);
      if (surface === 'mud') {
        const depth = (vehicleKind === 'racer' ? 0.35 : 0.33) * motion;
        const berm = (vehicleKind === 'racer' ? 0.13 : 0.12) * motion;
        let hit = false;
        for (const patch of mudPatches) {
          hit = stampPatch(patch, x, z, Math.max(radius * 0.92, 0.58), depth, berm, 1) || hit;
        }
        return hit;
      }
      if (surface === 'snow') {
        const depth = (vehicleKind === 'racer' ? 0.30 : 0.28) * motion;
        const berm = (vehicleKind === 'racer' ? 0.12 : 0.11) * motion;
        return stampPatch(snow, x, z, Math.max(radius * 0.98, 0.62), depth, berm, 0.95);
      }
      return false;
    },
    attach(scene, heightFn) {
      scene.add(buildOverlay(mud, heightFn, 'mud'));
      scene.add(buildOverlay(spawnMud, heightFn, 'mud'));
      scene.add(buildOverlay(snow, heightFn, 'snow'));
    },
    updateMeshes() {
      refreshOverlay(mud);
      refreshOverlay(spawnMud);
      refreshOverlay(snow);
    },
    rutDepth(x, z) {
      return Math.min(0, sampleMud(x, z) + sampleGrid(snow, x, z));
    },
    wetness(x, z) {
      return Math.max(sampleWet(mud, x, z), sampleWet(spawnMud, x, z), sampleWet(snow, x, z));
    },
  };
}
