/**
 * Elo slider → engine strength.
 *
 * The home slider runs from 250 to 3200. Stockfish only calibrates UCI_Elo
 * from 1320 to 3190, so the mapping is split into three bands. Every knob
 * below is monotonic in the slider value: a lower Elo never searches deeper,
 * never gets a longer think, never uses a narrower MultiPV, and never
 * blunders less often. That keeps a lower setting strictly weaker.
 *
 * Band A — 3190 to 3200 (full strength)
 *   UCI_LimitStrength = false
 *   Skill Level       = 20
 *   MultiPV           = 1
 *   Search            = depth 18, movetime 1200 ms
 *   No random move picking.
 *
 * Band B — 1320 to 3189 (Stockfish's own calibrated Elo)
 *   UCI_LimitStrength = true
 *   UCI_Elo           = slider value
 *   Skill Level is ignored while LimitStrength is on (UCI_Elo takes precedence).
 *   MultiPV           = 1 (the engine raises it internally while limited)
 *   Search            = depth 14, movetime 700 ms
 *   The engine itself chooses the weaker move; we play its bestmove.
 *
 * Band C — 250 to 1319 (below Stockfish's calibration floor)
 *   UCI_LimitStrength = false
 *   Skill Level       = 0
 *   Let t = (elo - 250) / (1320 - 250), so t = 0 at 250 and t → 1 at 1319.
 *
 *   Search (weaker as t falls):
 *     depth    = 1 + floor(t * 3)          // 1 at 250 … 4 near 1320
 *     movetime = 40 + floor(t * 180)       // 40 ms … 220 ms
 *     MultiPV  = 12 - floor(t * 8)         // 12 at 250 … 4 near 1320
 *
 *   After the search we may replace the engine move:
 *     blunderP = (1 - t)^1.55 * 0.94
 *       With this probability, play a uniformly random legal move.
 *       At 250 this is most moves, including hanging pieces, so a beginner
 *       can win. At 1319 it is ~0, matching Skill Level 0 (~1320).
 *     weakP = (1 - t)^1.1 * 0.80
 *       Otherwise, with this probability, pick among the MultiPV lines,
 *       biased toward the worse lines as t decreases.
 *     Otherwise play the engine's Skill Level 0 choice.
 *
 *   Continuity at the 1320 boundary: just below 1320 the engine is Skill 0
 *   with almost no extra randomisation, which is the same neighbourhood as
 *   UCI_Elo 1320.
 */

export const ELO_MIN = 250;
export const ELO_MAX = 3200;
export const ELO_CALIBRATED_MIN = 1320;
export const ELO_CALIBRATED_MAX = 3190;

function clampElo(elo) {
  const n = Math.round(Number(elo));
  if (!Number.isFinite(n)) return ELO_CALIBRATED_MIN;
  return Math.min(ELO_MAX, Math.max(ELO_MIN, n));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

/**
 * @param {number} elo
 * @returns {{
 *   elo: number,
 *   band: 'full' | 'calibrated' | 'approx',
 *   limitStrength: boolean,
 *   uciElo: number | null,
 *   skillLevel: number,
 *   multiPV: number,
 *   depth: number,
 *   movetime: number,
 *   blunderChance: number,
 *   weakerPickChance: number,
 * }}
 */
export function strengthForElo(elo) {
  const value = clampElo(elo);

  if (value >= ELO_CALIBRATED_MAX) {
    return {
      elo: value,
      band: "full",
      limitStrength: false,
      uciElo: null,
      skillLevel: 20,
      multiPV: 1,
      depth: 18,
      movetime: 1200,
      blunderChance: 0,
      weakerPickChance: 0,
    };
  }

  if (value >= ELO_CALIBRATED_MIN) {
    return {
      elo: value,
      band: "calibrated",
      limitStrength: true,
      uciElo: value,
      skillLevel: 20,
      multiPV: 1,
      depth: 14,
      movetime: 700,
      blunderChance: 0,
      weakerPickChance: 0,
    };
  }

  const t = (value - ELO_MIN) / (ELO_CALIBRATED_MIN - ELO_MIN);
  const inv = 1 - t;

  return {
    elo: value,
    band: "approx",
    limitStrength: false,
    uciElo: null,
    skillLevel: 0,
    multiPV: Math.round(lerp(12, 4, t)),
    depth: Math.round(lerp(1, 4, t)),
    movetime: Math.round(lerp(40, 220, t)),
    blunderChance: Math.pow(inv, 1.55) * 0.94,
    weakerPickChance: Math.pow(inv, 1.1) * 0.8,
  };
}

/**
 * Pick a move for the approximate band. `lines` are MultiPV results sorted
 * best-first: `{ uci, score }` where score is centipawns from the engine's
 * side (mate scores already converted to large centipawn values).
 *
 * @param {ReturnType<typeof strengthForElo>} strength
 * @param {string[]} legalUci
 * @param {{ uci: string, score: number }[]} lines
 * @param {string} engineBest
 * @param {() => number} rng  // returns [0, 1)
 */
export function pickApproximateMove(strength, legalUci, lines, engineBest, rng = Math.random) {
  if (!legalUci.length) return engineBest;

  if (rng() < strength.blunderChance) {
    return legalUci[Math.floor(rng() * legalUci.length)];
  }

  const usable = lines.filter((line) => legalUci.includes(line.uci));
  if (usable.length && rng() < strength.weakerPickChance) {
    // Bias toward worse lines as blunderChance rises (lower Elo).
    const bias = 1 + strength.blunderChance * 3;
    const weights = usable.map((_, i) => Math.pow(i + 1, bias));
    const total = weights.reduce((sum, w) => sum + w, 0);
    let ticket = rng() * total;
    for (let i = 0; i < usable.length; i++) {
      ticket -= weights[i];
      if (ticket <= 0) return usable[i].uci;
    }
    return usable[usable.length - 1].uci;
  }

  if (engineBest && legalUci.includes(engineBest)) return engineBest;
  if (usable.length) return usable[0].uci;
  return legalUci[0];
}

export function uciFromMove(move) {
  return move.from + move.to + (move.promotion || "");
}
