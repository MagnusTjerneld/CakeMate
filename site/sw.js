// Makes the game work offline. Files come from the network when it answers, so a new version shows at once;
// the saved copy steps in when it does not.
const CACHE = 'cakemate-3', PATIENCE = 4000;
const FILES = ['./', 'chess.js', 'game.js', 'models.js', 'audio.js', 'flat.js', 'pieces.webp', 'logo.webp', 'icon.png', 'icon-192.png', 'manifest.webmanifest', 'lib/figtree/figtree.woff2',
  'lib/three/three.module.min.js', 'lib/three/addons/controls/OrbitControls.js', 'lib/three/addons/utils/BufferGeometryUtils.js', 'lib/three/addons/geometries/RoundedBoxGeometry.js'];

self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(CACHE);
  await c.addAll(FILES.map(u => new Request(u, { cache: 'reload' })));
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
self.addEventListener('fetch', e => {
  const { request } = e, url = new URL(request.url); url.search = url.hash = '';
  if (request.method !== 'GET' || !url.href.startsWith(self.registration.scope)) return;
  e.respondWith(request.cache === 'reload' ? fresh(url.href, e) : own(e, url.href)); // the repair step in index.html asks for 'reload'
});
