import * as THREE from 'three';
import { bogMask, mudMask, roadMask, snowMask, yardMask } from './terrain.js';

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

function makeSurfaceMaps() {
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
      height[y * size + x] = clump * 0.16 + grain * 0.05 + grit * 0.02 - puddle * 0.06;
      const wet = 0.35 + puddle * 0.40 + clump * 0.06;
      aimg.data[i] = (0.30 + clump * 0.10 - wet * 0.08 + grain * 0.03) * 255;
      aimg.data[i + 1] = (0.20 + clump * 0.07 - wet * 0.05 + grain * 0.02) * 255;
      aimg.data[i + 2] = (0.11 + clump * 0.03 - wet * 0.025) * 255;
      aimg.data[i + 3] = 255;
      const rv = 0.72 + (1 - wet) * 0.14 + grain * 0.04;
      rimg.data[i] = rimg.data[i + 1] = rimg.data[i + 2] = Math.min(255, rv * 255);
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
      let nx = (xl - xr) * 0.42;
      let ny = (yd - yu) * 0.42;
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
  map.repeat.set(18, 18);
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

function makeOverlayMaterial() {
  const maps = makeSurfaceMaps();
  const mat = new THREE.MeshStandardMaterial({
    map: maps.map,
    normalMap: maps.normalMap,
    roughnessMap: maps.roughnessMap,
    color: 0xffffff,
    roughness: 0.78,
    metalness: 0.0,
    envMapIntensity: 0.22,
    transparent: true,
    depthWrite: true,
    vertexColors: true,
    normalScale: new THREE.Vector2(0.55, 0.55),
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float wetness;\nattribute float cover;\nvarying float vWet;\nvarying float vCover;\nvarying vec3 vPatchPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWet = wetness;\nvCover = cover;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvPatchPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying float vWet;
        varying float vCover;
        varying vec3 vPatchPos;
      `)
      .replace('#include <map_fragment>', `
        #include <map_fragment>
        if (vCover < 0.02) discard;
        float grain = fract(sin(dot(vPatchPos.xz, vec2(12.9898, 78.233))) * 43758.5453);
        float blot = sin(vPatchPos.x * 0.31 + vPatchPos.z * 0.17) * 0.5 + 0.5;
        diffuseColor.rgb *= 0.90 + grain * 0.06 + blot * 0.05;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.12, 0.07, 0.035), 0.10 + vWet * 0.42 + blot * 0.06);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.07, 0.035, 0.018), clamp(vWet, 0.0, 1.0) * 0.55);
        diffuseColor.a *= smoothstep(0.02, 0.28, vCover);
      `)
      .replace('#include <roughnessmap_fragment>', `
        #include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.16, clamp(vWet, 0.0, 1.0) * 0.86);
      `);
  };
  mat.customProgramCacheKey = () => 'deform-forest-mud-v2';
  return mat;
}

export function createDeformSystem(options = {}) {
  const mobile = !!options.mobile;
  const x0 = -108;
  const z0 = -108;
  const x1 = 108;
  const z1 = 108;
  const res = mobile ? 241 : 321;
  const cols = res;
  const rows = res;
  const cellX = (x1 - x0) / (cols - 1);
  const cellZ = (z1 - z0) / (rows - 1);
  const offset = new Float32Array(cols * rows);
  const wet = new Float32Array(cols * rows);
  const maxSink = 0.45;
  const maxBerm = 0.16;

  let mesh = null;
  let baseY = null;
  let dirty = true;
  let dirtyX0 = 0;
  let dirtyZ0 = 0;
  let dirtyX1 = cols - 1;
  let dirtyZ1 = rows - 1;
  let minOffset = 0;
  let maxOffset = 0;
  let rutDirty = false;
  let rutDirtyX0 = 1e9;
  let rutDirtyZ0 = 1e9;
  let rutDirtyX1 = -1e9;
  let rutDirtyZ1 = -1e9;

  function idx(ix, iz) {
    return iz * cols + ix;
  }

  function markDirty(ix0, iz0, ix1, iz1) {
    dirty = true;
    dirtyX0 = Math.min(dirtyX0, Math.max(0, ix0 - 2));
    dirtyZ0 = Math.min(dirtyZ0, Math.max(0, iz0 - 2));
    dirtyX1 = Math.max(dirtyX1, Math.min(cols - 1, ix1 + 2));
    dirtyZ1 = Math.max(dirtyZ1, Math.min(rows - 1, iz1 + 2));
  }

  function markRutDirty(wx0, wz0, wx1, wz1) {
    rutDirty = true;
    rutDirtyX0 = Math.min(rutDirtyX0, wx0);
    rutDirtyZ0 = Math.min(rutDirtyZ0, wz0);
    rutDirtyX1 = Math.max(rutDirtyX1, wx1);
    rutDirtyZ1 = Math.max(rutDirtyZ1, wz1);
  }

  function sampleGrid(x, z) {
    if (x < x0 || x > x1 || z < z0 || z > z1) return 0;
    const u = (x - x0) / cellX;
    const v = (z - z0) / cellZ;
    const ix0 = clamp(Math.floor(u), 0, cols - 2);
    const iz0 = clamp(Math.floor(v), 0, rows - 2);
    const tx = u - ix0;
    const tz = v - iz0;
    const a = offset[idx(ix0, iz0)];
    const b = offset[idx(ix0 + 1, iz0)];
    const c = offset[idx(ix0, iz0 + 1)];
    const d = offset[idx(ix0 + 1, iz0 + 1)];
    return (a * (1 - tx) + b * tx) * (1 - tz) + (c * (1 - tx) + d * tx) * tz;
  }

  function sampleWet(x, z) {
    if (x < x0 || x > x1 || z < z0 || z > z1) return 0;
    const u = (x - x0) / cellX;
    const v = (z - z0) / cellZ;
    const ix0 = clamp(Math.floor(u), 0, cols - 2);
    const iz0 = clamp(Math.floor(v), 0, rows - 2);
    const tx = u - ix0;
    const tz = v - iz0;
    const a = wet[idx(ix0, iz0)];
    const b = wet[idx(ix0 + 1, iz0)];
    const c = wet[idx(ix0, iz0 + 1)];
    const d = wet[idx(ix0 + 1, iz0 + 1)];
    return (a * (1 - tx) + b * tx) * (1 - tz) + (c * (1 - tx) + d * tx) * tz;
  }

  function localMaxSink(x, z) {
    const bog = bogMask(x, z);
    const mud = mudMask(x, z);
    const yard = yardMask(x, z);
    if (yard > 0.72) return 0.06;
    const snow = snowMask(x, z);
    if (snow > 0.2) return 0.18 + snow * 0.16;
    return 0.16 + mud * 0.16 + bog * 0.18;
  }

  function stamp(x, z, radius, surface, vehicleKind, speed = 0, dt = 1 / 60, extra = {}) {
    if (x < x0 - radius || x > x1 + radius || z < z0 - radius || z > z1 + radius) return false;
    const yard = yardMask(x, z);
    if (yard > 0.82) return false;
    const snow = snowMask(x, z);
    const mud = Math.max(mudMask(x, z), bogMask(x, z));
    if (surface === 'asphalt' || surface === 'light-mud' || surface === 'dirt' || surface === 'grass') return false;
    if (mud < 0.22 && snow < 0.12 && surface !== 'mud' && surface !== 'water' && surface !== 'snow') return false;

    const slip = clamp(extra.slip || 0, 0, 1);
    const spin = Math.abs(extra.spin || 0);
    const throttle = Math.abs(extra.throttle || 0);
    const low = extra.lowRange ? 0.62 : 1;
    const travel = clamp(Math.abs(speed) * Math.max(dt, 1 / 120), 0, 0.22);
    const spinning = slip > 0.42 && throttle > 0.25;
    if (travel < 0.003 && !spinning) return false;

    const motion = 0.42 + 0.58 * clamp(Math.abs(speed) / 3.6, 0, 1);
    const dig = spinning ? (0.55 + slip * 0.85 + clamp(spin / 18, 0, 1) * 0.45) : 0.18;
    const kind = vehicleKind === 'racer' ? 1.18 : vehicleKind === 'abrams' ? .46 : vehicleKind === 'k700' ? 0.70 : 0.92;
    const snowy = surface === 'snow' || snow > 0.18;
    const depth = snowy
      ? (0.040 + snow * 0.055) * kind * motion * (travel * 8.4 + dig * 0.45) * low
      : (0.048 + mud * 0.072) * kind * motion * (travel * 9.2 + dig * 0.70) * low;
    const berm = depth * (snowy ? 0.42 : 0.38);
    const wetness = snowy ? 0.25 + snow * 0.35 : 0.45 + mud * 0.55;
    const sinkCap = Math.min(maxSink, localMaxSink(x, z));

    const r = Math.max(radius, cellX * 2.2, cellZ * 2.2);
    const ix0 = clamp(Math.floor((x - r - x0) / cellX), 0, cols - 1);
    const ix1 = clamp(Math.ceil((x + r - x0) / cellX), 0, cols - 1);
    const iz0 = clamp(Math.floor((z - r - z0) / cellZ), 0, rows - 1);
    const iz1 = clamp(Math.ceil((z + r - z0) / cellZ), 0, rows - 1);
    let changed = false;
    let wetChanged = false;
    for (let iz = iz0; iz <= iz1; iz++) {
      const pz = z0 + iz * cellZ;
      for (let ix = ix0; ix <= ix1; ix++) {
        const px = x0 + ix * cellX;
        const d = Math.hypot(px - x, pz - z);
        if (d > r) continue;
        const t = d / r;
        const i = idx(ix, iz);
        if (t < 0.56) {
          const w = 1 - t / 0.56;
          const next = clamp(offset[i] - depth * w * w, -sinkCap, maxBerm);
          if (next < offset[i] - 1e-4) {
            offset[i] = next;
            minOffset = Math.min(minOffset, next);
            changed = true;
          }
        } else {
          const w = 1 - Math.abs(t - 0.78) / 0.22;
          if (w > 0) {
            const next = clamp(offset[i] + berm * w * w, -sinkCap, maxBerm);
            if (next > offset[i] + 1e-4) {
              offset[i] = next;
              maxOffset = Math.max(maxOffset, next);
              changed = true;
            }
          }
        }
        const nextWet = Math.max(wet[i], wetness * (1 - t * 0.82));
        if (nextWet > wet[i]) {
          wet[i] = nextWet;
          wetChanged = true;
        }
      }
    }
    if (changed) markDirty(ix0, iz0, ix1, iz1);
    if (changed || wetChanged) markRutDirty(x - r, z - r, x + r, z + r);
    return changed;
  }

  function coverAt(x, z) {
    const yard = yardMask(x, z);
    const mud = mudMask(x, z);
    const road = roadMask(x, z);
    const bog = bogMask(x, z);
    const edge = 1 - THREE.MathUtils.smoothstep(96, 108, Math.max(Math.abs(x), Math.abs(z)));
    const snow = snowMask(x, z);
    const soil = Math.max(mud, bog, snow, road * 0.12);
    return clamp(soil * (1 - yard * 0.55) * edge, 0, 1);
  }

  function buildOverlay(heightFn) {
    const geo = new THREE.PlaneGeometry(x1 - x0, z1 - z0, cols - 1, rows - 1);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    baseY = new Float32Array(pos.count);
    const colors = new Float32Array(pos.count * 3);
    const wetness = new Float32Array(pos.count);
    const cover = new Float32Array(pos.count);
    const cx = (x0 + x1) * 0.5;
    const cz = (z0 + z1) * 0.5;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) + cx;
      const z = pos.getZ(i) + cz;
      const lump = (fbm(x * 0.21, z * 0.21, 4) - 0.5) * 0.05;
      const y = heightFn(x, z) + lump;
      baseY[i] = y;
      pos.setY(i, y + 0.028);
      const mud = mudMask(x, z);
      const snow = snowMask(x, z);
      if (snow > 0.18) {
        colors[i * 3] = 0.90;
        colors[i * 3 + 1] = 0.93;
        colors[i * 3 + 2] = 0.96;
      } else {
        colors[i * 3] = 0.78 - mud * 0.18;
        colors[i * 3 + 1] = 0.70 - mud * 0.22;
        colors[i * 3 + 2] = 0.58 - mud * 0.20;
      }
      cover[i] = coverAt(x, z);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('wetness', new THREE.BufferAttribute(wetness, 1));
    geo.setAttribute('cover', new THREE.BufferAttribute(cover, 1));
    geo.computeVertexNormals();
    mesh = new THREE.Mesh(geo, makeOverlayMaterial());
    mesh.position.set(cx, 0, cz);
    mesh.receiveShadow = false;
    mesh.castShadow = false;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    mesh.name = 'MudHeightfield';
    dirty = true;
    dirtyX0 = 0;
    dirtyZ0 = 0;
    dirtyX1 = cols - 1;
    dirtyZ1 = rows - 1;
    return mesh;
  }

  function refreshOverlay() {
    if (!mesh || !dirty) return;
    const pos = mesh.geometry.attributes.position;
    const col = mesh.geometry.attributes.color;
    const nrm = mesh.geometry.attributes.normal;
    const wetAttr = mesh.geometry.attributes.wetness;
    const cx = mesh.position.x;
    const cz = mesh.position.z;
    const ix0 = dirtyX0;
    const ix1 = dirtyX1;
    const iz0 = dirtyZ0;
    const iz1 = dirtyZ1;
    for (let iz = iz0; iz <= iz1; iz++) {
      for (let ix = ix0; ix <= ix1; ix++) {
        const i = idx(ix, iz);
        const x = pos.getX(i) + cx;
        const z = pos.getZ(i) + cz;
        const off = offset[i];
        pos.setY(i, baseY[i] + off + 0.028);
        wetAttr.setX(i, wet[i]);
        const rut = off < 0 ? Math.min(1, -off / 0.28) : 0;
        const berm = off > 0 ? Math.min(1, off / 0.10) : 0;
        const mud = mudMask(x, z);
        const snow = snowMask(x, z);
        if (snow > 0.18) {
          col.setXYZ(i, 0.92 - rut * 0.28 + berm * 0.04, 0.94 - rut * 0.22 + berm * 0.03, 0.97 - rut * 0.12);
        } else {
          col.setXYZ(
            i,
            0.78 - rut * 0.62 - mud * 0.12 + berm * 0.12,
            0.66 - rut * 0.58 - mud * 0.16 + berm * 0.07,
            0.50 - rut * 0.48 - mud * 0.14 + berm * 0.03,
          );
        }
      }
    }
    const markRange = (attr, start, count) => {
      attr.needsUpdate = true;
      if (typeof attr.clearUpdateRanges === 'function') {
        attr.clearUpdateRanges();
        attr.addUpdateRange(start, count);
      } else {
        attr.updateRange.offset = start;
        attr.updateRange.count = count;
      }
    };

    const nIx0 = Math.max(0, ix0 - 1);
    const nIx1 = Math.min(cols - 1, ix1 + 1);
    const nIz0 = Math.max(0, iz0 - 1);
    const nIz1 = Math.min(rows - 1, iz1 + 1);
    for (let iz = nIz0; iz <= nIz1; iz++) {
      for (let ix = nIx0; ix <= nIx1; ix++) {
        const i = idx(ix, iz);
        const iL = idx(Math.max(0, ix - 1), iz);
        const iR = idx(Math.min(cols - 1, ix + 1), iz);
        const iD = idx(ix, Math.max(0, iz - 1));
        const iU = idx(ix, Math.min(rows - 1, iz + 1));
        const yL = baseY[iL] + offset[iL];
        const yR = baseY[iR] + offset[iR];
        const yD = baseY[iD] + offset[iD];
        const yU = baseY[iU] + offset[iU];
        const dx = (ix === 0 || ix === cols - 1) ? cellX : cellX * 2;
        const dz = (iz === 0 || iz === rows - 1) ? cellZ : cellZ * 2;
        let nx = (yL - yR) / Math.max(1e-4, dx);
        let ny = 1;
        let nz = (yD - yU) / Math.max(1e-4, dz);
        const len = Math.hypot(nx, ny, nz) || 1;
        nrm.setXYZ(i, nx / len, ny / len, nz / len);
      }
    }

    const rangeStart = idx(nIx0, nIz0);
    const rangeCount = idx(nIx1, nIz1) - rangeStart + 1;
    markRange(pos, rangeStart * 3, rangeCount * 3);
    markRange(col, rangeStart * 3, rangeCount * 3);
    markRange(wetAttr, rangeStart, rangeCount);
    markRange(nrm, rangeStart * 3, rangeCount * 3);
    dirty = false;
    dirtyX0 = cols - 1;
    dirtyZ0 = rows - 1;
    dirtyX1 = 0;
    dirtyZ1 = 0;
  }

  function stats() {
    let min = 0;
    let max = 0;
    let carved = 0;
    for (let i = 0; i < offset.length; i++) {
      const v = offset[i];
      if (v < min) min = v;
      if (v > max) max = v;
      if (v < -0.02) carved++;
    }
    return { min, max, carved, maxSink, maxBerm, res, cellX, cellZ };
  }

  return {
    sample(x, z) {
      return sampleGrid(x, z);
    },
    stamp,
    attach(scene, heightFn) {
      scene.add(buildOverlay(heightFn));
    },
    updateMeshes() {
      refreshOverlay();
    },
    rutDepth(x, z) {
      return Math.min(0, sampleGrid(x, z));
    },
    wetness(x, z) {
      return sampleWet(x, z);
    },
    stats,
    bounds: { x0, z0, x1, z1 },
    rutDirty() {
      return rutDirty;
    },
    rutDirtyBounds() {
      return { x0: rutDirtyX0, z0: rutDirtyZ0, x1: rutDirtyX1, z1: rutDirtyZ1 };
    },
    clearRutDirty() {
      rutDirty = false;
      rutDirtyX0 = 1e9;
      rutDirtyZ0 = 1e9;
      rutDirtyX1 = -1e9;
      rutDirtyZ1 = -1e9;
    },
  };
}
