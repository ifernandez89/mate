/**
 * Motor de reglas completo de Ajedrez (ES Module, cero dependencias).
 * Funciona en navegador, Web Worker y Node.js.
 *
 * Representación interna:
 * - Tablero de 64 casillas (0 = a8 ... 63 = h1).
 * - Piezas blancas en mayúsculas: 'P', 'N', 'B', 'R', 'Q', 'K'
 * - Piezas negras en minúsculas:  'p', 'n', 'b', 'r', 'q', 'k'
 * - Casilla vacía: null
 */

export const INITIAL_FEN =
  'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
export const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

export const PIECE_VALUES = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

export const PROMOTION_PIECES = ['q', 'r', 'b', 'n'];

const KNIGHT_DELTAS = [
  [-2, -1],
  [-2, 1],
  [-1, -2],
  [-1, 2],
  [1, -2],
  [1, 2],
  [2, -1],
  [2, 1],
];

const KING_DELTAS = [
  [-1, -1],
  [-1, 0],
  [-1, 1],
  [0, -1],
  [0, 1],
  [1, -1],
  [1, 0],
  [1, 1],
];

const BISHOP_DIRS = [
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
];

const ROOK_DIRS = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

const QUEEN_DIRS = [...BISHOP_DIRS, ...ROOK_DIRS];

export function isWhite(piece) {
  return piece !== null && piece === piece.toUpperCase();
}

export function isBlack(piece) {
  return piece !== null && piece === piece.toLowerCase();
}

export function pieceColor(piece) {
  if (!piece) return null;
  return piece === piece.toUpperCase() ? 'w' : 'b';
}

export function pieceType(piece) {
  return piece ? piece.toLowerCase() : null;
}

export function oppositeColor(color) {
  return color === 'w' ? 'b' : 'w';
}

export function indexToSquare(index) {
  const row = index >> 3;
  const col = index & 7;
  return FILES[col] + RANKS[row];
}

export function squareToIndex(sq) {
  if (!sq || sq.length !== 2) return -1;
  const col = FILES.indexOf(sq[0]);
  const row = RANKS.indexOf(sq[1]);
  if (col < 0 || row < 0) return -1;
  return row * 8 + col;
}

export function moveToUci(move) {
  return (
    indexToSquare(move.from) +
    indexToSquare(move.to) +
    (move.promotion ? move.promotion.toLowerCase() : '')
  );
}

/**
 * Parsea una cadena FEN a un estado interno mutable.
 */
export function parseFEN(fen = INITIAL_FEN) {
  const parts = fen.trim().split(/\s+/);
  if (parts.length < 4) {
    throw new Error(`FEN inválido: "${fen}"`);
  }

  const [placement, turn, castlingStr, epStr, halfStr = '0', fullStr = '1'] =
    parts;
  const rows = placement.split('/');
  if (rows.length !== 8) {
    throw new Error(`FEN inválido (debe tener 8 filas): "${fen}"`);
  }

  const board = new Array(64).fill(null);
  let whiteKing = -1;
  let blackKing = -1;

  for (let r = 0; r < 8; r++) {
    let c = 0;
    for (const ch of rows[r]) {
      if (ch >= '1' && ch <= '8') {
        c += Number(ch);
      } else if ('PNBRQKpnbrqk'.includes(ch)) {
        const idx = r * 8 + c;
        board[idx] = ch;
        if (ch === 'K') whiteKing = idx;
        if (ch === 'k') blackKing = idx;
        c++;
      } else {
        throw new Error(`Carácter FEN inválido '${ch}' en "${fen}"`);
      }
    }
    if (c !== 8) {
      throw new Error(`Fila FEN incompleta en fila ${8 - r}: "${fen}"`);
    }
  }

  const castling = {
    K: castlingStr.includes('K'),
    Q: castlingStr.includes('Q'),
    k: castlingStr.includes('k'),
    q: castlingStr.includes('q'),
  };

  const enPassant = epStr && epStr !== '-' ? squareToIndex(epStr) : null;

  return {
    board,
    turn: turn === 'b' ? 'b' : 'w',
    castling,
    enPassant,
    halfmoveClock: Number.parseInt(halfStr, 10) || 0,
    fullmoveNumber: Number.parseInt(fullStr, 10) || 1,
    whiteKing,
    blackKing,
  };
}

/**
 * Serializa un estado interno a FEN estándar.
 */
export function serializeFEN(state) {
  const rows = [];
  for (let r = 0; r < 8; r++) {
    let empty = 0;
    let rowStr = '';
    for (let c = 0; c < 8; c++) {
      const p = state.board[r * 8 + c];
      if (!p) {
        empty++;
      } else {
        if (empty > 0) {
          rowStr += empty;
          empty = 0;
        }
        rowStr += p;
      }
    }
    if (empty > 0) rowStr += empty;
    rows.push(rowStr);
  }

  let castlingStr = '';
  if (state.castling.K) castlingStr += 'K';
  if (state.castling.Q) castlingStr += 'Q';
  if (state.castling.k) castlingStr += 'k';
  if (state.castling.q) castlingStr += 'q';
  if (!castlingStr) castlingStr = '-';

  const epStr = state.enPassant !== null ? indexToSquare(state.enPassant) : '-';
  return `${rows.join('/')} ${state.turn} ${castlingStr} ${epStr} ${state.halfmoveClock} ${state.fullmoveNumber}`;
}

export function cloneState(state) {
  return {
    board: state.board.slice(),
    turn: state.turn,
    castling: { ...state.castling },
    enPassant: state.enPassant,
    halfmoveClock: state.halfmoveClock,
    fullmoveNumber: state.fullmoveNumber,
    whiteKing: state.whiteKing,
    blackKing: state.blackKing,
  };
}

/**
 * Comprueba si la casilla `sq` está atacada por alguna pieza de color `byColor`.
 */
export function isSquareAttacked(state, sq, byColor) {
  const board = state.board;
  const row = sq >> 3;
  const col = sq & 7;

  // Ataques de peón
  if (byColor === 'w') {
    const pr = row + 1;
    if (pr < 8) {
      if (col > 0 && board[pr * 8 + (col - 1)] === 'P') return true;
      if (col < 7 && board[pr * 8 + (col + 1)] === 'P') return true;
    }
  } else {
    const pr = row - 1;
    if (pr >= 0) {
      if (col > 0 && board[pr * 8 + (col - 1)] === 'p') return true;
      if (col < 7 && board[pr * 8 + (col + 1)] === 'p') return true;
    }
  }

  // Ataques de caballo
  const knight = byColor === 'w' ? 'N' : 'n';
  for (let i = 0; i < 8; i++) {
    const nr = row + KNIGHT_DELTAS[i][0];
    const nc = col + KNIGHT_DELTAS[i][1];
    if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
      if (board[nr * 8 + nc] === knight) return true;
    }
  }

  // Ataques de rey
  const king = byColor === 'w' ? 'K' : 'k';
  for (let i = 0; i < 8; i++) {
    const kr = row + KING_DELTAS[i][0];
    const kc = col + KING_DELTAS[i][1];
    if (kr >= 0 && kr < 8 && kc >= 0 && kc < 8) {
      if (board[kr * 8 + kc] === king) return true;
    }
  }

  // Rayos diagonales (alfil y dama)
  const bishop = byColor === 'w' ? 'B' : 'b';
  const queen = byColor === 'w' ? 'Q' : 'q';
  for (let d = 0; d < 4; d++) {
    const dr = BISHOP_DIRS[d][0];
    const dc = BISHOP_DIRS[d][1];
    let r = row + dr;
    let c = col + dc;
    while (r >= 0 && r < 8 && c >= 0 && c < 8) {
      const p = board[r * 8 + c];
      if (p) {
        if (p === bishop || p === queen) return true;
        break;
      }
      r += dr;
      c += dc;
    }
  }

  // Rayos ortogonales (torre y dama)
  const rook = byColor === 'w' ? 'R' : 'r';
  for (let d = 0; d < 4; d++) {
    const dr = ROOK_DIRS[d][0];
    const dc = ROOK_DIRS[d][1];
    let r = row + dr;
    let c = col + dc;
    while (r >= 0 && r < 8 && c >= 0 && c < 8) {
      const p = board[r * 8 + c];
      if (p) {
        if (p === rook || p === queen) return true;
        break;
      }
      r += dr;
      c += dc;
    }
  }

  return false;
}

export function isKingInCheck(state, color = state.turn) {
  const kingSq = color === 'w' ? state.whiteKing : state.blackKing;
  if (kingSq < 0) return false;
  return isSquareAttacked(state, kingSq, oppositeColor(color));
}

/**
 * Aplica un movimiento sobre `state` in-place y devuelve la información
 * necesaria para deshacerlo con `unmakeMoveInPlace`.
 */
export function makeMoveInPlace(state, move) {
  const board = state.board;
  const movingPiece = board[move.from];
  const capturedPiece = move.isEnPassant
    ? board[move.epCaptureSq]
    : board[move.to];

  const undo = {
    movingPiece,
    capturedPiece,
    castling: { ...state.castling },
    enPassant: state.enPassant,
    halfmoveClock: state.halfmoveClock,
    fullmoveNumber: state.fullmoveNumber,
    whiteKing: state.whiteKing,
    blackKing: state.blackKing,
  };

  // Vaciar casilla de origen
  board[move.from] = null;

  // Captura al paso
  if (move.isEnPassant) {
    board[move.epCaptureSq] = null;
  }

  // Colocar pieza en destino (con coronación si aplica)
  const placedPiece = move.promotion
    ? state.turn === 'w'
      ? move.promotion.toUpperCase()
      : move.promotion.toLowerCase()
    : movingPiece;
  board[move.to] = placedPiece;

  // Enroque: mover la torre correspondiente
  if (move.castle === 'K') {
    board[61] = board[63];
    board[63] = null;
  } else if (move.castle === 'Q') {
    board[59] = board[56];
    board[56] = null;
  } else if (move.castle === 'k') {
    board[5] = board[7];
    board[7] = null;
  } else if (move.castle === 'q') {
    board[3] = board[0];
    board[0] = null;
  }

  // Actualizar posición del rey
  if (movingPiece === 'K') state.whiteKing = move.to;
  else if (movingPiece === 'k') state.blackKing = move.to;

  // Actualizar derechos de enroque (por movimiento o captura de rey/torres)
  if (move.from === 60 || move.to === 60) {
    state.castling.K = false;
    state.castling.Q = false;
  }
  if (move.from === 4 || move.to === 4) {
    state.castling.k = false;
    state.castling.q = false;
  }
  if (move.from === 63 || move.to === 63) state.castling.K = false;
  if (move.from === 56 || move.to === 56) state.castling.Q = false;
  if (move.from === 7 || move.to === 7) state.castling.k = false;
  if (move.from === 0 || move.to === 0) state.castling.q = false;

  // Actualizar casilla de captura al paso
  if (
    (movingPiece === 'P' || movingPiece === 'p') &&
    Math.abs((move.from >> 3) - (move.to >> 3)) === 2
  ) {
    state.enPassant = (move.from + move.to) >> 1;
  } else {
    state.enPassant = null;
  }

  // Regla de los 50 movimientos y contador de jugadas
  if (movingPiece === 'P' || movingPiece === 'p' || capturedPiece !== null) {
    state.halfmoveClock = 0;
  } else {
    state.halfmoveClock++;
  }

  if (state.turn === 'b') {
    state.fullmoveNumber++;
  }

  state.turn = oppositeColor(state.turn);
  return undo;
}

/**
 * Revierte un movimiento aplicado con `makeMoveInPlace`.
 */
export function unmakeMoveInPlace(state, move, undo) {
  const board = state.board;
  state.turn = oppositeColor(state.turn);
  state.castling = undo.castling;
  state.enPassant = undo.enPassant;
  state.halfmoveClock = undo.halfmoveClock;
  state.fullmoveNumber = undo.fullmoveNumber;
  state.whiteKing = undo.whiteKing;
  state.blackKing = undo.blackKing;

  // Revertir torre si fue enroque
  if (move.castle === 'K') {
    board[63] = board[61];
    board[61] = null;
  } else if (move.castle === 'Q') {
    board[56] = board[59];
    board[59] = null;
  } else if (move.castle === 'k') {
    board[7] = board[5];
    board[5] = null;
  } else if (move.castle === 'q') {
    board[0] = board[3];
    board[3] = null;
  }

  board[move.from] = undo.movingPiece;

  if (move.isEnPassant) {
    board[move.to] = null;
    board[move.epCaptureSq] = undo.capturedPiece;
  } else {
    board[move.to] = undo.capturedPiece;
  }
}

/**
 * Genera todos los movimientos pseudo-legales para el turno actual.
 */
function generatePseudoLegalMoves(state, capturesOnly = false) {
  const moves = [];
  const board = state.board;
  const color = state.turn;
  const enemy = oppositeColor(color);

  for (let sq = 0; sq < 64; sq++) {
    const piece = board[sq];
    if (!piece || pieceColor(piece) !== color) continue;

    const row = sq >> 3;
    const col = sq & 7;
    const type = piece.toLowerCase();

    if (type === 'p') {
      const dir = color === 'w' ? -1 : 1;
      const startRow = color === 'w' ? 6 : 1;
      const promoRow = color === 'w' ? 0 : 7;
      const nextRow = row + dir;

      if (nextRow >= 0 && nextRow < 8) {
        // Avance simple y doble
        const oneStep = nextRow * 8 + col;
        if (!board[oneStep]) {
          if (nextRow === promoRow) {
            for (const promo of PROMOTION_PIECES) {
              moves.push({
                from: sq,
                to: oneStep,
                piece,
                captured: null,
                promotion: promo,
              });
            }
          } else if (!capturesOnly) {
            moves.push({ from: sq, to: oneStep, piece, captured: null });

            if (row === startRow) {
              const twoStep = (row + 2 * dir) * 8 + col;
              if (!board[twoStep]) {
                moves.push({ from: sq, to: twoStep, piece, captured: null });
              }
            }
          }
        }

        // Capturas diagonales y captura al paso
        for (const dc of [-1, 1]) {
          const nc = col + dc;
          if (nc < 0 || nc > 7) continue;
          const targetSq = nextRow * 8 + nc;
          const target = board[targetSq];

          if (target && pieceColor(target) === enemy) {
            if (nextRow === promoRow) {
              for (const promo of PROMOTION_PIECES) {
                moves.push({
                  from: sq,
                  to: targetSq,
                  piece,
                  captured: target,
                  promotion: promo,
                });
              }
            } else {
              moves.push({ from: sq, to: targetSq, piece, captured: target });
            }
          } else if (state.enPassant === targetSq) {
            const epCaptureSq = row * 8 + nc;
            const epPawn = board[epCaptureSq];
            if (epPawn && pieceColor(epPawn) === enemy && pieceType(epPawn) === 'p') {
              moves.push({
                from: sq,
                to: targetSq,
                piece,
                captured: epPawn,
                isEnPassant: true,
                epCaptureSq,
              });
            }
          }
        }
      }
    } else if (type === 'n') {
      for (let i = 0; i < 8; i++) {
        const nr = row + KNIGHT_DELTAS[i][0];
        const nc = col + KNIGHT_DELTAS[i][1];
        if (nr < 0 || nr > 7 || nc < 0 || nc > 7) continue;
        const targetSq = nr * 8 + nc;
        const target = board[targetSq];
        if (!target) {
          if (!capturesOnly) {
            moves.push({ from: sq, to: targetSq, piece, captured: null });
          }
        } else if (pieceColor(target) === enemy) {
          moves.push({ from: sq, to: targetSq, piece, captured: target });
        }
      }
    } else if (type === 'b' || type === 'r' || type === 'q') {
      const dirs =
        type === 'b' ? BISHOP_DIRS : type === 'r' ? ROOK_DIRS : QUEEN_DIRS;
      for (let d = 0; d < dirs.length; d++) {
        const dr = dirs[d][0];
        const dc = dirs[d][1];
        let r = row + dr;
        let c = col + dc;
        while (r >= 0 && r < 8 && c >= 0 && c < 8) {
          const targetSq = r * 8 + c;
          const target = board[targetSq];
          if (!target) {
            if (!capturesOnly) {
              moves.push({ from: sq, to: targetSq, piece, captured: null });
            }
          } else {
            if (pieceColor(target) === enemy) {
              moves.push({ from: sq, to: targetSq, piece, captured: target });
            }
            break;
          }
          r += dr;
          c += dc;
        }
      }
    } else if (type === 'k') {
      for (let i = 0; i < 8; i++) {
        const nr = row + KING_DELTAS[i][0];
        const nc = col + KING_DELTAS[i][1];
        if (nr < 0 || nr > 7 || nc < 0 || nc > 7) continue;
        const targetSq = nr * 8 + nc;
        const target = board[targetSq];
        if (!target) {
          if (!capturesOnly) {
            moves.push({ from: sq, to: targetSq, piece, captured: null });
          }
        } else if (pieceColor(target) === enemy) {
          moves.push({ from: sq, to: targetSq, piece, captured: target });
        }
      }

      // Enroque (solo cuando no estamos en búsqueda de capturas únicamente)
      if (!capturesOnly) {
        if (color === 'w' && sq === 60) {
          if (
            state.castling.K &&
            board[63] === 'R' &&
            !board[61] &&
            !board[62] &&
            !isSquareAttacked(state, 60, 'b') &&
            !isSquareAttacked(state, 61, 'b') &&
            !isSquareAttacked(state, 62, 'b')
          ) {
            moves.push({
              from: 60,
              to: 62,
              piece,
              captured: null,
              castle: 'K',
            });
          }
          if (
            state.castling.Q &&
            board[56] === 'R' &&
            !board[59] &&
            !board[58] &&
            !board[57] &&
            !isSquareAttacked(state, 60, 'b') &&
            !isSquareAttacked(state, 59, 'b') &&
            !isSquareAttacked(state, 58, 'b')
          ) {
            moves.push({
              from: 60,
              to: 58,
              piece,
              captured: null,
              castle: 'Q',
            });
          }
        } else if (color === 'b' && sq === 4) {
          if (
            state.castling.k &&
            board[7] === 'r' &&
            !board[5] &&
            !board[6] &&
            !isSquareAttacked(state, 4, 'w') &&
            !isSquareAttacked(state, 5, 'w') &&
            !isSquareAttacked(state, 6, 'w')
          ) {
            moves.push({
              from: 4,
              to: 6,
              piece,
              captured: null,
              castle: 'k',
            });
          }
          if (
            state.castling.q &&
            board[0] === 'r' &&
            !board[3] &&
            !board[2] &&
            !board[1] &&
            !isSquareAttacked(state, 4, 'w') &&
            !isSquareAttacked(state, 3, 'w') &&
            !isSquareAttacked(state, 2, 'w')
          ) {
            moves.push({
              from: 4,
              to: 2,
              piece,
              captured: null,
              castle: 'q',
            });
          }
        }
      }
    }
  }

  return moves;
}

/**
 * Genera todos los movimientos estrictamente legales para el turno actual.
 */
export function generateLegalMoves(state, { capturesOnly = false } = {}) {
  const mover = state.turn;
  const pseudo = generatePseudoLegalMoves(state, capturesOnly);
  const legal = [];

  for (let i = 0; i < pseudo.length; i++) {
    const move = pseudo[i];
    const undo = makeMoveInPlace(state, move);
    const leavesKingInCheck = isKingInCheck(state, mover);
    unmakeMoveInPlace(state, move, undo);
    if (!leavesKingInCheck) {
      legal.push(move);
    }
  }

  return legal;
}

/**
 * Clave de posición FIDE para detección de triple repetición
 * (tablero + turno + enroques + casilla al paso solo si hay captura al paso legal).
 */
export function getPositionKey(state, legalMoves = null) {
  const fenParts = serializeFEN(state).split(' ');
  let epKey = '-';
  if (state.enPassant !== null) {
    const moves = legalMoves ?? generateLegalMoves(state);
    if (moves.some((m) => m.isEnPassant)) {
      epKey = fenParts[3];
    }
  }
  return `${fenParts[0]} ${fenParts[1]} ${fenParts[2]} ${epKey}`;
}

/**
 * Detecta tablas por material insuficiente según reglas FIDE básicas.
 */
export function isInsufficientMaterial(state) {
  const minors = [];
  for (let sq = 0; sq < 64; sq++) {
    const p = state.board[sq];
    if (!p) continue;
    const t = p.toLowerCase();
    if (t === 'k') continue;
    if (t === 'p' || t === 'r' || t === 'q') return false;
    minors.push({ type: t, color: pieceColor(p), sqColor: ((sq >> 3) + (sq & 7)) & 1 });
  }

  // Rey contra Rey
  if (minors.length === 0) return true;
  // Rey + pieza menor (alfil o caballo) contra Rey
  if (minors.length === 1) return true;
  // Rey + alfil contra Rey + alfil en casillas del mismo color
  if (
    minors.length === 2 &&
    minors[0].type === 'b' &&
    minors[1].type === 'b' &&
    minors[0].sqColor === minors[1].sqColor
  ) {
    return true;
  }

  return false;
}

/**
 * Formatea una jugada legal en notación algebraica estándar (SAN).
 */
export function formatMoveSAN(state, move, allLegalMoves = null) {
  const legal = allLegalMoves ?? generateLegalMoves(state);
  let san = '';

  if (move.castle === 'K' || move.castle === 'k') {
    san = 'O-O';
  } else if (move.castle === 'Q' || move.castle === 'q') {
    san = 'O-O-O';
  } else {
    const t = move.piece.toLowerCase();
    const toSq = indexToSquare(move.to);
    const isCapture = Boolean(move.captured || move.isEnPassant);

    if (t === 'p') {
      if (isCapture) {
        san += FILES[move.from & 7] + 'x';
      }
      san += toSq;
      if (move.promotion) {
        san += '=' + move.promotion.toUpperCase();
      }
    } else {
      san += t.toUpperCase();

      // Desambiguación cuando otra pieza igual puede ir a la misma casilla
      const ambiguous = legal.filter(
        (m) =>
          m.from !== move.from &&
          m.to === move.to &&
          m.piece === move.piece
      );

      if (ambiguous.length > 0) {
        const fromFile = move.from & 7;
        const fromRank = move.from >> 3;
        const sameFile = ambiguous.some((m) => (m.from & 7) === fromFile);
        const sameRank = ambiguous.some((m) => (m.from >> 3) === fromRank);

        if (!sameFile) {
          san += FILES[fromFile];
        } else if (!sameRank) {
          san += RANKS[fromRank];
        } else {
          san += indexToSquare(move.from);
        }
      }

      if (isCapture) san += 'x';
      san += toSq;
    }
  }

  // Verificar si da jaque o jaque mate
  const undo = makeMoveInPlace(state, move);
  const opponentInCheck = isKingInCheck(state, state.turn);
  if (opponentInCheck) {
    const oppMoves = generateLegalMoves(state);
    san += oppMoves.length === 0 ? '#' : '+';
  }
  unmakeMoveInPlace(state, move, undo);

  return san;
}

/**
 * Función perft (Performance Test) para validar exactitud del generador de jugadas.
 */
export function perft(state, depth) {
  if (depth === 0) return 1;
  const moves = generateLegalMoves(state);
  if (depth === 1) return moves.length;
  let nodes = 0;
  for (let i = 0; i < moves.length; i++) {
    const undo = makeMoveInPlace(state, moves[i]);
    nodes += perft(state, depth - 1);
    unmakeMoveInPlace(state, moves[i], undo);
  }
  return nodes;
}

/**
 * Controlador de partida de alto nivel (historial, SAN, deshacer, capturas y estado).
 */
export class ChessGame {
  constructor(fen = INITIAL_FEN) {
    this.reset(fen);
  }

  reset(fen = INITIAL_FEN) {
    this.initialFEN = fen;
    this.state = parseFEN(fen);
    this.history = [];
    this.positionCounts = new Map();
    const initialKey = getPositionKey(this.state);
    this.positionCounts.set(initialKey, 1);
  }

  get fen() {
    return serializeFEN(this.state);
  }

  get turn() {
    return this.state.turn;
  }

  get board() {
    return this.state.board;
  }

  getLegalMoves(fromSq = null) {
    const all = generateLegalMoves(this.state);
    if (fromSq === null || fromSq === undefined) return all;
    const idx = typeof fromSq === 'string' ? squareToIndex(fromSq) : fromSq;
    return all.filter((m) => m.from === idx);
  }

  isPromotionMove(fromSq, toSq) {
    const from = typeof fromSq === 'string' ? squareToIndex(fromSq) : fromSq;
    const to = typeof toSq === 'string' ? squareToIndex(toSq) : toSq;
    return this.getLegalMoves(from).some((m) => m.to === to && Boolean(m.promotion));
  }

  move(fromSq, toSq, promotion = null) {
    const from = typeof fromSq === 'string' ? squareToIndex(fromSq) : fromSq;
    const to = typeof toSq === 'string' ? squareToIndex(toSq) : toSq;
    const legal = generateLegalMoves(this.state);

    const chosen = legal.find((m) => {
      if (m.from !== from || m.to !== to) return false;
      if (m.promotion) {
        const want = (promotion || 'q').toLowerCase();
        return m.promotion === want;
      }
      return true;
    });

    if (!chosen) return null;

    const san = formatMoveSAN(this.state, chosen, legal);
    const prevKey = getPositionKey(this.state, legal);
    const undo = makeMoveInPlace(this.state, chosen);
    const nextKey = getPositionKey(this.state);

    this.positionCounts.set(nextKey, (this.positionCounts.get(nextKey) || 0) + 1);

    const record = {
      move: { ...chosen },
      uci: moveToUci(chosen),
      san,
      color: oppositeColor(this.state.turn),
      undo,
      prevKey,
      nextKey,
      fenAfter: serializeFEN(this.state),
    };

    this.history.push(record);
    return record;
  }

  moveUci(uci) {
    if (!uci || uci.length < 4) return null;
    const from = uci.slice(0, 2);
    const to = uci.slice(2, 4);
    const promo = uci.length >= 5 ? uci[4].toLowerCase() : null;
    return this.move(from, to, promo);
  }

  undo() {
    const last = this.history.pop();
    if (!last) return null;

    const count = this.positionCounts.get(last.nextKey) || 0;
    if (count <= 1) this.positionCounts.delete(last.nextKey);
    else this.positionCounts.set(last.nextKey, count - 1);

    unmakeMoveInPlace(this.state, last.move, last.undo);
    return last;
  }

  getLastMove() {
    return this.history.length > 0
      ? this.history[this.history.length - 1]
      : null;
  }

  /**
   * Exporta la partida completa en formato compacto serializable (para localStorage).
   */
  exportSnapshot() {
    return {
      initialFEN: this.initialFEN,
      moves: this.history.map((entry) => entry.uci),
    };
  }

  /**
   * Restaura una partida exportada validando cada jugada en orden.
   * Devuelve true si la restauración fue íntegra; en caso contrario restaura la posición inicial.
   */
  restoreSnapshot(snapshot) {
    if (!snapshot || typeof snapshot !== 'object') return false;
    const baseFen =
      typeof snapshot.initialFEN === 'string' && snapshot.initialFEN.trim()
        ? snapshot.initialFEN
        : INITIAL_FEN;
    const moves = Array.isArray(snapshot.moves) ? snapshot.moves : [];

    try {
      this.reset(baseFen);
      for (const uci of moves) {
        if (typeof uci !== 'string' || !this.moveUci(uci)) {
          this.reset(INITIAL_FEN);
          return false;
        }
      }
      return true;
    } catch {
      this.reset(INITIAL_FEN);
      return false;
    }
  }

  /**
   * Piezas capturadas por cada bando y diferencia material neta.
   */
  getCapturedPieces() {
    const capturedByWhite = [];
    const capturedByBlack = [];

    for (const entry of this.history) {
      const cap = entry.move.captured;
      if (!cap) continue;
      if (entry.color === 'w') capturedByWhite.push(cap);
      else capturedByBlack.push(cap);
    }

    const sortOrder = { q: 1, r: 2, b: 3, n: 4, p: 5 };
    const cmp = (a, b) => sortOrder[a.toLowerCase()] - sortOrder[b.toLowerCase()];
    capturedByWhite.sort(cmp);
    capturedByBlack.sort(cmp);

    let whiteMat = 0;
    let blackMat = 0;
    for (let sq = 0; sq < 64; sq++) {
      const p = this.state.board[sq];
      if (!p) continue;
      const v = PIECE_VALUES[p.toLowerCase()] || 0;
      if (isWhite(p)) whiteMat += v;
      else blackMat += v;
    }

    return {
      capturedByWhite,
      capturedByBlack,
      materialDiff: whiteMat - blackMat,
    };
  }

  /**
   * Estado completo de la partida: turno, jaque, mate y todas las causas de tablas.
   */
  getStatus() {
    const legal = generateLegalMoves(this.state);
    const inCheck = isKingInCheck(this.state, this.state.turn);
    const kingSq =
      this.state.turn === 'w' ? this.state.whiteKing : this.state.blackKing;

    if (legal.length === 0) {
      if (inCheck) {
        return {
          status: 'checkmate',
          gameOver: true,
          inCheck: true,
          winner: oppositeColor(this.state.turn),
          reason: 'Jaque mate',
          checkedKingSq: kingSq,
          legalMoveCount: 0,
        };
      }
      return {
        status: 'stalemate',
        gameOver: true,
        inCheck: false,
        winner: null,
        reason: 'Tablas por ahogado',
        checkedKingSq: -1,
        legalMoveCount: 0,
      };
    }

    if (isInsufficientMaterial(this.state)) {
      return {
        status: 'draw',
        gameOver: true,
        inCheck,
        winner: null,
        reason: 'Tablas por material insuficiente',
        checkedKingSq: inCheck ? kingSq : -1,
        legalMoveCount: legal.length,
      };
    }

    if (this.state.halfmoveClock >= 100) {
      return {
        status: 'draw',
        gameOver: true,
        inCheck,
        winner: null,
        reason: 'Tablas por regla de los 50 movimientos',
        checkedKingSq: inCheck ? kingSq : -1,
        legalMoveCount: legal.length,
      };
    }

    const key = getPositionKey(this.state, legal);
    if ((this.positionCounts.get(key) || 0) >= 3) {
      return {
        status: 'draw',
        gameOver: true,
        inCheck,
        winner: null,
        reason: 'Tablas por triple repetición',
        checkedKingSq: inCheck ? kingSq : -1,
        legalMoveCount: legal.length,
      };
    }

    return {
      status: inCheck ? 'check' : 'playing',
      gameOver: false,
      inCheck,
      winner: null,
      reason: inCheck ? 'Jaque' : null,
      checkedKingSq: inCheck ? kingSq : -1,
      legalMoveCount: legal.length,
    };
  }
}
