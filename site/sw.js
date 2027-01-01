// Makes the game work offline. Our own files come from the network when it answers, so a new version shows at once;
// the saved copy steps in when it does not. Files with a version in their address never change, so those are kept.
const CACHE = 'cakemate-1', PATIENCE = 4000;
const OWN = ['./', 'chess.js', 'game.js', 'models.js', 'audio.js', 'logo.webp', 'icon.png', 'icon-192.png', 'manifest.webmanifest'];
const THREE = 'https://cdn.jsdelivr.net/npm/three@0.170.0/';
const LIBRARY = ['build/three.module.min.js', 'examples/jsm/controls/OrbitControls.js', 'examples/jsm/utils/BufferGeometryUtils.js', 'examples/jsm/geometries/RoundedBoxGeometry.js'].map(f => THREE + f);
const KEEP = ['https://cdn.jsdelivr.net/', 'https://fonts.googleapis.com/', 'https://fonts.gstatic.com/'];

self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(CACHE);
  await c.addAll([...OWN.map(u => new Request(u, { cache: 'no-cache' })), ...LIBRARY]);
  await self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('cakemate-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

async function fresh(url, e) {
  const r = await fetch(url, { cache: 'no-cache' });
  if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(url, copy)).catch(() => {})); } // a full disk must not stop the game
  return r;
}
let slow = 0; // once a file has kept us waiting, the next half minute goes straight to the saved copies
async function own(e, url) {
  const net = fresh(url, e), saved = await caches.match(url);
  if (!saved) return net;
  if (Date.now() < slow) { net.catch(() => {}); return saved; }
  let timer; const late = new Promise(r => { timer = setTimeout(() => { slow = Date.now() + 3e4; r(saved); }, PATIENCE); });
  return Promise.race([net.then(r => r.status >= 500 ? saved : r, () => saved), late]).finally(() => clearTimeout(timer));
}
async function kept(e) {
  const saved = await caches.match(e.request); if (saved) return saved;
  const r = await fetch(e.request);
  if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy)).catch(() => {})); }
  return r;
}
self.addEventListener('fetch', e => {
  const { request } = e, url = new URL(request.url); url.search = url.hash = '';
  if (request.method !== 'GET') return;
  if (request.url.startsWith(self.registration.scope)) e.respondWith(own(e, url.href));
  else if (KEEP.some(k => request.url.startsWith(k))) e.respondWith(kept(e));
});
