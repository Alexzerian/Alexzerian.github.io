// Verified disc layout. The streamed media keeps the original file offsets,
// without allocating a 2.9 GB image or expanding the full music library.
import {createMedia} from './media.js';
const base = new URL('../pack/', import.meta.url);
const indexHash = '043bc88e2baddf364174d3465022760e3dd1c18fbd6240c6e9844f3d39821fe9';
const loadError = 'Game data could not finish loading. Check your connection and choose Start Game to resume.';

async function digest(bytes) {
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('');
}

async function getBlock([hash, bytes, length], cache) {
  const url = new URL(hash.slice(0, 20) + '.bin', base).href;
  for (let attempt = 0; attempt < 3; attempt++) {
    let hit;
    if (!attempt && cache) {
      try { hit = await cache.match(url); } catch { /* Optional storage. */ }
    }
    try {
      const response = hit || await fetch(url, {cache: attempt ? 'reload' : 'default'});
      if (!response.ok) throw Error('Missing data');
      const packed = await response.blob();
      if (packed.size !== bytes) throw Error('Incomplete file');
      const raw = length === bytes ? await packed.arrayBuffer() :
        await new Response(packed.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
      if (raw.byteLength !== length || await digest(raw) !== hash) throw Error('Damaged file');
      if (!hit && cache) {
        try { await cache.put(url, new Response(packed)); } catch { /* Quota or private mode. */ }
      }
      return length === bytes ? packed : indexRuns(raw);
    } catch {
      if (hit) {
        try { await cache.delete(url); } catch { /* Retry directly. */ }
      }
      if (attempt < 2) await new Promise(resolve => setTimeout(resolve, 350 * (attempt + 1)));
    }
  }
  throw Error(loadError);
}

// Store each run's absolute offset within a block and its position in the
// compact buffer. A sector read only visits the intersecting nonzero runs.
function indexRuns(raw) {
  const dv = new DataView(raw), entries = [];
  for (let p = 0; p < raw.byteLength;) {
    const start = dv.getUint32(p, true), length = dv.getUint32(p + 4, true);
    if (!length || p + 8 + length > raw.byteLength) throw Error('Invalid game block');
    entries.push(start, start + length, p + 8);
    p += length + 8;
  }
  const table = Uint32Array.from(entries), bytes = new Uint8Array(raw);
  return (dst, offset) => {
    const end = offset + dst.length;
    let lo = 0, hi = table.length / 3;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (table[mid * 3 + 1] <= offset) lo = mid + 1;
      else hi = mid;
    }
    for (let i = lo * 3; i < table.length && table[i] < end; i += 3) {
      const a = Math.max(offset, table[i]), b = Math.min(end, table[i + 1]);
      const p = table[i + 2] + a - table[i];
      dst.set(bytes.subarray(p, p + b - a), a - offset);
    }
  };
}

export async function loadCourse(title) {
  await checkDecoders();
  let manifest;
  try {
    const response = await fetch(new URL('index.json', base), {cache:'no-cache'});
    const data = await response.arrayBuffer();
    if (!response.ok || await digest(data) !== indexHash) throw Error('Invalid index');
    manifest = JSON.parse(new TextDecoder().decode(data));
  } catch {
    throw Error(loadError);
  }
  const {size, parts, banks, movies, previews} = manifest;
  const queue = [...parts.map(p=>p[2]), ...banks, ...movies.map(p=>p[0]), ...previews.map(p=>p[0])];
  const total = queue.reduce((sum, item) => sum + item[1], 0);
  const blocks = new Map();
  let cache, at = 0, loaded = 0;
  try { cache = await caches.open('snowboarding-full-v2'); } catch { /* Network only. */ }
  async function loadNext() {
    while (at < queue.length) {
      const item = queue[at++];
      blocks.set(item[0], await getBlock(item, cache));
      loaded += item[1];
      postMessage({courseProgress: Math.floor(100 * loaded / total)});
    }
  }
  await Promise.all(Array.from({length: 5}, loadNext));
  // Only retire the old Garibaldi download after verifying the new package.
  // Saved settings and local disc files are independent of these asset caches.
  if (cache) {
    try { await caches.delete('snowboarding-garibaldi-v1'); } catch { /* Storage is optional. */ }
  }
  const lookup = item => blocks.get(item[0]);
  const media = createMedia(manifest, lookup, title);
  const spans = new Map(parts.map(([start, , item]) => [start, lookup(item)]));
  blocks.clear();
  const block = 16 * 1024 * 1024;
  function read(from, to) {
    const out = new Uint8Array(to - from);
    for (let start = Math.floor(from / block) * block; start < to; start += block) {
      spans.get(start)?.(out, from - start);
    }
    media.patch(out, from);
    return out;
  }
  function region(start, end) {
    return {
      size: end - start,
      read: (a, b) => read(start + a, start + b),
      slice: (a, b) => new Blob([read(start + a, start + b)])
    };
  }
  return {...region(0, size), region, media};
}

async function checkDecoders() {
  const error = 'This download needs AV1 and VP9 decoding in Chrome. You can also open a local PS2 ISO.';
  if (!self.VideoDecoder) throw Error(error);
  for (const codec of ['av01.0.05M.08', 'vp09.00.10.08']) {
    const config = await VideoDecoder.isConfigSupported({codec, hardwareAcceleration:'prefer-software'});
    if (!config.supported) throw Error(error);
  }
}
