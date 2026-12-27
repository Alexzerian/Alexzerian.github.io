// The shared disc reader expects original offsets. Keep one Blob per distinct
// game block and materialize only the small slices requested by the player.
const base = new URL('../pack/', import.meta.url);
const indexHash = '2e9a301a1a73721b8e460474c6cbd3c416f1fcb3dfc2f1aedbfc79e5a90fa2c6';
const loadError = 'Garibaldi could not finish loading. Check your connection and choose Start Game to resume.';
const outside = 'This download covers Garibaldi only. Choose Single Event → Race → Garibaldi, or open a full PS2 ISO.';

async function digest(bytes) {
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('');
}

async function getBlock([, length, hash, bytes], cache) {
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
      const stream = packed.stream().pipeThrough(new DecompressionStream('gzip'));
      const raw = await new Response(stream).arrayBuffer();
      if (raw.byteLength !== length || await digest(raw) !== hash) throw Error('Damaged file');
      // The URL identifies the uncompressed bytes. Never save a partial block
      // or any data from the local ISO picker.
      if (!hit && cache) {
        try { await cache.put(url, new Response(packed)); } catch { /* Quota or private mode. */ }
      }
      return new Blob([raw]);
    } catch {
      if (hit) {
        try { await cache.delete(url); } catch { /* Retry directly. */ }
      }
      if (attempt < 2) await new Promise(resolve => setTimeout(resolve, 350 * (attempt + 1)));
    }
  }
  throw Error(loadError);
}

export async function loadCourse() {
  let manifest;
  try {
    const response = await fetch(new URL('index.json', base), {cache:'no-cache'});
    const data = await response.arrayBuffer();
    if (!response.ok || await digest(data) !== indexHash) throw Error('Invalid index');
    manifest = JSON.parse(new TextDecoder().decode(data));
  } catch {
    throw Error(loadError);
  }
  const {size, parts} = manifest;
  const queue = Array.from(new Map(parts.map(item => [item[2], item])).values());
  const total = queue.reduce((sum, item) => sum + item[3], 0);
  const blocks = new Map();
  let cache, at = 0, loaded = 0;
  try { cache = await caches.open('snowboarding-garibaldi-v1'); } catch { /* Network only. */ }
  async function loadNext() {
    while (at < queue.length) {
      const item = queue[at++];
      blocks.set(item[2], await getBlock(item, cache));
      loaded += item[3];
      postMessage({courseProgress: Math.floor(100 * loaded / total)});
    }
  }
  await Promise.all(Array.from({length: 4}, loadNext));
  const spans = parts.map(([start, length, hash]) => ({start, end: start + length, data: blocks.get(hash)}));
  return courseDisc(size, spans);
}

function courseDisc(size, spans) {
  // Index the first intersecting span for each 64 KiB read-ahead page.
  const pages = new Int16Array(Math.ceil(size / 65536)).fill(-1);
  const padding = new Uint8Array(65536);
  for (let i = spans.length - 1; i >= 0; --i) {
    const {start, end} = spans[i];
    pages.fill(i, start >>> 16, ((end - 1) >>> 16) + 1);
  }
  function find(pos) {
    let i = pages[pos >>> 16];
    if (i < 0) return;
    while (spans[i] && spans[i].end <= pos) i++;
    if (spans[i]?.start <= pos) return spans[i];
  }
  // Check the actual request even on cache hits. Only unused read-ahead
  // bytes may be padded across a gap between two included files.
  function checkRange(pos, length) {
    const end = pos + length;
    while (pos < end) {
      const chunk = find(pos);
      if (!chunk) {
        postMessage({error: outside});
        throw Error(outside);
      }
      pos = chunk.end;
    }
  }
  function slice(from, to) {
    const pieces = [];
    while (from < to) {
      const chunk = find(from);
      if (chunk) {
        const end = Math.min(to, chunk.end);
        pieces.push(chunk.data.slice(from - chunk.start, end - chunk.start));
        from = end;
      } else {
        const next = spans.find(c => c.start > from)?.start ?? size;
        const count = Math.min(next - from, padding.length, to - from);
        if (count <= 0) throw Error('Invalid disc offset');
        pieces.push(padding.subarray(0, count));
        from += count;
      }
    }
    return pieces.length === 1 && pieces[0] instanceof Blob ? pieces[0] : new Blob(pieces);
  }
  function region(start, end) {
    return {
      size: end - start,
      slice: (a, b) => slice(start + a, start + b),
      checkRange: (pos, length) => checkRange(start + pos, length)
    };
  }
  return {size, slice, checkRange, region};
}
