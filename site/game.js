// The game on screen: scene, input, animation, panel. Rules come from chess.js, shapes from models.js.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { makePiece, makeBoard, paintMaterial, simplify, HEIGHT } from './models.js';
import { FlatRenderer } from './flat.js';
import { startAudio, setAudio, sound } from './audio.js';

const $ = id => document.getElementById(id), view = $('view'), KIND = ' pnbrqk', NAME = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };
const calm = matchMedia('(prefers-reduced-motion: reduce)'), SCALE = 1.1;

/* ---------- State: the list of moves is the whole game ---------- */
let saved = {};
try { saved = JSON.parse(localStorage.getItem('cakemate')) || {}; } catch {}
const opt = { mode: ['w', 'b', '2'].includes(saved.mode) ? saved.mode : 'w', level: LEVELS[saved.level] ? saved.level : 'medium', sound: saved.sound !== false, music: saved.music !== false, colors: saved.colors === true, folded: saved.folded === true };
let list = [], sans = [], game = new Chess(), flipped = opt.mode === 'b';
for (const q of Array.isArray(saved.list) ? saved.list : []) { const m = find(q); if (!m) break; sans.push(game.san(m)); game.make(m); list.push({ from: m.from, to: m.to, promo: m.promo }); }
let who = list.length ? saved.who || opt.mode : null; // the side people played when they last moved, or nothing when they have not
let old = Array.isArray(saved.old?.list) && ['w', 'b', '2'].includes(saved.old.mode) ? saved.old : null; // the game before this one and who played it, until a new one replaces it
const snapshot = () => ({ ...opt, list, who, old });
const save = () => { try { localStorage.setItem('cakemate', JSON.stringify(snapshot())); } catch {} };
function find(q) { return game.moves().find(m => m.from === q.from && m.to === q.to && m.promo === (q.promo || 0)); }
const root = document.documentElement, small = matchMedia($('compact')?.media || 'not all'), paused = () => small.matches && root.classList.contains('menu');
const human = () => opt.mode === '2' || (opt.mode === 'w') === (game.turn > 0);

/* ---------- Scene ---------- */
// Some devices crash on the 3D picture, and the browser then refuses the site 3D for a while. There are three
// levels: 0 everything, 1 lighter 3D (no shadows, fewer pixels, simpler shapes), 2 no 3D at all: flat.js paints the same
// board from ready-made pictures. One crash or unfinished start means level 2 from then on, so a device never crashes twice;
// a button in the panel goes one level up again.
const disk = { get: k => { try { return +localStorage.getItem('cakemate-' + k) || 0; } catch { return 0; } }, set: (k, v) => { try { v ? localStorage.setItem('cakemate-' + k, v) : localStorage.removeItem('cakemate-' + k); } catch {} } };
let level = disk.get('level') || (disk.get('light') ? 2 : 0), lost = false; disk.set('light', 0);
if (disk.get('starting') || location.hash === '#flat') level = 2;
disk.set('level', level); disk.set('starting', level < 2 ? 1 : 0);
const settled = () => { if (!lost) disk.set('starting', 0); };
addEventListener('pagehide', settled); document.addEventListener('visibilitychange', () => { if (document.hidden) settled(); });
async function open3d() {
  if (level > 1) return null;
  let why = '';
  for (let i = 0; i < 4 && !/blocked/i.test(why); i++) { // the first try can fail while a later one works
    if (i) await new Promise(r => setTimeout(r, i % 2 ? 50 : 900));
    const canvas = document.createElement('canvas');
    canvas.addEventListener('webglcontextcreationerror', e => { why = e.statusMessage || why; });
    const context = canvas.getContext('webgl2', { alpha: true, antialias: !level && i % 2 === 0 });
    if (context && !context.isContextLost()) return new THREE.WebGLRenderer({ canvas, context, alpha: true });
  }
  console.warn('No 3D view:', why || 'no reason given'); disk.set('starting', 0); return null;
}
async function openFlat() { const pictures = new Image(); pictures.src = 'pieces.webp?2'; await pictures.decode(); return new FlatRenderer(pictures); }
const in3d = await open3d(), renderer = in3d || await openFlat(), light = level > 0 || !in3d; if (light) simplify();
let started = false;
renderer.domElement.addEventListener('webglcontextlost', () => {
  lost = true;
  const again = () => { disk.set('level', 2); disk.set('starting', 0); if (disk.get('level') !== 2) location.hash = 'flat'; location.reload(); }; // the game itself is saved
  if (!document.hidden) return void setTimeout(again, 300);
  // Lost in the background is no crash: the system wanted its memory back, and usually returns it when the game is shown again
  document.addEventListener('visibilitychange', () => setTimeout(() => { if (lost) location.reload(); }, 1500), { once: true });
});
renderer.domElement.addEventListener('webglcontextrestored', () => { lost = false; if (started) { restage = true; wake(); } });
renderer.shadowMap.enabled = !light; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(26, 1, .5, 80);
scene.add(new THREE.HemisphereLight('#fff', '#e6cdb4', .9));
const rig = new THREE.Group(), key = new THREE.DirectionalLight('#fff6e8', 1.75); // the light turns with the board
key.position.set(-5, 9, 4); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -.0004; key.shadow.normalBias = .02; key.shadow.radius = 5;
Object.assign(key.shadow.camera, { left: -6.5, right: 6.5, top: 6.5, bottom: -6.5, near: 1, far: 22 });
rig.add(key, key.target); scene.add(rig);

// The board letters want the font, but the game never waits long for it
await Promise.race([document.fonts?.load('600 46px Figtree').catch(() => {}), new Promise(r => setTimeout(r, 1000))]);
await new Promise(r => setTimeout(r, 30)); // let the waiting text show before the models are built
const board = makeBoard(); scene.add(board.group);
// Without 3D a piece is only a named spot on the board; flat.js puts the picture there
const model3d = in3d ? makePiece : (t, white, f) => { const g = new THREE.Group(); g.name = t + (white ? 'w' : 'b') + f; return g; };
const table = new THREE.Mesh(new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ color: '#1f5a3a', opacity: .28 }));
table.position.y = -.43; table.receiveShadow = true; scene.add(table);
if (!in3d) Object.assign(renderer, { sun: key, sheet: board.sheet, skip: [board.group, table] });

const at = s => new THREE.Vector3((s & 7) - 3.5, 0, 3.5 - (s >> 4));
const squareAt = p => { const f = Math.floor(p.x + 4), r = Math.floor(4 - p.z); return f >= 0 && f < 8 && r >= 0 && r < 8 ? r * 16 + f : -1; };

// Small pictures of the models for the trays, the menu and the promotion choice; a pawn has one in each set of colours
const shots = {}, shotKey = id => id + (opt.colors && id[0] === 'p' ? '*' : '');
async function photograph(pause) {
  const s = new THREE.Scene(), c = new THREE.PerspectiveCamera(20, .8, .1, 20), hold = new THREE.Group();
  s.add(new THREE.HemisphereLight('#fff', '#e6cdb4', .9), hold);
  const l = new THREE.DirectionalLight('#fff6e8', 1.75); l.position.set(-5, 9, 6); s.add(l);
  c.position.set(0, 2.5, 4.1); c.lookAt(0, .6, 0); if (in3d) { renderer.setPixelRatio(1); renderer.setSize(224, 280); } scene.updateMatrixWorld();
  for (const white of [true, false]) for (let f = 0; f < 8; f++) for (const t of ['rnbqkbnr'[f], 'p']) {
    const id = t + (white ? 'w' : 'b') + f; if (t === 'k' || shots[shotKey(id)]) continue;
    if (!in3d) { shots[shotKey(id)] = renderer.shot(id); continue; }
    hold.clear(); hold.add(makePiece(t, white, f, opt.colors)); renderer.render(s, c); shots[shotKey(id)] = renderer.domElement.toDataURL();
    if (pause) await new Promise(r => setTimeout(r)); // one at a time; all at once is too much for some phones
  }
}
if (!in3d) renderer.two = opt.colors;
await photograph(true);
view.append(renderer.domElement);

/* ---------- Pieces on the board ---------- */
const proxyMat = new THREE.MeshBasicMaterial({ visible: false });
const proxies = Object.fromEntries(Object.entries(HEIGHT).map(([k, h]) => [k, new THREE.CylinderGeometry(.24, .42, h, 10).translate(0, h / 2, 0)]));
let pieces = {}; // square -> group
// A promoted piece keeps its file's look where one exists, otherwise the nearest matching model
const model = { n: f => f < 4 ? 1 : 6, b: f => f < 4 ? 2 : 5, r: f => f < 4 ? 0 : 7, q: () => 3, k: () => 4, p: f => f };
function spawn(p, file, s) {
  const t = KIND[Math.abs(p)], g = model3d(t, p > 0, model[t](file), opt.colors), hit = new THREE.Mesh(proxies[t], proxyMat);
  hit.name = 'hit'; g.add(hit); g.userData = { t, white: p > 0, file: model[t](file), s }; g.scale.setScalar(SCALE); g.rotation.y = flipped ? Math.PI : 0;
  g.position.copy(at(s)); scene.add(g); pieces[s] = g; return g;
}
let eaten = []; // ids of captured pieces, in order
function layOut() { // put every piece where the game says, following each one from its starting square
  for (const g of Object.values(pieces)) scene.remove(g);
  pieces = {}; eaten = [];
  const g = new Chess(), who = {};
  for (let s = 0; s < 120; s++) if (!(s & 0x88) && g.b[s]) who[s] = s & 7;
  for (const q of list) {
    const m = g.moves().find(m => m.from === q.from && m.to === q.to && m.promo === q.promo);
    if (m.cap) { const cs = m.flag === 'e' ? m.to - 16 * g.turn : m.to; eaten.push(idOf(m.cap, who[cs])); delete who[cs]; }
    who[m.to] = who[m.from]; delete who[m.from];
    if (m.promo) who[m.to] = m.to & 7;
    if (m.flag === 'c') { const [a, b] = m.to > m.from ? [m.to + 1, m.to - 1] : [m.to - 2, m.to + 1]; who[b] = who[a]; delete who[a]; }
    g.make(m);
  }
  for (const s in who) spawn(g.b[s], who[s], +s);
  restage = true;
}
const idOf = (p, f) => { const t = KIND[Math.abs(p)]; return t + (p > 0 ? 'w' : 'b') + model[t](f); };

/* ---------- Marks on the squares ---------- */
const marks = new THREE.Group(), flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); scene.add(marks);
const tint = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false });
const M = { sel: tint('#ff6f8d', .8), last: tint('#8fd9a8', .62), check: tint('#ff2d3f', .78), hint: tint('#6fb4ff', .75), aim: tint('#ff6f8d', .55), cur: tint('#3a86e0', 1) };
const sugar = paintMaterial({ color: '#ff7f98', gloss: 1, still: true });
const pearl = new THREE.SphereGeometry(.13, 20, 12).scale(1, .5, 1), ring = new THREE.TorusGeometry(.455, .04, 8, 40).rotateX(Math.PI / 2);
const frame = (() => { const s = new THREE.Shape([[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]].map(v => new THREE.Vector2(...v))); s.holes.push(new THREE.Path([[-.42, -.42], [-.42, .42], [.42, .42], [.42, -.42]].map(v => new THREE.Vector2(...v)))); return new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2); })();
let sel = -1, targets = [], hinted = null, aim = -1, cursor = -1;
function drawMarks() {
  marks.clear();
  const put = (geo, mat, s, y) => { const m = new THREE.Mesh(geo, mat); m.position.copy(at(s)).setY(y); marks.add(m); };
  const last = list.at(-1);
  if (last) { put(flat, M.last, last.from, .006); put(flat, M.last, last.to, .006); }
  if (game.inCheck()) put(flat, M.check, game.king[game.turn], .008);
  if (hinted) { put(flat, M.hint, hinted.from, .01); put(flat, M.hint, hinted.to, .01); }
  if (sel >= 0) put(flat, M.sel, sel, .012);
  for (const s of new Set(targets.map(m => m.to))) { if (s === aim) put(flat, M.aim, s, .012); pieces[s] ? put(ring, sugar, s, .04) : put(pearl, sugar, s, .03); }
  if (cursor >= 0) put(frame, M.cur, cursor, .016);
  wake();
}
function select(s) { if (pieces[sel]) pieces[sel].scale.setScalar(SCALE); sel = s; hinted = null; targets = s < 0 ? [] : game.moves().filter(m => m.from === s); drawMarks(); }

/* ---------- Animation: draws only while something moves ---------- */
let tweens = [], frameId = 0, last = 0, restage = true, slow = 0, beat = 0;
// Only the picked-up piece moves while it waits: a small bounce, seven steps a second
setInterval(() => {
  if (calm.matches || document.hidden || !$('wait').hidden || paused()) return;
  const g = pieces[sel]; if (!g || busy || drag?.on) return;
  const k = Math.sin(++beat * 1.05) * .045; g.scale.set(SCALE * (1 - k * .6), SCALE * (1 + k), SCALE * (1 - k * .6)); restage = true;
  wake();
}, 140);
function wake() { frameId ||= requestAnimationFrame(tick); } // never more than one frame waiting
function tween(ms, step, ease = t => t < .5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2) {
  if (calm.matches) { step(1); wake(); return Promise.resolve(); }
  return new Promise(done => { tweens.push({ t: 0, ms, step, ease, done }); wake(); });
}
function tick(now) {
  frameId = 0; const dt = Math.max(0, Math.min(50, now - last)); last = now;
  const done = [];
  tweens = tweens.filter(w => { w.t = Math.min(1, w.t + dt / w.ms); w.step(w.ease(w.t)); if (w.t === 1) done.push(w.done); return w.t < 1; });
  const moving = controls.update();
  rig.rotation.y = flipped ? Math.PI : 0;
  if (tweens.length || done.length || restage || drag?.on) { renderer.shadowMap.needsUpdate = true; restage = false; }
  renderer.render(scene, camera);
  if (tweens.length && dt > 38 && ++slow > 24 && renderer.getPixelRatio() > 1) { slow = 0; renderer.setPixelRatio(1); } // keep older phones smooth
  if (tweens.length || moving) wake();
  done.forEach(f => f());
}

// Little sugar clouds around a landing
const puffGeo = new THREE.SphereGeometry(.1, 12, 9), puffMat = paintMaterial({ color: '#fff3da', still: true });
function puff(pos, n, reach) {
  if (calm.matches) return;
  const g = new THREE.Group(), a0 = Math.random() * 6;
  for (let i = 0; i < n; i++) { const m = new THREE.Mesh(puffGeo, puffMat); m.userData = { a: a0 + i / n * 6.283, k: .6 + Math.random() * .7 }; g.add(m); }
  g.position.copy(pos); scene.add(g);
  tween(420, t => g.children.forEach(m => { const { a, k } = m.userData, r = .3 + (reach - .2) * k * (1 - (1 - t) ** 2); m.position.set(Math.cos(a) * r, .06 + t * .12 * k, Math.sin(a) * r); m.scale.setScalar(Math.max(.01, k * Math.sin(Math.PI * Math.min(1, .25 + t * .75)) * 1.1)); }), t => t).then(() => scene.remove(g));
}
const crumbGeo = new THREE.IcosahedronGeometry(.05, 0);
function crumbs(pos, colors) {
  if (calm.matches) return;
  const g = new THREE.Group(), v = [];
  for (let i = 0; i < 20; i++) {
    const m = new THREE.Mesh(crumbGeo, crumbMat(colors[i % colors.length])), a = Math.random() * 6.3, q = .5 + Math.random() * .9;
    m.scale.setScalar(.5 + Math.random()); m.position.copy(pos).setY(.25 + Math.random() * .5); v.push([Math.cos(a) * q, 1 + Math.random() * 1.6, Math.sin(a) * q, m.position.clone()]); g.add(m);
  }
  scene.add(g);
  tween(620, t => g.children.forEach((m, i) => { const [x, y, z, p] = v[i]; m.position.set(p.x + x * t, Math.max(.03, p.y + y * t - 3.4 * t * t), p.z + z * t); m.rotation.set(t * 9, t * 7, 0); m.scale.setScalar(1 - t * .8); }), t => t).then(() => scene.remove(g));
}
const crumbMats = {}, crumbMat = c => crumbMats[c] ??= paintMaterial({ color: c, still: true });
const CRUMBS = ['#a8704f #6b3623', '#f5788c #e8303f', '#8288e6 #4a5fb8', '#efb667 #8a4a28', '#a9c463 #7d9130', '#ffd23f #fff6d8', '#ff9d57 #ffbf2e', '#cc8fe2 #8a6ad0'];
const BALLS = ['#8a5236', '#e8303f', '#4a5fb8', '#e9a548', '#86ab3a', '#ffd23f', '#ffbf2e', '#8a6ad0']; // topping colour by file
const crumbsOf = ({ white, file }) => opt.colors ? [...(white ? ['#fffaf0', '#f2d6a2'] : ['#653020', '#40190f']), BALLS[file]] : [...CRUMBS[file].split(' '), white ? '#fff0d2' : '#40190f'];

/* ---------- Sound ---------- */
setAudio(opt);
for (const e of ['pointerup', 'keydown']) addEventListener(e, () => startAudio(), { capture: true });
const CRUNCH = { p: 'macaron', b: 'chocolate', n: 'biscuit', r: 'cake', q: 'cake', k: 'cake' };
function announce(over, m, victim) {
  const step = 'move-' + (1 + Math.floor(Math.random() * 3));
  if (victim) sound('capture-' + CRUNCH[victim.userData.t], 'capture');
  else if (m.flag === 'c') sound(['castle', step], 'move');
  else if (!m.promo) sound([step, 'move-1'], 'move');
  if (m.promo) sound('promote', 'move');
  if (!over) { if (game.inCheck()) setTimeout(() => sound('check', 'check'), 180); return; }
  const lost = opt.mode !== '2' && (over.winner > 0) !== (opt.mode === 'w');
  setTimeout(() => over.winner ? sound(lost ? 'lose' : 'win', lost ? 'lose' : 'win') : sound('draw', 'draw'), 350);
}

/* ---------- Playing a move ---------- */
let busy = false, epoch = 0; // epoch changes on undo, new game and so on, so late answers are dropped
async function play(m, dropped) {
  const san = game.san(m), mine = ++epoch, g = pieces[m.from], from = g.position.clone(), to = at(m.to);
  const cs = m.cap ? (m.flag === 'e' ? m.to - 16 * game.turn : m.to) : -1, victim = pieces[cs];
  if (human()) who = opt.mode;
  game.make(m); list.push({ from: m.from, to: m.to, promo: m.promo }); sans.push(san); save();
  delete pieces[m.from]; if (victim) delete pieces[cs]; pieces[m.to] = g;
  let rook, rt;
  if (m.flag === 'c') { const rf = m.to > m.from ? m.to + 1 : m.to - 2; rt = m.to > m.from ? m.to - 1 : m.to + 1; rook = pieces[rf]; delete pieces[rf]; pieces[rt] = rook; }
  busy = true; sel = -1; targets = []; hinted = null; aim = -1; panel(); drawMarks();
  const far = from.distanceTo(to), lift = dropped ? .15 : g.userData.t === 'n' || victim || far > 1.5 ? .75 + far * .06 : .4, y0 = from.y;
  g.scale.setScalar(SCALE);
  const squash = (o, k) => o.scale.set(SCALE * (1 - k * .55), SCALE * (1 + k), SCALE * (1 - k * .55));
  // Crouch, leap with a stretch, lean into the jump, land
  const trip = tween(dropped ? 140 : 380 + far * 45, t => {
    const c = dropped ? 0 : .2, a = Math.max(0, (t - c) / (1 - c)), e = a < .5 ? 2 * a * a : 1 - (2 - 2 * a) ** 2 / 2;
    g.position.lerpVectors(from, to, e); g.position.y = y0 * (1 - e) + Math.sin(Math.PI * a) * lift;
    squash(g, t < c ? -.2 * Math.sin(t / c * Math.PI / 2) : -.2 * Math.max(0, 1 - a * 6) + .17 * Math.sin(Math.PI * a) ** .7);
    g.rotation.z = (from.x - to.x) * .05 * Math.sin(Math.PI * 2 * a) * (a > 0 ? 1 : 0);
  }, t => t);
  if (rook) { const a = rook.position.clone(), b = at(rt); tween(420, t => { rook.position.lerpVectors(a, b, t); rook.position.y = Math.sin(Math.PI * t) * .9; }); }
  await trip;
  if (mine !== epoch) return;
  g.rotation.z = 0; puff(to, victim ? 9 : 5, victim ? .62 : .46);
  if (victim) {
    eaten.push(victim.name.slice(0, 3)); crumbs(at(cs), crumbsOf(victim.userData));
    tween(190, t => victim.scale.set(SCALE * (1 + t * .25), SCALE * (1 - t) + .001, SCALE * (1 + t * .25))).then(() => scene.remove(victim));
  }
  if (m.promo) { scene.remove(g); const q = spawn(m.promo * -game.turn, m.to & 7, m.to); tween(320, t => q.scale.setScalar(SCALE * (.2 + .8 * t + .25 * Math.sin(Math.PI * t)))); }
  else tween(420, t => squash(g, -.24 * Math.exp(-5 * t) * Math.cos(t * 15) * (1 - t)), t => t);
  const over = game.result(); $('say').textContent = `${side(-game.turn)} played ${san}`;
  announce(over, m, victim);
  if (over?.winner) { const k = pieces[game.king[-over.winner]]; tween(900, t => { const d = .52 * (1 - Math.exp(-5 * t) * Math.cos(t * 9)); k.scale.set(SCALE * (1 + d * .5), SCALE * (1 - d), SCALE * (1 + d * .5)); k.rotation.z = -.22 * t; }, t => t); } // sinks like a failed soufflé
  busy = false; panel(); drawMarks(); next();
}

/* ---------- Computer: thinks in a worker, or here if workers are refused ---------- */
let worker, jobs = {}, job = 0;
try { worker = new Worker('chess.js'); worker.onmessage = e => { jobs[e.data.id]?.(e.data.move); delete jobs[e.data.id]; }; worker.onerror = () => { worker = null; for (const k in jobs) jobs[k](null); jobs = {}; }; } catch { worker = null; }
async function ask(level) {
  let r = null;
  if (worker) r = await new Promise(done => { jobs[++job] = done; worker.postMessage({ id: job, list, level }); });
  if (!r) { await new Promise(d => setTimeout(d, 60)); r = think(replay(list), { ...LEVELS[level], ms: 700 }); }
  return r;
}
async function next() {
  if (busy || human() || game.result() || paused()) return;
  const mine = epoch, t0 = performance.now(), r = await ask(opt.level);
  await new Promise(d => setTimeout(d, Math.max(0, 420 - (performance.now() - t0))));
  if (mine !== epoch || human() || paused()) return;
  const m = find(r); if (m) play(m);
}

/* ---------- Panel ---------- */
const side = t => t > 0 ? 'White' : 'Black', WORTH = { p: 1, n: 3, b: 3, r: 5, q: 9 };
const played = () => who && list.length > (who === 'b' ? 1 : 0); // whether people have moved; as Black the computer opens
function panel() {
  const over = game.result(), st = $('status'), duel = opt.mode === '2', me = opt.mode === 'w' ? 1 : -1, check = game.inCheck();
  st.className = over ? 'end' : (game.turn > 0 ? 'white' : 'black') + (human() ? '' : ' busy');
  st.textContent = over ? (over.winner ? `CakeMate! ${duel ? side(over.winner) + ' wins' : over.winner === me ? 'You win' : 'The computer wins'}` : `Draw: ${over.why}`)
    : duel ? `${side(game.turn)} to move${check ? ', in check' : ''}` : human() ? `Your move${check ? ', you are in check' : ''}` : 'The computer is thinking…';
  $('new').classList.toggle('main', !!over);
  let sum = 0; for (const id of eaten) sum += (id[1] === 'b' ? 1 : -1) * (WORTH[id[0]] || 0);
  for (const [el, prey, name, lead] of [['eatenw', 'b', 'White', sum], ['eatenb', 'w', 'Black', -sum]]) {
    const ids = eaten.filter(i => i[1] === prey).sort((a, b) => WORTH[b[0]] - WORTH[a[0]]);
    $(el).innerHTML = `<span>${name} ate</span>` + (ids.length ? `<div>${ids.map(i => `<i><img src="${shots[shotKey(i)]}" alt="${NAME[i[0]]}"></i>`).join('')}</div>` : '<em>nothing yet</em>') + (lead > 0 ? `<b>+${lead}</b>` : '');
  }
  const rows = []; for (let i = 0; i < sans.length; i += 2) rows.push(`<li><i>${i / 2 + 1}.</i>${[i, i + 1].map(k => `<span class="${k === sans.length - 1 ? 'now' : ''}">${sans[k] || ''}</span>`).join('')}</li>`);
  if (!played()) rows.push(`<li class="tip">${old ? 'New game! Undo brings the last one back.' : 'Tap or drag a piece to move it. Drag the table to look around, pinch or scroll to zoom.'}</li>`);
  $('moves').innerHTML = rows.join('');
  latestMove();
  $('undo').disabled = !played() && !old; $('hint').disabled = !!over || !human() || busy;
  $('levels').hidden = opt.mode === '2';
  $('mode-' + opt.mode).checked = true; $('level-' + opt.level).checked = true;
  if ($('go')) {
    $('go').textContent = over ? 'New game' : played() ? 'Continue' : 'Play'; $('again').textContent = over ? 'See the board' : 'New game'; $('again').hidden = !over && !played();
    $('cakes').innerHTML = ['rw0', 'pw1', 'qw3', 'pb6', 'nb1'].map(k => `<img src="${shots[shotKey(k)]}" alt="">`).join('');
  }
  root.classList.toggle('folded', opt.folded);
  if ($('fold')) { $('fold').setAttribute('aria-expanded', !opt.folded); $('fold').setAttribute('aria-label', `${opt.folded ? 'Show' : 'Hide'} captures and moves`); }
  for (const k of ['sound', 'music', 'colors']) $(k)?.setAttribute('aria-pressed', opt[k]);
}
const latestMove = () => $('moves').scrollTo(1e6, 1e6);
function rebuild() { if (!played()) who = null; epoch++; busy = false; tweens = []; $('promo').hidden = true; controls.enabled = true; drag = null; layOut(); select(-1); panel(); save(); }
function rewind(n) { const keep = list.slice(0, Math.max(0, list.length - n)); game = new Chess(); list = []; sans = []; for (const q of keep) { const m = find(q); sans.push(game.san(m)); game.make(m); list.push(q); } }
$('new').onclick = () => { sound('new-game'); if (played()) old = { list, mode: who }; replace([]); };
const replace = (moves, by = null) => { who = by; game = new Chess(); list = []; sans = []; for (const q of moves) { const m = find(q); if (!m) break; sans.push(game.san(m)); game.make(m); list.push({ from: m.from, to: m.to, promo: m.promo }); } rebuild(); next(); };
$('undo').onclick = () => { sound('undo'); if (!played() && old) { const back = old, same = opt.mode === back.mode; old = null; opt.mode = back.mode; replace(back.list, back.mode); if (!same && back.mode !== '2') turn(back.mode === 'b'); return; } rewind(1); if (opt.mode !== '2' && !human() && list.length) rewind(1); rebuild(); next(); };
$('hint').onclick = async () => { const mine = epoch; $('hint').disabled = true; $('hint').textContent = 'Looking…'; const r = await ask('hard'); $('hint').textContent = 'Hint'; if (mine === epoch) { sound('hint'); select(-1); hinted = r; drawMarks(); $('say').textContent = `Try ${sqName(r.from)} to ${sqName(r.to)}`; } panel(); };
$('flip').onclick = () => { sound('button'); turn(!flipped); };
$('reset').onclick = () => { sound('button'); swing(); };
// iPhones have no full screen for web pages; there the board still fills the whole browser window
function fill(big) {
  root.classList.toggle('full', big); $('full').setAttribute('aria-pressed', big);
  $('full').title = big ? 'Leave full screen' : 'Full screen'; if (!big) scrollTo(0, 0);
}
$('full').onclick = () => {
  sound('button'); const big = !root.classList.contains('full'); fill(big);
  if (big) root.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {}); else if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
};
document.addEventListener('fullscreenchange', () => { // Escape or the back gesture; on a phone that leads to the menu
  if (document.fullscreenElement) return;
  if (small.matches) showMenu(true); else fill(false);
});

/* ---------- Menu and game: the two states of small screens ---------- */
let keys = false; // focus follows the state only for people who use a keyboard; others would just see a frame
for (const e of ['keydown', 'pointerdown']) addEventListener(e, () => { keys = e === 'keydown'; }, { capture: true });
function showMenu(on) {
  const was = paused(); root.classList.toggle('menu', on);
  for (const e of [$('stage'), document.querySelector('.game')]) e.inert = paused();
  if (was === paused()) return;
  if (keys) (was ? view : $('go')).focus({ preventScroll: true });
  if (was) next(); // the computer waits while the menu is open
}
function enter() {
  if (matchMedia('(pointer:coarse)').matches && !document.fullscreenElement) root.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {});
  showMenu(false);
}
if ($('go')) {
  $('menu').onclick = () => { sound('button'); showMenu(true); };
  $('go').onclick = () => { if (game.result()) $('new').onclick(); else sound('button'); enter(); };
  $('again').onclick = () => { if (game.result()) sound('button'); else $('new').onclick(); enter(); };
}
small.onchange = () => { if (!small.matches) showMenu(false); fill(!small.matches && !!document.fullscreenElement); next(); };
if ($('fold')) $('fold').onclick = () => { sound('button'); opt.folded = !opt.folded; panel(); save(); };
for (const k of ['sound', 'music']) $(k).onclick = () => { opt[k] = !opt[k]; setAudio(opt); panel(); save(); };
if ($('colors')) $('colors').onclick = () => {
  sound('button'); opt.colors = !opt.colors; if (!in3d) renderer.two = opt.colors;
  photograph(); size = ''; resize(true); rebuild(); next(); // same game, other pawns
};
for (const r of document.querySelectorAll('input[name=mode]')) r.onchange = () => { opt.mode = r.value; rebuild(); if (opt.mode !== '2') turn(opt.mode === 'b'); next(); };
for (const r of document.querySelectorAll('input[name=level]')) r.onchange = () => { opt.level = r.value; save(); };

/* ---------- Camera ---------- */
const controls = new OrbitControls(camera, renderer.domElement);
Object.assign(controls, { enablePan: false, maxPolarAngle: in3d ? 1.4 : 1, minPolarAngle: in3d ? .05 : .35, dampingFactor: .12, enableDamping: !calm.matches, rotateSpeed: .7 });
controls.addEventListener('change', wake);
const tilt = () => camera.aspect < 1.15 ? .62 : .8; // radians from straight down; steeper on narrow screens, where squares are small
function home() { // the closest view that still holds the board and the tallest pieces
  const c = camera.clone(), dir = new THREE.Vector3(0, Math.cos(tilt()), Math.sin(tilt())), pts = [];
  for (const x of [-4.55, 4.55]) pts.push([x, -.4, 4.55], [x, 0, -4.55], [x * .86, 1.55, -3.5]);
  const roof = 2 * (parseFloat(getComputedStyle(view).scrollMarginTop) || 0) / (view.clientHeight || 1); // the part of the picture under the logo
  let d = 20, tz = 0;
  for (let i = 0; i < 30; i++) {
    c.position.copy(dir).multiplyScalar(d).add(new THREE.Vector3(0, 0, tz)); c.lookAt(0, 0, tz); c.updateMatrixWorld();
    const q = pts.map(p => new THREE.Vector3(...p).project(c)), X = Math.max(...q.map(p => Math.abs(p.x))), hi = Math.max(...q.map(p => p.y)) + roof, lo = Math.min(...q.map(p => p.y));
    tz -= (hi + lo) / 2 * d * .25; d *= 1 + (Math.max(X, (hi - lo) / 2) / .965 - 1) * .7;
  }
  const s = flipped ? -1 : 1; return { pos: new THREE.Vector3(0, dir.y * d, (dir.z * d + tz) * s), target: new THREE.Vector3(0, 0, tz * s), d };
}
function swing(ms = 800) {
  const h = home(), a = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target)), b = new THREE.Spherical().setFromVector3(h.pos.clone().sub(h.target)), t0 = controls.target.clone();
  controls.minDistance = h.d * .35; controls.maxDistance = h.d * 1.5;
  let dt = b.theta - a.theta; dt -= Math.round(dt / (2 * Math.PI)) * 2 * Math.PI;
  const go = t => { controls.target.lerpVectors(t0, h.target, t); camera.position.setFromSpherical(new THREE.Spherical(a.radius + (b.radius - a.radius) * t, a.phi + (b.phi - a.phi) * t, a.theta + dt * t)).add(controls.target); };
  if (!ms) { go(1); controls.update(); wake(); } else return tween(ms, go);
}
function turn(to) {
  if (to !== flipped) { flipped = to; board.paint(to); const a = to ? 0 : Math.PI, b = to ? Math.PI : 0; for (const g of Object.values(pieces)) tween(800, t => g.rotation.y = a + (b - a) * t); }
  swing();
}
let size = '';
function resize(stay) {
  const w = view.clientWidth, h = view.clientHeight; if (!w || !h || size === w + 'x' + h) return; size = w + 'x' + h;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, light ? Math.min(1.5, Math.sqrt(1e6 / (w * h))) : 2)); renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); if (stay !== true) swing(0);
}

/* ---------- Pointer and keyboard ---------- */
const ray = new THREE.Raycaster(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), v2 = new THREE.Vector2(), v3 = new THREE.Vector3();
function look(e) {
  const b = renderer.domElement.getBoundingClientRect(); v2.set((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2); ray.setFromCamera(v2, camera);
  const hit = ray.intersectObjects(Object.values(pieces).map(g => g.getObjectByName('hit')), false)[0];
  const p = ray.ray.intersectPlane(ground, v3)?.clone(), s = p ? squareAt(p) : -1, c = s >= 0 && at(s);
  return { p, s, hit: hit?.point, near: c && Math.hypot(p.x - c.x, p.z - c.z) < .3, piece: hit ? +Object.keys(pieces).find(k => pieces[k] === hit.object.parent) : -1 };
}
const own = s => s >= 0 && game.b[s] * game.turn > 0;
// What a tap means: what you see on top wins, but the middle of an open target square is always the square
function meant(l) {
  const can = s => targets.some(m => m.to === s);
  if (l.piece >= 0 && can(l.piece)) return l.piece;
  if (l.s >= 0 && can(l.s) && (l.near || !own(l.piece) || l.piece === sel)) return l.s;
  return l.piece >= 0 ? l.piece : l.s;
}
const ready = () => !busy && human() && !game.result() && $('promo').hidden;
async function go(s, dropped) {
  const ms = targets.filter(m => m.to === s); if (!ms.length) return false;
  if (ms.length === 1) { play(ms[0], dropped); return true; }
  const box = $('promo'), mine = epoch; box.querySelector('section').innerHTML = [5, 4, 3, 2].map(t => { const k = KIND[t]; return `<button data-t="${t}" id="promo-${k}"><img src="${shots[shotKey(idOf(t * game.turn, s & 7))]}" alt="">${NAME[k][0].toUpperCase() + NAME[k].slice(1)}</button>`; }).join('');
  box.hidden = false; $('promo-q').focus();
  // The tap that moved the pawn ends as a click on this box, so only a press that began here counts (detail is 0 from the keyboard)
  const pick = await new Promise(done => { let fresh = false; box.onpointerdown = () => { fresh = true; }; box.onclick = e => { if (!fresh && e.detail) return; const b = e.target.closest('button'); if (b) done(+b.dataset.t); else if (e.target === box) done(0); }; box.onkeydown = e => {
    if (e.key === 'Escape') done(0);
    if (e.key === 'Tab') { e.preventDefault(); const b = [...box.querySelectorAll('button')]; b[(b.indexOf(document.activeElement) + (e.shiftKey ? b.length - 1 : 1)) % b.length].focus(); }
  }; });
  if (mine !== epoch) return true;
  box.hidden = true; view.focus({ preventScroll: true });
  if (pick) play(ms.find(m => m.promo === pick), dropped); else { const g = pieces[sel]; if (g) g.position.copy(at(sel)); select(-1); }
  return true;
}
let drag = null;
const canvas = renderer.domElement;
canvas.addEventListener('pointerdown', e => {
  if (e.button || !e.isPrimary || !ready()) return;
  cursor = -1; const l = look(e), s = meant(l);
  if (targets.some(m => m.to === s)) { drag = { tap: s, x: e.clientX, y: e.clientY }; return; }
  if (!own(s)) { drag = { tap: -1, x: e.clientX, y: e.clientY }; return; }
  const was = sel === s; select(s); if (!was) sound('pick-up'); controls.enabled = false; canvas.setPointerCapture(e.pointerId);
  const grip = l.hit?.clone() || l.p; drag = { s, was, g: pieces[s], from: grip, plane: new THREE.Plane(new THREE.Vector3(0, 1, 0), -grip.y), x: e.clientX, y: e.clientY, id: e.pointerId };
}, true);
canvas.addEventListener('pointermove', e => {
  if (!drag) { if (e.pointerType === 'mouse' && !e.buttons) { const l = ready() ? look(e) : null, s = l ? meant(l) : -1; canvas.style.cursor = l && (own(s) || targets.some(m => m.to === s)) ? 'pointer' : 'grab'; } return; }
  if (!drag.g) return;
  if (!drag.on && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 7) return;
  drag.on = true; canvas.style.cursor = 'grabbing';
  look(e); const now = ray.ray.intersectPlane(drag.plane, v3); if (!now) return; // at grip height, so the piece stays under the pointer
  const q = at(drag.s).add(now).sub(drag.from); q.x = Math.max(-5, Math.min(5, q.x)); q.z = Math.max(-5, Math.min(5, q.z)); drag.g.position.set(q.x, .22, q.z);
  const over = squareAt(q); if (over !== aim) { aim = over; drawMarks(); } else wake();
});
const release = e => {
  const d = drag; drag = null; controls.enabled = true; if (!d || !ready()) return;
  if (d.g) {
    if (d.on) { const s = aim; aim = -1; if (e.type === 'pointerup' && targets.some(m => m.to === s)) { go(s, true); return; } const a = d.g.position.clone(), b = at(d.s); tween(160, t => d.g.position.lerpVectors(a, b, t)); drawMarks(); }
    else if (d.was) select(-1);
  } else if (e.type === 'pointerup' && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 8) { if (d.tap >= 0) go(d.tap); else select(-1); }
};
addEventListener('pointerup', release); addEventListener('pointercancel', release);
const describe = s => { const p = game.b[s]; return `${sqName(s)}, ${p ? side(p).toLowerCase() + ' ' + NAME[KIND[Math.abs(p)]] : 'empty'}${targets.some(m => m.to === s) ? ', you can move here' : ''}`; };
view.addEventListener('keydown', e => {
  const step = { ArrowUp: 16, ArrowDown: -16, ArrowLeft: -1, ArrowRight: 1 }[e.key];
  if (step) {
    e.preventDefault(); const s = cursor < 0 ? (flipped ? 100 : 20) : cursor + (flipped ? -step : step);
    if (!(s & 0x88)) cursor = s; $('say').textContent = describe(cursor); drawMarks();
  } else if ((e.key === 'Enter' || e.key === ' ') && cursor >= 0 && ready()) {
    e.preventDefault(); if (targets.some(m => m.to === cursor)) go(cursor); else { select(own(cursor) && cursor !== sel ? cursor : -1); $('say').textContent = sel >= 0 ? `${describe(sel)} picked up, ${targets.length} moves` : 'Nothing picked up'; }
  } else if (e.key === 'Escape') { cursor = -1; select(-1); }
});

/* ---------- Start ---------- */
if (flipped) board.paint(true);
layOut(); panel(); drawMarks(); const sizer = new ResizeObserver(resize); sizer.observe(view); resize();
const latest = new ResizeObserver(latestMove); latest.observe($('moves'));
started = true; $('wait').hidden = true; if (small.matches) showMenu(true); try { sessionStorage.removeItem('cakemate-repair'); } catch {} next();
setTimeout(settled, 5000);
const better = $('better'); // missing for a moment when the browser still holds an older page
if (better) {
  better.hidden = !light; better.textContent = in3d ? 'Try full 3D' : 'Try 3D view';
  better.onclick = () => { disk.set('level', in3d ? level - 1 : Math.min(level, 1)); disk.set('starting', 0); lost = true; history.replaceState(null, '', location.pathname); location.reload(); };
}
// For automated checks: where a square is on screen, and the current position
window.chessView = { xy: (n, y = 0) => { const p = at(sqFrom(n)).setY(y).project(camera), b = canvas.getBoundingClientRect(); return [b.left + (p.x + 1) / 2 * b.width, b.top + (1 - p.y) / 2 * b.height]; }, get sans() { return sans; }, get busy() { return busy; }, get tweens() { return tweens.length; }, info: renderer.info };
