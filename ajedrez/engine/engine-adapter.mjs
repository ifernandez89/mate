/**
 * Adaptador de Motor Híbrido para Jaque Mate (Mate Argentino).
 *
 * Arquitectura:
 * 1. `LocalEngineProvider` (por defecto): carga instantánea (~15 KB), corre en
 *    Web Worker propio (`ai-worker.mjs`) con respaldo automático en hilo principal.
 *    Cubre los niveles Principiante, Intermedio y Difícil sin descargas externas.
 * 2. `StockfishProvider` (bajo demanda): carga diferida de Stockfish JS single-thread
 *    (~1.2 MB) mediante Blob Worker solo cuando el jugador elige "Maestro · Stockfish"
 *    o activa el motor Stockfish para análisis. Compatible con GitHub Pages sin
 *    necesidad de cabeceras COOP/COEP. Si falla la red, cae con gracia al motor local.
 */

import { computeLocalBestMove } from './local-ai.mjs';

export const STOCKFISH_CDN_URLS = [
  'https://cdnjs.cloudflare.com/ajax/libs/stockfish.js/10.0.2/stockfish.js',
  'https://cdn.jsdelivr.net/npm/stockfish.js@10.0.2/stockfish.js',
];

export const ENGINE_PRESETS = {
  facil: {
    id: 'facil',
    name: 'Principiante',
    subtitle: 'Motor local · ~900 Elo',
    provider: 'local',
    level: 'facil',
  },
  intermedio: {
    id: 'intermedio',
    name: 'Intermedio',
    subtitle: 'Motor local · ~1300 Elo',
    provider: 'local',
    level: 'intermedio',
  },
  dificil: {
    id: 'dificil',
    name: 'Difícil',
    subtitle: 'Motor local · ~1650 Elo',
    provider: 'local',
    level: 'dificil',
  },
  maestro: {
    id: 'maestro',
    name: 'Maestro (Stockfish)',
    subtitle: 'Híbrido bajo demanda · UCI',
    provider: 'stockfish',
    skillLevel: 16,
    movetime: 900,
    fallbackLevel: 'dificil',
  },
};

class LocalEngineProvider {
  constructor() {
    this.worker = null;
    this.workerDisabled = false;
    this.reqId = 0;
    this.pending = new Map();
  }

  _ensureWorker() {
    if (this.worker || this.workerDisabled || typeof Worker === 'undefined') {
      return this.worker;
    }
    try {
      const workerUrl = new URL('./ai-worker.mjs', import.meta.url);
      this.worker = new Worker(workerUrl, { type: 'module' });
      this.worker.onmessage = (event) => {
        const { id, ok, result, error } = event.data || {};
        const entry = this.pending.get(id);
        if (!entry) return;
        this.pending.delete(id);
        if (ok) entry.resolve(result);
        else entry.reject(new Error(error || 'Error en worker local'));
      };
      this.worker.onerror = () => {
        // Si el navegador bloquea Module Workers (ej. file://), usar respaldo en hilo principal
        this.workerDisabled = true;
        this.worker?.terminate();
        this.worker = null;
        for (const [, entry] of this.pending) {
          entry.fallback();
        }
        this.pending.clear();
      };
    } catch {
      this.workerDisabled = true;
      this.worker = null;
    }
    return this.worker;
  }

  getBestMove(fen, options = {}) {
    const worker = this._ensureWorker();
    if (!worker) {
      return new Promise((resolve) => {
        setTimeout(() => resolve(computeLocalBestMove(fen, options)), 15);
      });
    }

    return new Promise((resolve, reject) => {
      const id = ++this.reqId;
      this.pending.set(id, {
        resolve,
        reject,
        fallback: () => resolve(computeLocalBestMove(fen, options)),
      });
      worker.postMessage({ id, type: 'bestmove', fen, options });
    });
  }

  dispose() {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    this.pending.clear();
  }
}

class StockfishProvider {
  constructor() {
    this.worker = null;
    this.blobUrl = null;
    this.readyPromise = null;
    this.state = 'idle'; // idle | loading | ready | error
    this.lastError = null;
    this.activeRequest = null;
  }

  async ensureReady(onStatusChange) {
    if (this.state === 'ready' && this.worker) return true;
    if (this.readyPromise) return this.readyPromise;

    this.state = 'loading';
    this.lastError = null;
    onStatusChange?.({
      provider: 'stockfish',
      state: 'loading',
      message: 'Descargando Stockfish bajo demanda (~1,2 MB)…',
    });

    this.readyPromise = (async () => {
      let scriptText = null;
      let lastErr = null;

      for (const url of STOCKFISH_CDN_URLS) {
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 12000);
          const response = await fetch(url, { signal: controller.signal });
          clearTimeout(timer);
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          scriptText = await response.text();
          if (scriptText && scriptText.length > 50000) break;
        } catch (err) {
          lastErr = err;
        }
      }

      if (!scriptText) {
        this.state = 'error';
        this.lastError = lastErr || new Error('No se pudo descargar Stockfish');
        this.readyPromise = null;
        onStatusChange?.({
          provider: 'stockfish',
          state: 'error',
          message: 'Sin conexión para Stockfish; usando Motor Local (Difícil).',
        });
        return false;
      }

      return new Promise((resolve) => {
        try {
          const blob = new Blob([scriptText], { type: 'application/javascript' });
          this.blobUrl = URL.createObjectURL(blob);
          const worker = new Worker(this.blobUrl);
          this.worker = worker;

          const timeout = setTimeout(() => {
            if (this.state !== 'ready') {
              this.state = 'error';
              this.readyPromise = null;
              this.dispose();
              resolve(false);
            }
          }, 8000);

          worker.onmessage = (event) => {
            const line = typeof event.data === 'string' ? event.data : '';
            if (!line) return;

            if (line === 'uciok') {
              worker.postMessage('isready');
              return;
            }

            if (line === 'readyok' && this.state === 'loading') {
              clearTimeout(timeout);
              this.state = 'ready';
              onStatusChange?.({
                provider: 'stockfish',
                state: 'ready',
                message: 'Stockfish UCI listo (en memoria)',
              });
              resolve(true);
              return;
            }

            this._handleUciLine(line);
          };

          worker.onerror = () => {
            clearTimeout(timeout);
            this.state = 'error';
            this.readyPromise = null;
            this.dispose();
            resolve(false);
          };

          worker.postMessage('uci');
        } catch (err) {
          this.state = 'error';
          this.lastError = err;
          this.readyPromise = null;
          resolve(false);
        }
      });
    })();

    return this.readyPromise;
  }

  _handleUciLine(line) {
    const req = this.activeRequest;
    if (!req) return;

    if (line.startsWith('info ')) {
      const depthMatch = line.match(/\bdepth (\d+)/);
      if (depthMatch) req.depth = Number(depthMatch[1]);

      const cpMatch = line.match(/\bscore cp (-?\d+)/);
      if (cpMatch) {
        const rawCp = Number(cpMatch[1]);
        req.scoreCp = req.sideToMove === 'w' ? rawCp : -rawCp;
        req.mateIn = null;
      }

      const mateMatch = line.match(/\bscore mate (-?\d+)/);
      if (mateMatch) {
        const rawMate = Number(mateMatch[1]);
        req.mateIn = req.sideToMove === 'w' ? rawMate : -rawMate;
        req.scoreCp = req.mateIn >= 0 ? 29000 : -29000;
      }
      return;
    }

    if (line.startsWith('bestmove ')) {
      const parts = line.split(/\s+/);
      const best = parts[1] && parts[1] !== '(none)' ? parts[1] : null;
      clearTimeout(req.timer);
      this.activeRequest = null;
      req.resolve({
        bestMove: best,
        scoreCp: req.scoreCp,
        mateIn: req.mateIn,
        depth: req.depth,
        nodes: 0,
        fromBook: false,
        engine: 'stockfish',
      });
    }
  }

  async getBestMove(fen, { skillLevel = 16, movetime = 900, onStatusChange } = {}) {
    const ok = await this.ensureReady(onStatusChange);
    if (!ok || !this.worker) return null;

    if (this.activeRequest) {
      this.worker.postMessage('stop');
      clearTimeout(this.activeRequest.timer);
      this.activeRequest.resolve(null);
      this.activeRequest = null;
    }

    const sideToMove = fen.split(/\s+/)[1] === 'b' ? 'b' : 'w';

    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        if (this.activeRequest) {
          this.worker?.postMessage('stop');
        }
      }, movetime + 2500);

      this.activeRequest = {
        resolve,
        timer,
        sideToMove,
        scoreCp: 0,
        mateIn: null,
        depth: 0,
      };

      this.worker.postMessage(`setoption name Skill Level value ${skillLevel}`);
      this.worker.postMessage(`position fen ${fen}`);
      this.worker.postMessage(`go movetime ${movetime}`);
    });
  }

  dispose() {
    if (this.activeRequest) {
      clearTimeout(this.activeRequest.timer);
      this.activeRequest = null;
    }
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    if (this.blobUrl) {
      URL.revokeObjectURL(this.blobUrl);
      this.blobUrl = null;
    }
    this.state = 'idle';
    this.readyPromise = null;
  }
}

/**
 * Fachada híbrida unificada consumida por la interfaz del tablero.
 */
export class HybridChessEngine {
  constructor(onStatusChange = null) {
    this.local = new LocalEngineProvider();
    this.stockfish = new StockfishProvider();
    this.onStatusChange = onStatusChange;
  }

  async preloadStockfish() {
    return this.stockfish.ensureReady(this.onStatusChange);
  }

  getStockfishState() {
    return this.stockfish.state;
  }

  async getBestMove(fen, presetId = 'intermedio', extraOptions = {}) {
    const preset = ENGINE_PRESETS[presetId] || ENGINE_PRESETS.intermedio;

    if (preset.provider === 'stockfish') {
      const sfResult = await this.stockfish.getBestMove(fen, {
        skillLevel: extraOptions.skillLevel ?? preset.skillLevel,
        movetime: extraOptions.movetime ?? preset.movetime,
        onStatusChange: this.onStatusChange,
      });

      if (sfResult && sfResult.bestMove) {
        return sfResult;
      }

      // Respaldo automático y transparente al motor local (Difícil)
      const fallback = await this.local.getBestMove(fen, {
        level: preset.fallbackLevel || 'dificil',
        ...extraOptions,
      });
      return { ...fallback, fallbackFrom: 'stockfish' };
    }

    return this.local.getBestMove(fen, {
      level: preset.level,
      ...extraOptions,
    });
  }

  async getHint(fen, preferStockfish = false) {
    if (preferStockfish && this.stockfish.state === 'ready') {
      const sf = await this.stockfish.getBestMove(fen, {
        skillLevel: 20,
        movetime: 650,
        onStatusChange: this.onStatusChange,
      });
      if (sf && sf.bestMove) return sf;
    }
    return this.local.getBestMove(fen, {
      level: 'dificil',
      randomnessCp: 0,
      timeLimitMs: 550,
    });
  }

  dispose() {
    this.local.dispose();
    this.stockfish.dispose();
  }
}
