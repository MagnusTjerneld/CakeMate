// Draws the game without the graphics chip, for devices whose browser cannot or will not show the 3D view.
// It stands in for THREE.WebGLRenderer: same scene, same camera, but painted on a plain canvas with pictures of the pieces.
import * as THREE from 'three';

// One picture in pieces.webp: its size, pixels per board square, how far down the piece's foot is, and the camera's angle from straight down
export const CELL = { w: 240, h: 300, unit: 200, foot: 232, tilt: .72 };
const PIECE = /^[pnbrqk][wb][0-7]$/, TAU = Math.PI * 2, v = new THREE.Vector3();
const plain = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const pen = c => c.getContext('2d', { willReadFrequently: true }); // keeps the canvas in ordinary memory, away from the graphics chip

// The outer edge of a set of points
function hull(pts) {
  pts = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]); const half = list => { const o = []; for (const p of list) { while (o.length > 1 && (o.at(-1)[0] - o.at(-2)[0]) * (p[1] - o.at(-2)[1]) <= (o.at(-1)[1] - o.at(-2)[1]) * (p[0] - o.at(-2)[0])) o.pop(); o.push(p); } o.pop(); return o; };
  return [...half(pts), ...half(pts.reverse())];
}
// Points along a square with half side h and corner radius r; wave gives the piped border its ripple
function rim(h, r, n, wave = 0) {
  const out = [], side = 2 * (h - r), arc = r * Math.PI / 2, total = 4 * (side + arc);
  for (let i = 0; i < n; i++) {
    let d = i / n * total; const k = Math.floor(d / (side + arc)), a = k * Math.PI / 2; d -= k * (side + arc);
    const t = Math.max(0, d - side) / r, w = Math.sin(i / n * TAU * 76) * wave;
    const x = (d < side ? h : h - r + r * Math.cos(t)) + Math.cos(t) * w, y = (d < side ? d - side / 2 : side / 2 + r * Math.sin(t)) + Math.sin(t) * w;
    out.push([x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]);
  }
  return out;
}

export class FlatRenderer {
  domElement = plain(1, 1); shadowMap = {}; info = { flat: true }; ratio = 1; w = 1; h = 1; table = plain(1, 1); seen = '';
  constructor(pictures) { this.pictures = pictures; this.domElement.style.display = 'block'; this.domElement.style.touchAction = 'none'; }
  getPixelRatio() { return this.ratio; }
  setPixelRatio(r) { this.ratio = r; this.setSize(this.w, this.h); }
  setSize(w, h) {
    this.w = w; this.h = h; for (const c of [this.domElement, this.table]) { c.width = Math.max(1, Math.floor(w * this.ratio)); c.height = Math.max(1, Math.floor(h * this.ratio)); }
    this.domElement.style.width = w + 'px'; this.domElement.style.height = h + 'px'; this.seen = '';
  }
  // The picture of one piece as an image address, for the trays
  shot(id) { const c = plain(112, 140); this.stamp(pen(c), id, 0, 0, 112, 140); return c.toDataURL(); }
  stamp(x, id, ...to) { const row = (id[1] === 'b' ? 2 : 0) + (id[0] === 'p' ? 1 : 0); x.drawImage(this.pictures, id[2] * CELL.w, row * CELL.h, CELL.w, CELL.h, ...to); }

  render(scene, camera) {
    scene.updateMatrixWorld(); camera.updateMatrixWorld();
    const W = this.domElement.width, H = this.domElement.height, x = pen(this.domElement);
    const at = (a, b, c) => { v.set(a, b, c).project(camera); return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H]; };
    const size = p => H / 2 * camera.projectionMatrix.elements[5] / -v.copy(p).applyMatrix4(camera.matrixWorldInverse).z; // pixels per unit there
    const path = (c, pts) => { c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(...p) : c.moveTo(...p)); c.closePath(); };
    const sun = this.sun.getWorldPosition(new THREE.Vector3()), sx = -sun.x / sun.y, sz = -sun.z / sun.y;

    const look = [W, H, this.sheet.version, ...camera.matrixWorld.elements.map(n => n.toFixed(4))].join();
    if (look !== this.seen) { this.seen = look; this.drawTable(pen(this.table), at, size, path, sx, sz); }
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, W, H); x.drawImage(this.table, 0, 0);

    const things = [], circle = (p, r, y = .004) => Array.from({ length: 20 }, (_, i) => at(p.x + Math.cos(i / 20 * TAU) * r, y, p.z + Math.sin(i / 20 * TAU) * r));
    const visit = o => {
      if (!o.visible) return;
      if (PIECE.test(o.name)) return void things.push(o);
      if (o.isMesh) {
        const p = o.getWorldPosition(new THREE.Vector3()), kind = o.geometry.type; x.fillStyle = '#' + o.material.color.getHexString(); x.globalAlpha = o.material.opacity;
        const box = h => [[-h, -h], [h, -h], [h, h], [-h, h]].map(([a, b]) => at(p.x + a, p.y, p.z + b));
        if (kind === 'PlaneGeometry') { path(x, box(.5)); x.fill(); }
        else if (kind === 'ShapeGeometry' || kind === 'TorusGeometry') { path(x, kind === 'ShapeGeometry' ? box(.46) : circle(p, .455, p.y)); x.lineWidth = .08 * size(p); x.strokeStyle = x.fillStyle; x.lineJoin = 'round'; x.stroke(); }
        else things.push(o);
        x.globalAlpha = 1;
      }
      o.children.forEach(visit);
    };
    scene.children.forEach(o => { if (!this.skip.includes(o)) visit(o); });

    // Soft shadows on the board first, then everything standing on it from the back to the front
    x.fillStyle = '#3b150b';
    for (const o of things) if (PIECE.test(o.name)) { const y = Math.max(0, o.position.y), p = { x: o.position.x + sx * (.28 + y), z: o.position.z + sz * (.28 + y) }; for (const r of [.5, .43, .36]) { x.globalAlpha = .13 / (1 + y); path(x, circle(p, r * o.scale.x)); x.fill(); } }
    x.globalAlpha = 1;
    const depth = new Map(things.map(o => [o, size(o.getWorldPosition(new THREE.Vector3()))]));
    for (const o of things.sort((a, b) => depth.get(a) - depth.get(b))) {
      const p = o.getWorldPosition(new THREE.Vector3()), u = depth.get(o), [X, Y] = at(p.x, p.y, p.z);
      if (PIECE.test(o.name)) {
        const k = u / CELL.unit; x.setTransform(k * o.scale.x, 0, 0, k * o.scale.y, X, Y); x.rotate(-o.rotation.z * Math.cos(o.rotation.y));
        this.stamp(x, o.name, -CELL.w / 2, -CELL.foot, CELL.w, CELL.h); x.setTransform(1, 0, 0, 1, 0, 0);
      } else {
        const r = (o.geometry.parameters.radius || .1) * o.scale.x * u, low = o.geometry.type === 'SphereGeometry' && r > .11 * u ? .75 : 1, c = '#' + o.material.color.getHexString();
        x.fillStyle = '#5a2418'; x.beginPath(); x.ellipse(X, Y, r * 1.12, r * 1.12 * low, 0, 0, TAU); x.fill();
        x.fillStyle = c; x.beginPath(); x.ellipse(X, Y, r, r * low, 0, 0, TAU); x.fill();
        x.fillStyle = 'rgba(255,255,255,.6)'; x.beginPath(); x.ellipse(X - r * .3, Y - r * .35 * low, r * .28, r * .18, -.5, 0, TAU); x.fill();
      }
    }
  }

  // Board, border and squares; kept until the view changes
  drawTable(x, at, size, path, sx, sz) {
    const W = this.table.width, H = this.table.height, ring = (h, r, y, n = 480) => rim(h, r, n).map(([a, b]) => at(a, y, b)), u = size(new THREE.Vector3());
    x.clearRect(0, 0, W, H); x.lineJoin = 'round';
    x.fillStyle = '#1f5a3a'; for (const g of [.12, .06, 0, -.06]) { x.globalAlpha = .075; path(x, hull(rim(4.54 + g, .36 + g, 240).flatMap(([a, b]) => [at(a, -.43, b), at(a + sx * .42, -.43, b + sz * .42)]))); x.fill(); } x.globalAlpha = 1;
    const slab = (h, r, y0, y1, side, top) => { path(x, hull([...ring(h, r, y0), ...ring(h, r, y1)])); x.fillStyle = side; x.strokeStyle = '#3b150b'; x.lineWidth = .035 * u; x.stroke(); x.fill(); path(x, ring(h - .02, r, y1)); x.fillStyle = top; x.fill(); };
    slab(4.54, .36, -.42, -.13, '#55261a', '#6b3320'); slab(4.5, .32, -.16, -.012, '#6f3825', '#87482f');
    const wave = rim(4.31, .27, 912, .038).map(([a, b]) => at(a, .02, b));
    for (const [c, w, dy] of [['#4a1c0e', .15, .012], ['#dfae76', .115, 0], ['#ffe6bb', .085, -.012]]) { path(x, wave.map(p => [p[0], p[1] + dy * u])); x.strokeStyle = c; x.lineWidth = w * u; x.stroke(); }
    // The painted squares, half a square at a time so the perspective stays true
    const img = this.sheet.image, n = 16, s = img.width / n, q = 8 / n;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const a = i * q - 4, b = j * q - 4, A = at(a, .002, b), B = at(a + q, .002, b), C = at(a + q, .002, b + q), D = at(a, .002, b + q), m = [(A[0] + C[0]) / 2, (A[1] + C[1]) / 2];
      x.save(); path(x, [A, B, C, D].map(p => [p[0] + Math.sign(p[0] - m[0]) * .6, p[1] + Math.sign(p[1] - m[1]) * .6])); x.clip();
      const ux = (B[0] + C[0] - A[0] - D[0]) / 2 / s, uy = (B[1] + C[1] - A[1] - D[1]) / 2 / s, vx = (C[0] + D[0] - A[0] - B[0]) / 2 / s, vy = (C[1] + D[1] - A[1] - B[1]) / 2 / s;
      const cx = (A[0] + B[0] + C[0] + D[0]) / 4, cy = (A[1] + B[1] + C[1] + D[1]) / 4, e = 12, X0 = Math.max(0, i * s - e), Y0 = Math.max(0, j * s - e), X1 = Math.min(img.width, (i + 1) * s + e), Y1 = Math.min(img.height, (j + 1) * s + e);
      x.setTransform(ux, uy, vx, vy, cx, cy); x.drawImage(img, X0, Y0, X1 - X0, Y1 - Y0, X0 - (i + .5) * s, Y0 - (j + .5) * s, X1 - X0, Y1 - Y0); x.restore();
    }
    path(x, [[-4, -4], [4, -4], [4, 4], [-4, 4]].map(([a, b]) => at(a, .002, b))); x.strokeStyle = '#4a1c0e'; x.lineWidth = .025 * u; x.stroke();
  }
}
