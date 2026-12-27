// Keep the installed runner's bytes unchanged. Fetch only after the disc
// index and the US executable have both been verified on this device.
export async function loadEngine() {
  const res = await fetch(new URL('./engine.bin', import.meta.url));
  if (!res.ok || !res.body) throw Error('Game engine unavailable. Check your connection and try again.');
  let loaded = 0, last = -1;
  const total = Number(res.headers.get('Content-Length'));
  const progress = new TransformStream({
    transform(chunk, controller) {
      loaded += chunk.byteLength;
      const percent = total ? Math.min(100, Math.floor(loaded * 100 / total)) : 0;
      if (percent !== last) {
        postMessage({progress: percent});
        last = percent;
      }
      controller.enqueue(chunk);
    }
  });
  const stream = res.body.pipeThrough(progress).pipeThrough(new DecompressionStream('gzip'));
  const module = await WebAssembly.compileStreaming(new Response(stream, {
    headers: {'Content-Type': 'application/wasm'}
  }));
  // Emscripten shares this compiled module with all subsequent pthread workers.
  return (imports, receive) => receive(new WebAssembly.Instance(module, imports), module);
}
