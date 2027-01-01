import { Chess } from "../vendor/chess.js/chess.js";
import { Engine } from "./engine.js";
import { pieceSvg } from "./pieces.js";
import {
  ELO_MAX,
  ELO_MIN,
  pickApproximateMove,
  strengthForElo,
  uciFromMove,
} from "./strength.js";

const FILES = ["a", "b", "c", "d", "e", "f", "g", "h"];

const homeEl = document.getElementById("home");
const gameEl = document.getElementById("game");
const slider = document.getElementById("elo-slider");
const eloReadout = document.getElementById("elo-readout");
const playBtn = document.getElementById("play-btn");
const boardEl = document.getElementById("board");
const movesEl = document.getElementById("moves");
const statusEl = document.getElementById("game-status");
const titleEl = document.getElementById("game-title");
const thinkEl = document.getElementById("think");
const promoEl = document.getElementById("promo");
const resultEl = document.getElementById("result");
const resultTitle = document.getElementById("result-title");
const resultDetail = document.getElementById("result-detail");

const engine = new Engine();

const state = {
  elo: 1500,
  chess: new Chess(),
  playerColor: "w",
  flipped: false,
  selected: null,
  lastMove: null,
  thinking: false,
  over: false,
  generation: 0,
  pendingPromotion: null,
  drag: null,
};

function currentElo() {
  const value = Number(slider.value);
  if (!Number.isFinite(value)) return 1500;
  return Math.min(ELO_MAX, Math.max(ELO_MIN, Math.round(value)));
}

function setElo(value) {
  const elo = Math.min(ELO_MAX, Math.max(ELO_MIN, Math.round(value)));
  slider.value = String(elo);
  eloReadout.textContent = String(elo);
}

function eloFromPointer(clientX) {
  const rect = slider.getBoundingClientRect();
  const thumb = 28;
  const usable = Math.max(1, rect.width - thumb);
  const x = Math.min(usable, Math.max(0, clientX - rect.left - thumb / 2));
  return ELO_MIN + (x / usable) * (ELO_MAX - ELO_MIN);
}

let sliding = false;

function onSliderPointerDown(event) {
  sliding = true;
  slider.setPointerCapture(event.pointerId);
  setElo(eloFromPointer(event.clientX));
  event.preventDefault();
}

function onSliderPointerMove(event) {
  if (!sliding) return;
  setElo(eloFromPointer(event.clientX));
  event.preventDefault();
}

function onSliderPointerUp(event) {
  if (!sliding) return;
  sliding = false;
  if (slider.hasPointerCapture?.(event.pointerId)) {
    slider.releasePointerCapture(event.pointerId);
  }
}

function showHome() {
  state.generation += 1;
  state.thinking = false;
  engine.stop();
  hideResult();
  hidePromo();
  gameEl.hidden = true;
  gameEl.classList.add("hidden");
  homeEl.hidden = false;
  homeEl.classList.remove("hidden");
}

function showGame() {
  homeEl.hidden = true;
  homeEl.classList.add("hidden");
  gameEl.hidden = false;
  gameEl.classList.remove("hidden");
}

function hideResult() {
  resultEl.hidden = true;
  resultEl.classList.add("hidden");
}

function showResult(title, detail) {
  resultTitle.textContent = title;
  resultDetail.textContent = detail;
  resultEl.hidden = false;
  resultEl.classList.remove("hidden");
}

function hidePromo() {
  promoEl.hidden = true;
  promoEl.classList.add("hidden");
  promoEl.innerHTML = "";
  state.pendingPromotion = null;
}

function orientationColor() {
  return state.flipped
    ? state.playerColor === "w"
      ? "b"
      : "w"
    : state.playerColor;
}

function squareAt(fileIndex, rankIndex) {
  const bottomIsWhite = orientationColor() === "w";
  const file = bottomIsWhite ? fileIndex : 7 - fileIndex;
  const rank = bottomIsWhite ? 7 - rankIndex : rankIndex;
  return FILES[file] + (rank + 1);
}

function findKingSquare(color) {
  const board = state.chess.board();
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const piece = board[r][f];
      if (piece && piece.type === "k" && piece.color === color) {
        return FILES[f] + (8 - r);
      }
    }
  }
  return null;
}

function legalFrom(square) {
  return state.chess.moves({ square, verbose: true });
}

function isPlayerTurn() {
  return !state.over && !state.thinking && state.chess.turn() === state.playerColor;
}

function setStatus(text) {
  statusEl.textContent = text;
}

function setThinking(on) {
  state.thinking = on;
  thinkEl.hidden = !on;
  if (on) setStatus("Engine is thinking");
}

function renderMoves() {
  const history = state.chess.history();
  movesEl.innerHTML = "";
  for (let i = 0; i < history.length; i += 2) {
    const li = document.createElement("li");
    const num = document.createElement("span");
    num.textContent = i / 2 + 1 + ".";
    li.appendChild(num);
    li.appendChild(document.createTextNode(history[i]));
    if (history[i + 1]) {
      li.appendChild(document.createTextNode(" " + history[i + 1]));
    }
    movesEl.appendChild(li);
  }
  movesEl.scrollTop = movesEl.scrollHeight;
}

function renderBoard() {
  const chess = state.chess;
  const selectedMoves = state.selected ? legalFrom(state.selected) : [];
  const targets = new Map(selectedMoves.map((m) => [m.to, m]));
  const checkSquare = chess.isCheck() ? findKingSquare(chess.turn()) : null;
  const last = state.lastMove;
  const bottom = orientationColor();

  boardEl.innerHTML = "";
  for (let rankIndex = 0; rankIndex < 8; rankIndex++) {
    for (let fileIndex = 0; fileIndex < 8; fileIndex++) {
      const square = squareAt(fileIndex, rankIndex);
      const file = square[0];
      const rank = square[1];
      const piece = chess.get(square);
      const isLight = (FILES.indexOf(file) + Number(rank)) % 2 === 0;
      const el = document.createElement("div");
      el.className = "square " + (isLight ? "light" : "dark");
      el.dataset.square = square;
      el.setAttribute("role", "gridcell");

      if (last && (last.from === square || last.to === square)) el.classList.add("last");
      if (state.selected === square) el.classList.add("selected");
      if (checkSquare === square) el.classList.add("check");

      const target = targets.get(square);
      if (target) {
        if (target.captured || target.isEnPassant()) el.classList.add("capture");
        const hint = document.createElement("span");
        hint.className = "hint";
        el.appendChild(hint);
      }

      if (piece) {
        const pieceEl = document.createElement("div");
        pieceEl.className = "piece";
        pieceEl.innerHTML = pieceSvg(piece.type, piece.color);
        el.appendChild(pieceEl);
      }

      const showFile = rankIndex === 7;
      const showRank = fileIndex === 0;
      if (showRank) {
        const rankLabel = document.createElement("span");
        rankLabel.className = "coord rank";
        rankLabel.textContent = rank;
        el.appendChild(rankLabel);
      }
      if (showFile) {
        const fileLabel = document.createElement("span");
        fileLabel.className = "coord file";
        fileLabel.textContent = file;
        el.appendChild(fileLabel);
      }

      boardEl.appendChild(el);
    }
  }

  void bottom;
}

function renderGame() {
  titleEl.textContent =
    "You vs " +
    state.elo +
    " · " +
    (state.playerColor === "w" ? "White" : "Black");
  renderBoard();
  renderMoves();
  if (state.over) return;
  if (state.thinking) {
    setStatus("Engine is thinking");
  } else if (state.chess.turn() === state.playerColor) {
    setStatus(state.chess.isCheck() ? "Your move — check" : "Your move");
  } else {
    setStatus("Engine to move");
  }
}

function gameResult() {
  const chess = state.chess;
  if (chess.isCheckmate()) {
    const winner = chess.turn() === "w" ? "b" : "w";
    if (winner === state.playerColor) {
      return { title: "You win", detail: "Checkmate" };
    }
    return { title: "You lose", detail: "Checkmate" };
  }
  if (chess.isStalemate()) return { title: "Draw", detail: "Stalemate" };
  if (chess.isThreefoldRepetition()) {
    return { title: "Draw", detail: "Threefold repetition" };
  }
  if (chess.isInsufficientMaterial()) {
    return { title: "Draw", detail: "Insufficient material" };
  }
  if (chess.isDrawByFiftyMoves()) {
    return { title: "Draw", detail: "Fifty-move rule" };
  }
  if (chess.isDraw()) return { title: "Draw", detail: "Draw" };
  return null;
}

function finishIfOver() {
  const result = gameResult();
  if (!result) return false;
  state.over = true;
  state.thinking = false;
  thinkEl.hidden = true;
  setStatus(result.detail);
  renderGame();
  showResult(result.title, result.detail);
  return true;
}

function applyMove(move) {
  const played = state.chess.move(move);
  if (!played) return false;
  state.lastMove = { from: played.from, to: played.to };
  state.selected = null;
  hidePromo();
  renderGame();
  return true;
}

function needsPromotion(from, to) {
  const piece = state.chess.get(from);
  if (!piece || piece.type !== "p") return false;
  const rank = to[1];
  return (piece.color === "w" && rank === "8") || (piece.color === "b" && rank === "1");
}

function openPromotion(from, to) {
  state.pendingPromotion = { from, to };
  promoEl.innerHTML = "";
  for (const type of ["q", "r", "b", "n"]) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.setAttribute("aria-label", "Promote to " + type);
    btn.innerHTML = pieceSvg(type, state.playerColor);
    btn.addEventListener("click", () => {
      const pending = state.pendingPromotion;
      hidePromo();
      if (!pending) return;
      if (applyMove({ from: pending.from, to: pending.to, promotion: type })) {
        afterPlayerMove();
      }
    });
    promoEl.appendChild(btn);
  }
  promoEl.hidden = false;
  promoEl.classList.remove("hidden");
}

function tryPlayerMove(from, to) {
  if (!isPlayerTurn()) return false;
  const legal = legalFrom(from).filter((m) => m.to === to);
  if (!legal.length) return false;
  if (needsPromotion(from, to)) {
    openPromotion(from, to);
    return true;
  }
  if (applyMove({ from, to })) {
    afterPlayerMove();
    return true;
  }
  return false;
}

function afterPlayerMove() {
  if (finishIfOver()) return;
  requestEngineMove();
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function naturalDelay() {
  return 380 + Math.floor(Math.random() * 420);
}

async function requestEngineMove() {
  if (state.over) return;
  if (state.chess.turn() === state.playerColor) return;

  const gen = state.generation;
  setThinking(true);
  renderGame();
  const started = Date.now();

  try {
    await engine.start();
    if (gen !== state.generation) return;

    const strength = strengthForElo(state.elo);
    const search = await engine.search(state.chess.fen(), strength);
    if (gen !== state.generation) return;

    const legal = state.chess.moves({ verbose: true });
    const legalUci = legal.map(uciFromMove);
    let uci = search.bestmove;

    if (strength.band === "approx") {
      uci = pickApproximateMove(
        strength,
        legalUci,
        search.lines,
        search.bestmove,
        Math.random,
      );
    }

    if (!uci || uci === "(none)" || !legalUci.includes(uci)) {
      uci = legalUci[0];
    }

    const wait = naturalDelay() - (Date.now() - started);
    if (wait > 0) await sleep(wait);
    if (gen !== state.generation) return;

    const from = uci.slice(0, 2);
    const to = uci.slice(2, 4);
    const promotion = uci[4];
    applyMove(promotion ? { from, to, promotion } : { from, to });
    setThinking(false);
    if (!finishIfOver()) renderGame();
  } catch (err) {
    if (gen !== state.generation) return;
    setThinking(false);
    setStatus("Engine failed to move");
    console.error(err);
  }
}

function startGame() {
  state.elo = currentElo();
  state.chess = new Chess();
  state.playerColor = Math.random() < 0.5 ? "w" : "b";
  state.flipped = false;
  state.selected = null;
  state.lastMove = null;
  state.over = false;
  state.thinking = false;
  state.generation += 1;
  hidePromo();
  hideResult();
  showGame();
  renderGame();
  engine.start().catch((err) => {
    setStatus("Could not load Stockfish");
    console.error(err);
  });
  if (state.playerColor === "b") requestEngineMove();
}

function squareFromPoint(x, y) {
  const el = document.elementFromPoint(x, y);
  const square = el && el.closest ? el.closest(".square") : null;
  return square ? square.dataset.square : null;
}

function onPointerDown(event) {
  if (!isPlayerTurn() || state.pendingPromotion) return;
  const square = event.target.closest(".square")?.dataset.square;
  if (!square) return;
  const piece = state.chess.get(square);

  if (state.selected && tryPlayerMove(state.selected, square)) {
    event.preventDefault();
    return;
  }

  if (piece && piece.color === state.playerColor) {
    state.selected = square;
    state.drag = {
      from: square,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      moved: false,
      ghost: null,
      html: pieceSvg(piece.type, piece.color),
    };
    boardEl.setPointerCapture(event.pointerId);
    renderBoard();
    event.preventDefault();
    return;
  }

  state.selected = null;
  renderBoard();
}

function onPointerMove(event) {
  const drag = state.drag;
  if (!drag || event.pointerId !== drag.pointerId) return;
  const dx = event.clientX - drag.startX;
  const dy = event.clientY - drag.startY;
  if (!drag.moved && dx * dx + dy * dy < 36) return;
  drag.moved = true;
  if (!drag.ghost) {
    drag.ghost = document.createElement("div");
    drag.ghost.className = "drag-ghost";
    drag.ghost.innerHTML = drag.html;
    document.body.appendChild(drag.ghost);
  }
  drag.ghost.style.left = event.clientX + "px";
  drag.ghost.style.top = event.clientY + "px";
}

function clearDrag() {
  if (state.drag?.ghost) state.drag.ghost.remove();
  state.drag = null;
}

function onPointerUp(event) {
  const drag = state.drag;
  if (!drag || event.pointerId !== drag.pointerId) return;
  const target = squareFromPoint(event.clientX, event.clientY);
  const moved = drag.moved;
  const from = drag.from;
  clearDrag();

  if (moved && target && target !== from) {
    if (!tryPlayerMove(from, target)) {
      state.selected = from;
      renderBoard();
    }
    return;
  }

  state.selected = from;
  renderBoard();
}

slider.addEventListener("input", () => {
  eloReadout.textContent = String(currentElo());
});
slider.addEventListener("change", () => {
  eloReadout.textContent = String(currentElo());
});
slider.addEventListener("pointerdown", onSliderPointerDown);
slider.addEventListener("pointermove", onSliderPointerMove);
slider.addEventListener("pointerup", onSliderPointerUp);
slider.addEventListener("pointercancel", onSliderPointerUp);

playBtn.addEventListener("click", startGame);
document.getElementById("home-btn").addEventListener("click", showHome);
document.getElementById("new-btn").addEventListener("click", startGame);
document.getElementById("result-new").addEventListener("click", startGame);
document.getElementById("result-home").addEventListener("click", showHome);
document.getElementById("flip-btn").addEventListener("click", () => {
  state.flipped = !state.flipped;
  renderBoard();
});
document.getElementById("resign-btn").addEventListener("click", () => {
  if (state.over) return;
  state.generation += 1;
  engine.stop();
  state.over = true;
  setThinking(false);
  setStatus("You resigned");
  showResult("You lose", "Resignation");
});

boardEl.addEventListener("pointerdown", onPointerDown);
boardEl.addEventListener("pointermove", onPointerMove);
boardEl.addEventListener("pointerup", onPointerUp);
boardEl.addEventListener("pointercancel", () => {
  clearDrag();
  renderBoard();
});

eloReadout.textContent = String(currentElo());
engine.start().catch(() => {});
