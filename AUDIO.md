# ElevenLabs order: 1 tune and 18 sound effects

Save each file as MP3 with **exactly** the name given, in `site/audio/`, and push to `main`. The game picks up each file by itself, so you can add them a few at a time. Until a file exists, moves, captures, checks and endings use a simple synthetic tap, and the rest are silent.

**The sound of the whole set:** a cosy pastry kitchen in a hand-painted animated film. Small, close, warm and tactile: porcelain, wood, sugar, sponge, crisp biscuit. Never digital, never loud, no voices.

## 1. Music

Use **Eleven Music**, set to **instrumental**.

### `music.mp3`, 2 min 30 s

> Instrumental only, no vocals. Cosy, whimsical waltz for a hand-drawn animated film set in a small patisserie in the early morning. 3/4 time, 92 BPM, F major. Pizzicato strings and soft upright piano carry the accompaniment; celesta and glockenspiel play a simple, hummable melody, answered by clarinet and a little accordion. Brushed snare and upright double bass, very light. Warm, intimate room sound. Gentle and unhurried, playful but calm enough to think to. Steady volume throughout: no big build-ups, no drops, no dramatic ending. Starts softly with the accompaniment and ends on the same quiet accompaniment pattern.

- It repeats for a whole game, so choose the take that is **least** attention-seeking.
- The game overlaps the last 3 seconds with the first 3, so the start and end should both be quiet and in the same tempo. Avoid takes with a big final chord.

## 2. Sound effects

Use **Sound Effects**, with looping **off**. Set the duration by hand. Start with prompt influence around 50%, and raise it if the results wander. Pick takes that start **immediately**, because silence at the start makes the game feel slow.

### Moving

| File | Length | Prompt |
|---|---|---|
| `pick-up.mp3` | 0.5 s | Small cake lifted off a porcelain plate, soft light pop with a tiny ceramic tick, close-up, dry, no music |
| `move-1.mp3` | 0.5 s | Small soft macaron set down on a wooden board, gentle muffled tap, close-up, dry, no music |
| `move-2.mp3` | 0.5 s | Small cupcake placed on a wooden table, soft rounded thud, close-up, dry, no music |
| `move-3.mp3` | 0.5 s | Small pastry put down on a wooden cake stand, light tap with a faint sugar crumble, close-up, dry, no music |
| `castle.mp3` | 1 s | Two small cakes slid and set down on a wooden board one after the other, two quick soft taps with a short slide, close-up, dry, no music |

The three `move` files are played at random. They should be alike, but not identical.

### Eating a piece

| File | Length | When | Prompt |
|---|---|---|---|
| `capture-macaron.mp3` | 0.8 s | A pawn is taken | One crisp bite into a macaron, delicate shell crunch then soft chewy filling, a few crumbs falling, cute cartoon foley, close-up, no voice, no music |
| `capture-cake.mp3` | 1 s | A rook or queen is taken | Fork pressing through soft cream sponge cake, plush squish with a whipped cream splat, cute cartoon foley, close-up, no voice, no music |
| `capture-chocolate.mp3` | 0.8 s | A bishop is taken | Hollow chocolate egg cracking, clean snap with small chocolate shards falling, close-up, dry, no voice, no music |
| `capture-biscuit.mp3` | 0.8 s | A knight is taken | Gingerbread biscuit snapped in half, dry crunchy break with crumbs scattering on a plate, close-up, no voice, no music |

### Moments in the game

| File | Length | When | Prompt |
|---|---|---|---|
| `check.mp3` | 1 s | The king is in check | Spoon tapping a crystal glass twice, bright polite warning chime, slightly tense, short, warm, no voice |
| `promote.mp3` | 1.5 s | A pawn is promoted | Magical rising sparkle of sugar crystals with celesta glissando ending in a small bell, whimsical storybook feel, no voice |
| `new-game.mp3` | 1.2 s | New game | Old-fashioned bakery shop door bell jingling once, warm and welcoming, short, no voice |
| `win.mp3` | 3.5 s | You win, or either side wins a two-player game | Short joyful victory fanfare, glockenspiel, pizzicato strings and clarinet, whimsical patisserie waltz feel, F major, ends on a bright happy chord, no vocals |
| `lose.mp3` | 3 s | The computer wins | Short gentle comic defeat melody, clarinet and pizzicato strings stepping down like a sinking soufflé, sympathetic and cute, not sad, no vocals |
| `draw.mp3` | 2.5 s | Draw | Short undecided melody, celesta and pizzicato strings, two calm notes back and forth then a soft resolved chord, no vocals |

### Buttons

| File | Length | When | Prompt |
|---|---|---|---|
| `undo.mp3` | 0.6 s | Undo | Quick soft backwards whoosh ending in a tiny porcelain tick, playful, close-up, no music |
| `hint.mp3` | 1 s | A hint is shown | Two soft ascending celesta notes with a light sugar shimmer, friendly idea chime, no voice |
| `button.mp3` | 0.5 s | Flip board, reset view | Single soft wooden spoon tap on a ceramic bowl, tiny and muted, close-up, dry, no music |

## Before you upload

- [ ] File names match exactly, in lower case with hyphens
- [ ] No silence at the start of the effects
- [ ] The effects are about equally loud, and `button`, `undo` and `pick-up` are the quietest
- [ ] `music.mp3` is instrumental and has no big ending

The repository is public, so anyone can download the files. Check that your ElevenLabs plan's terms allow that use, in particular the separate [terms for Eleven Music](https://elevenlabs.io/music-terms).

If you are short of time, make these first: `music`, `move-1`, `capture-macaron`, `capture-cake`, `check`, `win`.
