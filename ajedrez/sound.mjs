/**
 * Efectos de sonido sutiles sintetizados con Web Audio API (sin archivos externos).
 */

class SoundFX {
  constructor() {
    this.ctx = null;
    this.enabled = true;
  }

  _ensureCtx() {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  _tone(freq, duration, type = 'triangle', gainPeak = 0.08, delay = 0) {
    const ctx = this._ensureCtx();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq * 0.65), now + duration);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playMove() {
    this._tone(210, 0.065, 'triangle', 0.09);
  }

  playCapture() {
    this._tone(160, 0.085, 'sawtooth', 0.08);
    this._tone(95, 0.09, 'triangle', 0.1, 0.015);
  }

  playCastle() {
    this._tone(210, 0.055, 'triangle', 0.08, 0);
    this._tone(265, 0.065, 'triangle', 0.08, 0.075);
  }

  playCheck() {
    this._tone(520, 0.12, 'sine', 0.09, 0);
    this._tone(660, 0.15, 'sine', 0.08, 0.07);
  }

  playGameOver(isCheckmate = true) {
    if (isCheckmate) {
      this._tone(392, 0.14, 'triangle', 0.09, 0);
      this._tone(494, 0.16, 'triangle', 0.09, 0.12);
      this._tone(587, 0.28, 'triangle', 0.1, 0.24);
    } else {
      this._tone(330, 0.16, 'sine', 0.07, 0);
      this._tone(294, 0.24, 'sine', 0.07, 0.14);
    }
  }
}

export const soundFx = new SoundFX();
