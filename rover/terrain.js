import * as THREE from 'three';
import { makeAsphaltMaps, makeGroundTextures, noise2 } from './materials.js';
import { obstacleHeight, fitObstacles, onBridge, terrainBed } from './obstacles.js';
import { carveWaterBed, waterSample } from './water.js';

export const TERRAIN_SIZE = 360;
export const TERRAIN_HALF = TERRAIN_SIZE * 0.5;

export const LANDMARKS = {
  yard: { x: 0, z: 0, r: 15.5 },
  mudStart: { x: 26, z: 11 },
  bog: { x: 58, z: 24 },
  sawmill: { x: 36, z: -24 },
  ford: { x: -8, z: -43.5 },
  bridge: { x: 16.5, z: -44.2 },
  ridge: { x: -40, z: 6 },
  clearing: { x: 8, z: 18 },
  meadow: { x: -18, z: 42 },
};

export const ASPHALT_LOOP = {
  id: 'asphalt-loop',
  width: 8.6,
  closed: true,
  points: [
    [20, 5.5], [34, 11], [50, 12], [66, 6], [78, -6], [84, -20],
    [76, -32], [58, -36], [36, -33], [14, -29], [-8, -27], [-30, -23],
    [-50, -14], [-66, -2], [-76, 14], [-72, 32], [-56, 48], [-34, 60],
    [-8, 66], [16, 62], [38, 52], [54, 38], [62, 24], [50, 14], [34, 9],
  ],
};

export const ASPHALT_SPUR = {
  id: 'asphalt-spur',
  width: 7.8,
  points: [[8.2, 0.3], [13.5, 2.2], [18.5, 4.4], [22, 6.2]],
};

export const ROADS = [
  { id: 'exit', width: 6.4, surface: 'dirt', points: [[11.5, 0.2], [18, 0.8], [26, 1.6], [34, 3.4]] },
  { id: 'bog-in', width: 6.0, surface: 'mud', points: [[50, 14], [52, 18], [58, 24]] },
  { id: 'bog-south', width: 5.6, surface: 'mud', points: [[58, 24], [54, 10], [50, -2], [54, -18], [58, -36]] },
  { id: 'mill-river', width: 5.8, surface: 'dirt', points: [[36, -33], [34, -28], [36, -24], [30, -32], [22, -40], [16.5, -44.2]] },
  { id: 'bridge-ford', width: 5.6, surface: 'dirt', points: [[16.5, -36.5], [16.5, -44.2], [16.5, -52], [4, -50], [-8, -48]] },
  { id: 'ford-cross', width: 6.2, surface: 'mud', points: [[-8, -27], [-8, -34], [-8, -43.5], [-8, -52]] },
  { id: 'bridge-cross', width: 5.2, surface: 'dirt', points: [[14, -29], [16.5, -34.5], [16.5, -44.2], [16.5, -53]] },
  { id: 'ridge-climb', width: 5.4, surface: 'dirt', points: [[-30, -23], [-32, -30], [-40, -16], [-44, 2], [-42, 12], [-40, 16]] },
  { id: 'return', width: 5.4, surface: 'dirt', points: [[-40, 16], [-26, 20], [-12, 16], [0, 10], [6, 4]] },
  { id: 'shortcut', width: 4.6, surface: 'dirt', points: [[8, -10], [16, -22], [22, -34], [18, -42]] },
  { id: 'clearing', width: 5.0, surface: 'dirt', points: [[4, 8], [8, 18], [18, 22], [30, 16], [40, 12]] },
  { id: 'meadow-north', width: 5.0, surface: 'dirt', points: [[2, 12], [-4, 28], [-8, 44], [6, 58], [16, 62]] },
  { id: 'east-hill', width: 4.8, surface: 'dirt', points: [[66, 6], [76, 8], [70, 22], [62, 28]] },
  { id: 'west-loop', width: 5.0, surface: 'dirt', points: [[-10, 14], [-26, 30], [-48, 34], [-64, 18], [-66, -2]] },
  { id: 'south-meadow', width: 4.8, surface: 'dirt', points: [[6, -8], [4, -22], [-10, -28], [-8, -27]] },
  { id: 'ridge-meadow', width: 4.6, surface: 'dirt', points: [[-40, 16], [-54, 28], [-56, 48], [-42, 54], [-22, 46], [-8, 44]] },
  { id: 'bog-bypass', width: 4.8, surface: 'dirt', points: [[50, 14], [46, 22], [40, 34], [38, 52]] },
];

export const MUD_PITS = [
  { x: 26.5, z: 11.2, rx: 7.4, rz: 5.2 },
  { x: 44.0, z: -5.5, rx: 6.8, rz: 5.4 },
  { x: -18.0, z: 31.5, rx: 8.0, rz: 6.0 },
  { x: 7.5, z: -24.0, rx: 6.4, rz: 4.8 },
  { x: 68.0, z: 6.0, rx: 6.2, rz: 5.0 },
];

export const MEADOWS = [
  { x: 8, z: 20, rx: 16, rz: 13 },
  { x: -18, z: 42, rx: 18, rz: 14 },
  { x: 22, z: 52, rx: 14, rz: 11 },
  { x: -52, z: 22, rx: 15, rz: 12 },
  { x: 62, z: 4, rx: 13, rz: 11 },
  { x: -8, z: -18, rx: 14, rz: 11 },
  { x: 48, z: 40, rx: 12, rz: 10 },
];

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

function distToSegment(px, pz, ax, az, bx, bz) {
  const abx = bx - ax;
  const abz = bz - az;
  const denom = abx * abx + abz * abz || 1;
  const t = THREE.MathUtils.clamp(((px - ax) * abx + (pz - az) * abz) / denom, 0, 1);
  return Math.hypot(px - (ax + abx * t), pz - (az + abz * t));
}

function distToPolyline(x, z, road) {
  let best = 1e9;
  const pts = road.points;
  const last = road.closed ? pts.length : pts.length - 1;
  for (let i = 0; i < last; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    best = Math.min(best, distToSegment(x, z, a[0], a[1], b[0], b[1]));
  }
  return best;
}

function closestCoarseSegment(road, x, z) {
  let best = 1e9;
  let bestI = 0;
  const pts = road.points;
  const last = road.closed ? pts.length : pts.length - 1;
  for (let i = 0; i < last; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const d = distToSegment(x, z, a[0], a[1], b[0], b[1]);
    if (d < best) {
      best = d;
      bestI = i;
    }
  }
  return bestI;
}

function maskFromDist(dist, width) {
  const half = width * 0.5;
  if (dist >= half + 1.6) return 0;
  return 1 - smoothstep(half * 0.55, half + 1.4, dist);
}

const ASPHALT_SHOULDER = 2.05;
const ASPHALT_BED = 0.15;
const ASPHALT_CROWN = 0.018;

function densifyRoad(road, step = 2.4) {
  const src = road.closed ? [...road.points, road.points[0]] : road.points;
  const out = [];
  for (let i = 0; i < src.length - 1; i++) {
    const a = src[i];
    const b = src[i + 1];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const n = Math.max(1, Math.ceil(len / step));
    for (let s = 0; s < n; s++) {
      const t = s / n;
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    }
  }
  if (!road.closed) out.push(src[src.length - 1]);
  return out;
}

function densifyRoadRanges(road, step = 2.4) {
  const src = road.closed ? [...road.points, road.points[0]] : road.points;
  const starts = [];
  let count = 0;
  for (let i = 0; i < src.length - 1; i++) {
    starts.push(count);
    const a = src[i];
    const b = src[i + 1];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    count += Math.max(1, Math.ceil(len / step));
  }
  return starts;
}

function smoothSeries(values, closed, radius) {
  const n = values.length;
  const out = new Array(n);
  for (let i = 0; i < n; i++) {
    let sum = 0;
    let wsum = 0;
    for (let k = -radius; k <= radius; k++) {
      let j = i + k;
      if (closed) j = (j % n + n) % n;
      else j = Math.max(0, Math.min(n - 1, j));
      const w = 1 - Math.abs(k) / (radius + 1);
      sum += values[j] * w;
      wsum += w;
    }
    out[i] = sum / wsum;
  }
  return out;
}

let asphaltProfiles = null;

function buildAsphaltProfile(road) {
  const pts = densifyRoad(road, 0.7);
  const raw = pts.map((p) => naturalHeight(p[0], p[1]));
  const heights = smoothSeries(smoothSeries(raw, !!road.closed, 7), !!road.closed, 5);
  const n = pts.length;
  const banks = new Array(n);
  for (let i = 0; i < n; i++) {
    const prev = pts[road.closed ? (i - 4 + n) % n : Math.max(0, i - 4)];
    const next = pts[road.closed ? (i + 4) % n : Math.min(n - 1, i + 4)];
    const ax = pts[i][0] - prev[0];
    const az = pts[i][1] - prev[1];
    const bx = next[0] - pts[i][0];
    const bz = next[1] - pts[i][1];
    const cross = ax * bz - az * bx;
    const denom = (Math.hypot(ax, az) * Math.hypot(bx, bz)) || 1;
    banks[i] = THREE.MathUtils.clamp(cross / denom, -0.22, 0.22) * 0.34;
  }
  return {
    road,
    pts,
    heights,
    banks,
    closed: !!road.closed,
    width: road.width,
    step: 0.7,
    coarseStarts: densifyRoadRanges(road, 0.7),
  };
}

function limitProfileGrade(profile, maxGrade = 0.09) {
  const pts = profile.pts;
  const h = profile.heights;
  const n = h.length;
  const closed = profile.closed;
  const apply = () => {
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const j = (i + 1) % n;
      const dist = Math.hypot(pts[j][0] - pts[i][0], pts[j][1] - pts[i][1]) || 1e-3;
      const maxDh = maxGrade * dist;
      const dh = h[j] - h[i];
      if (dh > maxDh) h[j] = h[i] + maxDh;
      else if (dh < -maxDh) h[j] = h[i] - maxDh;
    }
  };
  for (let pass = 0; pass < 8; pass++) {
    apply();
    for (let i = (closed ? n : n - 1) - 1; i >= 0; i--) {
      const j = (i + 1) % n;
      if (!closed && j === 0) continue;
      const dist = Math.hypot(pts[j][0] - pts[i][0], pts[j][1] - pts[i][1]) || 1e-3;
      const maxDh = maxGrade * dist;
      const dh = h[i] - h[j];
      if (dh > maxDh) h[i] = h[j] + maxDh;
      else if (dh < -maxDh) h[i] = h[j] - maxDh;
    }
  }
}

function ensureAsphaltProfiles() {
  if (asphaltProfiles) return asphaltProfiles;
  asphaltProfiles = [buildAsphaltProfile(ASPHALT_LOOP), buildAsphaltProfile(ASPHALT_SPUR)];
  for (let p = 0; p < asphaltProfiles.length; p++) asphaltProfiles[p].index = p;
  buildAsphaltHash(asphaltProfiles);
  reconcileAsphaltProfiles(asphaltProfiles);
  for (const profile of asphaltProfiles) limitProfileGrade(profile, 0.09);
  return asphaltProfiles;
}

function reconcileAsphaltProfiles(profiles) {
  for (let pass = 0; pass < 3; pass++) {
    const next = profiles.map((profile) => profile.heights.slice());
    for (let p = 0; p < profiles.length; p++) {
      const profile = profiles[p];
      for (let i = 0; i < profile.pts.length; i++) {
        const x = profile.pts[i][0];
        const z = profile.pts[i][1];
        let wSum = 1;
        let hSum = profile.heights[i];
        for (let q = 0; q < profiles.length; q++) {
          const other = profiles[q];
          const hit = closestOnProfile(other, x, z)[0];
          if (!hit) continue;
          if (p === q) {
            // Blend a second nearby leg of the same closed loop.
            const legs = closestOnProfile(other, x, z);
            for (let k = 1; k < legs.length; k++) {
              if (legs[k].dist > profile.width * 0.85) continue;
              const w = 1 / (legs[k].dist * legs[k].dist + 0.8);
              wSum += w;
              hSum += legs[k].height * w;
            }
            continue;
          }
          if (hit.dist > Math.max(profile.width, other.width) * 0.55) continue;
          const w = 1 / (hit.dist * hit.dist + 0.8);
          wSum += w;
          hSum += hit.height * w;
        }
        next[p][i] = hSum / wSum;
      }
    }
    for (let p = 0; p < profiles.length; p++) {
      profiles[p].heights = smoothSeries(next[p], profiles[p].closed, 3);
    }
  }
}

function wrapIndex(i, n, closed) {
  if (closed) return (i % n + n) % n;
  return Math.max(0, Math.min(n - 1, i));
}

function hitFromSample(profile, x, z, sample) {
  const pts = profile.pts;
  const n = pts.length;
  const i0 = Math.floor(sample.s);
  const i1 = profile.closed ? (i0 + 1) % n : Math.min(n - 1, i0 + 1);
  const t = sample.s - i0;
  const height = profile.heights[wrapIndex(i0, n, profile.closed)]
    + (profile.heights[wrapIndex(i1, n, profile.closed)] - profile.heights[wrapIndex(i0, n, profile.closed)]) * t;
  const bank = profile.banks[wrapIndex(i0, n, profile.closed)]
    + (profile.banks[wrapIndex(i1, n, profile.closed)] - profile.banks[wrapIndex(i0, n, profile.closed)]) * t;
  const prev = pts[wrapIndex(Math.round(sample.s) - 2, n, profile.closed)];
  const next = pts[wrapIndex(Math.round(sample.s) + 2, n, profile.closed)];
  let tx = next[0] - prev[0];
  let tz = next[1] - prev[1];
  const tlen = Math.hypot(tx, tz) || 1;
  tx /= tlen;
  tz /= tlen;
  const nx = -tz;
  const nz = tx;
  const lateral = (x - sample.cx) * nx + (z - sample.cz) * nz;
  return {
    dist: sample.dist,
    height,
    bank,
    lateral,
    half: profile.width * 0.5,
    width: profile.width,
    cx: sample.cx,
    cz: sample.cz,
    s: sample.s,
  };
}

function coverFromHit(hit) {
  const inner = hit.half + 0.08;
  const outer = hit.half + ASPHALT_SHOULDER;
  if (hit.dist <= inner) return 1;
  if (hit.dist < outer) return 1 - smoothstep(inner, outer, hit.dist);
  return 0;
}

function considerProfileSample(profile, sampleDist, sampleS, sampleCx, sampleCz, state) {
  const n = profile.pts.length;
  const arcGap = state.arcGap;
  const limit = state.limit;
  if (state.bestI < 0 || sampleDist < state.bestDist) {
    if (state.bestI >= 0) {
      let ds = Math.abs(state.bestS - sampleS);
      if (profile.closed) ds = Math.min(ds, n - ds);
      if (ds >= arcGap && state.bestDist <= limit && (!state.hasSecond || state.bestDist < state.secondDist)) {
        state.hasSecond = true;
        state.secondDist = state.bestDist;
        state.secondS = state.bestS;
        state.secondCx = state.bestCx;
        state.secondCz = state.bestCz;
      }
    }
    state.bestI = 1;
    state.bestDist = sampleDist;
    state.bestS = sampleS;
    state.bestCx = sampleCx;
    state.bestCz = sampleCz;
  } else if (sampleDist <= limit) {
    let ds = Math.abs(sampleDist === state.bestDist ? 0 : sampleS - state.bestS);
    if (profile.closed) ds = Math.min(ds, n - ds);
    if (ds >= arcGap && (!state.hasSecond || sampleDist < state.secondDist)) {
      state.hasSecond = true;
      state.secondDist = sampleDist;
      state.secondS = sampleS;
      state.secondCx = sampleCx;
      state.secondCz = sampleCz;
    }
  }
}

function sampleProfileSegment(profile, i, x, z) {
  const pts = profile.pts;
  const n = pts.length;
  const a = pts[i];
  const b = pts[(i + 1) % n];
  const abx = b[0] - a[0];
  const abz = b[1] - a[1];
  const denom = abx * abx + abz * abz || 1;
  const t = THREE.MathUtils.clamp(((x - a[0]) * abx + (z - a[1]) * abz) / denom, 0, 1);
  const cx = a[0] + abx * t;
  const cz = a[1] + abz * t;
  scratchSeg.dist = Math.hypot(x - cx, z - cz);
  scratchSeg.s = i + t;
  scratchSeg.cx = cx;
  scratchSeg.cz = cz;
  scratchSeg.i = i;
}

const scratchSeg = { dist: 0, s: 0, cx: 0, cz: 0, i: 0 };
const scratchState = {
  bestI: -1,
  bestDist: 0,
  bestS: 0,
  bestCx: 0,
  bestCz: 0,
  hasSecond: false,
  secondDist: 0,
  secondS: 0,
  secondCx: 0,
  secondCz: 0,
  arcGap: 0,
  limit: 0,
};
const scratchHits = [null, null];
const scratchCandidates = [];

function resetScratchState(profile) {
  scratchState.bestI = -1;
  scratchState.bestDist = 0;
  scratchState.bestS = 0;
  scratchState.bestCx = 0;
  scratchState.bestCz = 0;
  scratchState.hasSecond = false;
  scratchState.secondDist = 0;
  scratchState.secondS = 0;
  scratchState.secondCx = 0;
  scratchState.secondCz = 0;
  scratchState.arcGap = Math.max(16, profile.width * 2.4) / (profile.step || 0.7);
  scratchState.limit = profile.width * 0.5 + ASPHALT_SHOULDER;
}

function finishClosestHits(profile, x, z) {
  const bestSample = scratchSeg;
  bestSample.dist = scratchState.bestDist;
  bestSample.s = scratchState.bestS;
  bestSample.cx = scratchState.bestCx;
  bestSample.cz = scratchState.bestCz;
  scratchHits[0] = hitFromSample(profile, x, z, bestSample);
  if (scratchState.hasSecond) {
    const secondSample = {
      dist: scratchState.secondDist,
      s: scratchState.secondS,
      cx: scratchState.secondCx,
      cz: scratchState.secondCz,
    };
    scratchHits[1] = hitFromSample(profile, x, z, secondSample);
    return 2;
  }
  scratchHits[1] = null;
  return 1;
}

function closestOnProfileScan(profile, x, z) {
  const pts = profile.pts;
  const n = pts.length;
  const last = profile.closed ? n : n - 1;
  resetScratchState(profile);
  for (let i = 0; i < last; i++) {
    sampleProfileSegment(profile, i, x, z);
    considerProfileSample(profile, scratchSeg.dist, scratchSeg.s, scratchSeg.cx, scratchSeg.cz, scratchState);
  }
  const count = finishClosestHits(profile, x, z);
  const hits = [scratchHits[0]];
  if (count > 1) hits.push(scratchHits[1]);
  return hits;
}

function bumpSegStamp(profile) {
  profile.segStampGen = (profile.segStampGen + 1) >>> 0;
  if (profile.segStampGen === 0) {
    profile.segStamp.fill(0);
    profile.segStampGen = 1;
  }
  return profile.segStampGen;
}

function collectProfileSegments(profile, x, z, radius, gen, visit) {
  if (!asphaltSegHash) return;
  const minX = Math.floor((x - radius) / HASH_CELL);
  const maxX = Math.floor((x + radius) / HASH_CELL);
  const minZ = Math.floor((z - radius) / HASH_CELL);
  const maxZ = Math.floor((z + radius) / HASH_CELL);
  const p = profile.index;
  for (let ix = minX; ix <= maxX; ix++) {
    for (let iz = minZ; iz <= maxZ; iz++) {
      const bucket = asphaltSegHash.get(hashKey(ix, iz));
      if (!bucket) continue;
      for (let b = 0; b < bucket.length; b++) {
        const item = bucket[b];
        if (item.p !== p) continue;
        if (profile.segStamp[item.i] === gen) continue;
        profile.segStamp[item.i] = gen;
        visit(item.i);
      }
    }
  }
}

function closestOnProfileIndexed(profile, x, z) {
  const n = profile.pts.length;
  const last = profile.closed ? n : n - 1;
  resetScratchState(profile);
  const limit = scratchState.limit;
  const gen = bumpSegStamp(profile);
  scratchCandidates.length = 0;
  let bestI = -1;
  let bestDist = Infinity;
  const coarseDist = distToPolyline(x, z, profile.road);
  if (coarseDist > limit) {
    const closestCoarse = closestCoarseSegment(profile.road, x, z);
    const starts = profile.coarseStarts;
    const coarseCount = starts.length;
    const lastSeg = profile.closed ? n : n - 1;
    let windowBestI = -1;
    let windowBestDist = Infinity;
    for (let k = -2; k <= 2; k++) {
      let c = closestCoarse + k;
      if (profile.closed) c = (c % coarseCount + coarseCount) % coarseCount;
      else if (c < 0 || c >= coarseCount) continue;
      const i0 = starts[c];
      const i1 = c + 1 < coarseCount ? starts[c + 1] : lastSeg;
      for (let i = i0; i < i1; i++) {
        sampleProfileSegment(profile, i, x, z);
        if (scratchSeg.dist < windowBestDist || (scratchSeg.dist === windowBestDist && (windowBestI < 0 || i < windowBestI))) {
          windowBestDist = scratchSeg.dist;
          windowBestI = i;
        }
      }
    }
    if (windowBestI < 0) return closestOnProfileScan(profile, x, z);
    sampleProfileSegment(profile, windowBestI, x, z);
    considerProfileSample(profile, scratchSeg.dist, scratchSeg.s, scratchSeg.cx, scratchSeg.cz, scratchState);
    const count = finishClosestHits(profile, x, z);
    const hits = [scratchHits[0]];
    if (count > 1) hits.push(scratchHits[1]);
    return hits;
  }
  let searchR = Math.max(limit, coarseDist + 1.0);
  const maxR = 420;
  while (searchR <= maxR) {
    collectProfileSegments(profile, x, z, searchR, gen, (i) => {
      sampleProfileSegment(profile, i, x, z);
      if (scratchSeg.dist < bestDist || (scratchSeg.dist === bestDist && (bestI < 0 || i < bestI))) {
        bestDist = scratchSeg.dist;
        bestI = i;
      }
      if (scratchSeg.dist <= limit) scratchCandidates.push(i);
    });
    if (bestI >= 0 && bestDist <= searchR) break;
    searchR *= 2;
  }
  if (bestI < 0) {
    return closestOnProfileScan(profile, x, z);
  }
  if (bestDist > limit) {
    sampleProfileSegment(profile, bestI, x, z);
    considerProfileSample(profile, scratchSeg.dist, scratchSeg.s, scratchSeg.cx, scratchSeg.cz, scratchState);
    const count = finishClosestHits(profile, x, z);
    const hits = [scratchHits[0]];
    if (count > 1) hits.push(scratchHits[1]);
    return hits;
  }
  scratchCandidates.sort((a, b) => a - b);
  let prev = -1;
  for (let k = 0; k < scratchCandidates.length; k++) {
    const i = scratchCandidates[k];
    if (i === prev) continue;
    prev = i;
    sampleProfileSegment(profile, i, x, z);
    considerProfileSample(profile, scratchSeg.dist, scratchSeg.s, scratchSeg.cx, scratchSeg.cz, scratchState);
  }
  const count = finishClosestHits(profile, x, z);
  const hits = [scratchHits[0]];
  if (count > 1) hits.push(scratchHits[1]);
  return hits;
}

function closestOnProfile(profile, x, z) {
  if (!asphaltSegHash || profile.index == null || !profile.segStamp) {
    return closestOnProfileScan(profile, x, z);
  }
  return closestOnProfileIndexed(profile, x, z);
}

let asphaltHash = null;
let asphaltSegHash = null;
const HASH_CELL = 8;

function hashKey(ix, iz) {
  return ix * 73856093 ^ iz * 19349663;
}

function pushHashItem(map, ix, iz, item) {
  const key = hashKey(ix, iz);
  let bucket = map.get(key);
  if (!bucket) {
    bucket = [];
    map.set(key, bucket);
  }
  bucket.push(item);
}

function buildAsphaltHash(profiles) {
  const map = new Map();
  const segMap = new Map();
  for (let p = 0; p < profiles.length; p++) {
    const profile = profiles[p];
    profile.index = p;
    const last = profile.closed ? profile.pts.length : profile.pts.length - 1;
    profile.segStamp = new Uint32Array(Math.max(1, last));
    profile.segStampGen = 1;
    let minX = Infinity;
    let minZ = Infinity;
    let maxX = -Infinity;
    let maxZ = -Infinity;
    for (let i = 0; i < profile.pts.length; i++) {
      const px = profile.pts[i][0];
      const pz = profile.pts[i][1];
      if (px < minX) minX = px;
      if (pz < minZ) minZ = pz;
      if (px > maxX) maxX = px;
      if (pz > maxZ) maxZ = pz;
      const ix = Math.floor(px / HASH_CELL);
      const iz = Math.floor(pz / HASH_CELL);
      pushHashItem(map, ix, iz, { p, i });
    }
    profile.minX = minX;
    profile.minZ = minZ;
    profile.maxX = maxX;
    profile.maxZ = maxZ;
    profile.maxSegLen = 0;
    for (let i = 0; i < last; i++) {
      const a = profile.pts[i];
      const b = profile.pts[(i + 1) % profile.pts.length];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len > profile.maxSegLen) profile.maxSegLen = len;
    }
    for (let i = 0; i < last; i++) {
      const a = profile.pts[i];
      const b = profile.pts[(i + 1) % profile.pts.length];
      const segMinX = Math.floor(Math.min(a[0], b[0]) / HASH_CELL);
      const segMaxX = Math.floor(Math.max(a[0], b[0]) / HASH_CELL);
      const segMinZ = Math.floor(Math.min(a[1], b[1]) / HASH_CELL);
      const segMaxZ = Math.floor(Math.max(a[1], b[1]) / HASH_CELL);
      for (let ix = segMinX; ix <= segMaxX; ix++) {
        for (let iz = segMinZ; iz <= segMaxZ; iz++) {
          pushHashItem(segMap, ix, iz, { p, i });
        }
      }
    }
  }
  asphaltHash = map;
  asphaltSegHash = segMap;
}

function deckFromHit(hit) {
  const half = Math.max(0.001, hit.half);
  const latN = THREE.MathUtils.clamp(hit.dist / half, 0, 1.15);
  const crown = -ASPHALT_CROWN * latN * latN;
  return hit.height + crown;
}

function kernelDeckHeight(x, z, profiles) {
  if (!asphaltHash) buildAsphaltHash(profiles);
  let wSum = 0;
  let hSum = 0;
  const radius = 8.6 * 0.5 + ASPHALT_SHOULDER + 0.4;
  const r2 = radius * radius;
  const minX = Math.floor((x - radius) / HASH_CELL);
  const maxX = Math.floor((x + radius) / HASH_CELL);
  const minZ = Math.floor((z - radius) / HASH_CELL);
  const maxZ = Math.floor((z + radius) / HASH_CELL);
  for (let ix = minX; ix <= maxX; ix++) {
    for (let iz = minZ; iz <= maxZ; iz++) {
      const bucket = asphaltHash.get(hashKey(ix, iz));
      if (!bucket) continue;
      for (const item of bucket) {
        const profile = profiles[item.p];
        const pt = profile.pts[item.i];
        const dx = x - pt[0];
        const dz = z - pt[1];
        const d2 = dx * dx + dz * dz;
        if (d2 > r2) continue;
        const w = 1 / (d2 + 1.15);
        wSum += w;
        hSum += profile.heights[item.i] * w;
      }
    }
  }
  return wSum > 0 ? hSum / wSum : null;
}

const asphaltHitPool = [];
const asphaltQueryResult = {
  dist: 0,
  height: 0,
  bank: 0,
  lateral: 0,
  half: 0,
  width: 0,
  cx: 0,
  cz: 0,
  s: 0,
  deck: 0,
  cover: 0,
};

function copyHit(dst, src) {
  dst.dist = src.dist;
  dst.height = src.height;
  dst.bank = src.bank;
  dst.lateral = src.lateral;
  dst.half = src.half;
  dst.width = src.width;
  dst.cx = src.cx;
  dst.cz = src.cz;
  dst.s = src.s;
  dst.deck = src.deck;
  dst.cover = src.cover;
  return dst;
}

function asphaltQueryInto(x, z, closestFn, out) {
  const profiles = ensureAsphaltProfiles();
  let hitCount = 0;
  for (let p = 0; p < profiles.length; p++) {
    const profileHits = closestFn(profiles[p], x, z);
    for (let h = 0; h < profileHits.length; h++) {
      const hit = profileHits[h];
      let slot = asphaltHitPool[hitCount];
      if (!slot) {
        slot = {
          dist: 0, height: 0, bank: 0, lateral: 0, half: 0, width: 0,
          cx: 0, cz: 0, s: 0, deck: 0, cover: 0,
        };
        asphaltHitPool[hitCount] = slot;
      }
      copyHit(slot, hit);
      slot.deck = deckFromHit(hit);
      slot.cover = coverFromHit(hit);
      hitCount++;
    }
  }
  for (let i = 1; i < hitCount; i++) {
    const cur = asphaltHitPool[i];
    let j = i;
    while (j > 0) {
      const prev = asphaltHitPool[j - 1];
      const better = (cur.cover > prev.cover) || (cur.cover === prev.cover && cur.dist < prev.dist);
      if (!better) break;
      asphaltHitPool[j] = prev;
      asphaltHitPool[j - 1] = cur;
      j--;
    }
  }
  const primary = asphaltHitPool[0];
  let cover = 0;
  let dist = primary.dist;
  for (let i = 0; i < hitCount; i++) {
    const hit = asphaltHitPool[i];
    if (hit.cover > cover) cover = hit.cover;
    if (hit.dist < dist) dist = hit.dist;
  }
  const kernel = kernelDeckHeight(x, z, profiles);
  const half = Math.max(0.001, primary.half);
  const latN = THREE.MathUtils.clamp(dist / half, 0, 1.15);
  const crown = -ASPHALT_CROWN * latN * latN;
  const deck = (kernel == null ? primary.deck : kernel) + crown;
  copyHit(out, primary);
  out.deck = deck;
  out.cover = cover;
  out.dist = dist;
  return out;
}

export function asphaltQuery(x, z) {
  return asphaltQueryInto(x, z, closestOnProfile, asphaltQueryResult);
}

export function asphaltQueryScan(x, z) {
  return asphaltQueryInto(x, z, closestOnProfileScan, {
    dist: 0, height: 0, bank: 0, lateral: 0, half: 0, width: 0,
    cx: 0, cz: 0, s: 0, deck: 0, cover: 0,
  });
}

export function asphaltCoverAt(x, z) {
  return asphaltQuery(x, z).cover;
}

export function asphaltDeckAt(x, z) {
  return asphaltQuery(x, z).deck;
}

let roadCacheX = 1e9;
let roadCacheZ = 1e9;
let roadCache = null;

function roadQuery(x, z) {
  if (roadCache && Math.abs(x - roadCacheX) < 1e-4 && Math.abs(z - roadCacheZ) < 1e-4) return roadCache;
  const loop = distToPolyline(x, z, ASPHALT_LOOP);
  const spur = distToPolyline(x, z, ASPHALT_SPUR);
  const asphaltDist = Math.min(loop, spur);
  const asphaltWidth = loop <= spur ? ASPHALT_LOOP.width : ASPHALT_SPUR.width;
  let best = asphaltDist;
  let width = asphaltWidth;
  let surface = 'asphalt';
  let mudPath = 0;
  const asphaltWins = asphaltDist <= asphaltWidth * 0.5 + 0.35;
  for (const road of ROADS) {
    const d = distToPolyline(x, z, road);
    if (!asphaltWins && d < best) {
      best = d;
      width = road.width;
      surface = road.surface || 'dirt';
    }
    if (road.surface === 'mud') {
      mudPath = Math.max(mudPath, maskFromDist(d, road.width) * 0.62);
    }
  }
  roadCacheX = x;
  roadCacheZ = z;
  roadCache = {
    dist: best,
    width,
    surface,
    asphaltDist,
    asphaltWidth,
    asphalt: maskFromDist(asphaltDist, asphaltWidth),
    road: maskFromDist(best, width),
    mudPath,
  };
  return roadCache;
}

export function distToAsphalt(x, z) {
  const q = roadQuery(x, z);
  return { dist: q.asphaltDist, width: q.asphaltWidth };
}

export function asphaltMask(x, z) {
  return roadQuery(x, z).asphalt;
}

export function distToRoads(x, z) {
  const q = roadQuery(x, z);
  return { dist: q.dist, width: q.width, surface: q.surface };
}

export function travelwayClearance(x, z) {
  let best = distToPolyline(x, z, ASPHALT_LOOP) - ASPHALT_LOOP.width * 0.5 - ASPHALT_SHOULDER;
  best = Math.min(best, distToPolyline(x, z, ASPHALT_SPUR) - ASPHALT_SPUR.width * 0.5 - ASPHALT_SHOULDER);
  for (const road of ROADS) {
    best = Math.min(best, distToPolyline(x, z, road) - road.width * 0.5 - 1.8);
  }
  return best;
}

export function roadMask(x, z) {
  return roadQuery(x, z).road;
}

export function dirtPathMask(x, z) {
  let best = 0;
  for (const road of ROADS) {
    best = Math.max(best, maskFromDist(distToPolyline(x, z, road), road.width));
  }
  return best;
}

export function yardMask(x, z) {
  const dx = (x - LANDMARKS.yard.x) / 16.5;
  const dz = (z - LANDMARKS.yard.z) / 13.8;
  const d = Math.hypot(dx, dz);
  return 1 - smoothstep(0.48, 1.32, d);
}

export function bogMask(x, z) {
  const a = gauss(x, z, 58, 24, 16, 13);
  const b = gauss(x, z, 50, 16, 11, 9);
  const c = gauss(x, z, 64, 30, 10, 8);
  return THREE.MathUtils.clamp(Math.max(a, b * 0.92, c * 0.88), 0, 1);
}

export function mudPitMask(x, z) {
  let best = 0;
  for (const pit of MUD_PITS) {
    best = Math.max(best, gauss(x, z, pit.x, pit.z, pit.rx, pit.rz));
  }
  return THREE.MathUtils.clamp(best, 0, 1);
}

export function meadowMask(x, z) {
  let best = 0;
  for (const meadow of MEADOWS) {
    best = Math.max(best, gauss(x, z, meadow.x, meadow.z, meadow.rx, meadow.rz));
  }
  return THREE.MathUtils.clamp(best, 0, 1);
}

export function ridgeMask(x, z) {
  return gauss(x, z, -42, 4, 22, 28);
}

export function fordMask(x, z) {
  return gauss(x, z, -8, -43.5, 9.5, 8.0);
}

export function deepMudMask(x, z) {
  const yard = yardMask(x, z);
  if (yard > 0.55) return 0;
  if (roadQuery(x, z).asphalt > 0.28) return 0;
  const bog = bogMask(x, z);
  const pit = mudPitMask(x, z);
  const ford = fordMask(x, z);
  const deepBog = bog > 0.40 ? bog : 0;
  const deepPit = pit > 0.50 ? pit : 0;
  const deepFord = ford > 0.46 ? ford * 0.92 : 0;
  return THREE.MathUtils.clamp(Math.max(deepBog, deepPit, deepFord) * (1 - yard * 0.92), 0, 1);
}

export function lightMudMask(x, z) {
  const yard = yardMask(x, z);
  if (yard > 0.55) return 0;
  const q = roadQuery(x, z);
  if (q.asphalt > 0.22) return 0;
  if (deepMudMask(x, z) > 0.28) return 0;
  const bog = bogMask(x, z);
  const pit = mudPitMask(x, z);
  const ford = fordMask(x, z);
  const water = waterSample(x, z);
  const bank = water && water.body && water.body.id === 'river'
    ? THREE.MathUtils.clamp(water.cover * 0.42, 0, 0.48)
    : 0;
  const edge = Math.max(bog * 0.72, pit * 0.68, ford * 0.58, bank, q.mudPath);
  return THREE.MathUtils.clamp(edge * (1 - yard * 0.92), 0, 0.72);
}

export function mudMask(x, z) {
  return Math.max(deepMudMask(x, z), lightMudMask(x, z));
}

export function snowMask(x, z) {
  const ridge = ridgeMask(x, z);
  const cap = gauss(x, z, -44, 12, 16, 20);
  const north = gauss(x, z, -36, 22, 12, 10);
  return THREE.MathUtils.clamp(Math.max(cap, north * 0.9) * (0.35 + ridge * 0.75), 0, 1);
}

export function mudDepthMeters(x, z) {
  const m = mudMask(x, z);
  const bog = bogMask(x, z);
  return 0.03 + m * 0.16 + bog * 0.22;
}

const ROCKS = [];
let deformSample = () => 0;

export function setDeformSampler(fn) {
  deformSample = fn || (() => 0);
}

function naturalHeight(x, z) {
  const r = Math.hypot(x, z);
  const bowl = smoothstep(128, 176, r) * (12 + 7 * Math.sin(x * 0.028) * Math.cos(z * 0.024));
  const hills =
    1.35 * Math.sin(x * 0.016 + 0.3) * Math.cos(z * 0.014 - 0.15) +
    0.85 * Math.sin(x * 0.031 - z * 0.026 + 1.0) +
    0.55 * Math.cos(z * 0.038 + x * 0.011);
  const detail = ((fbm(x * 0.032, z * 0.032, 5) - 0.5) * 0.42 + (fbm(x * 0.10, z * 0.10, 3) - 0.5) * 0.10);

  const ridge = ridgeMask(x, z);
  const ridgeH = ridge * (7.4 + 2.2 * Math.sin(x * 0.07 + z * 0.04) + 1.4 * fbm(x * 0.05, z * 0.05, 3));
  const ridgeShoulder = gauss(x, z, -28, -18, 16, 14) * 3.2 + gauss(x, z, -34, 22, 14, 12) * 2.6;

  const yard = yardMask(x, z);
  const road = roadMask(x, z);
  const asphalt = asphaltMask(x, z);
  const bog = bogMask(x, z);
  const bogBowl = bog * bog * (-1.35 - 0.42 * fbm(x * 0.07, z * 0.07, 3));
  const bogClumps = bog * (fbm(x * 0.15, z * 0.15, 4) - 0.5) * 0.28;
  const bogBank = bog * (1 - bog) * 0.72;

  const roadCut = road * (-0.16 - 0.06 * fbm(x * 0.2, z * 0.2, 2));
  const trailRuts = road * (1 - asphalt) * 0.045 * Math.sin(x * 1.7 + z * 0.4);
  const pave = asphalt * -0.04;
  const snow = snowMask(x, z);
  const drifts =
    snow * (0.18 + 0.72 * fbm(x * 0.05, z * 0.05, 4)) +
    snow * 0.28 * Math.sin(x * 0.11 + z * 0.04) +
    snow * 0.46 * gauss(x, z, -48, 8, 7, 6) +
    snow * 0.38 * gauss(x, z, -34, 18, 6, 5);
  const packedSnow = snow * -0.16 * road;

  const roadQuiet = Math.max(road, asphalt);
  const quietDetail = detail * (1 - roadQuiet * 0.88);
  let h = hills + quietDetail + ridgeH + ridgeShoulder + bowl + bogBowl + bogClumps * (1 - roadQuiet) + bogBank + roadCut + trailRuts * 0.35 + pave + drifts * (1 - roadQuiet * 0.7) + packedSnow;
  const exitPad = gauss(x, z, 8, 0.4, 16, 7.5);
  const pad = Math.max(smoothstep(0.02, 0.92, yard), exitPad * 0.96);
  h = h * (1 - pad) + 0.03 * detail * pad;
  const roadBlend = road * (1 - pad);
  if (roadBlend > 0.05) {
    const roadBase = hills * 0.42 + ridgeH * 0.9 + ridgeShoulder * 0.7 + bowl + bogBowl * 0.85;
    h = h * (1 - roadBlend * 0.82) + roadBase * (roadBlend * 0.82);
  }
  h -= roadBlend * 0.05;
  if (asphalt > 0.08) {
    const paveBase = hills * 0.22 + ridgeH * 0.55 + ridgeShoulder * 0.42 + bowl;
    h = h * (1 - asphalt * 0.88) + paveBase * (asphalt * 0.88);
  }
  h = carveWaterBed(x, z, h);
  h += smoothstep(150, 178, r) * 20;
  return h;
}

function rockIsSolid(rk) {
  return rk.kind !== 'scree' && rk.climb >= 0.42;
}

function rockHeight(x, z) {
  let h = 0;
  for (let i = 0; i < ROCKS.length; i++) {
    const rk = ROCKS[i];
    if (rockIsSolid(rk)) continue;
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

function farFromAsphalt(x, z) {
  const loop = distToPolyline(x, z, ASPHALT_LOOP);
  const spur = distToPolyline(x, z, ASPHALT_SPUR);
  return loop > ASPHALT_LOOP.width * 0.5 + ASPHALT_SHOULDER
    && spur > ASPHALT_SPUR.width * 0.5 + ASPHALT_SHOULDER;
}

function groundHeight(x, z) {
  const natural = naturalHeight(x, z);
  if (farFromAsphalt(x, z)) return natural;
  const hit = asphaltQuery(x, z);
  if (hit.cover <= 0) return natural;
  if (hit.cover >= 0.999) return hit.deck;
  return hit.deck * hit.cover + natural * (1 - hit.cover);
}

export function groundHeightAt(x, z) {
  return groundHeight(x, z);
}

export function groundHeightScan(x, z) {
  const natural = naturalHeight(x, z);
  const hit = asphaltQueryScan(x, z);
  if (hit.cover <= 0) return natural;
  if (hit.cover >= 0.999) return hit.deck;
  return hit.deck * hit.cover + natural * (1 - hit.cover);
}

fitObstacles(groundHeight);

export function terrainHeightAt(x,z) {
  return terrainBed(x,z,groundHeight(x,z));
}

export function supportHeightAt(x, z) {
  const ground = groundHeight(x, z) + deformSample(x, z);
  return obstacleHeight(x, z, ground);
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

let surfCacheX = 1e9;
let surfCacheZ = 1e9;
let surfCache = null;

function rememberSurface(x, z, surf) {
  surfCacheX = x;
  surfCacheZ = z;
  surfCache = surf;
  return surf;
}

const bridgeSurface = Object.freeze({
  id:'timber', mu:.95, drag:.055, sink:0, deform:false, spray:'dust',
  depth:0, wet:0, mud:0, grade:'paved',
});

export function surfaceAt(x, z) {
  if (onBridge(x,z)) return bridgeSurface;
  if (surfCache && Math.abs(x - surfCacheX) < 0.08 && Math.abs(z - surfCacheZ) < 0.08) return surfCache;
  const water = waterSample(x, z);
  const mud = mudMask(x, z);
  const deep = deepMudMask(x, z);
  const light = lightMudMask(x, z);
  const bog = bogMask(x, z);
  const yard = yardMask(x, z);
  const q = roadQuery(x, z);
  const road = q.road;
  const asphalt = q.asphalt;
  const ridge = ridgeMask(x, z);
  const snow = snowMask(x, z);

  if (asphalt > 0.34 && !(water && water.depth > 0.16)) {
    return rememberSurface(x, z, {
      id: 'asphalt',
      mu: 1.12,
      drag: 0.05,
      sink: 0.002,
      deform: false,
      spray: 'dust',
      depth: 0.01,
      wet: 0.04,
      mud: 0.0,
      grade: 'paved',
    });
  }

  if (water && water.depth > 0.07) {
    const muddy = 0.42 + bog * 0.28 + fordMask(x, z) * 0.18;
    return rememberSurface(x, z, {
      id: 'water',
      mu: 0.56,
      drag: 0.72 + water.depth * 1.15,
      sink: 0.03 + water.depth * 0.06,
      deform: water.depth < 0.42,
      spray: 'water',
      depth: water.depth,
      wet: 1,
      mud: muddy,
      grade: 'deep',
    });
  }

  if ((yard > 0.58 || Math.hypot(x, z) < 12.2) && x < 13.4) {
    return rememberSurface(x, z, {
      id: 'dirt',
      mu: 0.94,
      drag: 0.08,
      sink: 0.008,
      deform: false,
      spray: 'dust',
      depth: 0.02,
      wet: 0.06,
      mud: 0.02,
      grade: 'firm',
    });
  }

  if (deep > 0.22) {
    const amount = THREE.MathUtils.clamp(Math.max(deep, bog, mud), 0, 1);
    return rememberSurface(x, z, {
      id: 'mud',
      mu: 0.52 - amount * 0.08,
      drag: 0.50 + amount * 0.70,
      sink: 0.04 + amount * 0.10,
      deform: true,
      spray: 'mud',
      depth: amount,
      wet: 0.42 + amount * 0.5,
      mud: amount,
      grade: 'deep',
    });
  }

  if (light > 0.16) {
    const amount = THREE.MathUtils.clamp(light, 0, 1);
    return rememberSurface(x, z, {
      id: 'light-mud',
      mu: 0.74,
      drag: 0.28 + amount * 0.34,
      sink: 0.008,
      deform: false,
      spray: 'dust',
      depth: amount * 0.45,
      wet: 0.22 + amount * 0.28,
      mud: amount * 0.35,
      grade: 'light',
    });
  }

  if (snow > 0.16) {
    const powder = THREE.MathUtils.clamp(snow, 0, 1);
    return rememberSurface(x, z, {
      id: 'snow',
      mu: 0.52 - powder * 0.08,
      drag: 0.40 + powder * 0.50,
      sink: 0.04 + powder * 0.07,
      deform: true,
      spray: 'snow',
      depth: powder,
      wet: 0.2,
      mud: 0.08,
      grade: 'snow',
    });
  }

  if (ridge > 0.42 && road < 0.35) {
    return rememberSurface(x, z, {
      id: 'rock',
      mu: 0.90,
      drag: 0.16,
      sink: 0.008,
      deform: false,
      spray: 'dust',
      depth: 0,
      wet: 0.14,
      mud: 0.04,
      grade: 'firm',
    });
  }

  if (road > 0.18) {
    return rememberSurface(x, z, {
      id: 'dirt',
      mu: 0.92,
      drag: 0.10,
      sink: 0.01,
      deform: false,
      spray: 'dust',
      depth: 0.03,
      wet: 0.10,
      mud: 0.04,
      grade: 'firm',
    });
  }

  const meadow = meadowMask(x, z);
  if (meadow > 0.22) {
    return rememberSurface(x, z, {
      id: 'grass',
      mu: 0.88,
      drag: 0.14,
      sink: 0.012,
      deform: false,
      spray: 'dust',
      depth: 0.03,
      wet: 0.12,
      mud: 0.05,
      grade: 'firm',
    });
  }

  return rememberSurface(x, z, {
    id: 'dirt',
    mu: 0.86,
    drag: 0.16,
    sink: 0.014,
    deform: false,
    spray: 'dust',
    depth: 0.04,
    wet: 0.14,
    mud: 0.06,
    grade: 'firm',
  });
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

function rockBlocked(x, z, radius) {
  if (Math.hypot(x, z) < 17.5 + radius) return true;
  if (Math.hypot(x, z) > 146) return true;
  if (yardMask(x, z) > 0.12) return true;
  if (travelwayClearance(x, z) < radius + 0.85) return true;
  if (asphaltQuery(x, z).dist < (asphaltQuery(x, z).half || 4.3) + ASPHALT_SHOULDER + radius + 0.7) return true;
  if (Math.abs(x - 16.5) < 5.2 + radius && Math.abs(z + 44.2) < 11.5 + radius) return true;
  if (Math.abs(x - 36) < 5.4 + radius && Math.abs(z + 24) < 4.4 + radius) return true;
  const water = waterSample(x, z);
  if (water && water.cover > 0.10) return true;
  return false;
}

function findOffroadSeat(rng, radius, preferX, preferZ) {
  if (preferX != null && !rockBlocked(preferX, preferZ, radius)) {
    return { x: preferX, z: preferZ };
  }
  if (preferX != null) {
    for (let i = 0; i < 28; i++) {
      const ang = rng() * Math.PI * 2;
      const dist = 3.5 + rng() * 16;
      const x = preferX + Math.cos(ang) * dist;
      const z = preferZ + Math.sin(ang) * dist;
      if (!rockBlocked(x, z, radius)) return { x, z };
    }
  }
  for (let i = 0; i < 80; i++) {
    const x = (rng() - 0.5) * 270;
    const z = (rng() - 0.5) * 270;
    if (rockBlocked(x, z, radius)) continue;
    const surf = surfaceAt(x, z);
    if (surf.id === 'asphalt' || surf.id === 'water') continue;
    return { x, z };
  }
  return null;
}

function pushRock(rng, x, z, archetype, size, climbScale = 1) {
  const kind = kindOf(archetype);
  const yaw = rng() * Math.PI * 2;
  const { sx, sy, sz } = rockScale(rng, kind, size);
  const fp = footprintFor(archetype, sx, sy, sz);
  const seat = findOffroadSeat(rng, fp.r, x, z);
  if (!seat) return false;
  const climb = Math.max(
    kind === 'scree' ? 0.16 : 0.22,
    Math.min(1.85, fp.climb * climbScale),
  );
  ROCKS.push({
    x: seat.x, z: seat.z, r: fp.r, rx: fp.hx, rz: fp.hz, hx: fp.hx, hz: fp.hz,
    climb, yaw, sx, sy, sz,
    archetype, kind,
    tint: Math.floor(rng() * 32),
  });
  return true;
}

function scatterRocks() {
  ROCKS.length = 0;
  const rng = mulberry32(29);

  const roadside = [
    [17.0, 12.8, 'jagged_boulder', 1.15],
    [27.2, -5.1, 'scree_cluster', 1.35],
    [41.4, 3.1, 'fractured_block', 1.25],
    [40.3, 19.7, 'cobble_scatter', 1.40],
    [66.0, 14.9, 'outcrop_plate', 1.55],
    [41.2, -14.8, 'strata_slab', 1.20],
    [29.1, -41.4, 'jagged_boulder', 1.30],
    [-16.2, -38.6, 'cobble_scatter', 1.55],
    [-27.9, -35.2, 'ledge_shelf', 1.45],
    [-49.7, -3.9, 'bedrock_shelf', 1.70],
    [-49.3, 8.6, 'monolith_crag', 1.35],
    [-33.6, 24.4, 'cairn_stack', 1.20],
    [-8.4, 21.1, 'scree_cluster', 1.25],
    [11.3, 25.7, 'fractured_block', 1.10],
  ];
  for (const [x, z, id, size] of roadside) pushRock(rng, x, z, id, size, 0.9);

  const ridge = [
    [-36.5, -8.4, 'jagged_boulder', 1.55],
    [-41.8, -2.2, 'fractured_block', 1.45],
    [-46.4, 4.6, 'strata_slab', 1.70],
    [-39.2, 10.8, 'outcrop_plate', 1.65],
    [-50.6, -12.4, 'ledge_shelf', 1.75],
    [-33.8, 2.6, 'jagged_boulder', 1.40],
    [-44.2, 14.2, 'bedrock_shelf', 1.80],
    [-29.6, -18.8, 'monolith_crag', 1.45],
    [-52.4, 1.8, 'cairn_stack', 1.25],
    [-37.4, -22.6, 'scree_cluster', 1.60],
    [-43.8, -16.2, 'cobble_scatter', 1.70],
    [-48.2, 18.4, 'jagged_boulder', 1.35],
  ];
  for (const [x, z, id, size] of ridge) pushRock(rng, x, z, id, size, 1.12);

  const banks = [
    [-22.4, -48.2, 'cobble_scatter', 1.45],
    [-4.6, -49.4, 'scree_cluster', 1.35],
    [10.2, -49.8, 'jagged_boulder', 1.15],
    [28.8, -46.6, 'strata_slab', 1.25],
    [44.2, -44.8, 'outcrop_plate', 1.40],
    [-36.8, -46.4, 'ledge_shelf', 1.50],
    [8.4, -38.2, 'cobble_scatter', 1.20],
    [-12.6, -38.8, 'scree_cluster', 1.30],
  ];
  for (const [x, z, id, size] of banks) pushRock(rng, x, z, id, size, 0.85);

  let placed = 0;
  for (let i = 0; i < 420 && placed < 170; i++) {
    const roll = rng();
    let archetype;
    let size;
    if (roll < 0.34) {
      archetype = rng() < 0.5 ? 'scree_cluster' : 'cobble_scatter';
      size = 0.80 + rng() * 0.7;
    } else if (roll < 0.56) {
      archetype = rng() < 0.5 ? 'jagged_boulder' : 'fractured_block';
      size = 0.80 + rng() * 1.05;
    } else if (roll < 0.74) {
      archetype = rng() < 0.5 ? 'strata_slab' : 'ledge_shelf';
      size = 0.95 + rng() * 0.90;
    } else if (roll < 0.88) {
      archetype = rng() < 0.5 ? 'outcrop_plate' : 'bedrock_shelf';
      size = 1.00 + rng() * 0.90;
    } else {
      archetype = rng() < 0.55 ? 'cairn_stack' : 'monolith_crag';
      size = 0.90 + rng() * 0.70;
    }
    if (pushRock(rng, null, null, archetype, size)) placed++;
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
      if (!rockIsSolid(rk)) continue;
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

export function createTerrain(scene, options = {}) {
  scatterRocks();

  const segs = options.segments || 384;
  const texSize = options.textureSize || 2048;
  const geo = new THREE.PlaneGeometry(TERRAIN_SIZE, TERRAIN_SIZE, segs, segs);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const rockMask = new Float32Array(pos.count);
  const zoneMask = new Float32Array(pos.count * 3);
  const paveMask = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    let y = terrainHeightAt(x, z);
    const mud = mudMask(x, z);
    const yard = yardMask(x, z);
    const cover = asphaltCoverAt(x, z);
    if (mud > 0.08 && yard < 0.7 && cover < 0.2) y -= 0.05;
    if (cover > 0) y -= ASPHALT_BED * cover;
    pos.setY(i, y);
    rockMask[i] = smoothstep(0.55, 0.8, fbm(x * 0.04, z * 0.04, 3)) * 0.15;
    zoneMask[i * 3] = mud;
    zoneMask[i * 3 + 1] = snowMask(x, z);
    zoneMask[i * 3 + 2] = waterSample(x, z) ? 1 : 0;
    paveMask[i] = asphaltMask(x, z);
  }
  geo.setAttribute('rockMask', new THREE.BufferAttribute(rockMask, 1));
  geo.setAttribute('zoneMask', new THREE.BufferAttribute(zoneMask, 3));
  geo.setAttribute('paveMask', new THREE.BufferAttribute(paveMask, 1));
  buryTerrainUnderAsphalt(geo, segs);
  geo.computeVertexNormals();
  // Shade the visible slope without four extra physics queries per vertex.
  const normals = geo.attributes.normal;
  for (let i = 0; i < pos.count; i++) {
    const slope = 1 - Math.max(0, normals.getY(i));
    rockMask[i] += smoothstep(0.18, 0.48, slope) * 0.85;
  }

  const tex = makeGroundTextures(texSize);
  tex.map.repeat.set(56, 56);
  tex.normalMap.repeat.set(56, 56);
  tex.roughnessMap.repeat.set(56, 56);
  tex.rockMap.repeat.set(22, 22);
  tex.detailNormal.repeat.set(90, 90);

  const mat = new THREE.MeshStandardMaterial({
    map: tex.map,
    normalMap: tex.normalMap,
    roughnessMap: tex.roughnessMap,
    roughness: 0.94,
    metalness: 0.02,
    envMapIntensity: 0.28,
    normalScale: new THREE.Vector2(.56, .56),
  });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.rockMap = { value: tex.rockMap };
    shader.uniforms.detailNormal = { value: tex.detailNormal };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float rockMask;\nattribute vec3 zoneMask;\nattribute float paveMask;\nvarying float vRock;\nvarying vec3 vZone;\nvarying float vPave;\nvarying vec3 vWPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRock = rockMask;\nvZone = zoneMask;\nvPave = paveMask;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D rockMap;\nuniform sampler2D detailNormal;\nvarying float vRock;\nvarying vec3 vZone;\nvarying float vPave;\nvarying vec3 vWPos;')
      .replace('#include <map_fragment>', `
        #include <map_fragment>
        vec3 rockCol = texture2D(rockMap, vWPos.xz * 0.07).rgb;
        float slopeRock = smoothstep(0.16, 0.55, vRock);
        diffuseColor.rgb = mix(diffuseColor.rgb, rockCol, slopeRock);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.18, 0.11, 0.06), smoothstep(0.04, 0.42, vZone.x));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.82, 0.86, 0.90), smoothstep(0.08, 0.55, vZone.y));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.07, 0.08, 0.06), smoothstep(0.02, 0.40, vZone.z));
        float moss = smoothstep(0.42, 0.78, 0.5 + 0.26 * sin(vWPos.x * 0.53 + sin(vWPos.z * 1.3)) + 0.19 * cos(vWPos.z * 0.8));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.22, 0.12), moss * 0.22 * (1.0 - vZone.x) * (1.0 - vZone.y) * (1.0 - vPave));
        float shore = smoothstep(0.02, 0.38, vZone.z);
        diffuseColor.rgb *= 1.0 - shore * 0.30;
        float pave = smoothstep(0.18, 0.62, vPave);
        vec3 asphaltCol = vec3(0.10, 0.10, 0.11) + vec3(0.02) * fract(sin(dot(vWPos.xz, vec2(0.37, 0.21))) * 43758.5453);
        diffuseColor.rgb = mix(diffuseColor.rgb, asphaltCol, pave);
      `)
      .replace('#include <roughnessmap_fragment>', `
        #include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.38, smoothstep(0.12, 0.6, vZone.x));
        roughnessFactor = mix(roughnessFactor, 0.78, smoothstep(0.12, 0.6, vZone.y));
        roughnessFactor = mix(roughnessFactor, 0.42, smoothstep(0.12, 0.7, vZone.z));
        roughnessFactor = mix(roughnessFactor, 0.62, smoothstep(0.18, 0.62, vPave));
        roughnessFactor = mix(roughnessFactor, 0.34, smoothstep(0.04, 0.40, vZone.z));
        roughnessFactor = mix(roughnessFactor, 0.22, smoothstep(0.18, 0.70, vZone.x));
      `)
      .replace('#include <normal_fragment_maps>', `
        #include <normal_fragment_maps>
        vec3 detailN = texture2D(detailNormal, vWPos.xz * 0.55).xyz * 2.0 - 1.0;
        normal = normalize(normal + vec3(detailN.x, detailN.y, 0.0) * 0.16);
      `);
  };
  mat.customProgramCacheKey = () => 'terrain-forest-asphalt-v3';

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  mesh.matrixAutoUpdate = false;
  mesh.updateMatrix();
  mesh.name = 'Terrain';
  scene.add(mesh);
  scene.add(createAsphaltRibbon());

  return {
    mesh,
    heightAt,
    supportHeightAt,
    normalAt,
    surfaceAt,
    rocks: ROCKS,
    archetypes: ARCHETYPES,
  };
}

function buryTerrainUnderAsphalt(geo, segs) {
  const pos = geo.attributes.position;
  const stride = segs + 1;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const cover = asphaltCoverAt(x, z);
    if (cover < 0.08) continue;
    const ceiling = supportHeightAt(x, z) - ASPHALT_BED * cover;
    if (pos.getY(i) > ceiling) pos.setY(i, ceiling);
  }
  for (let iz = 0; iz < segs; iz++) {
    for (let ix = 0; ix < segs; ix++) {
      const i00 = iz * stride + ix;
      const i10 = i00 + 1;
      const i01 = i00 + stride;
      const i11 = i01 + 1;
      const samples = [
        [i00, i10, i01],
        [i10, i11, i01],
      ];
      for (const tri of samples) {
        const xs = tri.map((i) => pos.getX(i));
        const zs = tri.map((i) => pos.getZ(i));
        const cx = (xs[0] + xs[1] + xs[2]) / 3;
        const cz = (zs[0] + zs[1] + zs[2]) / 3;
        const cover = asphaltCoverAt(cx, cz);
        if (cover < 0.2) continue;
        const y = (pos.getY(tri[0]) + pos.getY(tri[1]) + pos.getY(tri[2])) / 3;
        const ceiling = supportHeightAt(cx, cz) - 0.05;
        if (y > ceiling) {
          const drop = y - ceiling;
          for (const i of tri) pos.setY(i, pos.getY(i) - drop);
        }
      }
    }
  }
}

function createAsphaltRibbon() {
  const group = new THREE.Group();
  group.name = 'AsphaltLoop';
  const maps = makeAsphaltMaps(512);
  const mat = new THREE.MeshStandardMaterial({
    map: maps.map,
    normalMap: maps.normalMap,
    roughnessMap: maps.roughnessMap,
    color: 0xd8d8d8,
    roughness: 0.78,
    metalness: 0.04,
    envMapIntensity: 0.28,
    normalScale: new THREE.Vector2(0.55, 0.55),
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const lineMat = new THREE.MeshStandardMaterial({
    color: 0xe6c57a,
    side: THREE.DoubleSide,
    roughness: .82,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  const lanes = [-1, -0.84, -0.68, -0.52, -0.36, -0.18, 0, 0.18, 0.36, 0.52, 0.68, 0.84, 1];

  function addStrip(road) {
    const pts = densifyRoad(road, 0.22);
    const half = road.width * 0.5;
    const cols = lanes.length;
    const positions = [];
    const uvs = [];
    const indices = [];
    const linePos = [];
    const lineIdx = [];
    let distAlong = 0;
    for (let i = 0; i < pts.length; i++) {
      if (i > 0) distAlong += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      const prev = road.closed ? pts[(i - 1 + pts.length) % pts.length] : pts[Math.max(0, i - 1)];
      const next = road.closed ? pts[(i + 1) % pts.length] : pts[Math.min(pts.length - 1, i + 1)];
      let t0x = pts[i][0] - prev[0];
      let t0z = pts[i][1] - prev[1];
      let t1x = next[0] - pts[i][0];
      let t1z = next[1] - pts[i][1];
      const l0 = Math.hypot(t0x, t0z) || 1;
      const l1 = Math.hypot(t1x, t1z) || 1;
      t0x /= l0; t0z /= l0; t1x /= l1; t1z /= l1;
      const n0x = -t0z, n0z = t0x;
      const n1x = -t1z, n1z = t1x;
      let nx = n0x + n1x;
      let nz = n0z + n1z;
      const nlen = Math.hypot(nx, nz) || 1;
      nx /= nlen; nz /= nlen;
      for (let c = 0; c < cols; c++) {
        const lat = lanes[c] * half;
        const x = pts[i][0] + nx * lat;
        const z = pts[i][1] + nz * lat;
        const y = supportHeightAt(x, z);
        positions.push(x, y, z);
        uvs.push((lanes[c] + 1) * 0.5, distAlong * 0.08);
      }
      const cx = pts[i][0];
      const cz = pts[i][1];
      // Narrow painted dashes conform to the asphalt instead of a one-pixel wire.
      for (const d of [-.049, .049]) {
        const x = cx + nx*d, z = cz + nz*d;
        linePos.push(x, supportHeightAt(x,z) + .008, z);
      }
      if (i < pts.length - 1 || road.closed) {
        if (!road.closed && i === pts.length - 1) continue;
        const row0 = i * cols;
        const row1 = ((i + 1) % pts.length) * cols;
        for (let c = 0; c < cols - 1; c++) {
          const a = row0 + c;
          const b = row1 + c;
          indices.push(a, b, a + 1, a + 1, b, b + 1);
        }
        // Leave the spur junction unmarked where the two routes converge.
        if (i < pts.length - 1 && distAlong % 5.8 < 3 && !(cx > 17 && cx < 36 && cz > 3 && cz < 15)) {
          const k = i*2;
          lineIdx.push(k,k+1,k+2, k+1,k+3,k+2);
        }
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    mesh.name = road.id;
    group.add(mesh);

    const lgeo = new THREE.BufferGeometry();
    lgeo.setAttribute('position', new THREE.Float32BufferAttribute(linePos, 3));
    lgeo.setIndex(lineIdx);
    lgeo.computeVertexNormals();
    const line = new THREE.Mesh(lgeo, lineMat);
    line.name = `${road.id}-center`;
    group.add(line);
  }

  addStrip(ASPHALT_LOOP);
  addStrip(ASPHALT_SPUR);
  return group;
}
