import * as THREE from 'three';
import { bed, inCamp, riverSurface, routeDistance } from './crossing.js';

export { bed as groundHeightAt };
export const TERRAIN_HALF = 180;
export const travelwayClearance = (x,z) => routeDistance(x,z) - 3;

const ROCKS = [];
let deformSample = () => 0;

export function setDeformSampler(fn) {
  deformSample = fn || (() => 0);
}

function rockIsSolid(rk) {
  return rk.kind !== 'scree' && rk.climb >= 0.42;
}

function rockHeight(x, z) {
  let h = 0;
  for (let i = 0; i < ROCKS.length; i++) {
    const rk = ROCKS[i];
    if (rockIsSolid(rk) || Math.abs(x - rk.x) > rk.r * 1.5 || Math.abs(z - rk.z) > rk.r * 1.5) continue;
    const dx = x - rk.x;
    const dz = z - rk.z;
    const c = Math.cos(-rk.yaw);
    const s = Math.sin(-rk.yaw);
    const lx = dx * c - dz * s;
    const lz = dx * s + dz * c;
    const hx = Math.max(0.16, rk.hx ?? rk.rx);
    const hz = Math.max(0.16, rk.hz ?? rk.rz);
    const nx = lx / hx;
    const nz = lz / hz;
    const d = Math.hypot(nx, nz);
    if (d < 1) {
      const t = 1 - d;
      const plateau = t * t * (3 - 2 * t);
      h = Math.max(h, rk.climb * plateau);
    }
  }
  return h;
}

export function supportHeightAt(x,z) {
  return bed(x,z) + deformSample(x,z);
}

export function surfaceAt(x,z) {
  return riverSurface(x, z, deformSample(x,z));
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

const ROCK_FOOTPRINTS = {
  jagged_boulder: { hx: 0.625, hz: 0.506, hy: 0.875, maxR: 0.666 },
  fractured_block: { hx: 0.665, hz: 0.490, hy: 0.752, maxR: 0.715 },
  strata_slab: { hx: 0.936, hz: 0.698, hy: 0.579, maxR: 0.946 },
  ledge_shelf: { hx: 0.942, hz: 0.652, hy: 0.493, maxR: 0.967 },
  outcrop_plate: { hx: 0.893, hz: 0.792, hy: 0.431, maxR: 0.899 },
  bedrock_shelf: { hx: 0.914, hz: 0.805, hy: 0.631, maxR: 0.970 },
  monolith_crag: { hx: 0.425, hz: 0.358, hy: 1.737, maxR: 0.461 },
  cairn_stack: { hx: 0.658, hz: 0.567, hy: 0.979, maxR: 0.667 },
  scree_cluster: { hx: 0.701, hz: 0.439, hy: 0.496, maxR: 0.718 },
  cobble_scatter: { hx: 0.675, hz: 0.531, hy: 0.548, maxR: 0.691 },
};

function rockScale(rng, kind, size) {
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
  return { sx, sy, sz };
}

function footprintFor(archetype, sx, sy, sz) {
  const fp = ROCK_FOOTPRINTS[archetype] || ROCK_FOOTPRINTS.jagged_boulder;
  const hx = fp.hx * sx;
  const hz = fp.hz * sz;
  return {
    hx,
    hz,
    r: Math.max(hx, hz, fp.maxR * Math.max(sx, sz)),
    climb: Math.max(0.16, fp.hy * sy * 0.92),
  };
}

function pushRock(rng, x, z, archetype, size, climbScale = 1) {
  const kind = kindOf(archetype);
  const yaw = rng() * Math.PI * 2;
  const { sx, sy, sz } = rockScale(rng, kind, size);
  const fp = footprintFor(archetype, sx, sy, sz);
  const climb = Math.max(
    kind === 'scree' ? 0.16 : 0.22,
    Math.min(1.85, fp.climb * climbScale),
  );
  ROCKS.push({
    x, z, r: fp.r, rx: fp.hx, rz: fp.hz, hx: fp.hx, hz: fp.hz,
    climb, yaw, sx, sy, sz,
    archetype, kind,
    tint: Math.floor(rng() * 32),
  });
  return true;
}

function scatterRocks() {
  ROCKS.length = 0;
  const rng = mulberry32(29);

  // Keep the portages open, including space for the full hull of a tank.
  for (let i = 0; i < 490; i++) {
    const x = rng() * 336 - 168, z = rng() * 186 - 93;
    const y = bed(x, z);
    if (y < -.33 || (y > 1.4 && rng() < .79) || inCamp(x, z, 5)) continue;
    const size = .52 + rng() ** 2 * 1.75;
    if (routeDistance(x, z) < 4.4 + size || ROCKS.some(r => Math.hypot(r.x - x, r.z - z) < r.r + size * .8)) continue;
    const type = y < .45 && size < 1 ? 'cobble_scatter' : ARCHETYPES[Math.floor(rng() * 6)];
    pushRock(rng, x, z, type, size);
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

function resolveRock(rk, x, z, radius) {
  const dx = x - rk.x;
  const dz = z - rk.z;
  const c = Math.cos(-rk.yaw);
  const s = Math.sin(-rk.yaw);
  const lx = dx * c - dz * s;
  const lz = dx * s + dz * c;
  const hx = Math.max(0.12, rk.hx ?? rk.rx) + radius;
  const hz = Math.max(0.12, rk.hz ?? rk.rz) + radius;
  if (Math.abs(lx) >= hx || Math.abs(lz) >= hz) return { x, z, hit: false, nx: 0, nz: 0 };
  const px = hx - Math.abs(lx);
  const pz = hz - Math.abs(lz);
  let plx = lx;
  let plz = lz;
  if (px < pz) plx = Math.sign(lx || 1) * hx;
  else plz = Math.sign(lz || 1) * hz;
  const wc = Math.cos(rk.yaw);
  const ws = Math.sin(rk.yaw);
  const nx = rk.x + plx * wc - plz * ws;
  const nz = rk.z + plx * ws + plz * wc;
  let nnx = nx - x;
  let nnz = nz - z;
  const nlen = Math.hypot(nnx, nnz);
  if (nlen < 2e-4) return { x, z, hit: false, nx: 0, nz: 0 };
  nnx /= nlen;
  nnz /= nlen;
  return { x: nx, z: nz, hit: true, nx: nnx, nz: nnz };
}

export function collideRocks(x, z, radius = 1.3) {
  if (!ROCKS.length) scatterRocks();
  let nx = x;
  let nz = z;
  let hit = false;
  let nnx = 0;
  let nnz = 0;
  for (let iter = 0; iter < 5; iter++) {
    let moved = false;
    for (let i = 0; i < ROCKS.length; i++) {
      const rk = ROCKS[i];
      if (!rockIsSolid(rk) || Math.abs(nx - rk.x) > 2 * (rk.r + radius) || Math.abs(nz - rk.z) > 2 * (rk.r + radius)) continue;
      const next = resolveRock(rk, nx, nz, radius);
      if (!next.hit) continue;
      nx = next.x;
      nz = next.z;
      nnx += next.nx;
      nnz += next.nz;
      hit = true;
      moved = true;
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
