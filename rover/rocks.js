import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { groundHeightAt, normalAt, beginRockFit, fitRockSurface } from './river-ground.js';

export const ROCK_ARCHETYPES = [
  { id: 'jagged_boulder', kind: 'boulder' },
  { id: 'fractured_block', kind: 'boulder' },
  { id: 'strata_slab', kind: 'slab' },
  { id: 'ledge_shelf', kind: 'slab' },
  { id: 'outcrop_plate', kind: 'outcrop' },
  { id: 'bedrock_shelf', kind: 'outcrop' },
  { id: 'monolith_crag', kind: 'monolith' },
  { id: 'cairn_stack', kind: 'monolith' },
  { id: 'scree_cluster', kind: 'scree' },
  { id: 'cobble_scatter', kind: 'scree' },
];

const PALETTE = [
  new THREE.Color(0xaba393),
  new THREE.Color(0x827e79),
  new THREE.Color(0x7e8585),
  new THREE.Color(0xa59680),
  new THREE.Color(0x8c8474),
  new THREE.Color(0x949384),
  new THREE.Color(0x686c69),
  new THREE.Color(0x878583),
];

function hash2(x, y) {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function hash3(x, y, z) {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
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
function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const w = zf * zf * (3 - 2 * zf);
  const n000 = hash3(xi, yi, zi), n100 = hash3(xi + 1, yi, zi);
  const n010 = hash3(xi, yi + 1, zi), n110 = hash3(xi + 1, yi + 1, zi);
  const n001 = hash3(xi, yi, zi + 1), n101 = hash3(xi + 1, yi, zi + 1);
  const n011 = hash3(xi, yi + 1, zi + 1), n111 = hash3(xi + 1, yi + 1, zi + 1);
  const x00 = n000 + (n100 - n000) * u;
  const x10 = n010 + (n110 - n010) * u;
  const x01 = n001 + (n101 - n001) * u;
  const x11 = n011 + (n111 - n011) * u;
  const y0 = x00 + (x10 - x00) * v;
  const y1 = x01 + (x11 - x01) * v;
  return y0 + (y1 - y0) * w;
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
function fbm3(x, y, z, oct = 5) {
  let v = 0, a = 0.5, f = 1;
  for (let i = 0; i < oct; i++) {
    v += a * noise3(x * f, y * f, z * f);
    f *= 2.07;
    a *= 0.5;
  }
  return v;
}
function ridged3(x, y, z, oct = 4) {
  let v = 0, a = 0.5, f = 1;
  for (let i = 0; i < oct; i++) {
    const n = 1 - Math.abs(noise3(x * f, y * f, z * f) * 2 - 1);
    v += n * n * a;
    f *= 2.11;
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
  const height = new Float32Array(size*size);
  const map = makeCanvas(size, (data, n) => {
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const u = x / n, v = y / n;
        const warp = fbm(u * 7, v * 8, 5);
        const a = u + .085 * warp, b = v + .047 * warp;
        const mineral = fbm(a*31,b*44,4);
        const band = v * 11 + 2.6 * warp + .26 * mineral;
        const vein = Math.pow(.5+.5*Math.cos(band * 6.283), 18);
        const fault = 1 - THREE.MathUtils.smoothstep(Math.abs(noise2(a*6.1,b*5.8)-.47),.001,.023);
        const chip = noise2(a*156,b*164), speck = hash2(x,y);
        const fleck = chip*.52 + speck*.48;
        const pale = .54 + (warp-.5)*.47 + (mineral-.5)*.32 + (fleck-.5)*.48 + .14*vein - .23*fault;
        const lichen = THREE.MathUtils.smoothstep(warp+.29*chip+.21*mineral,.89,1.03);
        const i = (y * n + x) * 4;
        height[y*n+x] = .68*mineral+.14*fleck+.04*vein-.22*fault;
        data[i] = (pale + .035*lichen) * 255;
        data[i+1] = (pale + .072*lichen) * 255;
        data[i+2] = (pale - .23*lichen) * 255;
        data[i+3] = 255;
      }
    }
  }, true);

  const normalMap = makeCanvas(size, (data, n) => {
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        const i = (y * n + x) * 4;
        const xl = height[y * n + ((x - 1 + n) % n)];
        const xr = height[y * n + ((x + 1) % n)];
        const yd = height[((y - 1 + n) % n) * n + x];
        const yu = height[((y + 1) % n) * n + x];
        let nx = (xl - xr) * 4.2;
        let ny = (yd - yu) * 4.2;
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
        const v = (0.74 + g * 0.18) * 255;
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
    roughness: 0.9,
    metalness: 0.02,
    envMapIntensity: 0.38,
    normalScale: new THREE.Vector2(.94, .94),
    flatShading: false,
    vertexColors: true,
  });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.rockScale = { value: .72 };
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
          mat3 basis = mat3(instanceMatrix);
          rockN /= vec3(dot(basis[0],basis[0]),dot(basis[1],basis[1]),dot(basis[2],basis[2]));
          rockN = basis * rockN;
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
        float wet = 1. - smoothstep(.05,.38,vRockWPos.y + sampledDiffuseColor.g*.09);
        float dust = smoothstep(0.05, 0.9, vRockWN.y);
        float layer = sin(dot(vRockWPos, vec3(2.8,18.4,-4.1)) + sampledDiffuseColor.r*1.82);
        float fracture = smoothstep(.82,.997,layer);
        diffuseColor.rgb *= (1.-.35*fracture) * (1.-wet*.43);
        diffuseColor.rgb += dust*vec3(.082,.087,.047)*smoothstep(.056,.145,sampledDiffuseColor.g-sampledDiffuseColor.b);
        diffuseColor.rgb = mix(diffuseColor.rgb * vec3(0.78, 0.74, 0.68), diffuseColor.rgb, 0.35 + dust * 0.65);
      `)
      .replace('#include <roughnessmap_fragment>', `
        float roughnessFactor = roughness;
        vec4 texelRoughness = triSample(roughnessMap, vRockWPos, triBlend(normalize(vRockWN)), rockScale);
        roughnessFactor *= texelRoughness.g * (1. - .68*wet);
      `)
      .replace('#include <normal_fragment_maps>', `
        vec3 nBlend = triBlend(normalize(vRockWN));
        vec3 p = vRockWPos * rockScale;
        vec2 a = texture2D(normalMap,p.zy).xy * 2. - 1.;
        vec2 b = texture2D(normalMap,p.xz).xy * 2. - 1.;
        vec2 c = texture2D(normalMap,p.xy).xy * 2. - 1.;
        vec3 bump = vec3(0.,a.y,a.x)*nBlend.x + vec3(b.x,0.,b.y)*nBlend.y + vec3(c,0.)*nBlend.z;
        normal = normalize(normal + mat3(viewMatrix) * bump * .56 * normalScale.x);
      `);
  };
  mat.customProgramCacheKey = () => 'sculpted-rock-triplanar-v4';
  return mat;
}

function ensureColor(geo) {
  if (geo.attributes.color) return geo;
  const count = geo.attributes.position.count;
  const colors = new Float32Array(count * 3);
  colors.fill(1);
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

function paintRock(geo, seed, strata = 0) {
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  geo.computeBoundingBox();
  const minY = geo.boundingBox.min.y;
  const maxY = geo.boundingBox.max.y;
  const span = Math.max(0.001, maxY - minY);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = (pos.getY(i) - minY) / span;
    const z = pos.getZ(i);
    // Inclined sediment, a dark wet base, and pale weathering at the crown.
    const band = .5+.5*Math.sin((y+.12*x-.07*z)*(18+strata*8)+seed);
    const seam = Math.pow(band,9)*(.09+.085*strata);
    const grit = fbm3(x * 3.4 + seed, y * 5.5, z * 3.4, 3);
    const shade = (.79+.17*grit+.21*y-seam) * (.71+.29*THREE.MathUtils.smoothstep(y,0,.29));
    colors[i * 3] = shade;
    colors[i * 3 + 1] = shade * (0.94 + band * 0.03);
    colors[i * 3 + 2] = shade * (0.84 + grit * 0.05);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

function sculpt(geo, seed, amp, ridge) {
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const warp = fbm3(v.x * 1.15 + seed, v.y * 1.15, v.z * 1.15, 4);
    const fine = fbm3(v.x * 3.8 + seed * 1.6, v.y * 3.8, v.z * 3.8, 3);
    const crest = ridged3(v.x * 2.2 + seed, v.y * 2.2, v.z * 2.2, 4);
    const lump = 1 + (warp - 0.5) * amp + (fine - 0.5) * amp * 0.28 + (crest - 0.42) * ridge;
    const bedding = v.y + .26*v.x - .1*v.z;
    const shelf = Math.tanh(4*Math.sin(12*bedding+seed));
    v.x += .048*shelf + .086*v.y;
    v.z += .026*shelf - .048*v.x;
    v.y -= .032*shelf;
    v.multiplyScalar(Math.max(.55,lump));
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  pos.needsUpdate = true;
}

function fracture(geo, planes) {
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    for (const plane of planes) {
      const dist = plane.n.dot(v) - plane.d;
      if (dist > 0) v.addScaledVector(plane.n, -dist * plane.cut * .81);
    }
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  pos.needsUpdate = true;
}

function chip(geo, seed, amount) {
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n = fbm3(v.x * 4.6 + seed, v.y * 4.6, v.z * 4.6, 3);
    const cleft = Math.abs(noise3(seed + v.x*2.3,v.y*2.1,v.z*2.3)-.54);
    const push = (n - 0.5 - .47 * Math.exp(-35 * cleft)) * amount;
    const len = v.length() || 1;
    v.multiplyScalar(1 + push / len);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  pos.needsUpdate = true;
}

function plane(nx, ny, nz, d, cut = 1) {
  return { n: new THREE.Vector3(nx, ny, nz).normalize(), d, cut };
}

function seatGeometry(geo, strata = 0, seed = 1) {
  geo.computeBoundingBox();
  const pos = geo.attributes.position;
  const minY = geo.boundingBox.min.y;
  const maxY = geo.boundingBox.max.y;
  const cut = minY + (maxY - minY) * 0.14;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    if (y < cut) {
      const t = (cut - y) / Math.max(0.001, cut - minY);
      pos.setY(i, cut - (cut - minY) * (1 - t) * 0.22);
    }
  }
  geo.computeBoundingBox();
  geo.translate(0, -geo.boundingBox.min.y, 0);
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  paintRock(geo, seed, strata);
  return ensureColor(toCreasedNormals(geo, Math.PI*.207));
}

function rockBlob(detail, seed, sx, sy, sz, amp, ridge) {
  const geo = new THREE.IcosahedronGeometry(0.62, detail);
  geo.scale(sx, sy, sz);
  sculpt(geo, seed, amp, ridge);
  return geo;
}

function makeJaggedBoulder(detail, seed) {
  const geo = rockBlob(detail, seed, 1.18, 0.96, 1.08, 0.22, 0.18);
  fracture(geo, [
    plane(0.78, 0.22, 0.48, 0.34, 1.0),
    plane(-0.62, 0.28, 0.68, 0.30, 1.0),
    plane(0.16, 0.82, -0.52, 0.28, 1.0),
    plane(-0.34, 0.18, -0.88, 0.32, 1.0),
    plane(0.55, -0.12, 0.22, 0.40, 0.92),
    plane(-0.15, 0.45, 0.72, 0.30, 0.96),
    plane(0.22, -0.55, 0.48, 0.36, 0.85),
  ]);
  chip(geo, seed + 4.2, .124);
  return seatGeometry(geo, 0, seed);
}

function makeFracturedBlock(detail, seed) {
  const geo = rockBlob(detail, seed, 1.22, 0.82, 1.04, 0.16, 0.10);
  fracture(geo, [
    plane(0.94, 0.10, 0.22, 0.40, 1.0),
    plane(-0.18, 0.16, 0.96, 0.36, 1.0),
    plane(0.28, 0.90, -0.18, 0.28, 1.0),
    plane(-0.82, 0.12, -0.52, 0.38, 1.0),
    plane(0.42, 0.20, -0.78, 0.32, 1.0),
    plane(-0.35, 0.72, 0.42, 0.30, 0.94),
  ]);
  chip(geo, seed + 2.4, .127);
  return seatGeometry(geo, 0.4, seed);
}

function makeLayer(detail, seed, sx, sy, sz, y, ox, oz) {
  const geo = rockBlob(Math.max(1, detail - 1), seed, sx, sy, sz, 0.12, 0.06);
  fracture(geo, [
    plane(0.8, 0.2, 0.4, 0.38 * sx, 1.0),
    plane(-0.5, 0.15, 0.8, 0.32 * sz, 1.0),
    plane(0.15, 0.92, -0.2, 0.16 * sy + 0.08, 0.9),
  ]);
  geo.translate(ox, y, oz);
  return ensureColor(toCreasedNormals(geo, Math.PI*.207));
}

function makeStrataSlab(detail, seed) {
  const parts = [
    makeLayer(detail, seed, 1.62, 0.22, 1.18, 0.08, 0.00, 0.00),
    makeLayer(detail, seed + 1.3, 1.46, 0.20, 1.04, 0.24, 0.08, -0.05),
    makeLayer(detail, seed + 2.1, 1.22, 0.18, 0.90, 0.38, -0.06, 0.06),
    makeLayer(detail, seed + 3.4, 0.96, 0.16, 0.74, 0.50, 0.05, -0.03),
  ];
  const merged = mergeGeometries(parts, false);
  return seatGeometry(merged || parts[0], 1.2, seed);
}

function makeLedgeShelf(detail, seed) {
  const geo = rockBlob(detail, seed, 1.72, 0.42, 1.08, 0.14, 0.08);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const lip = THREE.MathUtils.smoothstep(x, -0.15, 0.7);
    pos.setY(i, pos.getY(i) + lip * 0.16);
  }
  fracture(geo, [
    plane(0.92, 0.12, 0.28, 0.58, 1.0),
    plane(-0.7, 0.2, 0.62, 0.54, 1.0),
    plane(0.1, 0.86, -0.4, 0.20, 0.92),
  ]);
  return seatGeometry(geo, 1.0, seed);
}

function makeOutcropPlate(detail, seed) {
  const geo = rockBlob(detail, seed, 1.62, 0.34, 1.28, 0.16, 0.08);
  fracture(geo, [
    plane(0.74, 0.36, 0.48, 0.62, 1.0),
    plane(-0.8, 0.24, 0.5, 0.58, 1.0),
    plane(0.2, 0.7, -0.6, 0.16, 0.9),
  ]);
  return seatGeometry(geo, 0.6, seed);
}

function makeBedrockShelf(detail, seed) {
  const plate = makeOutcropPlate(detail, seed);
  const crown = rockBlob(Math.max(1, detail - 1), seed + 3.1, 0.72, 0.48, 0.62, 0.24, 0.12);
  crown.translate(0.18, 0.22, -0.08);
  const merged = mergeGeometries([plate, ensureColor(crown)], false);
  return seatGeometry(merged || plate, 0.5, seed);
}

function makeMonolith(detail, seed) {
  const geo = rockBlob(detail, seed, 0.78, 1.72, 0.70, 0.12, 0.08);
  fracture(geo, [
    plane(0.9, 0.08, 0.32, 0.22, 1.0),
    plane(-0.28, 0.12, 0.94, 0.20, 1.0),
    plane(0.16, 0.94, -0.26, 0.82, 1.0),
    plane(-0.76, 0.1, -0.58, 0.20, 1.0),
    plane(0.55, 0.35, -0.62, 0.28, 1.0),
    plane(-0.48, 0.22, 0.55, 0.26, 1.0),
  ]);
  chip(geo, seed + 1.7, 0.03);
  return seatGeometry(geo, 0.8, seed);
}

function makeCairn(detail, seed) {
  const parts = [];
  const heights = [0.00, 0.26, 0.50, 0.72];
  const scales = [
    [1.05, 0.42, 0.92],
    [0.86, 0.36, 0.76],
    [0.68, 0.32, 0.62],
    [0.48, 0.26, 0.44],
  ];
  for (let i = 0; i < heights.length; i++) {
    const stone = rockBlob(Math.max(1, detail - 1), seed + i * 1.7, scales[i][0], scales[i][1], scales[i][2], 0.24, 0.1);
    stone.rotateY(seed + i * 0.8);
    stone.translate((i % 2 === 0 ? 0.04 : -0.05), heights[i] + scales[i][1] * 0.45, (i % 3 - 1) * 0.04);
    parts.push(ensureColor(stone));
  }
  const merged = mergeGeometries(parts, false);
  return seatGeometry(merged || parts[0], 0, seed);
}

function makeScree(detail, seed, rounded) {
  const parts = [];
  const count = rounded ? 12 : 10;
  for (let i = 0; i < count; i++) {
    const ang = (i / count) * Math.PI * 2 + seed;
    const rad = 0.16 + (i % 4) * 0.12;
    const size = 0.11 + ((i * 17 + seed * 10) % 7) * 0.02;
    const pebble = rockBlob(
      Math.max(1, detail - 2),
      seed + i,
      1.15,
      rounded ? 0.7 : 0.52,
      0.95,
      0.28,
      rounded ? 0.06 : 0.12,
    );
    pebble.scale(size / 0.62, size / 0.62, size / 0.62);
    pebble.rotateY(ang);
    pebble.translate(Math.cos(ang) * rad, size * 0.42, Math.sin(ang) * rad * 0.86);
    parts.push(ensureColor(pebble));
  }
  const merged = mergeGeometries(parts, false);
  return seatGeometry(merged || parts[0], 0, seed);
}

function buildArchetype(id, detail) {
  switch (id) {
    case 'jagged_boulder': return makeJaggedBoulder(detail+2, 1.7);
    case 'fractured_block': return makeFracturedBlock(detail+2, 3.4);
    case 'strata_slab': return makeStrataSlab(detail, 5.1);
    case 'ledge_shelf': return makeLedgeShelf(detail, 6.8);
    case 'outcrop_plate': return makeOutcropPlate(detail, 8.2);
    case 'bedrock_shelf': return makeBedrockShelf(detail, 9.6);
    case 'monolith_crag': return makeMonolith(detail, 11.3);
    case 'cairn_stack': return makeCairn(detail, 12.7);
    case 'scree_cluster': return makeScree(detail, 14.2, false);
    case 'cobble_scatter': return makeScree(detail, 15.9, true);
    default: return makeJaggedBoulder(detail, 1.1);
  }
}

function minGroundAround(x, z, radius) {
  let minH = groundHeightAt(x, z);
  const samples = 8;
  for (let i = 0; i < samples; i++) {
    const a = (i / samples) * Math.PI * 2;
    const px = x + Math.cos(a) * radius * 0.72;
    const pz = z + Math.sin(a) * radius * 0.72;
    minH = Math.min(minH, groundHeightAt(px, pz));
  }
  return minH;
}

function seatMatrix(rk, geo, dummy, nrm, quatAlign, quatYaw, scale) {
  const box = geo.boundingBox;
  const size = new THREE.Vector3();
  box.getSize(size);
  const radius = Math.max(size.x * scale.x, size.z * scale.z) * 0.5;
  // Keep the broad silhouette, with the steepest blocks partly embedded.
  const maxRelief = .30 + Math.min(size.x * scale.x, size.z * scale.z) * .35;
  scale.y = Math.min(scale.y, maxRelief / size.y);
  rk.sy = scale.y;
  const sink = rk.kind === 'scree' ? 0.03 : rk.kind === 'outcrop' ? 0.08 : 0.06;
  const y = minGroundAround(rk.x, rk.z, Math.max(0.25, radius)) - sink * Math.max(scale.y, 0.4);

  nrm.copy(normalAt(rk.x, rk.z));
  quatAlign.setFromUnitVectors(new THREE.Vector3(0, 1, 0), nrm);
  quatYaw.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rk.yaw);
  dummy.position.set(rk.x, y - box.min.y * scale.y, rk.z);
  dummy.quaternion.copy(quatAlign).multiply(quatYaw);
  dummy.scale.copy(scale);
  dummy.updateMatrix();
  rk.seatY = dummy.position.y;
  return dummy.matrix;
}

export function fitRockColliders(placements, meshes) {
  beginRockFit();
  const byArch = new Map();
  for (const rk of placements) {
    if (!byArch.has(rk.archetype)) byArch.set(rk.archetype, []);
    byArch.get(rk.archetype).push(rk);
  }
  const v = new THREE.Vector3();
  const mat = new THREE.Matrix4();
  for (const mesh of meshes) {
    const arch = mesh.name.replace(/^Rock_/, '');
    const list = byArch.get(arch) || [];
    const pos = mesh.geometry.attributes.position;
    const vertices = new Float32Array(pos.count * 3);
    list.forEach((rk, i) => {
      mesh.getMatrixAt(i, mat);
      const c = Math.cos(-rk.yaw);
      const s = Math.sin(-rk.yaw);
      let hx = 0.12;
      let hz = 0.12;
      let maxY = -Infinity;
      let minY = Infinity;
      let maxR = 0;
      for (let p = 0; p < pos.count; p++) {
        v.fromBufferAttribute(pos, p).applyMatrix4(mat);
        v.toArray(vertices, p*3);
        const dx = v.x - rk.x;
        const dz = v.z - rk.z;
        const lx = dx * c - dz * s;
        const lz = dx * s + dz * c;
        hx = Math.max(hx, Math.abs(lx));
        hz = Math.max(hz, Math.abs(lz));
        maxR = Math.max(maxR, Math.hypot(dx, dz));
        minY = Math.min(minY, v.y);
        maxY = Math.max(maxY, v.y);
      }

      rk.hx = hx;
      rk.hz = hz;
      rk.rx = hx;
      rk.rz = hz;
      rk.r = Math.max(hx, hz, maxR);
      rk.visH = Math.max(0.08, maxY - minY);
      rk.visMinY = minY;
      rk.visMaxY = maxY;
      fitRockSurface(rk, vertices);
    });
  }
  return placements;
}

export function loadBobRocks(scene, placements, options = {}) {
  const mobile = !!options.mobile;
  const detail = mobile ? 2 : 3;
  const maps = makeRockMaps();
  const material = makeRockMaterial(maps);
  const group = new THREE.Group();
  group.name = 'BobRocks';

  const geos = {};
  for (const arch of ROCK_ARCHETYPES) {
    geos[arch.id] = buildArchetype(arch.id, detail);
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
    const small = arch.id === 'scree_cluster' || arch.id === 'cobble_scatter';
    mesh.castShadow = !small;
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    mesh.instanceMatrix.setUsage(THREE.StaticDrawUsage);
    list.forEach((rk, i) => {
      scale.set(rk.sx, rk.sy, rk.sz);
      mesh.setMatrixAt(i, seatMatrix(rk, geo, dummy, nrm, quatAlign, quatYaw, scale));
      color.copy(PALETTE[rk.tint % PALETTE.length]);
      color.offsetHSL((rk.tint * 0.017) % 0.04 - 0.02, 0.04, (rk.tint % 5) * 0.018 - 0.04);
      // The stone tint doubles as an albedo, so compensate for
      // the texture's base value before applying the per-instance variation.
      color.multiplyScalar(2.49);
      mesh.setColorAt(i, color);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    group.add(mesh);
    meshes.push(mesh);
  }

  fitRockColliders(placements, meshes);
  scene.add(group);
  return { group, meshes, archetypes: ROCK_ARCHETYPES.length, count: placements.length };
}
