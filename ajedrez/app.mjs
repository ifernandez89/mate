/**
 * Interfaz interactiva de Jaque Mate (PC-first, 2 Jugadores + IA Híbrida).
 */

import {
  ChessGame,
  FILES,
  RANKS,
  indexToSquare,
  pieceColor,
  squareToIndex,
} from './engine/chess-core.mjs';
import { ENGINE_PRESETS, HybridChessEngine } from './engine/engine-adapter.mjs';
import { getPieceSvg } from './pieces.mjs';
import { soundFx } from './sound.mjs';

const PROMO_LABELS = {
  q: 'Dama',
  r: 'Torre',
  b: 'Alfil',
  n: 'Caballo',
};

const STORAGE_KEY = 'jaque_mate_saved_game_v1';

const els = {
  board: document.getElementById('chess-board'),
  statusCard: document.getElementById('status-card'),
  statusIndicator: document.getElementById('status-indicator'),
  statusTitle: document.getElementById('status-title'),
  statusDetail: document.getElementById('status-detail'),

  engineBadge: document.getElementById('engine-badge'),
  engineBadgeText: document.getElementById('engine-badge-text'),
  hybridNote: document.getElementById('hybrid-note'),

  btnModeAi: document.getElementById('btn-mode-ai'),
  btnModePvp: document.getElementById('btn-mode-pvp'),
  aiOptions: document.getElementById('ai-options'),
  selectDifficulty: document.getElementById('select-difficulty'),
  btnPlayWhite: document.getElementById('btn-play-white'),
  btnPlayBlack: document.getElementById('btn-play-black'),

  btnRestart: document.getElementById('btn-restart'),
  btnUndo: document.getElementById('btn-undo'),
  btnHint: document.getElementById('btn-hint'),
  btnFlip: document.getElementById('btn-flip'),
  chkSound: document.getElementById('chk-sound'),
  chkEval: document.getElementById('chk-eval'),

  evalWrapper: document.getElementById('eval-wrapper'),
  evalFillWhite: document.getElementById('eval-fill-white'),
  evalScore: document.getElementById('eval-score'),

  stripTop: document.getElementById('strip-top'),
  stripBottom: document.getElementById('strip-bottom'),
  topSwatch: document.getElementById('top-swatch'),
  bottomSwatch: document.getElementById('bottom-swatch'),
  topName: document.getElementById('top-name'),
  bottomName: document.getElementById('bottom-name'),
  topTurnTag: document.getElementById('top-turn-tag'),
  bottomTurnTag: document.getElementById('bottom-turn-tag'),
  topCaptured: document.getElementById('top-captured'),
  bottomCaptured: document.getElementById('bottom-captured'),
  topAdv: document.getElementById('top-adv'),
  bottomAdv: document.getElementById('bottom-adv'),

  moveList: document.getElementById('move-list'),
  moveCounter: document.getElementById('move-counter'),

  promoModal: document.getElementById('promotion-modal'),
  promoChoices: document.getElementById('promotion-choices'),
  btnPromoCancel: document.getElementById('btn-promo-cancel'),
  dragGhost: document.getElementById('drag-ghost'),
};

const game = new ChessGame();

const ui = {
  mode: 'ai', // 'ai' | 'pvp'
  humanColor: 'w', // 'w' | 'b'
  difficulty: 'intermedio',
  flipped: false,
  selectedSq: -1,
  legalTargets: [],
  hintMove: null, // { from, to }
  pendingPromotion: null, // { from, to, color }
  aiThinking: false,
  hintThinking: false,
  generation: 0,
  lastEval: { scoreCp: 0, mateIn: null },
  drag: null, // { fromSq, piece, active, startX, startY }
};

const engine = new HybridChessEngine((status) => {
  if (status.state === 'loading') {
    els.engineBadge.className = 'engine-badge is-loading';
    els.engineBadgeText.textContent = 'Cargando Stockfish…';
    els.hybridNote.textContent = status.message;
  } else if (status.state === 'ready') {
    els.engineBadge.className = 'engine-badge is-stockfish';
    els.engineBadgeText.textContent = 'Stockfish UCI';
    els.hybridNote.textContent = status.message;
  } else if (status.state === 'error') {
    els.engineBadge.className = 'engine-badge';
    els.engineBadgeText.textContent = 'Motor Local JS (respaldo)';
    els.hybridNote.textContent = status.message;
  }
});

function isAiTurn() {
  return ui.mode === 'ai' && game.turn !== ui.humanColor && !game.getStatus().gameOver;
}

function canHumanInteract() {
  if (ui.pendingPromotion) return false;
  if (ui.aiThinking) return false;
  if (game.getStatus().gameOver) return false;
  if (ui.mode === 'ai' && game.turn !== ui.humanColor) return false;
  return true;
}

function clearSelection() {
  ui.selectedSq = -1;
  ui.legalTargets = [];
}

function saveGameState() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const payload = {
      version: 1,
      game: game.exportSnapshot(),
      mode: ui.mode,
      humanColor: ui.humanColor,
      difficulty: ui.difficulty,
      flipped: ui.flipped,
      soundEnabled: soundFx.enabled,
      evalVisible: !els.evalWrapper.hidden,
      lastEval: ui.lastEval,
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignorar errores de cuota o modo privado sin romper el tablero
  }
}

function loadGameState() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return false;
    const saved = JSON.parse(raw);
    if (!saved || typeof saved !== 'object') return false;

    if (saved.mode === 'ai' || saved.mode === 'pvp') ui.mode = saved.mode;
    if (saved.humanColor === 'w' || saved.humanColor === 'b') {
      ui.humanColor = saved.humanColor;
    }
    if (saved.difficulty && ENGINE_PRESETS[saved.difficulty]) {
      ui.difficulty = saved.difficulty;
    }
    if (typeof saved.flipped === 'boolean') ui.flipped = saved.flipped;
    if (typeof saved.soundEnabled === 'boolean') {
      soundFx.enabled = saved.soundEnabled;
    }
    if (typeof saved.evalVisible === 'boolean') {
      els.evalWrapper.hidden = !saved.evalVisible;
    }

    if (saved.game && !game.restoreSnapshot(saved.game)) {
      return false;
    }

    // Sincronizar controles visuales con el estado recuperado
    els.btnModeAi.classList.toggle('is-active', ui.mode === 'ai');
    els.btnModePvp.classList.toggle('is-active', ui.mode === 'pvp');
    els.aiOptions.hidden = ui.mode !== 'ai';
    els.selectDifficulty.value = ui.difficulty;
    els.btnPlayWhite.classList.toggle('is-active', ui.humanColor === 'w');
    els.btnPlayBlack.classList.toggle('is-active', ui.humanColor === 'b');
    els.chkSound.checked = soundFx.enabled;
    els.chkEval.checked = !els.evalWrapper.hidden;

    if (saved.lastEval && typeof saved.lastEval.scoreCp === 'number') {
      updateEvalBar(saved.lastEval.scoreCp, saved.lastEval.mateIn ?? null);
    }

    return true;
  } catch {
    return false;
  }
}

function updateEngineBadge() {
  const preset = ENGINE_PRESETS[ui.difficulty] || ENGINE_PRESETS.intermedio;
  if (ui.mode === 'pvp') {
    els.engineBadge.className = 'engine-badge';
    els.engineBadgeText.textContent = 'Modo 2 Jugadores';
    return;
  }

  if (preset.provider === 'stockfish') {
    const sfState = engine.getStockfishState();
    if (sfState === 'ready') {
      els.engineBadge.className = 'engine-badge is-stockfish';
      els.engineBadgeText.textContent = 'Stockfish UCI';
    } else if (sfState === 'loading') {
      els.engineBadge.className = 'engine-badge is-loading';
      els.engineBadgeText.textContent = 'Cargando Stockfish…';
    } else if (sfState === 'error') {
      els.engineBadge.className = 'engine-badge';
      els.engineBadgeText.textContent = 'Motor Local JS (respaldo)';
    } else {
      els.engineBadge.className = 'engine-badge is-stockfish';
      els.engineBadgeText.textContent = 'Stockfish (listo al jugar)';
    }
  } else {
    els.engineBadge.className = 'engine-badge';
    els.engineBadgeText.textContent = `Motor Local · ${preset.name}`;
  }
}

function updateEvalBar(scoreCp = 0, mateIn = null) {
  ui.lastEval = { scoreCp, mateIn };

  let whitePct = 50;
  let label = '0.0';

  if (mateIn !== null && mateIn !== undefined) {
    whitePct = mateIn >= 0 ? 98 : 2;
    label = `M${Math.abs(mateIn)}`;
  } else {
    const clamped = Math.max(-1000, Math.min(1000, scoreCp));
    whitePct = 50 + (clamped / 1000) * 46;
    const pawns = (scoreCp / 100).toFixed(1);
    label = scoreCp > 0 ? `+${pawns}` : pawns;
  }

  els.evalFillWhite.style.height = `${whitePct}%`;
  els.evalScore.textContent = label;
}

function renderPlayerStrips(status) {
  const topColor = ui.flipped ? 'w' : 'b';
  const bottomColor = ui.flipped ? 'b' : 'w';
  const { capturedByWhite, capturedByBlack, materialDiff } = game.getCapturedPieces();

  function labelFor(color) {
    const base = color === 'w' ? 'Blancas' : 'Negras';
    if (ui.mode === 'pvp') return base;
    if (color === ui.humanColor) return `${base} (Vos)`;
    const preset = ENGINE_PRESETS[ui.difficulty];
    return `${base} · IA (${preset.name})`;
  }

  els.topSwatch.className = `player-swatch ${topColor === 'w' ? 'swatch-white' : 'swatch-black'}`;
  els.bottomSwatch.className = `player-swatch ${bottomColor === 'w' ? 'swatch-white' : 'swatch-black'}`;
  els.topName.textContent = labelFor(topColor);
  els.bottomName.textContent = labelFor(bottomColor);

  const topActive = !status.gameOver && game.turn === topColor;
  const bottomActive = !status.gameOver && game.turn === bottomColor;
  els.stripTop.classList.toggle('is-active', topActive);
  els.stripBottom.classList.toggle('is-active', bottomActive);
  els.topTurnTag.hidden = !topActive;
  els.bottomTurnTag.hidden = !bottomActive;

  const topCaps = topColor === 'w' ? capturedByWhite : capturedByBlack;
  const bottomCaps = bottomColor === 'w' ? capturedByWhite : capturedByBlack;
  els.topCaptured.innerHTML = topCaps.map((p) => getPieceSvg(p)).join('');
  els.bottomCaptured.innerHTML = bottomCaps.map((p) => getPieceSvg(p)).join('');

  const topDiff = topColor === 'w' ? materialDiff : -materialDiff;
  const bottomDiff = bottomColor === 'w' ? materialDiff : -materialDiff;
  els.topAdv.textContent = topDiff > 0 ? `+${topDiff}` : '';
  els.bottomAdv.textContent = bottomDiff > 0 ? `+${bottomDiff}` : '';
}

function renderStatus(status) {
  const turnName = game.turn === 'w' ? 'Blancas' : 'Negras';

  if (status.gameOver) {
    els.statusCard.className = 'status-card status-gameover';
    els.statusIndicator.className = 'status-dot dot-gold';
    if (status.status === 'checkmate') {
      const winnerName = status.winner === 'w' ? 'Blancas' : 'Negras';
      els.statusTitle.textContent = `¡Jaque mate! Ganan las ${winnerName}`;
      els.statusDetail.textContent =
        'Partida finalizada. Pulsá "Reiniciar partida" para volver a jugar o "Deshacer" para revisar la última jugada.';
    } else {
      els.statusTitle.textContent = status.reason;
      els.statusDetail.textContent =
        'La partida terminó empatada según las reglas oficiales de ajedrez.';
    }
    return;
  }

  if (ui.aiThinking) {
    const preset = ENGINE_PRESETS[ui.difficulty];
    els.statusCard.className = 'status-card status-playing';
    els.statusIndicator.className = `status-dot ${game.turn === 'w' ? 'dot-white' : 'dot-black'}`;
    els.statusTitle.textContent = `La IA (${turnName}) está pensando…`;
    els.statusDetail.textContent =
      preset.provider === 'stockfish'
        ? 'Consultando motor híbrido (Stockfish UCI bajo demanda).'
        : `Calculando respuesta con motor local (${preset.name}).`;
    return;
  }

  if (status.inCheck) {
    els.statusCard.className = 'status-card status-check';
    els.statusIndicator.className = 'status-dot dot-danger';
    els.statusTitle.textContent = `¡Jaque! Turno de las ${turnName}`;
    els.statusDetail.textContent =
      'El rey está amenazado. Solo podés realizar jugadas que salven el jaque.';
    return;
  }

  els.statusCard.className = 'status-card status-playing';
  els.statusIndicator.className = `status-dot ${game.turn === 'w' ? 'dot-white' : 'dot-black'}`;
  els.statusTitle.textContent = `Turno de las ${turnName}`;
  els.statusDetail.textContent =
    ui.selectedSq >= 0
      ? `Casilla ${indexToSquare(ui.selectedSq)} seleccionada · ${ui.legalTargets.length} movimiento(s) legal(es).`
      : 'Hacé clic o arrastrá una pieza para moverla.';
}

function renderMoveHistory() {
  const total = game.history.length;
  els.moveCounter.textContent = total === 1 ? '1 jugada' : `${total} jugadas`;

  if (total === 0) {
    els.moveList.innerHTML = '<p class="history-empty">Todavía no hay jugadas.</p>';
    return;
  }

  const rows = [];
  for (let i = 0; i < total; i += 2) {
    const moveNumber = Math.floor(i / 2) + 1;
    const whiteEntry = game.history[i];
    const blackEntry = game.history[i + 1];
    const whiteLatest = i === total - 1 ? ' is-latest' : '';
    const blackLatest = i + 1 === total - 1 ? ' is-latest' : '';

    rows.push(
      `<div class="move-row">
        <span class="move-num">${moveNumber}.</span>
        <span class="move-san${whiteLatest}">${whiteEntry.san}</span>
        <span class="move-san${blackLatest}">${blackEntry ? blackEntry.san : ''}</span>
      </div>`
    );
  }

  els.moveList.innerHTML = rows.join('');
  els.moveList.scrollTop = els.moveList.scrollHeight;
}

function renderBoard() {
  const status = game.getStatus();
  const lastMove = game.getLastMove();
  const targetMap = new Map();
  for (const m of ui.legalTargets) {
    targetMap.set(m.to, m);
  }

  const fragment = document.createDocumentFragment();

  for (let viewRow = 0; viewRow < 8; viewRow++) {
    for (let viewCol = 0; viewCol < 8; viewCol++) {
      const boardRow = ui.flipped ? 7 - viewRow : viewRow;
      const boardCol = ui.flipped ? 7 - viewCol : viewCol;
      const sq = boardRow * 8 + boardCol;
      const piece = game.board[sq];
      const isLight = (boardRow + boardCol) % 2 === 0;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.sq = String(sq);
      btn.setAttribute('role', 'gridcell');
      btn.setAttribute('aria-label', `Casilla ${indexToSquare(sq)}`);

      const classes = ['square', isLight ? 'light' : 'dark'];
      if (lastMove && (sq === lastMove.move.from || sq === lastMove.move.to)) {
        classes.push('last-move');
      }
      if (sq === ui.selectedSq) {
        classes.push('selected');
      }
      if (ui.hintMove && (sq === ui.hintMove.from || sq === ui.hintMove.to)) {
        classes.push('hint-square');
      }
      if (status.checkedKingSq === sq) {
        classes.push('in-check');
      }

      const legalMove = targetMap.get(sq);
      if (legalMove) {
        if (legalMove.captured || legalMove.isEnPassant) {
          classes.push('legal-capture');
        } else {
          classes.push('legal-move');
        }
      }

      btn.className = classes.join(' ');

      if (viewCol === 0) {
        const rankSpan = document.createElement('span');
        rankSpan.className = 'coord coord-rank';
        rankSpan.textContent = RANKS[boardRow];
        btn.appendChild(rankSpan);
      }
      if (viewRow === 7) {
        const fileSpan = document.createElement('span');
        fileSpan.className = 'coord coord-file';
        fileSpan.textContent = FILES[boardCol];
        btn.appendChild(fileSpan);
      }

      if (piece) {
        const wrap = document.createElement('div');
        wrap.className = 'piece-wrap';
        wrap.innerHTML = getPieceSvg(piece);
        btn.appendChild(wrap);
      }

      fragment.appendChild(btn);
    }
  }

  els.board.replaceChildren(fragment);
  renderPlayerStrips(status);
  renderStatus(status);
  renderMoveHistory();

  els.btnUndo.disabled = game.history.length === 0 || ui.aiThinking;
  els.btnHint.disabled = status.gameOver || ui.aiThinking || ui.hintThinking;
  updateEngineBadge();
}

function playSoundForRecord(record, status) {
  if (status.gameOver) {
    soundFx.playGameOver(status.status === 'checkmate');
  } else if (status.inCheck) {
    soundFx.playCheck();
  } else if (record.move.castle) {
    soundFx.playCastle();
  } else if (record.move.captured || record.move.isEnPassant) {
    soundFx.playCapture();
  } else {
    soundFx.playMove();
  }
}

function openPromotionModal(from, to, color) {
  ui.pendingPromotion = { from, to, color };
  const choices = ['q', 'r', 'b', 'n'];
  els.promoChoices.innerHTML = choices
    .map((code) => {
      const pieceChar = color === 'w' ? code.toUpperCase() : code;
      return `<button type="button" class="promo-btn" data-promo="${code}">
        ${getPieceSvg(pieceChar)}
        <span>${PROMO_LABELS[code]}</span>
      </button>`;
    })
    .join('');
  els.promoModal.hidden = false;
}

function closePromotionModal() {
  ui.pendingPromotion = null;
  els.promoModal.hidden = true;
}

function commitMove(from, to, promotion = null) {
  const record = game.move(from, to, promotion);
  if (!record) return false;

  clearSelection();
  ui.hintMove = null;
  const status = game.getStatus();
  playSoundForRecord(record, status);

  if (status.status === 'checkmate') {
    updateEvalBar(status.winner === 'w' ? 30000 : -30000, status.winner === 'w' ? 0 : -0);
  } else if (status.gameOver) {
    updateEvalBar(0, null);
  }

  renderBoard();
  saveGameState();

  if (isAiTurn()) {
    scheduleAiMove();
  }

  return true;
}

function attemptHumanMove(from, to) {
  if (!canHumanInteract()) return false;
  const legalFrom = game.getLegalMoves(from);
  const matching = legalFrom.filter((m) => m.to === to);
  if (matching.length === 0) return false;

  if (matching.some((m) => m.promotion)) {
    openPromotionModal(from, to, game.turn);
    return true;
  }

  return commitMove(from, to);
}

function selectSquare(sq) {
  if (!canHumanInteract()) return;

  // Si ya hay una casilla seleccionada y hacemos clic en un destino legal -> mover
  if (ui.selectedSq >= 0) {
    if (sq === ui.selectedSq) {
      clearSelection();
      renderBoard();
      return;
    }
    if (ui.legalTargets.some((m) => m.to === sq)) {
      attemptHumanMove(ui.selectedSq, sq);
      return;
    }
  }

  // Seleccionar una pieza propia
  const piece = game.board[sq];
  if (piece && pieceColor(piece) === game.turn) {
    ui.selectedSq = sq;
    ui.legalTargets = game.getLegalMoves(sq);
    renderBoard();
  } else {
    clearSelection();
    renderBoard();
  }
}

async function scheduleAiMove() {
  if (!isAiTurn()) return;
  const gen = ++ui.generation;
  ui.aiThinking = true;
  renderBoard();

  // Pausa breve para que la jugada humana se vea con naturalidad
  await new Promise((resolve) => setTimeout(resolve, 180));
  if (gen !== ui.generation || !isAiTurn()) {
    ui.aiThinking = false;
    renderBoard();
    return;
  }

  try {
    const result = await engine.getBestMove(game.fen, ui.difficulty);
    if (gen !== ui.generation) return;

    ui.aiThinking = false;

    if (result) {
      updateEvalBar(result.scoreCp ?? 0, result.mateIn ?? null);
    }

    if (result && result.bestMove) {
      const from = squareToIndex(result.bestMove.slice(0, 2));
      const to = squareToIndex(result.bestMove.slice(2, 4));
      const promo = result.bestMove.length >= 5 ? result.bestMove[4] : null;
      commitMove(from, to, promo);
    } else {
      renderBoard();
    }
  } catch (err) {
    console.error('Error al calcular jugada IA:', err);
    ui.aiThinking = false;
    renderBoard();
  }
}

async function requestHint() {
  if (ui.aiThinking || ui.hintThinking || game.getStatus().gameOver) return;
  const gen = ui.generation;
  ui.hintThinking = true;
  els.btnHint.disabled = true;
  els.btnHint.textContent = '💡 Calculando…';

  try {
    const preferSf = ui.difficulty === 'maestro';
    const result = await engine.getHint(game.fen, preferSf);
    if (gen !== ui.generation) return;

    if (result && result.bestMove) {
      ui.hintMove = {
        from: squareToIndex(result.bestMove.slice(0, 2)),
        to: squareToIndex(result.bestMove.slice(2, 4)),
      };
      updateEvalBar(result.scoreCp ?? 0, result.mateIn ?? null);
    }
  } finally {
    ui.hintThinking = false;
    els.btnHint.textContent = '💡 Pista';
    renderBoard();
  }
}

function restartGame() {
  ui.generation++;
  ui.aiThinking = false;
  ui.hintThinking = false;
  ui.hintMove = null;
  closePromotionModal();
  clearSelection();
  game.reset();
  updateEvalBar(0, null);
  saveGameState();
  renderBoard();

  if (isAiTurn()) {
    scheduleAiMove();
  }
}

function undoLastMove() {
  if (ui.aiThinking || game.history.length === 0) return;
  ui.generation++;
  closePromotionModal();
  clearSelection();
  ui.hintMove = null;

  if (ui.mode === 'ai') {
    // Deshacer la respuesta de la IA + la jugada propia para devolver el turno al humano
    if (game.turn === ui.humanColor && game.history.length >= 2) {
      game.undo();
      game.undo();
    } else {
      game.undo();
    }
  } else {
    game.undo();
  }

  saveGameState();
  renderBoard();

  if (isAiTurn()) {
    scheduleAiMove();
  }
}

/* ===========================
 * Eventos de ratón / arrastrar
 * =========================== */

function getSquareElementFromPoint(x, y) {
  const target = document.elementFromPoint(x, y);
  return target ? target.closest('.square') : null;
}

els.board.addEventListener('pointerdown', (event) => {
  if (event.button !== 0 || !canHumanInteract()) return;
  const sqEl = event.target.closest('.square');
  if (!sqEl) return;

  const sq = Number(sqEl.dataset.sq);
  const piece = game.board[sq];

  // Si hacemos clic en un destino legal de una pieza ya seleccionada, resolver por clic directo
  if (ui.selectedSq >= 0 && ui.legalTargets.some((m) => m.to === sq)) {
    attemptHumanMove(ui.selectedSq, sq);
    return;
  }

  // Si hay una pieza propia, preparar posible arrastre + selección inmediata
  if (piece && pieceColor(piece) === game.turn) {
    ui.selectedSq = sq;
    ui.legalTargets = game.getLegalMoves(sq);
    ui.drag = {
      fromSq: sq,
      piece,
      active: false,
      startX: event.clientX,
      startY: event.clientY,
      lastHoverEl: null,
    };
    renderBoard();
    return;
  }

  // Clic en casilla vacía o pieza rival fuera de destinos legales
  selectSquare(sq);
});

window.addEventListener('pointermove', (event) => {
  if (!ui.drag) return;
  const dx = event.clientX - ui.drag.startX;
  const dy = event.clientY - ui.drag.startY;

  if (!ui.drag.active && Math.hypot(dx, dy) > 6) {
    ui.drag.active = true;
    els.dragGhost.innerHTML = getPieceSvg(ui.drag.piece);
    els.dragGhost.hidden = false;
    const srcEl = els.board.querySelector(`[data-sq="${ui.drag.fromSq}"]`);
    srcEl?.classList.add('dragging-source');
  }

  if (ui.drag.active) {
    els.dragGhost.style.left = `${event.clientX}px`;
    els.dragGhost.style.top = `${event.clientY}px`;

    const overEl = getSquareElementFromPoint(event.clientX, event.clientY);
    if (ui.drag.lastHoverEl && ui.drag.lastHoverEl !== overEl) {
      ui.drag.lastHoverEl.classList.remove('drag-over');
    }
    if (overEl && ui.legalTargets.some((m) => m.to === Number(overEl.dataset.sq))) {
      overEl.classList.add('drag-over');
      ui.drag.lastHoverEl = overEl;
    } else {
      ui.drag.lastHoverEl = null;
    }
  }
});

window.addEventListener('pointerup', (event) => {
  if (!ui.drag) return;
  const drag = ui.drag;
  ui.drag = null;

  if (drag.lastHoverEl) {
    drag.lastHoverEl.classList.remove('drag-over');
  }
  els.dragGhost.hidden = true;
  els.dragGhost.innerHTML = '';

  const srcEl = els.board.querySelector(`[data-sq="${drag.fromSq}"]`);
  srcEl?.classList.remove('dragging-source');

  if (drag.active) {
    const dropEl = getSquareElementFromPoint(event.clientX, event.clientY);
    if (dropEl) {
      const targetSq = Number(dropEl.dataset.sq);
      if (targetSq !== drag.fromSq && ui.legalTargets.some((m) => m.to === targetSq)) {
        attemptHumanMove(drag.fromSq, targetSq);
        return;
      }
    }
    renderBoard();
  }
});

/* ===========================
 * Controles del panel lateral
 * =========================== */

els.btnModeAi.addEventListener('click', () => {
  if (ui.mode === 'ai') return;
  ui.mode = 'ai';
  els.btnModeAi.classList.add('is-active');
  els.btnModePvp.classList.remove('is-active');
  els.aiOptions.hidden = false;
  ui.flipped = ui.humanColor === 'b';
  restartGame();
});

els.btnModePvp.addEventListener('click', () => {
  if (ui.mode === 'pvp') return;
  ui.mode = 'pvp';
  els.btnModePvp.classList.add('is-active');
  els.btnModeAi.classList.remove('is-active');
  els.aiOptions.hidden = true;
  ui.flipped = false;
  restartGame();
});

els.selectDifficulty.addEventListener('change', () => {
  ui.difficulty = els.selectDifficulty.value;
  updateEngineBadge();
  saveGameState();

  if (ui.difficulty === 'maestro' && engine.getStockfishState() === 'idle') {
    // Precarga asíncrona en segundo plano al elegir Maestro
    engine.preloadStockfish().then(() => updateEngineBadge());
  }

  renderBoard();
});

els.btnPlayWhite.addEventListener('click', () => {
  if (ui.humanColor === 'w') return;
  ui.humanColor = 'w';
  ui.flipped = false;
  els.btnPlayWhite.classList.add('is-active');
  els.btnPlayBlack.classList.remove('is-active');
  restartGame();
});

els.btnPlayBlack.addEventListener('click', () => {
  if (ui.humanColor === 'b') return;
  ui.humanColor = 'b';
  ui.flipped = true;
  els.btnPlayBlack.classList.add('is-active');
  els.btnPlayWhite.classList.remove('is-active');
  restartGame();
});

els.btnRestart.addEventListener('click', restartGame);
els.btnUndo.addEventListener('click', undoLastMove);
els.btnHint.addEventListener('click', requestHint);

els.btnFlip.addEventListener('click', () => {
  ui.flipped = !ui.flipped;
  saveGameState();
  renderBoard();
});

els.chkSound.addEventListener('change', () => {
  soundFx.enabled = els.chkSound.checked;
  saveGameState();
});

els.chkEval.addEventListener('change', () => {
  els.evalWrapper.hidden = !els.chkEval.checked;
  saveGameState();
});

els.promoChoices.addEventListener('click', (event) => {
  const btn = event.target.closest('[data-promo]');
  if (!btn || !ui.pendingPromotion) return;
  const { from, to } = ui.pendingPromotion;
  const promo = btn.dataset.promo;
  closePromotionModal();
  commitMove(from, to, promo);
});

els.btnPromoCancel.addEventListener('click', () => {
  closePromotionModal();
  renderBoard();
});

els.promoModal.addEventListener('click', (event) => {
  if (event.target === els.promoModal) {
    closePromotionModal();
    renderBoard();
  }
});

// Atajos de teclado en PC
window.addEventListener('keydown', (event) => {
  if (event.target.matches('input, select, textarea')) return;

  if (event.key === 'Escape') {
    if (ui.pendingPromotion) {
      closePromotionModal();
    } else {
      clearSelection();
      ui.hintMove = null;
    }
    renderBoard();
    return;
  }

  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
    event.preventDefault();
    undoLastMove();
    return;
  }

  if (event.ctrlKey || event.metaKey || event.altKey) return;

  const key = event.key.toLowerCase();
  if (key === 'u') undoLastMove();
  else if (key === 'f') {
    ui.flipped = !ui.flipped;
    saveGameState();
    renderBoard();
  } else if (key === 'h') {
    requestHint();
  }
});

// Restaurar partida guardada en localStorage (si existe) y renderizar
loadGameState();
renderBoard();
if (isAiTurn()) {
  scheduleAiMove();
}
