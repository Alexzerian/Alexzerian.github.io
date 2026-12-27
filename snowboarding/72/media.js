// Runs in the emulation worker. The main page decodes Opus, while a
// separate worker handles video. The UI never waits on an Atomics call.
export function createMedia(manifest, lookup, title) {
  const {movies, previews, audio} = manifest;
  const banks = manifest.banks.map(lookup);
  const worker = new Worker(new URL('./pictures.js', import.meta.url), {type:'module'});
  const shared = new SharedArrayBuffer(4 + 512*448*4);
  const signal = new Int32Array(shared,0,1), rgba = new Uint8Array(shared,4);
  worker.postMessage({shared, movies:movies.map(([item])=>lookup(item)), previews:previews.map(([item])=>lookup(item))});
  const runs = [], cache = new Map();
  let error = false;
  for (const [id, [, h, , ranges]] of previews.entries()) {
    for (const [start, frame, n] of ranges) {
      const stride = 64*h + 56;
      runs.push({id, start, end:start + n*stride - 56, frame, stride});
    }
  }
  runs.sort((a,b)=>a.start-b.start);
  function fail(reason) {
    if (!error) postMessage({error:'Could not decode '+reason+'. Try restarting in Chrome, or open a local PS2 ISO.'});
    error = true;
    return 0;
  }
  function wait(flag) {
    if (!Atomics.load(flag,0)) Atomics.wait(flag,0,0,10000);
    return Atomics.load(flag,0) === 1;
  }
  function picture(type,id,frame) {
    if (error) return false;
    Atomics.store(signal,0,0);
    worker.postMessage({type,id,frame});
    return wait(signal) || fail(type+' '+id+' frame '+frame);
  }
  function prepare(id) {
    const old = cache.get(id);
    if (old) {cache.delete(id);cache.set(id,old);return old}
    const [bank, at, n, rate, channels, samples] = audio[id];
    const buffer = new SharedArrayBuffer(4 + channels * samples * 2);
    const item = {done:new Int32Array(buffer,0,1),pcm:new Int16Array(buffer,4),samples,channels};
    if (cache.size >= 8) cache.delete(cache.keys().next().value);
    cache.set(id,item);
    postMessage({decodeOpus:banks[bank].slice(at,at+n),buffer,rate,channels,samples,id});
    return item;
  }
  let lastPreview = -1, lastFrame = -1;
  return {
    close(){worker.terminate();cache.clear()},
    audio(heap, ptr, offset, count, dst) {
      if (error) return 0;
      const header = new DataView(heap.buffer,ptr,12);
      const id = header.getUint16(4,true), ch = header.getUint16(6,true);
      const start = header.getUint32(8,true) + offset;
      if (id >= audio.length) return fail('audio index');
      if (id===manifest.titleGroup) title.arm();
      const block = prepare(id);
      if (ch >= block.channels || start + count > block.samples || !wait(block.done)) return fail('audio '+id);
      const at = start + ch * block.samples;
      heap.set(new Uint8Array(block.pcm.buffer, 4+at*2,count*2),dst);
      return 1;
    },
    picture(heap, ptr, dst) {
      const header = new DataView(heap.buffer,ptr,8);
      const id = header.getUint32(0,true), frame = header.getUint32(4,true);
      if (!picture('movie', id, frame)) return 0;
      lastPreview = -1;
      heap.set(rgba,dst);
      return 1;
    },
    patch(out, from) {
      if (error) return;
      const to = from + out.length;
      // Start decoding the first sound on the read-ahead page before the
      // mixer asks for it. No scheduling, looping or mixing is done here.
      for (let p = out.indexOf(88); p >= 0 && p + 12 <= out.length; p = out.indexOf(88,p+1)) {
        if (out[p+1]===79 && out[p+2]===112 && out[p+3]===50) {
          const id = out[p+4] + 256*out[p+5];
          if (id < audio.length) prepare(id);
          break;
        }
      }
      for (const {id,start,end,frame,stride} of runs) {
        if (start >= to) break;
        if (end <= from) continue;
        let i = Math.max(0, Math.floor((from-start)/stride));
        for (let pos = start+i*stride;pos < Math.min(end,to);pos += stride,i++) {
          const a = Math.max(from,pos), b = Math.min(to,pos+stride-56);
          if (b<=a) continue;
          if (lastPreview!==id || lastFrame!==frame+i) {
            if (!picture('preview',id,frame+i)) return;
            lastPreview=id; lastFrame=frame+i;
          }
          out.set(rgba.subarray(a-pos,b-pos),a-from);
        }
      }
    }
  };
}
