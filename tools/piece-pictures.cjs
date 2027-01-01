// Draws site/pieces.webp, the pictures used on devices that cannot show the 3D view.
// Run again after changing models.js: node tools/piece-pictures.cjs (needs Playwright with Chromium)
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), site = path.join(__dirname, '../site');
(async () => {
  const srv = http.createServer((q, r) => {
    if (q.url === '/') { r.writeHead(200, { 'content-type': 'text/html' }); return r.end('<script type="importmap">{"imports":{"three":"./lib/three/three.module.min.js","three/addons/":"./lib/three/addons/"}}</script>'); }
    const p = path.join(site, q.url); if (!fs.existsSync(p)) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': 'text/javascript' }); fs.createReadStream(p).pipe(r);
  }).listen(0);
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }), pg = await b.newPage(); await pg.goto(`http://localhost:${srv.address().port}/`);
  const url = await pg.evaluate(async () => {
    const THREE = await import('three'), { makePiece } = await import('./models.js'), { CELL } = await import('./flat.js'), { w, h, unit, foot, tilt } = CELL, K = 2;
    const r = new THREE.WebGLRenderer({ antialias: true, alpha: true }); r.setSize(w * K, h * K); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    const s = new THREE.Scene(), hold = new THREE.Group(), l = new THREE.DirectionalLight('#fff6e8', 1.75); s.add(hold, l, new THREE.HemisphereLight('#fff', '#e6cdb4', .9));
    l.position.set(-5, 9, 4); l.castShadow = true; l.shadow.mapSize.set(1024, 1024); l.shadow.bias = -.0004; l.shadow.normalBias = .02; Object.assign(l.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2, near: 1, far: 22 });
    const c = new THREE.OrthographicCamera(-w / 2 / unit, w / 2 / unit, foot / unit, (foot - h) / unit, .1, 50); c.position.set(0, Math.cos(tilt) * 20, Math.sin(tilt) * 20); c.lookAt(0, 0, 0);
    const out = document.createElement('canvas'); out.width = w * 8; out.height = h * 6; const x = out.getContext('2d'); x.imageSmoothingQuality = 'high';
    for (const [row, white, pawn, two] of [[0, true, false], [1, true, true], [2, false, false], [3, false, true], [4, true, true, true], [5, false, true, true]]) for (let f = 0; f < 8; f++) { hold.clear(); hold.add(makePiece(pawn ? 'p' : 'rnbqkbnr'[f], white, f, two)); r.render(s, c); x.drawImage(r.domElement, f * w, row * h, w, h); }
    return out.toDataURL('image/webp', .9);
  });
  fs.writeFileSync(path.join(site, 'pieces.webp'), Buffer.from(url.split(',')[1], 'base64')); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
