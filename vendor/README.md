# Vendored libraries

These files are committed so the site never loads the engine or rules library from a CDN.

## Stockfish 19 Lite, single-threaded WASM

- Engine: **Stockfish 19 Lite** (stockfish.js 19.0.2)
- Files: `stockfish/stockfish-19-lite-single.js`, `stockfish/stockfish-19-lite-single.wasm`
- Build: lite neural network, **single-threaded**. It does not need `SharedArrayBuffer` or COOP/COEP headers, so it runs on GitHub Pages.
- Source: https://github.com/nmrugg/stockfish.js (release v19.0.2) and https://github.com/official-stockfish/Stockfish
- License: GPL-3.0 (`stockfish/Copying.txt`)
- SHA-256:
  - `stockfish-19-lite-single.js` `2ecba87750dc4dbd47085c1975610980f0cedba87ebab2e47a91f43ba5c3404c`
  - `stockfish-19-lite-single.wasm` `ee4f115bdb2d32cadf96cada104a05b5ec257d7ad6f57582190b49bc71f096de`

The worker loads the `.wasm` file that sits next to the `.js` file.

## chess.js 1.4.0

- File: `chess.js/chess.js` (ESM build from the npm package)
- Source: https://github.com/jhlywa/chess.js
- License: BSD-2-Clause (`chess.js/LICENSE`)
- Change: the source-map comment was removed because the map file is not shipped.
