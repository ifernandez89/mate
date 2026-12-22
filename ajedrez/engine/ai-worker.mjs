/**
 * Web Worker del motor local de ajedrez.
 * Ejecuta `computeLocalBestMove` fuera del hilo principal para mantener la UI fluida.
 */

import { computeLocalBestMove } from './local-ai.mjs';

self.onmessage = (event) => {
  const { id, type, fen, options } = event.data || {};
  if (type !== 'bestmove') return;

  try {
    const result = computeLocalBestMove(fen, options || {});
    self.postMessage({ id, ok: true, result });
  } catch (error) {
    self.postMessage({
      id,
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    });
  }
};
