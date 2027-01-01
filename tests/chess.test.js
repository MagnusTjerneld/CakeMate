// Run with: node --test
const test = require('node:test'), assert = require('node:assert');
const { Chess, think, replay, sqName } = require('../site/chess.js');
const perft = (g, d) => { if (!d) return 1; let n = 0; for (const m of g.moves()) { g.make(m); n += perft(g, d - 1); g.undo(); } return n; };

// Published move counts; any mistake in castling, en passant, promotion or pins changes them
for (const [name, fen, depth, count] of [
  ['start', undefined, 4, 197281],
  ['castling and pins', 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', 3, 97862],
  ['en passant', '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', 5, 674624],
  ['promotion', 'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', 4, 422333],
]) test(`move count: ${name}`, () => { const g = new Chess(fen), key = g.key; assert.equal(perft(g, depth), count); assert.equal(g.key, key); });

test('game endings', () => {
  assert.equal(new Chess('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3').result().why, 'checkmate');
  assert.equal(new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1').result().why, 'stalemate');
  assert.equal(new Chess('8/8/4k3/8/8/3BK3/8/8 w - - 0 1').result().winner, 0);
  const g = new Chess();
  for (let i = 0; i < 2; i++) for (const [a, b] of [[6, 37], [118, 85], [37, 6], [85, 118]]) g.make(g.moves().find(m => m.from === a && m.to === b));
  assert.match(g.result().why, /three times/);
});

test('the computer finds mate', () => {
  for (const [fen, move] of [['6k1/5ppp/8/8/8/8/8/R3K2R w - - 0 1', 'a1a8'], ['r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 0 1', 'h5f7']]) {
    const r = think(new Chess(fen), { ms: 3000 }); assert.equal(sqName(r.from) + sqName(r.to), move);
  }
});
