/**
 * Stockfish 19 Lite, single-threaded WASM, running in a Web Worker.
 * Paths are resolved from this module so the site works under /ChessCom/.
 */

const ENGINE_URL = new URL(
  "../vendor/stockfish/stockfish-19-lite-single.js",
  import.meta.url,
);

function parseScore(line) {
  const mate = line.match(/\bscore mate (-?\d+)/);
  if (mate) {
    const n = Number(mate[1]);
    return n > 0 ? 100000 - n : -100000 - n;
  }
  const cp = line.match(/\bscore cp (-?\d+)/);
  if (cp) return Number(cp[1]);
  return 0;
}

export class Engine {
  constructor() {
    this.worker = null;
    this.ready = null;
    this.listeners = new Set();
    this.queue = [];
    this.searching = false;
  }

  onLine(handler) {
    this.listeners.add(handler);
    return () => this.listeners.delete(handler);
  }

  emit(line) {
    for (const handler of this.listeners) handler(line);
  }

  start() {
    if (this.ready) return this.ready;

    this.ready = new Promise((resolve, reject) => {
      try {
        this.worker = new Worker(ENGINE_URL);
      } catch (err) {
        reject(err);
        return;
      }

      const timeout = setTimeout(() => {
        reject(new Error("Stockfish did not start"));
      }, 60000);

      this.worker.onerror = (event) => {
        clearTimeout(timeout);
        reject(event.error || new Error("Stockfish worker failed"));
      };

      this.worker.onmessage = (event) => {
        const line = String(event.data ?? "");
        this.emit(line);
        if (line === "uciok") {
          this.send("setoption name Hash value 16");
          this.send("isready");
        }
        if (line === "readyok") {
          clearTimeout(timeout);
          resolve();
        }
      };

      this.send("uci");
    });

    this.ready = this.ready.catch((err) => {
      this.ready = null;
      if (this.worker) {
        this.worker.terminate();
        this.worker = null;
      }
      throw err;
    });

    return this.ready;
  }

  send(command) {
    if (!this.worker) return;
    this.worker.postMessage(command);
  }

  async applyStrength(strength) {
    await this.start();
    this.send("setoption name UCI_LimitStrength value " + (strength.limitStrength ? "true" : "false"));
    if (strength.limitStrength && strength.uciElo != null) {
      this.send("setoption name UCI_Elo value " + strength.uciElo);
    }
    this.send("setoption name Skill Level value " + strength.skillLevel);
    this.send("setoption name MultiPV value " + strength.multiPV);
    this.send("isready");
    await this.waitFor((line) => line === "readyok");
  }

  waitFor(predicate, timeoutMs = 15000) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        off();
        reject(new Error("Engine timed out"));
      }, timeoutMs);
      const off = this.onLine((line) => {
        if (predicate(line)) {
          clearTimeout(timer);
          off();
          resolve(line);
        }
      });
    });
  }

  /**
   * Search the given FEN. Resolves with `{ bestmove, lines }`.
   * `lines` are the latest MultiPV infos, best first.
   */
  async search(fen, strength) {
    await this.applyStrength(strength);
    this.send("ucinewgame");
    this.send("position fen " + fen);

    const linesByPv = new Map();
    const go =
      "go depth " + strength.depth + " movetime " + strength.movetime;

    const result = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        off();
        this.send("stop");
        reject(new Error("Search timed out"));
      }, strength.movetime + 12000);

      const off = this.onLine((line) => {
        if (line.startsWith("info ") && line.includes(" pv ")) {
          const pvMatch = line.match(/\bmultipv (\d+)/);
          const pv = pvMatch ? Number(pvMatch[1]) : 1;
          const moveMatch = line.match(/\bpv ([a-h][1-8][a-h][1-8][qrbn]?)/);
          if (moveMatch) {
            linesByPv.set(pv, {
              multipv: pv,
              uci: moveMatch[1],
              score: parseScore(line),
            });
          }
        }
        if (line.startsWith("bestmove ")) {
          clearTimeout(timer);
          off();
          const bestmove = line.split(/\s+/)[1];
          const lines = [...linesByPv.values()].sort((a, b) => a.multipv - b.multipv);
          resolve({ bestmove, lines });
        }
      });

      this.searching = true;
      this.send(go);
    });

    this.searching = false;
    return result;
  }

  stop() {
    if (this.searching) this.send("stop");
  }

  dispose() {
    this.stop();
    if (this.worker) {
      this.send("quit");
      this.worker.terminate();
      this.worker = null;
      this.ready = null;
    }
  }
}
