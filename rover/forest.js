import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  bogMask, distToRoads, roadMask, ROADS, supportHeightAt, yardMask,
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
  if (road.dist < road.width * 0.5 + Math.max(clearance, 2.6)) return true;
  if (bogMask(x, z) > 0.28) return true;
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

  const spacing = mobile ? 5.8 : 4.6;
  for (let z = -132; z <= 132; z += spacing) {
    for (let x = -132; x <= 132; x += spacing) {
      const px = x + (rng() - 0.5) * spacing * 0.85;
      const pz = z + (rng() - 0.5) * spacing * 0.85;
      if (blocked(px, pz, 1.7)) continue;
      const road = distToRoads(px, pz);
      const nearRoad = road.dist < road.width * 0.5 + 7.5;
      if (!nearRoad && rng() < 0.10) continue;
      const roll = rng();
      const scale = 0.78 + rng() * 0.55;
      const lean = (rng() - 0.5) * 0.12;
      const yaw = rng() * Math.PI * 2;
      const y = supportHeightAt(px, pz);
      const rec = { x: px, z: pz, y, scale, lean, yaw };
      if (roll < 0.46) pines.push(rec);
      else if (roll < 0.74) spruces.push(rec);
      else if (roll < 0.88) tall.push(rec);
      else birches.push(rec);

      const trunkR = (roll < 0.88 ? 0.20 : 0.12) * scale;
      if (trunkR >= 0.14) {
        trunks.push({ x: px, z: pz, r: trunkR + 0.18, h: 5.5 * scale, winch: true });
      }
    }
  }

  const wallSpacing = mobile ? 3.0 : 2.3;
  for (let z = -120; z <= 120; z += wallSpacing) {
    for (let x = -120; x <= 120; x += wallSpacing) {
      const road = distToRoads(x, z);
      const edge = road.width * 0.5 + 1.9;
      if (road.dist < edge || road.dist > edge + 2.4) continue;
      if (blocked(x, z, 1.35)) continue;
      if (rng() < 0.28) continue;
      const px = x + (rng() - 0.5) * 0.8;
      const pz = z + (rng() - 0.5) * 0.8;
      const scale = 0.9 + rng() * 0.45;
      const rec = {
        x: px, z: pz, y: supportHeightAt(px, pz),
        scale, lean: (rng() - 0.5) * 0.1, yaw: rng() * Math.PI * 2,
      };
      if (rng() < 0.7) pines.push(rec);
      else spruces.push(rec);
      trunks.push({ x: px, z: pz, r: 0.22 * scale + 0.16, h: 5.8 * scale, winch: true });
    }
  }

  const shoreTrees = [];
  const shoreCount = mobile ? 36 : 64;
  for (let i = 0; i < shoreCount; i++) {
    const ang = (i / shoreCount) * Math.PI * 2 + rng() * 0.2;
    const rad = 13.5 + rng() * 5.5;
    const px = 58 + Math.cos(ang) * rad * 1.15;
    const pz = 24 + Math.sin(ang) * rad * 0.92;
    if (yardMask(px, pz) > 0.1) continue;
    if (waterSample(px, pz) && waterSample(px, pz).cover > 0.35) continue;
    const scale = 1.05 + rng() * 0.4;
    const rec = {
      x: px, z: pz, y: supportHeightAt(px, pz),
      scale, lean: (rng() - 0.5) * 0.08, yaw: rng() * Math.PI * 2,
    };
    shoreTrees.push(rec);
    pines.push(rec);
    trunks.push({ x: px, z: pz, r: 0.24 * scale + 0.18, h: 6.1 * scale, winch: true });
  }
  const trailAnchors = [
    [22, 1.2], [34, 3.4], [46, 12], [54, 20], [50, 8], [40, -10],
    [30, -28], [16.5, -36], [-8, -36], [-8, -50], [-32, -28], [-42, 8],
    [-28, 18], [8, 16], [18, -20],
  ];
  for (const [ax, az] of trailAnchors) {
    for (const side of [-1, 1]) {
      const px = ax + side * (5.4 + rng() * 1.6);
      const pz = az + (rng() - 0.5) * 2.2;
      if (blocked(px, pz, 1.2) && bogMask(px, pz) < 0.2) continue;
      const scale = 1.0 + rng() * 0.35;
      const rec = {
        x: px, z: pz, y: supportHeightAt(px, pz),
        scale, lean: (rng() - 0.5) * 0.08, yaw: rng() * Math.PI * 2,
      };
      pines.push(rec);
      trunks.push({ x: px, z: pz, r: 0.23 * scale + 0.17, h: 5.9 * scale, winch: true });
    }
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
    trunks.push({ x: px, z: pz, r: 0.24 * scale + 0.18, h: 6.0 * scale, winch: true });
  }

  function nearestTrunkDist(x, z) {
    let best = 1e9;
    for (const t of trunks) {
      if (!t.winch) continue;
      best = Math.min(best, Math.hypot(t.x - x, t.z - z));
    }
    return best;
  }

  function ensureAnchor(x, z) {
    if (nearestTrunkDist(x, z) <= 16) return;
    const road = distToRoads(x, z);
    const side = 5.8 + rng() * 1.4;
    const candidates = [
      [x + side, z], [x - side, z], [x, z + side], [x, z - side],
      [x + side, z + side * 0.4], [x - side, z - side * 0.4],
    ];
    for (const [px, pz] of candidates) {
      if (Math.hypot(px, pz) > 146) continue;
      if (yardMask(px, pz) > 0.2) continue;
      const water = waterSample(px, pz);
      if (water && water.cover > 0.22) continue;
      if (road.dist < road.width * 0.5 + 1.6 && distToRoads(px, pz).dist < distToRoads(px, pz).width * 0.5 + 1.6) continue;
      addWinchPine(px, pz, 1.05 + rng() * 0.3);
      return;
    }
    addWinchPine(x + side, z + 0.4, 1.1);
  }

  for (const road of ROADS) {
    for (let i = 0; i < road.points.length - 1; i++) {
      const a = road.points[i];
      const b = road.points[i + 1];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const steps = Math.max(1, Math.ceil(len / 11));
      const nx = -(b[1] - a[1]) / len;
      const nz = (b[0] - a[0]) / len;
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const cx = a[0] + (b[0] - a[0]) * t;
        const cz = a[1] + (b[1] - a[1]) * t;
        const offset = road.width * 0.5 + 3.1;
        addWinchPine(cx + nx * offset, cz + nz * offset, 1.02 + rng() * 0.28);
        addWinchPine(cx - nx * offset, cz - nz * offset, 1.02 + rng() * 0.28);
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
      const steps = Math.max(1, Math.ceil(len / 10));
      const nx = -(b[1] - a[1]) / len;
      const nz = (b[0] - a[0]) / len;
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const cx = a[0] + (b[0] - a[0]) * t;
        const cz = a[1] + (b[1] - a[1]) * t;
        const offset = river.width * 0.5 + 3.4;
        addWinchPine(cx + nx * offset, cz + nz * offset, 1.08 + rng() * 0.25);
        addWinchPine(cx - nx * offset, cz - nz * offset, 1.08 + rng() * 0.25);
        ensureAnchor(cx, cz);
      }
    }
  }

  for (const body of WATER_BODIES) {
    if (body.kind !== 'pond') continue;
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2;
      addWinchPine(body.x + Math.cos(ang) * (body.rx + 3.2), body.z + Math.sin(ang) * (body.rz + 3.2), 1.1);
    }
    ensureAnchor(body.x, body.z);
  }

  const stuckSamples = [
    [22, 1.2], [34, 3.4], [46, 12], [58, 24], [52, 18], [50, 16],
    [38, -22], [16.5, -44.2], [-8, -43.5], [-8, -36], [16.5, -36],
    [-32, -28], [-42, 8], [28, 2.4],
  ];
  for (const [sx, sz] of stuckSamples) ensureAnchor(sx, sz);

  for (let i = 0; i < (mobile ? 90 : 180); i++) {
    const x = (rng() - 0.5) * 240;
    const z = (rng() - 0.5) * 240;
    if (blocked(x, z, 1.1) && rng() < 0.7) continue;
    if (yardMask(x, z) > 0.4) continue;
    stumps.push({
      x, z, y: supportHeightAt(x, z),
      scale: 0.7 + rng() * 0.7, lean: 0, yaw: rng() * Math.PI * 2,
    });
  }

  const fernCount = mobile ? 800 : 1800;
  for (let i = 0; i < fernCount; i++) {
    const x = (rng() - 0.5) * 250;
    const z = (rng() - 0.5) * 250;
    if (yardMask(x, z) > 0.35) continue;
    if (roadMask(x, z) > 0.55) continue;
    const water = waterSample(x, z);
    if (water && water.cover > 0.2) continue;
    ferns.push({
      x, z, y: supportHeightAt(x, z),
      scale: 0.7 + rng() * 0.8, lean: 0, yaw: rng() * Math.PI * 2,
    });
  }

  const bushCount = mobile ? 200 : 420;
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
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  function addInstances(geo, mat, list, name, shadows) {
    if (!list.length) return null;
    const mesh = new THREE.InstancedMesh(geo, mat, list.length);
    mesh.name = name;
    mesh.castShadow = shadows && !mobile;
    mesh.receiveShadow = true;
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
      r: 0.34 * stump.scale + 0.12,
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
    for (const t of nearby(x, z)) {
      const dx = nx - t.x;
      const dz = nz - t.z;
      const d = Math.hypot(dx, dz);
      const min = t.r + radius;
      if (d < min && d > 1e-4) {
        const push = (min - d) / d;
        nx += dx * push;
        nz += dz * push;
        hit = true;
      }
    }
    return { x: nx, z: nz, hit };
  }

  function findWinchTree(x, z, maxDist = 22) {
    let best = null;
    let bestDist = maxDist;
    for (const t of trunks) {
      if (!t.winch) continue;
      const d = Math.hypot(t.x - x, t.z - z);
      if (d < 2.6 || d > bestDist) continue;
      bestDist = d;
      best = t;
    }
    return best;
  }

  scene.add(group);
  return {
    group,
    trunks,
    collide,
    findWinchTree,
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
