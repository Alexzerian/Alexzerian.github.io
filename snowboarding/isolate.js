// GitHub Pages serves static files. Only this player's documents and worker
// scripts need cross-origin isolation for WebAssembly threads. No asset cache.
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || !req.url.startsWith(self.registration.scope)) return;
  if (req.mode !== 'navigate' && req.destination !== 'worker') return;
  event.respondWith(isolate(req));
});

async function isolate(req) {
  // Revalidate the small launcher on each visit. A cached PS2 document
  // can outlive its retired assets, even after a new worker takes over.
  const res = await fetch(req, req.mode === 'navigate' ? {cache: 'no-cache'} : undefined);
  if (!res.ok || res.redirected || res.type !== 'basic') return res;
  const headers = new Headers(res.headers);
  headers.set('Cross-Origin-Opener-Policy', 'same-origin');
  headers.set('Cross-Origin-Embedder-Policy', 'require-corp');
  headers.set('Cross-Origin-Resource-Policy', 'same-origin');
  headers.set('Referrer-Policy', 'no-referrer');
  headers.set('Content-Security-Policy', "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; connect-src 'self'; style-src 'self'; font-src 'self'; img-src 'self' data:; media-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
  return new Response(res.body, {status: res.status, statusText: res.statusText, headers});
}
