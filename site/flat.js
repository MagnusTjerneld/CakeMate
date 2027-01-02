// Shows the game without WebGL, for devices whose browser cannot or will not open the 3D view.
// It stands in for THREE.WebGLRenderer: same scene, same camera. The board and each piece are painted once; after that
// the browser only moves, tilts and scales those pictures, like any animated web page, so it stays smooth on big screens.
import * as THREE from 'three';

// One picture in pieces.webp: its size, pixels per board square, how far down the piece's foot is, and the camera's angle from straight down
export const CELL = { w: 240, h: 300, unit: 200, foot: 232, tilt: .72 };
const PIECE = /^[pnbrqk][wb][0-7]$/, TAU = Math.PI * 2, v = new THREE.Vector3(), m = new THREE.Matrix4(), lay = new THREE.Matrix4();
const HALF = 4.56, DOT = 224, SIDE = 2 * HALF * DOT; // the board picture: half its width in squares, pixels per square, pixels in all
const make = (tag, css, parent) => { const e = document.createElement(tag); e.style.cssText = 'position:absolute;left:0;top:0;pointer-events:none;' + css; parent?.append(e); return e; };
const plain = (c, w, h) => { c.width = w; c.height = h; return c; };
const pen = c => c.getContext('2d', { willReadFrequently: true }); // painted in ordinary memory, away from the graphics chip
const style = (e, k, t) => { if (e['_' + k] !== t) e.style[k] = e['_' + k] = t; }; // touch the page only when something changed
const path = (x, pts) => { x.beginPath(); pts.forEach((p, i) => i ? x.lineTo(...p) : x.moveTo(...p)); x.closePath(); };

// The outer edge of a set of points
function hull(pts) {
  pts = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]); const half = list => { const o = []; for (const p of list) { while (o.length > 1 && (o.at(-1)[0] - o.at(-2)[0]) * (p[1] - o.at(-2)[1]) <= (o.at(-1)[1] - o.at(-2)[1]) * (p[0] - o.at(-2)[0])) o.pop(); o.push(p); } o.pop(); return o; };
  return [...half(pts), ...half(pts.reverse())];
}
// Only the rounded corners of such a square: enough for a hull
const corners = (h, r) => [[1, 1], [-1, 1], [-1, -1], [1, -1]].flatMap(([a, b], k) => Array.from({ length: 9 }, (_, i) => { const t = (k + i / 8) * Math.PI / 2; return [a * (h - r) + r * Math.cos(t), b * (h - r) + r * Math.sin(t)]; }));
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
  shadowMap = {}; info = { flat: true }; ratio = 1; w = 1; h = 1; seen = ''; painted = ''; two = false; shown = new Map();
  constructor(pictures) {
    this.pictures = pictures; this.domElement = document.createElement('div'); this.domElement.style.cssText = 'position:relative;overflow:hidden;touch-action:none;isolation:isolate';
    this.sides = make('canvas', 'width:100%;height:100%', this.domElement); // what the board stands on: its edge and its shadow
    this.plane = make('div', `width:${SIDE}px;height:${SIDE}px;transform-origin:0 0;will-change:transform`, this.domElement);
    this.top = plain(make('canvas', '', this.plane), SIDE, SIDE);
  }
  getPixelRatio() { return this.ratio; }
  setPixelRatio(r) { this.ratio = r; this.setSize(this.w, this.h); }
  setSize(w, h) { this.w = w; this.h = h; plain(this.sides, Math.max(1, Math.floor(w * this.ratio)), Math.max(1, Math.floor(h * this.ratio))); this.domElement.style.width = w + 'px'; this.domElement.style.height = h + 'px'; this.seen = ''; }
  // The picture of one piece as an image address, for the trays
  shot(id) { const c = plain(document.createElement('canvas'), 224, 280), x = pen(c); if (id[0] === 'p') x.setTransform(1.2, 0, 0, 1.2, -22, -50); this.stamp(x, id, 224, 280); return c.toDataURL(); }
  stamp(x, id, w, h) { const row = id[0] !== 'p' ? (id[1] === 'b' ? 2 : 0) : (id[1] === 'b' ? 3 : 1) + (this.two ? (id[1] === 'b' ? 2 : 3) : 0); x.drawImage(this.pictures, id[2] * CELL.w, row * CELL.h, CELL.w, CELL.h, 0, 0, w, h); }

  // The page elements for one thing in the scene
  build(o) {
    const kind = o.geometry?.type, c = o.material && '#' + o.material.color.getHexString(), at = 'will-change:transform;transform-origin:0 0;', mid = `margin:${-DOT / 2}px;width:${DOT}px;height:${DOT}px;box-sizing:border-box;z-index:1;`;
    if (!kind) {
      const body = plain(make('canvas', at, this.domElement), CELL.w, CELL.h); this.stamp(pen(body), o.name, CELL.w, CELL.h);
      return { body, shade: make('div', `width:${DOT}px;height:${DOT}px;margin:${-DOT / 2}px;z-index:2;will-change:transform,opacity;background:radial-gradient(closest-side,#3b150b80 55%,#3b150b55 72%,#3b150b00)`, this.plane) };
    }
    if (kind === 'PlaneGeometry') return { mark: make('div', mid + `background:${c};opacity:${o.material.opacity}`, this.plane) };
    if (kind === 'ShapeGeometry') return { mark: make('div', mid + `border:${.08 * DOT}px solid ${c}`, this.plane) };
    if (kind === 'TorusGeometry') return { mark: make('div', mid + `border:${.08 * DOT}px solid ${c};border-radius:50%`, this.plane) };
    return { ball: make('div', at + `width:40px;height:40px;box-sizing:border-box;border-radius:50%;border:2.5px solid #5a2418;background:radial-gradient(circle at 34% 28%,#fffc 0 12%,#fff0 26%),${c}`, this.domElement) };
  }

  render(scene, camera) {
    scene.updateMatrixWorld(); camera.updateMatrixWorld();
    const { w: W, h: H } = this, see = m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), E = see.elements, sun = this.sun.matrixWorld.elements, sx = -sun[12] / sun[13], sz = -sun[14] / sun[13];
    const at = (a, b, c) => { v.set(a, b, c).applyMatrix4(see); return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H]; };
    const size = (a, b, c) => H / 2 * camera.projectionMatrix.elements[5] / (E[3] * a + E[7] * b + E[11] * c + E[15]); // pixels per square there
    if (this.painted !== this.sheet.version + ',' + Math.sign(sz)) { this.painted = this.sheet.version + ',' + Math.sign(sz); this.paintTop(-Math.sign(sz)); }
    const look = [W, H, this.ratio, ...E.map(n => n.toFixed(5))].join();
    if (look !== this.seen) {
      this.seen = look; this.paintSides(at, size(0, 0, 0), sx, sz);
      // Board picture to screen: picture pixel -> place on the board -> camera -> page pixel
      const col = (a, b, c, d) => { const x = E[0] * a + E[4] * b + E[8] * c + E[12] * d, y = E[1] * a + E[5] * b + E[9] * c + E[13] * d, q = E[3] * a + E[7] * b + E[11] * c + E[15] * d; return [(x + q) / 2 * W, (q - y) / 2 * H, 0, q]; };
      const o = col(-HALF, 0, -HALF, 1); lay.fromArray([...col(1 / DOT, 0, 0, 0), ...col(0, 0, 1 / DOT, 0), 0, 0, 1, 0, ...o]).multiplyScalar(1 / o[3]);
      this.plane.style.transform = `matrix3d(${lay.elements.map(n => n.toFixed(12))})`;
    }

    const now = new Set(), on = (x, z) => `translate(${((x + HALF) * DOT).toFixed(1)}px,${((z + HALF) * DOT).toFixed(1)}px)`;
    const visit = o => {
      if (!o.visible) return;
      const piece = PIECE.test(o.name);
      if (piece || o.isMesh) {
        let e = this.shown.get(o); if (!e) this.shown.set(o, e = this.build(o)); now.add(o);
        const [x, y, z] = o.matrixWorld.elements.slice(12), s = o.scale;
        if (e.mark) return style(e.mark, 'transform', on(x, z));
        const u = size(x, y, z), [X, Y] = at(x, y, z), front = e.body || e.ball; style(front, 'zIndex', Math.round(u * 20));
        if (piece) {
          const k = u / CELL.unit, up = Math.max(0, y);
          style(front, 'transform', `translate(${X.toFixed(2)}px,${Y.toFixed(2)}px) scale(${(k * s.x).toFixed(4)},${(k * s.y).toFixed(4)}) rotate(${(-o.rotation.z * Math.cos(o.rotation.y)).toFixed(4)}rad) translate(${-CELL.w / 2}px,${-CELL.foot}px)`);
          style(e.shade, 'transform', `${on(x + sx * (.28 + up), z + sz * (.28 + up))} scale(${(s.x * .98).toFixed(3)})`); style(e.shade, 'opacity', (1 / (1 + up)).toFixed(2));
        } else { const r = (o.geometry.parameters.radius || .1) * s.x * u / 20, low = o.geometry.parameters.radius > .11 ? .75 : 1; style(front, 'transform', `translate(${X.toFixed(2)}px,${Y.toFixed(2)}px) scale(${r.toFixed(4)},${(r * low).toFixed(4)}) translate(-20px,-20px)`); }
        return;
      }
      o.children.forEach(visit);
    };
    for (const o of scene.children) if (!this.skip.includes(o)) visit(o);
    for (const [o, e] of this.shown) if (!now.has(o)) { Object.values(e).forEach(q => q.remove()); this.shown.delete(o); }
  }

  // Everything that lies flat: the frame, the piped border and the squares. near is the side facing the viewer, 1 or -1
  paintTop(near) {
    const x = pen(this.top), to = p => [(p[0] + HALF) * DOT, (p[1] + HALF) * DOT], a = (HALF - 4) * DOT, b = 8 * DOT;
    x.clearRect(0, 0, SIDE, SIDE); x.lineJoin = 'round'; x.strokeStyle = '#3b150b';
    path(x, rim(4.5, .32, 480).map(to)); x.fillStyle = '#87482f'; x.fill(); x.lineWidth = .025 * DOT; x.stroke();
    const wave = rim(4.31, .27, 1824, .038).map(to);
    for (const [c, w, dy] of [['#4a1c0e', .15, .012], ['#dfae76', .115, 0], ['#ffe6bb', .085, -.012]]) { path(x, wave.map(p => [p[0], p[1] + dy * DOT * near])); x.strokeStyle = c; x.lineWidth = w * DOT; x.stroke(); }
    x.imageSmoothingQuality = 'high'; x.drawImage(this.sheet.image, a, a, b, b); x.strokeStyle = '#4a1c0e'; x.lineWidth = .025 * DOT; x.strokeRect(a, a, b, b);
  }
  // The edge of the board and its shadow on the table
  paintSides(at, u, sx, sz) {
    const x = pen(this.sides), ring = (h, r, y) => corners(h, r).map(([a, b]) => at(a, y, b)), q = this.ratio; x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, this.sides.width, this.sides.height); x.setTransform(q, 0, 0, q, 0, 0); x.lineJoin = 'round';
    x.fillStyle = '#1f5a3a'; x.globalAlpha = .075; for (const g of [.12, .06, 0, -.06]) { path(x, hull(corners(4.54 + g, .36 + g).flatMap(([a, b]) => [at(a, -.43, b), at(a + sx * .42, -.43, b + sz * .42)]))); x.fill(); } x.globalAlpha = 1;
    for (const [h, r, y0, y1, side, top] of [[4.54, .36, -.42, -.13, '#55261a', '#6b3320'], [4.5, .32, -.16, 0, '#6f3825', '#87482f']]) { path(x, hull([...ring(h, r, y0), ...ring(h, r, y1)])); x.fillStyle = side; x.strokeStyle = '#3b150b'; x.lineWidth = .035 * u; x.stroke(); x.fill(); path(x, ring(h - .02, r, y1)); x.fillStyle = top; x.fill(); }
  }
}
