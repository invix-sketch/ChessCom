# Chess

Play a game of chess against Stockfish in the browser. The site is static: HTML, CSS, and JavaScript only. There is no server.

Live site (after GitHub Pages is enabled and `main` is deployed):

https://invix-sketch.github.io/ChessCom/

## Play

1. On the home screen, set the Elo slider (250–3200).
2. Tap **Play**. Your colour is chosen at random.
3. Move by tapping a piece and then a square, or by dragging. Promotion asks which piece you want.

The game screen has the move list, resign, new game, back to home, and flip board.

## Engine

This project vendors **Stockfish 19 Lite**, the single-threaded WebAssembly build from [stockfish.js](https://github.com/nmrugg/stockfish.js) 19.0.2 (`stockfish-19-lite-single.js` + `.wasm`).

- The engine runs in a Web Worker.
- The files live in `vendor/stockfish/`. Nothing is loaded from a CDN.
- The single-threaded build does not use `SharedArrayBuffer`, so it works on GitHub Pages, which cannot send COOP/COEP headers.

Stockfish is GPL-3.0. The license text is in `vendor/stockfish/Copying.txt`. Corresponding source is the stockfish.js 19.0.2 release and the Stockfish project linked above.

Rules, including castling, en passant, repetition, the fifty-move rule, and insufficient material, come from vendored [chess.js](https://github.com/jhlywa/chess.js) 1.4.0.

Board pieces are the Cburnett set by Colin Burnett, from [Wikimedia Commons](https://commons.wikimedia.org/wiki/Template:SVG_chess_pieces). They are multi-licensed under BSD, GPL, GFDL, and CC BY-SA 3.0.

## Strength

The Elo slider really changes how the engine plays. The mapping is documented in `js/strength.js`.

| Slider | How strength is set |
| --- | --- |
| 1320–3189 | `UCI_LimitStrength=true` and `UCI_Elo` equal to the slider. This is Stockfish's calibrated Elo. |
| 3190–3200 | Full strength (`UCI_LimitStrength=false`, Skill Level 20). |
| 250–1319 | Below Stockfish's calibration. Skill Level 0, short depth and movetime, MultiPV, and a chance to pick a weaker or random legal move. The chance of a blunder rises smoothly toward 250, so a beginner can win. A lower slider value always plays weaker. |

## Local preview

Serve the repository root with any static file server. ES modules and the worker need HTTP, not `file://`.

```bash
python3 -m http.server 8080
```

Then open `http://127.0.0.1:8080/`.

To mimic the GitHub Pages project path, serve the parent folder and open `http://127.0.0.1:8080/ChessCom/`.

All asset URLs in the site are relative.

## GitHub Pages

A workflow in `.github/workflows/pages.yml` deploys this repository to GitHub Pages on every push to `main`. It uses `actions/configure-pages`, `actions/upload-pages-artifact`, and `actions/deploy-pages`.

If Pages is not on yet, enable it once:

**Settings → Pages → Build and deployment → Source: GitHub Actions**

The published URL is `https://invix-sketch.github.io/ChessCom/`.
