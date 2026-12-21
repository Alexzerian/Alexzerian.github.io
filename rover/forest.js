import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  asphaltMask, bogMask, distToRoads, meadowMask, mudPitMask, roadMask, ROADS, supportHeightAt, yardMask,
} from './terrain.js';
import { WATER_BODIES, waterSample } from './water.js';

function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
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

function makePineGeometry(variant = 0) {
  const trunkH = variant === 1 ? 5.4 : variant === 2 ? 7.2 : 6.2;
  const trunkR = variant === 2 ? 0.22 : 0.18;
  const trunk = new THREE.CylinderGeometry(trunkR * 0.72, trunkR, trunkH, 7, 1, false);
  trunk.translate(0, trunkH * 0.5, 0);
  paintGeo(trunk, 0x4a3424);

  const layers = [];
  const layerCount = variant === 1 ? 4 : 5;
  for (let i = 0; i < layerCount; i++) {
    const t = i / (layerCount - 1);
    const y = trunkH * 0.28 + t * trunkH * 0.78;
    const radius = (variant === 1 ? 1.55 : 1.85) * (1 - t * 0.62);
    const height = (variant === 2 ? 2.3 : 1.9) * (1 - t * 0.25);
    const cone = new THREE.ConeGeometry(radius, height, 8, 1, false);
    cone.translate(0, y + height * 0.28, 0);
    paintGeo(cone, variant === 1 ? 0x1d3a24 : 0x1a3320);
    layers.push(cone);
  }
  const merged = mergeGeometries([trunk, ...layers], false);
  merged.computeVertexNormals();
  return merged;
}

function makeBirchGeometry() {
  const trunkH = 6.4;
  const trunk = new THREE.CylinderGeometry(0.09, 0.13, trunkH, 7, 1, false);
  trunk.translate(0, trunkH * 0.5, 0);
  paintGeo(trunk, 0xd8d2c4);
  const canopyA = new THREE.SphereGeometry(1.55, 7, 6);
  canopyA.scale(1.05, 1.25, 0.95);
  canopyA.translate(0.1, trunkH * 0.78, 0);
  paintGeo(canopyA, 0x6a7a32);
  const canopyB = new THREE.SphereGeometry(1.15, 7, 6);
  canopyB.translate(-0.45, trunkH * 0.92, 0.2);
  paintGeo(canopyB, 0x7a6a28);
  const merged = mergeGeometries([trunk, canopyA, canopyB], false);
  merged.computeVertexNormals();
  return merged;
}

function makeStumpGeometry() {
  const geo = new THREE.CylinderGeometry(0.28, 0.34, 0.55, 8, 1, false);
  geo.translate(0, 0.26, 0);
  paintGeo(geo, 0x5a4030);
  geo.computeVertexNormals();
  return geo;
}

function makeFernTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);
  ctx.fillStyle = '#2f4a24';
  for (let i = 0; i < 9; i++) {
    const x = 18 + i * 11;
    ctx.beginPath();
    ctx.moveTo(64, 118);
    ctx.quadraticCurveTo(x, 70, 20 + i * 10, 18 + (i % 3) * 8);
    ctx.quadraticCurveTo(x + 8, 72, 64, 118);
    ctx.fill();
  }
  ctx.fillStyle = '#3d5c2c';
  ctx.fillRect(60, 70, 8, 50);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeFernGeometry() {
  const a = new THREE.PlaneGeometry(0.95, 0.7);
  a.translate(0, 0.35, 0);
  const b = a.clone();
  b.rotateY(Math.PI / 2);
  const merged = mergeGeometries([a, b], false);
  merged.computeVertexNormals();
  return merged;
}

function makeBushGeometry() {
  const geo = new THREE.IcosahedronGeometry(0.55, 0);
  geo.scale(1.15, 0.72, 1.05);
  geo.translate(0, 0.38, 0);
  paintGeo(geo, 0x2a4424);
  geo.computeVertexNormals();
  return geo;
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
      x: px, z: pz, y: supportHeightAt(px, pz),
      scale, lean: (rng() - 0.5) * 0.1, yaw: rng() * Math.PI * 2,
    };
    if (kind === 'birch') birches.push(rec);
    else if (kind === 'spruce') spruces.push(rec);
    else if (kind === 'tall') tall.push(rec);
    else pines.push(rec);
    const trunkR = (kind === 'birch' ? 0.12 : 0.20) * scale;
    if (trunkR >= 0.13) {
      trunks.push({ x: px, z: pz, r: trunkR + 0.04, h: 5.6 * scale, winch: true });
    }
  }

  const groves = [
    [-68, 46, 15, 11], [-82, -6, 13, 9], [-58, -64, 14, 10], [74, -22, 14, 10],
    [80, 50, 15, 11], [18, 70, 13, 9], [-22, 74, 14, 10], [68, -70, 14, 10],
    [-74, 16, 12, 8], [52, 72, 12, 8], [-46, -52, 13, 9], [86, 18, 12, 8],
    [-88, 38, 11, 7], [40, -72, 12, 8], [-30, -78, 13, 9], [88, -48, 11, 7],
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
      const kind = roll < 0.48 ? 'pine' : roll < 0.76 ? 'spruce' : roll < 0.90 ? 'tall' : 'birch';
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
      if (rng() < (mobile ? 0.40 : 0.24)) continue;
      const roll = rng();
      const kind = roll < 0.44 ? 'pine' : roll < 0.72 ? 'spruce' : roll < 0.86 ? 'tall' : 'birch';
      pushTree(px, pz, 0.80 + rng() * 0.52, kind);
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
    const pz = 24 + Math.sin(ang) * rad * 0.90;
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
      x: px, z: pz, y: supportHeightAt(px, pz),
      scale, lean: (rng() - 0.5) * 0.07, yaw: rng() * Math.PI * 2,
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
      [x + side, z], [x - side, z], [x, z + side], [x, z - side],
      [x + side, z + side * 0.4], [x - side, z - side * 0.4],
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
    [26.5, 11.2], [44, -5.5], [-18, 31.5], [7.5, -24], [68, 6],
    [58, 24], [52, 18], [50, 16], [64, 30],
    [16.5, -44.2], [-8, -43.5], [-8, -36], [16.5, -36],
    [-32, -28], [-42, 8], [34, 3.4], [38, -22],
  ];
  for (const [sx, sz] of hazardAnchors) ensureAnchor(sx, sz);

  for (let i = 0; i < (mobile ? 48 : 78); i++) {
    const x = (rng() - 0.5) * 240;
    const z = (rng() - 0.5) * 240;
    if (blocked(x, z, 1.1)) continue;
    if (yardMask(x, z) > 0.4) continue;
    if (roadMask(x, z) > 0.22) continue;
    stumps.push({
      x, z, y: supportHeightAt(x, z),
      scale: 0.7 + rng() * 0.7, lean: 0, yaw: rng() * Math.PI * 2,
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
      x, z, y: supportHeightAt(x, z),
      scale: 0.7 + rng() * 0.8, lean: 0, yaw: rng() * Math.PI * 2,
    });
  }

  const bushCount = mobile ? 90 : 170;
  for (let i = 0; i < bushCount; i++) {
    const x = (rng() - 0.5) * 240;
    const z = (rng() - 0.5) * 240;
    if (blocked(x, z, 1.0)) continue;
    bushes.push({
      x, z, y: supportHeightAt(x, z),
      scale: 0.75 + rng() * 0.7, lean: 0, yaw: rng() * Math.PI * 2,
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
      if (mesh.instanceColor || true) {
        color.setRGB(0.72 + (i % 7) * 0.03, 0.88 + (i % 5) * 0.02, 0.62 + (i % 3) * 0.03);
        mesh.setColorAt(i, color);
      }
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    group.add(mesh);
    return mesh;
  }

  const pineMat = makeTrunkMaterial();
  addInstances(makePineGeometry(0), pineMat, pines, 'Pines', true);
  addInstances(makePineGeometry(1), pineMat, spruces, 'Spruces', true);
  addInstances(makePineGeometry(2), pineMat, tall, 'TallPines', true);
  addInstances(makeBirchGeometry(), pineMat, birches, 'Birches', true);
  addInstances(makeStumpGeometry(), pineMat, stumps, 'Stumps', true);
  for (const stump of stumps) {
    trunks.push({
      x: stump.x,
      z: stump.z,
      r: 0.34 * stump.scale + 0.03,
      h: 0.55 * stump.scale,
      winch: false,
    });
  }
  addInstances(makeFernGeometry(), makeFoliageMaterial(0x2f4a28), ferns, 'Ferns', false);
  addInstances(makeBushGeometry(), makeTrunkMaterial(), bushes, 'Bushes', false);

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
