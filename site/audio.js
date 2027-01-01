// Sound effects and music. Files live in audio/ (see AUDIO.md). Any file that is missing is skipped:
// the main events then fall back to a short synthetic tap, the rest stay silent.
const EFFECTS = ['pick-up', 'move-1', 'move-2', 'move-3', 'capture-macaron', 'capture-cake', 'capture-chocolate', 'capture-biscuit', 'castle', 'check', 'promote', 'win', 'lose', 'draw', 'new-game', 'undo', 'hint', 'button'];
const TUNE = 'music', FADE = 3, LEVEL = { effects: .8, music: .32 };
const TAPS = { move: [[330, 0]], capture: [[240, 0], [170, .07], [210, .13]], check: [[520, 0], [660, .1]], win: [[392, 0], [494, .13], [587, .26], [784, .39]], lose: [[392, 0], [330, .16], [262, .32]], draw: [[392, 0], [392, .2]] };

let ctx, effects, music, started = false, on = { sound: true, music: true };
const clips = {}, tune = { buffer: null, next: 0 };

async function load(name) {
  try {
    const r = await fetch(`audio/${name}.mp3`);
    return r.ok ? await ctx.decodeAudioData(await r.arrayBuffer()) : null;
  } catch { return null; }
}

// Browsers allow sound only after a tap or key press, so nothing is fetched before the first one
export function startAudio(onTune) {
  if (started) return; started = true;
  try {
    ctx = new AudioContext();
    [effects, music] = ['effects', 'music'].map(k => { const g = ctx.createGain(); g.gain.value = LEVEL[k]; g.connect(ctx.destination); return g; });
  } catch { ctx = null; return; }
  setAudio(on);
  for (const n of EFFECTS) load(n).then(b => { if (b) clips[n] = b; });
  load(TUNE).then(b => { if (b && b.duration > FADE * 3) { tune.buffer = b; onTune?.(); setInterval(pump, 500); pump(); } });
  document.addEventListener('visibilitychange', () => document.hidden ? ctx.suspend() : ctx.resume());
}

// Each round of the tune starts while the last one fades, which hides the gap MP3 files have at their ends
function pump() {
  if (ctx.state !== 'running' || ctx.currentTime < tune.next - 1) return;
  const at = Math.max(ctx.currentTime + .05, tune.next), end = at + tune.buffer.duration, s = ctx.createBufferSource(), g = ctx.createGain();
  s.buffer = tune.buffer; s.connect(g).connect(music);
  g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(1, at + FADE); g.gain.setValueAtTime(1, end - FADE); g.gain.linearRampToValueAtTime(0, end);
  s.start(at); tune.next = end - FADE;
}

export function setAudio(next) {
  on = { sound: next.sound, music: next.music };
  if (!ctx) return;
  effects.gain.setTargetAtTime(on.sound ? LEVEL.effects : 0, ctx.currentTime, .02);
  music.gain.setTargetAtTime(on.music ? LEVEL.music : 0, ctx.currentTime, .25);
}

// Plays the first clip that exists among the names; `tap` names the synthetic stand-in
export function sound(names, tap) {
  if (!ctx || !on.sound) return;
  const clip = [].concat(names).map(n => clips[n]).find(Boolean);
  if (clip) { const s = ctx.createBufferSource(); s.buffer = clip; s.playbackRate.value = .96 + Math.random() * .08; s.connect(effects); s.start(); return; }
  for (const [hz, d] of TAPS[tap] || []) {
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + d, short = tap === 'move' || tap === 'capture', end = t + (short ? .13 : .35);
    o.type = 'triangle'; o.frequency.setValueAtTime(hz, t); if (short) o.frequency.exponentialRampToValueAtTime(hz * .55, t + .09);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.2, t + .008); g.gain.exponentialRampToValueAtTime(.0001, end);
    o.connect(g).connect(effects); o.start(t); o.stop(end + .05);
  }
}
