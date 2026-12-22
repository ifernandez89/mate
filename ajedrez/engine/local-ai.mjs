/**
 * Motor local liviano de ajedrez (Negamax + Alfa-Beta + Quiescence + PeSTO + Libro de aperturas).
 * Cero dependencias externas (~15 KB). Funciona en Web Worker, navegador y Node.js.
 */

import {
  generateLegalMoves,
  isInsufficientMaterial,
  isKingInCheck,
  makeMoveInPlace,
  moveToUci,
  parseFEN,
  serializeFEN,
  unmakeMoveInPlace,
} from './chess-core.mjs';

const MATE_SCORE = 30000;
const INF = 100000;

// Valores de piezas en centipeones (fase medio juego / final - estilo PeSTO)
const MG_VALUE = { p: 82, n: 337, b: 365, r: 477, q: 1025, k: 0 };
const EG_VALUE = { p: 94, n: 281, b: 297, r: 512, q: 936, k: 0 };
const GAME_PHASE_INC = { p: 0, n: 1, b: 1, r: 2, q: 4, k: 0 };

// Tablas pieza-casilla PeSTO (desde perspectiva de Blancas: índice 0 = a8 ... 63 = h1)
const MG_PST = {
  p: [
      0,   0,   0,   0,   0,   0,   0,   0,
     98, 134,  61,  95,  68, 126,  34, -11,
     -6,   7,  26,  31,  65,  56,  25, -20,
    -14,  13,   6,  21,  23,  12,  17, -23,
    -27,  -2,  -5,  12,  17,   6,  10, -25,
    -26,  -4,  -4, -10,   3,   3,  33, -12,
    -35,  -1, -20, -23, -15,  24,  38, -22,
      0,   0,   0,   0,   0,   0,   0,   0,
  ],
  n: [
   -167, -89, -34, -49,  61, -97, -15,-107,
    -73, -41,  72,  36,  23,  62,   7, -17,
    -47,  60,  37,  65,  84, 129,  73,  44,
     -9,  17,  19,  53,  37,  69,  18,  22,
    -13,   4,  16,  13,  28,  19,  21,  -8,
    -23,  -9,  12,  10,  19,  17,  25, -16,
    -29, -53, -12,  -3,  -1,  18, -14, -19,
   -105, -21, -58, -33, -17, -28, -19, -23,
  ],
  b: [
    -29,   4, -82, -37, -25, -42,   7,  -8,
    -26,  16, -18, -13,  30,  59,  18, -47,
    -16,  37,  43,  40,  35,  50,  37,  -2,
     -4,   5,  19,  50,  37,  37,   7,  -2,
     -6,  13,  13,  26,  34,  12,  10,   4,
      0,  15,  15,  15,  14,  27,  18,  10,
      4,  15,  16,   0,   7,  21,  33,   1,
    -33,  -3, -14, -21, -13, -12, -39, -21,
  ],
  r: [
     32,  42,  32,  51,  63,   9,  31,  43,
     27,  32,  58,  62,  80,  67,  26,  44,
     -5,  19,  26,  36,  17,  45,  61,  16,
    -24, -11,   7,  26,  24,  35,  -8, -20,
    -36, -26, -12,  -1,   9,  -7,   6, -23,
    -45, -25, -16, -17,   3,   0,  -5, -33,
    -44, -16, -20,  -9,  -1,  11,  -6, -71,
    -19, -13,   1,  17,  16,   7, -37, -26,
  ],
  q: [
    -28,   0,  29,  12,  59,  44,  43,  45,
    -24, -39,  -5,   1, -16,  57,  28,  54,
    -13, -17,   7,   8,  29,  56,  47,  57,
    -27, -27, -16, -16,  -1,  17,  -2,   1,
     -9, -26,  -9, -10,  -2,  -4,   3,  -3,
    -14,   2, -11,  -2,  -5,   2,  14,   5,
    -35,  -8,  11,   2,   8,  15,  -3,   1,
     -1, -18,  -9,  10, -15, -25, -31, -50,
  ],
  k: [
    -65,  23,  16, -15, -56, -34,   2,  13,
     29,  -1, -20,  -7,  -8,  -4, -38, -29,
     -9,  24,   2, -16, -20,   6,  22, -22,
    -17, -20, -12, -27, -30, -25, -14, -36,
    -49,  -1, -27, -39, -46, -44, -33, -51,
    -14, -14, -22, -46, -44, -30, -15, -27,
      1,   7,  -8, -64, -43, -16,   9,   8,
    -15,  36,  12, -54,   8, -28,  24,  14,
  ],
};

const EG_PST = {
  p: [
      0,   0,   0,   0,   0,   0,   0,   0,
    178, 173, 158, 134, 147, 132, 165, 187,
     94, 100,  85,  67,  56,  53,  82,  84,
     32,  24,  13,   5,  -2,   4,  17,  17,
     13,   9,  -3,  -7,  -7,  -8,   3,  -1,
      4,   7,  -6,   1,   0,  -5,  -1,  -8,
     13,   8,   8,  10,  13,   0,   2,  -7,
      0,   0,   0,   0,   0,   0,   0,   0,
  ],
  n: [
    -58, -38, -13, -28, -31, -27, -63, -99,
    -25,  -8, -25,  -2,  -9, -25, -24, -52,
    -24, -20,  10,   9,  -1,  -9, -19, -41,
    -17,   3,  22,  22,  22,  11,   8, -18,
    -18,  -6,  16,  25,  16,  17,   4, -18,
    -23,  -3,  -1,  15,  10,  -3, -20, -22,
    -42, -20, -10,  -5,  -2, -20, -23, -44,
    -29, -51, -23, -15, -22, -18, -50, -64,
  ],
  b: [
    -14, -21, -11,  -8,  -7,  -9, -17, -24,
     -8,  -4,   7, -12,  -3, -13,  -4, -14,
      2,  -8,   0,  -1,  -2,   6,   0,   4,
     -3,   9,  12,   9,  14,  10,   3,   2,
     -6,   3,  13,  19,   7,  10,  -3,  -9,
    -12,  -3,   8,  10,  13,   3,  -7, -15,
    -14, -18,  -7,  -1,   4,  -9, -15, -27,
    -23,  -9, -23,  -5,  -9, -16,  -5, -17,
  ],
  r: [
     13,  10,  18,  15,  12,  12,   8,   5,
     11,  13,  13,  11,  -3,   3,   8,   3,
      7,   7,   7,   5,   4,  -3,  -5,  -3,
      4,   3,  13,   1,   2,   1,  -1,   2,
      3,   5,   8,   4,  -5,  -6,  -8, -11,
     -4,   0,  -5,  -1,  -7, -12,  -8, -16,
     -6,  -6,   0,   2,  -9,  -9, -11,  -3,
     -9,   2,   3,  -1,  -5, -13,   4, -20,
  ],
  q: [
     -9,  22,  22,  27,  27,  19,  10,  20,
    -17,  20,  32,  41,  58,  25,  30,   0,
    -20,   6,   9,  49,  47,  35,  19,   9,
      3,  22,  24,  45,  57,  40,  57,  36,
    -18,  28,  19,  47,  31,  34,  39,  23,
    -16, -27,  15,   6,   9,  17,  10,   5,
    -22, -23, -30, -16, -16, -23, -36, -32,
    -33, -28, -22, -43,  -5, -32, -20, -41,
  ],
  k: [
    -74, -35, -18, -18, -11,  15,   4, -17,
    -12,  17,  14,  17,  17,  38,  23,  11,
     10,  17,  23,  15,  20,  45,  44,  13,
     -8,  22,  24,  27,  26,  33,  26,   3,
    -18,  -4,  21,  24,  27,  23,   9, -11,
    -19,  -3,  11,  21,  23,  16,   7,  -9,
    -27, -11,   4,  13,  14,   4,  -5, -17,
    -53, -34, -21, -11, -28, -14, -24, -43,
  ],
};

// Libro compacto de aperturas clásicas (clave = parte 0..2 del FEN: tablero + turno + enroque)
const OPENING_BOOK = {
  // Posición inicial
  'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq': ['e2e4', 'd2d4', 'g1f3', 'c2c4'],
  // Respuestas a 1. e4
  'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq': ['e7e5', 'c7c5', 'e7e6', 'c7c6'],
  // 1. e4 e5
  'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq': ['g1f3', 'f1c4', 'b1c3'],
  // 1. e4 e5 2. Nf3
  'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq': ['b8c6', 'g8f6'],
  // 1. e4 e5 2. Nf3 Nc6
  'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq': ['f1b5', 'f1c4', 'd2d4'],
  // Italiana: 1. e4 e5 2. Nf3 Nc6 3. Bc4
  'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq': ['f8c5', 'g8f6'],
  // Ruy López: 1. e4 e5 2. Nf3 Nc6 3. Bb5
  'r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq': ['a7a6', 'g8f6'],
  // Siciliana: 1. e4 c5
  'rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq': ['g1f3', 'b1c3'],
  'rnbqkbnr/pp1ppppp/8/2p5/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq': ['d7d6', 'b8c6', 'e7e6'],
  // Francesa: 1. e4 e6
  'rnbqkbnr/pppp1ppp/4p3/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq': ['d2d4'],
  'rnbqkbnr/pppp1ppp/4p3/8/3PP3/8/PPP2PPP/RNBQKBNR b KQkq': ['d7d5'],
  // Caro-Kann: 1. e4 c6
  'rnbqkbnr/pp1ppppp/2p5/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq': ['d2d4'],
  'rnbqkbnr/pp1ppppp/2p5/8/3PP3/8/PPP2PPP/RNBQKBNR b KQkq': ['d7d5'],
  // Respuestas a 1. d4
  'rnbqkbnr/pppppppp/8/8/3P4/8/PPP1PPPP/RNBQKBNR b KQkq': ['d7d5', 'g8f6'],
  // Gambito de Dama / Londres: 1. d4 d5
  'rnbqkbnr/ppp1pppp/8/3p4/3P4/8/PPP1PPPP/RNBQKBNR w KQkq': ['c2c4', 'c1f4', 'g1f3'],
  'rnbqkbnr/ppp1pppp/8/3p4/2PP4/8/PP2PPPP/RNBQKBNR b KQkq': ['e7e6', 'c7c6'],
  // 1. d4 Nf6
  'rnbqkb1r/pppppppp/5n2/8/3P4/8/PPP1PPPP/RNBQKBNR w KQkq': ['c2c4', 'g1f3', 'c1f4'],
  'rnbqkb1r/pppppppp/5n2/8/2PP4/8/PP2PPPP/RNBQKBNR b KQkq': ['e7e6', 'g7g6'],
  // 1. Nf3
  'rnbqkbnr/pppppppp/8/8/8/5N2/PPPPPPPP/RNBQKB1R b KQkq': ['d7d5', 'g8f6', 'c7c5'],
  // 1. c4
  'rnbqkbnr/pppppppp/8/8/2P5/8/PP1PPPPP/RNBQKBNR b KQkq': ['e7e5', 'g8f6', 'c7c5'],
};

const PIECE_ORDER_VAL = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 20000 };

/**
 * Evaluación posicional + material (tapered PeSTO) desde la perspectiva de quien mueve.
 */
export function evaluatePosition(state) {
  if (isInsufficientMaterial(state)) return 0;

  const board = state.board;
  let mgWhite = 0;
  let egWhite = 0;
  let mgBlack = 0;
  let egBlack = 0;
  let phase = 0;
  let whiteBishops = 0;
  let blackBishops = 0;

  for (let sq = 0; sq < 64; sq++) {
    const p = board[sq];
    if (!p) continue;
    const t = p.toLowerCase();
    phase += GAME_PHASE_INC[t];

    if (p === p.toUpperCase()) {
      mgWhite += MG_VALUE[t] + MG_PST[t][sq];
      egWhite += EG_VALUE[t] + EG_PST[t][sq];
      if (t === 'b') whiteBishops++;
    } else {
      const mirrorSq = (7 - (sq >> 3)) * 8 + (sq & 7);
      mgBlack += MG_VALUE[t] + MG_PST[t][mirrorSq];
      egBlack += EG_VALUE[t] + EG_PST[t][mirrorSq];
      if (t === 'b') blackBishops++;
    }
  }

  // Pequeño bono por pareja de alfiles
  if (whiteBishops >= 2) {
    mgWhite += 28;
    egWhite += 40;
  }
  if (blackBishops >= 2) {
    mgBlack += 28;
    egBlack += 40;
  }

  const mgPhase = phase > 24 ? 24 : phase;
  const egPhase = 24 - mgPhase;
  const mgScore = mgWhite - mgBlack;
  const egScore = egWhite - egBlack;
  const whitePerspective = Math.trunc((mgScore * mgPhase + egScore * egPhase) / 24);

  return state.turn === 'w' ? whitePerspective : -whitePerspective;
}

function scoreMoveForOrdering(move, pvUci) {
  if (pvUci && moveToUci(move) === pvUci) return 1000000;
  let score = 0;
  if (move.captured) {
    const victim = PIECE_ORDER_VAL[move.captured.toLowerCase()] || 100;
    const attacker = PIECE_ORDER_VAL[move.piece.toLowerCase()] || 100;
    score += 10000 + victim * 10 - attacker;
  }
  if (move.promotion) {
    score += 8000 + (PIECE_ORDER_VAL[move.promotion] || 0);
  }
  if (move.castle) {
    score += 500;
  }
  return score;
}

function sortMoves(moves, pvUci = null) {
  moves.sort((a, b) => scoreMoveForOrdering(b, pvUci) - scoreMoveForOrdering(a, pvUci));
  return moves;
}

/**
 * Configuraciones calibradas por nivel para el motor local.
 */
export const LOCAL_LEVELS = {
  facil: {
    id: 'facil',
    label: 'Principiante (~900)',
    maxDepth: 2,
    quiescenceDepth: 2,
    timeLimitMs: 280,
    randomnessCp: 95,
    useBook: true,
    bookChance: 0.55,
  },
  intermedio: {
    id: 'intermedio',
    label: 'Intermedio (~1300)',
    maxDepth: 3,
    quiescenceDepth: 5,
    timeLimitMs: 550,
    randomnessCp: 22,
    useBook: true,
    bookChance: 0.85,
  },
  dificil: {
    id: 'dificil',
    label: 'Difícil (~1650)',
    maxDepth: 4,
    quiescenceDepth: 7,
    timeLimitMs: 950,
    randomnessCp: 0,
    useBook: true,
    bookChance: 1.0,
  },
};

/**
 * Calcula la mejor jugada y evaluación para un FEN dado.
 */
export function computeLocalBestMove(fen, options = {}) {
  const levelKey = options.level && LOCAL_LEVELS[options.level] ? options.level : 'intermedio';
  const cfg = { ...LOCAL_LEVELS[levelKey], ...options };
  const state = parseFEN(fen);
  const legal = generateLegalMoves(state);

  if (legal.length === 0) {
    return {
      bestMove: null,
      scoreCp: isKingInCheck(state) ? -MATE_SCORE : 0,
      mateIn: isKingInCheck(state) ? 0 : null,
      depth: 0,
      nodes: 0,
      fromBook: false,
      engine: 'local',
    };
  }

  // Si solo hay una jugada legal, responder al instante
  if (legal.length === 1) {
    const evalScore = evaluatePosition(state);
    return {
      bestMove: moveToUci(legal[0]),
      scoreCp: state.turn === 'w' ? evalScore : -evalScore,
      mateIn: null,
      depth: 1,
      nodes: 1,
      fromBook: false,
      engine: 'local',
    };
  }

  // Consultar libro de aperturas compacto
  if (cfg.useBook && Math.random() <= cfg.bookChance) {
    const fenKey = serializeFEN(state).split(' ').slice(0, 3).join(' ');
    const bookMoves = OPENING_BOOK[fenKey];
    if (bookMoves && bookMoves.length > 0) {
      const validBook = bookMoves.filter((uci) =>
        legal.some((m) => moveToUci(m) === uci)
      );
      if (validBook.length > 0) {
        const picked = validBook[Math.floor(Math.random() * validBook.length)];
        const evalWhite = state.turn === 'w' ? evaluatePosition(state) : -evaluatePosition(state);
        return {
          bestMove: picked,
          scoreCp: evalWhite,
          mateIn: null,
          depth: 0,
          nodes: 0,
          fromBook: true,
          engine: 'local',
        };
      }
    }
  }

  const startTime = Date.now();
  const deadline = startTime + (cfg.timeLimitMs || 600);
  let nodes = 0;
  let aborted = false;

  function checkTime() {
    if ((nodes & 2047) === 0 && Date.now() >= deadline) {
      aborted = true;
    }
    return aborted;
  }

  function quiescence(alpha, beta, qDepth) {
    nodes++;
    if (checkTime()) return 0;

    const standPat = evaluatePosition(state);
    if (standPat >= beta) return beta;
    if (standPat > alpha) alpha = standPat;
    if (qDepth <= 0) return alpha;

    const captures = sortMoves(generateLegalMoves(state, { capturesOnly: true }));
    for (let i = 0; i < captures.length; i++) {
      const move = captures[i];
      const undo = makeMoveInPlace(state, move);
      const score = -quiescence(-beta, -alpha, qDepth - 1);
      unmakeMoveInPlace(state, move, undo);

      if (aborted) return 0;
      if (score >= beta) return beta;
      if (score > alpha) alpha = score;
    }

    return alpha;
  }

  function negamax(depth, alpha, beta, ply) {
    nodes++;
    if (checkTime()) return 0;

    if (state.halfmoveClock >= 100 || isInsufficientMaterial(state)) {
      return 0;
    }

    const moves = generateLegalMoves(state);
    if (moves.length === 0) {
      if (isKingInCheck(state)) {
        return -MATE_SCORE + ply;
      }
      return 0;
    }

    if (depth <= 0) {
      return quiescence(alpha, beta, cfg.quiescenceDepth);
    }

    sortMoves(moves);

    let best = -INF;
    for (let i = 0; i < moves.length; i++) {
      const move = moves[i];
      const undo = makeMoveInPlace(state, move);
      const score = -negamax(depth - 1, -beta, -alpha, ply + 1);
      unmakeMoveInPlace(state, move, undo);

      if (aborted) return 0;
      if (score > best) best = score;
      if (score > alpha) alpha = score;
      if (alpha >= beta) break;
    }

    return best;
  }

  // Profundización iterativa (garantiza una buena jugada dentro del tiempo límite)
  let bestUci = moveToUci(legal[0]);
  let bestScore = -INF;
  let completedDepth = 0;
  let rootScores = [];

  for (let depth = 1; depth <= cfg.maxDepth; depth++) {
    aborted = false;
    const ordered = sortMoves(legal.slice(), bestUci);
    let iterBestUci = ordered[0] ? moveToUci(ordered[0]) : bestUci;
    let iterBestScore = -INF;
    let alpha = -INF;
    const beta = INF;
    const iterRootScores = [];

    for (let i = 0; i < ordered.length; i++) {
      const move = ordered[i];
      const uci = moveToUci(move);
      const undo = makeMoveInPlace(state, move);
      const score = -negamax(depth - 1, -beta, -alpha, 1);
      unmakeMoveInPlace(state, move, undo);

      if (aborted && depth > 1) break;

      iterRootScores.push({ uci, score });
      if (score > iterBestScore) {
        iterBestScore = score;
        iterBestUci = uci;
      }
      if (score > alpha) alpha = score;
    }

    if (!aborted || depth === 1) {
      bestUci = iterBestUci;
      bestScore = iterBestScore;
      completedDepth = depth;
      rootScores = iterRootScores;

      // Si ya encontramos un mate forzado, no hace falta seguir buscando más profundo
      if (Math.abs(bestScore) > MATE_SCORE - 100) break;
    }

    if (Date.now() >= deadline) break;
  }

  // En niveles Principiante / Intermedio, introducir variedad controlada entre jugadas cercanas
  // (nunca ignorar un mate en 1 ni elegir un error grosero si hay mate forzado)
  if (
    cfg.randomnessCp > 0 &&
    rootScores.length > 1 &&
    bestScore < MATE_SCORE - 100
  ) {
    const candidates = rootScores.filter(
      (item) => item.score >= bestScore - cfg.randomnessCp
    );
    if (candidates.length > 1) {
      const picked = candidates[Math.floor(Math.random() * candidates.length)];
      bestUci = picked.uci;
      bestScore = picked.score;
    }
  }

  // Normalizar evaluación siempre desde perspectiva de Blancas (+ = ventaja blancas)
  const scoreWhitePerspective = state.turn === 'w' ? bestScore : -bestScore;
  let mateIn = null;
  if (Math.abs(bestScore) > MATE_SCORE - 100) {
    const pliesToMate = MATE_SCORE - Math.abs(bestScore);
    const fullMoves = Math.max(1, Math.ceil(pliesToMate / 2));
    mateIn = scoreWhitePerspective >= 0 ? fullMoves : -fullMoves;
  }

  return {
    bestMove: bestUci,
    scoreCp: scoreWhitePerspective,
    mateIn,
    depth: completedDepth,
    nodes,
    fromBook: false,
    engine: 'local',
  };
}
