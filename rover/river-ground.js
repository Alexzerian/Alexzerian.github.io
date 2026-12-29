import * as THREE from 'three';
import { bed, inCamp, riverSurface, routeDistance, HALF, NORTH, SPAN } from './crossing.js';

export { bed as groundHeightAt };
export const travelwayClearance = (x,z) => routeDistance(x,z) - 3;

const ROCKS = [];
let deformSample = () => 0;

export function setDeformSampler(fn) {
  deformSample = fn || (() => 0);
}

// Bake a rolling surface from the actual upper vertices of each stone.
// Short patches around rocks keep the suspension lookup local even on mobile.
const CELL = 8, GRID = Math.ceil(SPAN/CELL);
const patches = Array.from({length:GRID*GRID}, () => []);
const logs = Array.from({length:GRID*GRID}, () => []);
const bin = v => Math.max(0,Math.min(GRID-1,Math.floor(v / CELL)));
const column = x => bin(x+HALF), row = z => bin(z-NORTH);
const STEP = .20;

export function beginRockFit() {
  for (const cell of patches) cell.length = 0;
}

export function fitRockSurface(rock, vertices) {
  const extent = rock.r + 2.6, mid = Math.ceil(extent/STEP), n = mid*2+1;
  const lift = new Float32Array(n*n), stone = new Float32Array(n*n);
  // A rolling tire bridges small chips in a face. Pack a visible shoulder
  // around the lower part of the rock instead of a vertical box at its rim.
  const grade = .48;
  let peak = 0;
  for (let p=0; p<vertices.length; p+=3) {
    const x = vertices[p], z = vertices[p+2];
    const h = vertices[p+1] - bed(x,z);
    if (h <= 0) continue;
    peak = Math.max(peak,h);
    const cx = mid + (x-rock.x)/STEP, cz = mid + (z-rock.z)/STEP;
    const reach = (h/grade + .16)/STEP;
    const top = Math.max(1, Math.ceil(cz-reach)), bottom = Math.min(n-2, Math.floor(cz+reach));
    const left = Math.max(1, Math.ceil(cx-reach)), right = Math.min(n-2, Math.floor(cx+reach));
    for (let j=top; j<=bottom; j++) for (let i=left; i<=right; i++) {
      const k = j*n+i;
      const d2 = ((i-cx)**2 + (j-cz)**2)*STEP*STEP;
      const rise = h - grade*(Math.sqrt(d2+.0256)-.16);
      if (rise > lift[k]) lift[k] = rise;
      // Keep the crown visible. Outside its footprint the rendered ground
      // meets the rolling surface exactly, including the approach slopes.
      stone[k] = Math.max(stone[k], Math.min(.36, .80*h) * Math.max(0,1-d2/.26));
    }
  }
  rock.climb = peak;
  const radius = mid*STEP;
  const patch = {x:rock.x-radius, z:rock.z-radius, n, lift, stone};
  for (let iz=row(rock.z-radius); iz<=row(rock.z+radius); iz++) {
    for (let ix=column(rock.x-radius); ix<=column(rock.x+radius); ix++) {
      patches[iz*GRID+ix].push(patch);
    }
  }
}

function rockRise(x,z, exposed = false) {
  const local = patches[row(z)*GRID+column(x)];
  if (!local || !local.length) return 0;
  let high = 0;
  for (let p=0; p<local.length; p++) {
    const tile = local[p], n = tile.n;
    const u = (x-tile.x)/STEP, v = (z-tile.z)/STEP;
    if (u<0 || v<0 || u>=n-1 || v>=n-1) continue;
    const i = Math.floor(u), j = Math.floor(v), k = i+j*n;
    const f = exposed ? tile.stone : tile.lift, a=u-i, b=v-j;
    const h = (1-b)*(f[k]*(1-a)+f[k+1]*a) + b*(f[k+n]*(1-a)+f[k+n+1]*a);
    high = Math.max(high,h);
  }
  return high;
}

export function shoulderAt(x,z) {
  return Math.max(0, rockRise(x,z) - rockRise(x,z,true));
}

// A felled trunk is a low, tapered obstacle for the suspension. Only check
// logs sharing a grid cell with this tire, even after a long drive.
export function addFallenTrunk(t) {
  const {x,z,logX:dx,logZ:dz} = t;
  const log = {x,z,dx,dz,r:t.r,inv:1/(dx*dx+dz*dz)};
  const xa=column(Math.min(x,x+dx)-1), xb=column(Math.max(x,x+dx)+1);
  const za=row(Math.min(z,z+dz)-1), zb=row(Math.max(z,z+dz)+1);
  for (let j=Math.max(0,za); j<=Math.min(GRID-1,zb); j++) {
    for (let i=Math.max(0,xa); i<=Math.min(GRID-1,xb); i++) logs[j*GRID+i].push(log);
  }
}

function logRise(x,z) {
  const local = logs[row(z)*GRID+column(x)];
  if (!local || !local.length) return 0;
  let high = 0;
  for (const t of local) {
    const u=x-t.x, v=z-t.z;
    const k = Math.max(0, Math.min(1, (u*t.dx+v*t.dz)*t.inv));
    const r = t.r * (1-.88*k), width = .32+1.7*r;
    const cover = 1 - ((u-k*t.dx)**2+(v-k*t.dz)**2)/(width*width);
    if (cover > 0) high = Math.max(high, .95*r*cover*cover);
  }
  return high;
}

export function supportHeightAt(x,z) {
  return bed(x,z) + Math.max(rockRise(x,z),logRise(x,z)) + deformSample(x,z);
}

export const heightAt = supportHeightAt;

const stoneSurface = {id:'rock', mu:1.04, drag:.1, sink:0, wet:0, mud:0, depth:0,
  spray:'dust', grade:'firm', deform:false, firmBed:true};
export function surfaceAt(x,z) {
  const lift = rockRise(x,z);
  const surface = riverSurface(x,z, lift+deformSample(x,z));
  if (lift < .025) return surface;
  if (surface.id === 'water') return {...surface, firmBed:true, sink:0};
  return stoneSurface;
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

  for (const [x,z,size] of [[100,-117,1.8],[97,-109,1.36],[113,-121,1.58],[121,-116,1.49],[107,-110,.66],[89,-112,.78],[80,-108,1.25],[114,-116,.47],[104,-112,.4],[124,-104,1.45]]) {
    pushRock(rng,x,z,size<1?'cobble_scatter':'fractured_block',size);
  }
  // Glacial erratics break the surface on the shoulders of fords and
  // isolated bars. Gaps between outcrops can still be deep. Leave room
  // for a loaded tractor or tank beside each group.
  const shoals = [
    [-119,55,2.9],[-99,38,2.25],[-106,-10,2.8],[-84,-46,3.25],
    [-47,37,2.85],[-12,50,2.6],[-25,29,2.35],[-24,-32,3.1],
    [13,16,2.8],[39,-36,3.15],[57,52,2.9],[89,38,3.4],[72,-46,2.65],
    [87,-34,2.25],[-143,-44,2.75],[145,16,2.5],[-208,-10,3.4],[218,-15,2.9],
  ];
  for (const [x,z,size] of shoals) {
    const angle=rng()*Math.PI*2;
    for (let i=0; i<4; i++) {
      const a=angle+(i===2 ? Math.PI : i*.27), d=i===0 ? 0 : size*(i===3 ? 1.45 : .78);
      const u=x+Math.cos(a)*d, v=z+Math.sin(a)*d, h=bed(u,v);
      const scale=i===0 ? size : size*(.31+rng()*.38);
      if (h<-.7 || h>-.06 || routeDistance(u,v)<3.6+scale*(i>1?1.08:.74)) continue;
      const arch=i>1 ? 'strata_slab' : rng()<.5 ? 'jagged_boulder' : 'fractured_block';
      pushRock(rng,u,v,arch,scale);
    }
  }
  // Keep the portages open, including space for the full hull of a tank.
  for (let i = 0; i < 1120; i++) {
    const x = (rng()-.5)*(SPAN-24), z = NORTH+25+rng()*(SPAN-55);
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
