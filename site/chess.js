// Chess rules and computer opponent. No drawing here.
// Loaded twice: by the page as a plain script, and as a Web Worker for the search.
// Board is 0x88: square = rank * 16 + file, a1 = 0. White pieces are positive, black negative.
'use strict';
const P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6;
const WK = 1, WQ = 2, BK = 4, BQ = 8; // castling rights
const STEPS = {
  [N]: [33, 31, 18, 14, -33, -31, -18, -14],
  [B]: [17, 15, -17, -15],
  [R]: [16, 1, -16, -1],
  [Q]: [17, 15, -17, -15, 16, 1, -16, -1],
  [K]: [17, 15, -17, -15, 16, 1, -16, -1],
};
const LETTER = ' PNBRQK';
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const sqName = s => 'abcdefgh'[s & 7] + ((s >> 4) + 1);
const sqFrom = n => (n.charCodeAt(1) - 49) * 16 + n.charCodeAt(0) - 97;

// Which castling rights survive a move touching this square
const KEEP = new Uint8Array(128).fill(15);
KEEP[0] = 15 ^ WQ; KEEP[7] = 15 ^ WK; KEEP[4] = 15 ^ WK ^ WQ;
KEEP[112] = 15 ^ BQ; KEEP[119] = 15 ^ BK; KEEP[116] = 15 ^ BK ^ BQ;

// Zobrist keys, two 32-bit halves, from a fixed seed
let seed = 20270101;
const rnd32 = () => { seed = Math.imul(seed ^ (seed >>> 15), 2246822519) + 0x9e3779b9 | 0; let z = seed; z = Math.imul(z ^ (z >>> 16), 0x85ebca6b); z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35); return z ^ (z >>> 16); };
const Z1 = Int32Array.from({ length: 13 * 128 }, rnd32), Z2 = Int32Array.from({ length: 13 * 128 }, rnd32);
const ZT = [rnd32(), rnd32()], ZC = Array.from({ length: 16 }, () => [rnd32(), rnd32()]), ZE = Array.from({ length: 128 }, () => [rnd32(), rnd32()]);

// Piece-square tables from White's side, rank 8 first
const PST = {
  [P]: [0,0,0,0,0,0,0,0, 50,50,50,50,50,50,50,50, 10,10,20,30,30,20,10,10, 5,5,10,26,26,10,5,5, 0,0,0,22,22,0,0,0, 5,-5,-10,0,0,-10,-5,5, 5,10,10,-22,-22,10,10,5, 0,0,0,0,0,0,0,0],
  [N]: [-50,-40,-30,-30,-30,-30,-40,-50, -40,-20,0,0,0,0,-20,-40, -30,0,10,15,15,10,0,-30, -30,5,15,20,20,15,5,-30, -30,0,15,20,20,15,0,-30, -30,5,10,15,15,10,5,-30, -40,-20,0,5,5,0,-20,-40, -50,-40,-30,-30,-30,-30,-40,-50],
  [B]: [-20,-10,-10,-10,-10,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,10,10,5,0,-10, -10,5,5,10,10,5,5,-10, -10,0,10,10,10,10,0,-10, -10,10,10,10,10,10,10,-10, -10,5,0,0,0,0,5,-10, -20,-10,-10,-10,-10,-10,-10,-20],
  [R]: [0,0,0,0,0,0,0,0, 5,10,10,10,10,10,10,5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, 0,0,0,6,6,2,0,0],
  [Q]: [-20,-10,-10,-5,-5,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,5,5,5,0,-10, -5,0,5,5,5,5,0,-5, 0,0,5,5,5,5,0,-5, -10,5,5,5,5,5,0,-10, -10,0,5,0,0,0,0,-10, -20,-10,-10,-5,-5,-10,-10,-20],
  [K]: [-30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -20,-30,-30,-40,-40,-30,-30,-20, -10,-20,-20,-20,-20,-20,-20,-10, 20,20,-5,-5,-5,-5,20,20, 20,30,10,0,0,10,30,20],
};
const KEND = [-50,-40,-30,-20,-20,-30,-40,-50, -30,-20,-10,0,0,-10,-20,-30, -30,-10,20,30,30,20,-10,-30, -30,-10,30,40,40,30,-10,-30, -30,-10,30,40,40,30,-10,-30, -30,-10,20,30,30,20,-10,-30, -30,-30,0,0,0,0,-30,-30, -50,-30,-30,-30,-30,-30,-30,-50];
const VAL = [0, 100, 320, 330, 500, 900, 0];

class Chess {
  constructor(fen = START) { this.load(fen); }

  load(fen) {
    const [rows, turn, castle, ep, half, full] = fen.split(' ');
    this.b = new Int8Array(128); this.king = { 1: 0, [-1]: 0 };
    rows.split('/').forEach((row, i) => {
      let s = (7 - i) * 16;
      for (const c of row) {
        if (c >= '1' && c <= '8') { s += +c; continue; }
        const t = LETTER.indexOf(c.toUpperCase()), side = c === c.toUpperCase() ? 1 : -1;
        if (t === K) this.king[side] = s;
        this.b[s++] = t * side;
      }
    });
    this.turn = turn === 'b' ? -1 : 1;
    this.castle = (castle.includes('K') ? WK : 0) | (castle.includes('Q') ? WQ : 0) | (castle.includes('k') ? BK : 0) | (castle.includes('q') ? BQ : 0);
    this.ep = ep && ep !== '-' ? sqFrom(ep) : -1;
    this.half = +half || 0; this.full = +full || 1;
    this.stack = [];
    this.h1 = this.h2 = 0;
    for (let s = 0; s < 128; s++) if (!(s & 0x88) && this.b[s]) this.flip(this.b[s], s);
    if (this.turn < 0) { this.h1 ^= ZT[0]; this.h2 ^= ZT[1]; }
    this.h1 ^= ZC[this.castle][0]; this.h2 ^= ZC[this.castle][1];
    if (this.ep >= 0) { this.h1 ^= ZE[this.ep][0]; this.h2 ^= ZE[this.ep][1]; }
  }

  flip(p, s) { const i = (p + 6) * 128 + s; this.h1 ^= Z1[i]; this.h2 ^= Z2[i]; }
  get key() { return (this.h1 >>> 0) * 2097152 + (this.h2 >>> 11); }

  attacked(s, by) {
    const b = this.b;
    for (const d of by > 0 ? [-15, -17] : [15, 17]) if (!((s + d) & 0x88) && b[s + d] === P * by) return true;
    for (const d of STEPS[N]) if (!((s + d) & 0x88) && b[s + d] === N * by) return true;
    for (let i = 0; i < 8; i++) {
      const d = STEPS[Q][i], slider = (i < 4 ? B : R) * by;
      let t = s + d;
      if (!(t & 0x88) && b[t] === K * by) return true;
      for (; !(t & 0x88); t += d) {
        if (!b[t]) continue;
        if (b[t] === slider || b[t] === Q * by) return true;
        break;
      }
    }
    return false;
  }
  inCheck(side = this.turn) { return this.attacked(this.king[side], -side); }

  // Pseudo-legal moves: { from, to, p, cap, promo, flag } with flag 'e' en passant, 'c' castling, 'd' double step
  pseudo(capsOnly) {
    const { b, turn } = this, out = [];
    const add = (from, to, cap, flag = '') => out.push({ from, to, p: b[from], cap, promo: 0, flag });
    for (let s = 0; s < 120; s++) {
      if (s & 0x88) { s += 7; continue; }
      const p = b[s]; if (p * turn <= 0) continue;
      const t = p * turn;
      if (t === P) {
        const up = 16 * turn, last = turn > 0 ? 7 : 0, home = turn > 0 ? 1 : 6;
        const put = (to, cap, flag) => {
          if (to >> 4 === last) for (const promo of [Q, N, R, B]) out.push({ from: s, to, p, cap, promo, flag: '' });
          else add(s, to, cap, flag);
        };
        if (!b[s + up] && (!capsOnly || (s + up) >> 4 === last)) {
          put(s + up, 0);
          if (!capsOnly && s >> 4 === home && !b[s + 2 * up]) put(s + 2 * up, 0, 'd');
        }
        for (const d of [up - 1, up + 1]) {
          const to = s + d; if (to & 0x88) continue;
          if (b[to] * turn < 0) put(to, b[to]);
          else if (to === this.ep) put(to, -turn * P, 'e');
        }
      } else {
        for (const d of STEPS[t]) {
          for (let to = s + d; !(to & 0x88); to += d) {
            if (b[to] * turn > 0) break;
            if (b[to] || !capsOnly) add(s, to, b[to]);
            if (b[to] || t === N || t === K) break;
          }
        }
        if (t === K && !capsOnly) {
          const [short, long] = turn > 0 ? [WK, WQ] : [BK, BQ];
          if (this.castle & (short | long) && !this.attacked(s, -turn)) {
            if (this.castle & short && !b[s + 1] && !b[s + 2] && !this.attacked(s + 1, -turn)) add(s, s + 2, 0, 'c');
            if (this.castle & long && !b[s - 1] && !b[s - 2] && !b[s - 3] && !this.attacked(s - 1, -turn)) add(s, s - 2, 0, 'c');
          }
        }
      }
    }
    return out;
  }

  make(m) {
    const { b, turn } = this;
    this.stack.push([m, this.castle, this.ep, this.half, this.h1, this.h2]);
    if (this.ep >= 0) { this.h1 ^= ZE[this.ep][0]; this.h2 ^= ZE[this.ep][1]; }
    this.h1 ^= ZC[this.castle][0]; this.h2 ^= ZC[this.castle][1];
    if (m.cap) { const cs = m.flag === 'e' ? m.to - 16 * turn : m.to; this.flip(m.cap, cs); b[cs] = 0; }
    this.flip(m.p, m.from); b[m.from] = 0;
    b[m.to] = m.promo ? m.promo * turn : m.p; this.flip(b[m.to], m.to);
    if (m.flag === 'c') {
      const [rf, rt] = m.to > m.from ? [m.to + 1, m.to - 1] : [m.to - 2, m.to + 1];
      b[rt] = b[rf]; b[rf] = 0; this.flip(b[rt], rf); this.flip(b[rt], rt);
    }
    if (m.p * turn === K) this.king[turn] = m.to;
    this.castle &= KEEP[m.from] & KEEP[m.to];
    // Only record an en passant square an enemy pawn can use, so repetitions compare correctly
    this.ep = -1;
    if (m.flag === 'd') for (const d of [-1, 1]) if (!((m.to + d) & 0x88) && b[m.to + d] === -turn * P) this.ep = m.from + 16 * turn;
    this.half = m.cap || m.p * turn === P ? 0 : this.half + 1;
    if (turn < 0) this.full++;
    this.h1 ^= ZT[0] ^ ZC[this.castle][0]; this.h2 ^= ZT[1] ^ ZC[this.castle][1];
    if (this.ep >= 0) { this.h1 ^= ZE[this.ep][0]; this.h2 ^= ZE[this.ep][1]; }
    this.turn = -turn;
  }

  undo() {
    const [m, castle, ep, half, h1, h2] = this.stack.pop(), { b } = this;
    const turn = this.turn = -this.turn;
    b[m.from] = m.p; b[m.to] = 0;
    if (m.cap) b[m.flag === 'e' ? m.to - 16 * turn : m.to] = m.cap;
    if (m.flag === 'c') {
      const [rf, rt] = m.to > m.from ? [m.to + 1, m.to - 1] : [m.to - 2, m.to + 1];
      b[rf] = b[rt]; b[rt] = 0;
    }
    if (m.p * turn === K) this.king[turn] = m.from;
    if (turn < 0) this.full--;
    this.castle = castle; this.ep = ep; this.half = half; this.h1 = h1; this.h2 = h2;
    return m;
  }

  moves() {
    return this.pseudo().filter(m => { this.make(m); const ok = !this.inCheck(-this.turn); this.undo(); return ok; });
  }

  repeats() {
    let n = 1;
    for (let i = this.stack.length - 2; i >= 0 && i >= this.stack.length - this.half; i -= 2)
      if (this.stack[i][4] === this.h1 && this.stack[i][5] === this.h2) n++;
    return n;
  }

  // Neither side can ever give mate: bare kings, one minor piece, or only bishops on one colour
  dead() {
    let knights = 0, light = 0, dark = 0;
    for (let s = 0; s < 120; s++) {
      if (s & 0x88) continue;
      const t = Math.abs(this.b[s]);
      if (t === P || t === R || t === Q) return false;
      if (t === N) knights++;
      if (t === B) ((s >> 4) + s) & 1 ? light++ : dark++;
    }
    return knights + light + dark <= 1 || (!knights && !(light && dark));
  }

  // null while the game goes on, otherwise { winner: 1 | -1 | 0, why }
  result() {
    if (!this.moves().length) return this.inCheck() ? { winner: -this.turn, why: 'checkmate' } : { winner: 0, why: 'stalemate' };
    if (this.dead()) return { winner: 0, why: 'not enough pieces to mate' };
    if (this.repeats() >= 3) return { winner: 0, why: 'the same position three times' };
    if (this.half >= 100) return { winner: 0, why: 'fifty moves without a capture or pawn move' };
    return null;
  }

  san(m) { // call before the move is made
    let s;
    const t = Math.abs(m.p);
    if (m.flag === 'c') s = m.to > m.from ? 'O-O' : 'O-O-O';
    else if (t === P) s = (m.cap ? sqName(m.from)[0] + 'x' : '') + sqName(m.to) + (m.promo ? '=' + LETTER[m.promo] : '');
    else {
      const twins = this.moves().filter(o => o.p === m.p && o.to === m.to && o.from !== m.from);
      let dis = '';
      if (twins.length) dis = twins.every(o => (o.from & 7) !== (m.from & 7)) ? sqName(m.from)[0] : twins.every(o => o.from >> 4 !== m.from >> 4) ? sqName(m.from)[1] : sqName(m.from);
      s = LETTER[t] + dis + (m.cap ? 'x' : '') + sqName(m.to);
    }
    this.make(m);
    if (this.inCheck()) s += this.moves().length ? '+' : '#';
    this.undo();
    return s;
  }
}

/* ---------- Computer opponent ---------- */

function evaluate(g) {
  const { b } = g;
  let score = 0, heavy = 0, bw = 0, bb = 0;
  const pawns = [new Int8Array(10), new Int8Array(10)];
  for (let s = 0; s < 120; s++) {
    if (s & 0x88) { s += 7; continue; }
    const p = b[s]; if (!p) continue;
    const t = p > 0 ? p : -p, r = s >> 4, f = s & 7, i = p > 0 ? (7 - r) * 8 + f : r * 8 + f;
    if (t === K) continue;
    const v = VAL[t] + PST[t][i];
    score += p > 0 ? v : -v;
    if (t > P) heavy += VAL[t];
    if (t === B) p > 0 ? bw++ : bb++;
    if (t === P) pawns[p > 0 ? 0 : 1][f + 1]++;
  }
  if (bw > 1) score += 30; if (bb > 1) score -= 30;
  for (let f = 1; f < 9; f++) for (const [side, sg] of [[0, 1], [1, -1]]) {
    const n = pawns[side][f]; if (!n) continue;
    if (n > 1) score -= sg * 12 * (n - 1);
    if (!pawns[side][f - 1] && !pawns[side][f + 1]) score -= sg * 10;
  }
  const end = Math.max(0, 1 - heavy / 4200);
  const kv = (s, i) => PST[K][i] * (1 - end) + KEND[i] * end;
  const w = g.king[1], k = g.king[-1];
  score += kv(w, (7 - (w >> 4)) * 8 + (w & 7)) - kv(k, (k >> 4) * 8 + (k & 7));
  // With a won ending, drive the losing king to the edge and bring ours close
  if (end > .6 && Math.abs(score) > 300) {
    const lose = score > 0 ? k : w, lf = lose & 7, lr = lose >> 4;
    const edge = Math.max(3 - lf, lf - 4) + Math.max(3 - lr, lr - 4);
    const near = 14 - Math.abs((w & 7) - (k & 7)) - Math.abs((w >> 4) - (k >> 4));
    score += Math.sign(score) * (edge * 10 + near * 4);
  }
  return Math.round(score) * g.turn;
}

const MATE = 100000;
function think(g, { ms = 1000, depth = 30, slack = 0 } = {}) {
  const t0 = Date.now(), tt = new Map(), history = new Int32Array(128 * 128), killers = [];
  let nodes = 0;
  const STOP = {};
  const order = (moves, best, ply) => {
    const k = killers[ply] || [];
    for (const m of moves) {
      const id = m.from * 128 + m.to;
      m.s = id === best ? 1e9 : m.cap ? 1e7 + VAL[Math.abs(m.cap)] * 16 - Math.abs(m.p) : m.promo === Q ? 9e6 : id === k[0] || id === k[1] ? 8e6 : history[id];
    }
    return moves.sort((a, b) => b.s - a.s);
  };
  const quiet = (alpha, beta, ply) => {
    if (!(++nodes & 1023) && Date.now() - t0 > ms) throw STOP;
    const stand = evaluate(g);
    if (stand >= beta || ply > 60) return stand;
    if (stand > alpha) alpha = stand;
    for (const m of order(g.pseudo(true), -1, 99)) {
      if (stand + VAL[Math.abs(m.cap)] + (m.promo ? 800 : 0) + 150 < alpha) continue;
      g.make(m);
      if (g.inCheck(-g.turn)) { g.undo(); continue; }
      const v = -quiet(-beta, -alpha, ply + 1);
      g.undo();
      if (v >= beta) return v;
      if (v > alpha) alpha = v;
    }
    return alpha;
  };
  const search = (d, alpha, beta, ply, nullOk) => {
    if (!(++nodes & 1023) && Date.now() - t0 > ms) throw STOP;
    if (g.half >= 100 || g.repeats() > 1 || (g.half > 0 && g.dead())) return 0;
    const check = g.inCheck();
    if (check) d++;
    if (d <= 0) return quiet(alpha, beta, ply);
    const key = g.key, hit = tt.get(key);
    if (hit && hit.d >= d && Math.abs(hit.v) < MATE - 200) {
      if (hit.f === 0 || (hit.f > 0 && hit.v >= beta) || (hit.f < 0 && hit.v <= alpha)) return hit.v;
    }
    if (nullOk && !check && d >= 3 && Math.abs(beta) < MATE - 200 && hasPieces(g) && evaluate(g) >= beta) {
      g.stack.push([{ null: 1 }, g.castle, g.ep, g.half, g.h1, g.h2]);
      const ep = g.ep, half = g.half;
      if (ep >= 0) { g.h1 ^= ZE[ep][0]; g.h2 ^= ZE[ep][1]; }
      g.h1 ^= ZT[0]; g.h2 ^= ZT[1]; g.ep = -1; g.half = 0; g.turn = -g.turn;
      let v; try { v = -search(d - 3, -beta, -beta + 1, ply + 1, false); }
      finally { const s = g.stack.pop(); g.turn = -g.turn; g.ep = ep; g.half = half; g.h1 = s[4]; g.h2 = s[5]; }
      if (v >= beta) return beta;
    }
    let best = -Infinity, bm = -1, n = 0;
    const a0 = alpha;
    for (const m of order(g.pseudo(), hit ? hit.m : -1, ply)) {
      g.make(m);
      if (g.inCheck(-g.turn)) { g.undo(); continue; }
      n++;
      let v;
      try {
        if (n === 1) v = -search(d - 1, -beta, -alpha, ply + 1, true);
        else {
          const cut = d >= 3 && n > 4 && !m.cap && !m.promo && !check ? 1 : 0;
          v = -search(d - 1 - cut, -alpha - 1, -alpha, ply + 1, true);
          if (v > alpha && (cut || v < beta)) v = -search(d - 1, -beta, -alpha, ply + 1, true);
        }
      } finally { g.undo(); }
      if (v > best) { best = v; bm = m.from * 128 + m.to; }
      if (v > alpha) alpha = v;
      if (alpha >= beta) {
        if (!m.cap) { history[bm] += d * d; const k = killers[ply] || (killers[ply] = []); if (k[0] !== bm) killers[ply] = [bm, k[0]]; }
        break;
      }
    }
    if (!n) return check ? -MATE + ply : 0;
    if (tt.size > 400000) tt.clear();
    tt.set(key, { d, v: best, m: bm, f: best >= beta ? 1 : best <= a0 ? -1 : 0 });
    return best;
  };
  const base = g.stack.length;
  let roots = g.moves(), choice = roots[0], reached = 0, scored = [];
  order(roots, -1, 0);
  if (roots.length > 1 || slack) for (let d = 1; d <= depth; d++) {
    try {
      let alpha = -Infinity; const now = [];
      for (const m of roots) {
        g.make(m);
        // With slack, every root move needs a true score, so the window stays open
        let v; try { v = -search(d - 1, -Infinity, slack ? Infinity : -alpha, 1, true); } finally { g.undo(); }
        now.push({ m, v });
        if (v > alpha) alpha = v;
      }
      now.sort((a, b) => b.v - a.v);
      scored = now; roots = now.map(x => x.m); choice = roots[0]; reached = d;
      if (Math.abs(alpha) > MATE - 200) break;
    } catch (e) { if (e !== STOP) throw e; break; }
  }
  while (g.stack.length > base) g.undo();
  if (slack && scored.length) {
    const ok = scored.filter(x => x.v >= scored[0].v - slack);
    choice = ok[Math.floor(Math.random() * ok.length)].m;
  }
  return { from: choice.from, to: choice.to, promo: choice.promo, depth: reached, score: scored[0] ? scored[0].v : 0, nodes };
}
function hasPieces(g) {
  for (let s = 0; s < 120; s++) { if (s & 0x88) continue; const t = g.b[s] * g.turn; if (t > P && t < K) return true; }
  return false;
}

// Rebuild a game from its list of { from, to, promo }
function replay(list) {
  const g = new Chess();
  for (const q of list) {
    const m = g.moves().find(m => m.from === q.from && m.to === q.to && m.promo === (q.promo || 0));
    if (!m) break;
    g.make(m);
  }
  return g;
}

const LEVELS = {
  easy: { ms: 400, depth: 1, slack: 90 },
  medium: { ms: 900, depth: 3, slack: 18 },
  hard: { ms: 2000, depth: 30 },
};

if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope)
  onmessage = ({ data }) => postMessage({ id: data.id, move: think(replay(data.list), LEVELS[data.level]) });
if (typeof module !== 'undefined') module.exports = { Chess, think, replay, LEVELS, sqName, sqFrom };
