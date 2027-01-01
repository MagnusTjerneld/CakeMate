![CakeMate](site/logo.webp)

A 3D chess game where every piece is a dessert. Play the computer (easy, medium or hard) or a friend on the same screen.

**Play: https://magnustjerneld.github.io/CakeMate/**

It can be installed as an app (the install icon in Chrome or Edge, or Share → Add to Home Screen on iPhone) and then works offline.

## How it is built

Plain HTML, CSS and JavaScript with no build step. [Three.js](https://threejs.org) 0.170.0 and the Figtree font are included in `site/lib/`, so the game needs no other server.

Devices that crash on the 3D view, or refuse it, get the same board painted without the graphics chip (`site/flat.js`, with piece pictures in `site/pieces.webp`). After changing a piece in `site/models.js`, run `node tools/piece-pictures.cjs` to redraw the pictures.

| File | What it does |
|---|---|
| `site/chess.js` | Rules and computer opponent. Also runs as a Web Worker. |
| `site/models.js` | The 3D models and the hand-painted shading, all made in code. |
| `site/game.js` | Scene, animation, input and the side panel. |
| `site/audio.js` | Music and effects. Missing files are skipped. |
| `site/sw.js` | Keeps a copy of the game for offline play. |
| `site/manifest.webmanifest` | Name, colours and icons of the installed app. |
| `site/audio/` | Sound files. [AUDIO.md](AUDIO.md) lists what to make. |

## Run it locally

```bash
python3 -m http.server -d site 8000
```

Then open http://localhost:8000. The rules have tests:

```bash
node --test
```

Every push to `main` runs the tests and deploys `site/` to GitHub Pages.
