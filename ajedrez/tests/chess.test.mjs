import assert from 'node:assert/strict';
import test from 'node:test';

import {
  ChessGame,
  INITIAL_FEN,
  parseFEN,
  perft,
  serializeFEN,
} from '../engine/chess-core.mjs';
import { computeLocalBestMove } from '../engine/local-ai.mjs';
import { ENGINE_PRESETS, HybridChessEngine } from '../engine/engine-adapter.mjs';

test('perft desde posición inicial valida exactamente profundidades 1, 2 y 3', () => {
  const state = parseFEN(INITIAL_FEN);
  assert.equal(perft(state, 1), 20);
  assert.equal(perft(state, 2), 400);
  assert.equal(perft(state, 3), 8902);
  assert.equal(serializeFEN(state), INITIAL_FEN);
});

test('perft Kiwipete (enroques, capturas al paso y clavadas) valida profundidad 2', () => {
  const kiwipete =
    'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1';
  const state = parseFEN(kiwipete);
  assert.equal(perft(state, 1), 48);
  assert.equal(perft(state, 2), 2039);
});

test('enroque corto y largo funcionan y bloquean paso por casilla atacada', () => {
  // Enroque corto y largo legales para blancas
  const game = new ChessGame('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  const kingMoves = game.getLegalMoves('e1').map((m) => m.castle).filter(Boolean);
  assert.deepEqual(kingMoves.sort(), ['K', 'Q']);

  const castleRec = game.move('e1', 'g1');
  assert.ok(castleRec);
  assert.equal(castleRec.san, 'O-O');
  assert.equal(game.board[62], 'K');
  assert.equal(game.board[61], 'R');
  assert.equal(game.board[63], null);

  // Torre enemiga en f8 ataca f1 -> prohíbe enroque corto pero permite largo
  const attacked = new ChessGame('4kr2/8/8/8/8/8/8/R3K2R w KQ - 0 1');
  const attackedCastles = attacked
    .getLegalMoves('e1')
    .map((m) => m.castle)
    .filter(Boolean);
  assert.deepEqual(attackedCastles, ['Q']);

  // En jaque no se puede enrocar a ningún lado
  const inCheck = new ChessGame('4r2k/8/8/8/8/8/8/R3K2R w KQ - 0 1');
  const checkCastles = inCheck
    .getLegalMoves('e1')
    .map((m) => m.castle)
    .filter(Boolean);
  assert.deepEqual(checkCastles, []);
});

test('captura al paso (en passant) normal y caso borde de clavada horizontal', () => {
  const game = new ChessGame();
  assert.ok(game.move('e2', 'e4'));
  assert.ok(game.move('a7', 'a6'));
  assert.ok(game.move('e4', 'e5'));
  assert.ok(game.move('d7', 'd5'));

  const epRecord = game.move('e5', 'd6');
  assert.ok(epRecord);
  assert.equal(epRecord.move.isEnPassant, true);
  assert.equal(epRecord.san, 'exd6');
  // El peón negro de d5 fue removido
  assert.equal(game.board[3 * 8 + 3], null);

  // Caso borde clásico: rey blanco en a5, torre negra en h5, peón blanco d5, peón negro e5 (al paso en e6)
  // Capturar al paso descubriría un jaque horizontal al rey blanco -> debe ser ILEGAL
  const pinnedEp = new ChessGame('4k3/8/8/K2Pp2r/8/8/8/8 w - e6 0 1');
  const epMoves = pinnedEp.getLegalMoves('d5').filter((m) => m.isEnPassant);
  assert.equal(epMoves.length, 0);
});

test('coronación de peón soporta Dama, Torre, Alfil y Caballo y detecta jaque mate', () => {
  const game = new ChessGame('7k/P7/1p4K1/8/8/8/8/8 w - - 0 1');
  assert.equal(game.isPromotionMove('a7', 'a8'), true);

  const promoRec = game.move('a7', 'a8', 'q');
  assert.ok(promoRec);
  assert.equal(promoRec.san, 'a8=Q#');
  assert.equal(game.getStatus().status, 'checkmate');
  assert.equal(game.getStatus().winner, 'w');

  // Deshacer y probar coronación a caballo (la partida sigue porque negras tienen peón en b6)
  game.undo();
  const knightPromo = game.move('a7', 'a8', 'n');
  assert.ok(knightPromo);
  assert.equal(knightPromo.san, 'a8=N');
  assert.equal(game.getStatus().gameOver, false);
});

test('detección de jaque mate (Mate del Loco) y deshacer restaura el estado exacto', () => {
  const game = new ChessGame();
  assert.ok(game.move('f2', 'f3'));
  assert.ok(game.move('e7', 'e5'));
  assert.ok(game.move('g2', 'g4'));
  const mate = game.move('d8', 'h4');
  assert.ok(mate);
  assert.equal(mate.san, 'Qh4#');

  const status = game.getStatus();
  assert.equal(status.status, 'checkmate');
  assert.equal(status.gameOver, true);
  assert.equal(status.winner, 'b');

  // Deshacer las 4 jugadas vuelve exactamente al FEN inicial
  game.undo();
  game.undo();
  game.undo();
  game.undo();
  assert.equal(game.fen, INITIAL_FEN);
  assert.equal(game.getStatus().gameOver, false);
});

test('detección de tablas: ahogado, material insuficiente, triple repetición y 50 movimientos', () => {
  // Ahogado (stalemate)
  const stalemate = new ChessGame('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
  assert.equal(stalemate.getStatus().status, 'stalemate');
  assert.equal(stalemate.getStatus().gameOver, true);

  // Material insuficiente (Rey + Alfil vs Rey + Alfil en mismo color)
  const insuff = new ChessGame('4k3/8/8/2b5/8/4B3/8/4K3 w - - 0 1');
  assert.equal(insuff.getStatus().status, 'draw');
  assert.match(insuff.getStatus().reason, /material insuficiente/i);

  // Regla de los 50 movimientos (halfmoveClock = 100)
  const fifty = new ChessGame('4k3/8/8/8/8/8/4R3/4K3 w - - 100 60');
  assert.equal(fifty.getStatus().status, 'draw');
  assert.match(fifty.getStatus().reason, /50 movimientos/i);

  // Triple repetición
  const rep = new ChessGame();
  const seq = [
    ['g1', 'f3'], ['g8', 'f6'],
    ['f3', 'g1'], ['f6', 'g8'],
    ['g1', 'f3'], ['g8', 'f6'],
    ['f3', 'g1'], ['f6', 'g8'],
  ];
  for (const [f, t] of seq) {
    assert.ok(rep.move(f, t));
  }
  assert.equal(rep.getStatus().status, 'draw');
  assert.match(rep.getStatus().reason, /triple repetición/i);
});

test('IA local encuentra mate en 1 y devuelve jugadas legales en los 3 niveles', () => {
  // Mate en 1 con Dama en g7 defendida por peón en f6
  const mateQueenFen = '6k1/5ppp/5PQ1/8/8/8/6PP/6K1 w - - 0 1';
  const mateRes = computeLocalBestMove(mateQueenFen, {
    level: 'intermedio',
    useBook: false,
  });
  assert.equal(mateRes.bestMove, 'g6g7');
  assert.equal(mateRes.mateIn, 1);

  // Mate del pasillo con Torre en d8
  const backRankFen = '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1';
  const backRankRes = computeLocalBestMove(backRankFen, {
    level: 'facil',
    useBook: false,
  });
  assert.equal(backRankRes.bestMove, 'd1d8');
  assert.equal(backRankRes.mateIn, 1);

  // En posición inicial, todos los niveles producen jugadas estrictamente legales
  for (const level of ['facil', 'intermedio', 'dificil']) {
    const res = computeLocalBestMove(INITIAL_FEN, { level });
    assert.ok(res.bestMove && res.bestMove.length >= 4);
    const checkGame = new ChessGame(INITIAL_FEN);
    assert.ok(checkGame.moveUci(res.bestMove), `Jugada legal para nivel ${level}`);
  }
});

test('HybridChessEngine usa motor local por defecto y expone preset Maestro (Stockfish)', async () => {
  assert.equal(ENGINE_PRESETS.maestro.provider, 'stockfish');
  const engine = new HybridChessEngine();
  try {
    const res = await engine.getBestMove(INITIAL_FEN, 'intermedio');
    assert.ok(res.bestMove);
    assert.equal(res.engine, 'local');
  } finally {
    engine.dispose();
  }
});

test('exportSnapshot y restoreSnapshot preservan partida completa, historial y estado', () => {
  const original = new ChessGame();
  assert.ok(original.move('e2', 'e4'));
  assert.ok(original.move('e7', 'e5'));
  assert.ok(original.move('g1', 'f3'));
  assert.ok(original.move('b8', 'c6'));
  assert.ok(original.move('f1', 'c4'));
  assert.ok(original.move('g8', 'f6'));
  assert.ok(original.move('e1', 'g1')); // enroque corto

  const snap = original.exportSnapshot();
  const restored = new ChessGame();
  assert.equal(restored.restoreSnapshot(snap), true);
  assert.equal(restored.fen, original.fen);
  assert.equal(restored.history.length, original.history.length);
  assert.deepEqual(
    restored.history.map((h) => h.san),
    original.history.map((h) => h.san)
  );

  // Un snapshot corrupto falla con seguridad volviendo a la posición inicial
  assert.equal(restored.restoreSnapshot({ initialFEN: INITIAL_FEN, moves: ['e2e8'] }), false);
  assert.equal(restored.fen, INITIAL_FEN);
});
