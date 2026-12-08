// Efectos de sonido sintetizados con Web Audio API (sin archivos externos)
class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  ensureContext() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  playTone(freq, duration, type = "sine", gainVal = 0.08, delay = 0) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  move() {
    this.playTone(220, 0.045, "triangle", 0.035);
  }

  rotate() {
    this.playTone(340, 0.06, "sine", 0.045);
  }

  lock() {
    this.playTone(150, 0.08, "triangle", 0.06);
  }

  hardDrop() {
    this.playTone(180, 0.09, "sawtooth", 0.05);
    this.playTone(110, 0.11, "triangle", 0.06, 0.02);
  }

  hold() {
    this.playTone(290, 0.06, "sine", 0.045);
    this.playTone(410, 0.07, "sine", 0.04, 0.04);
  }

  clear(lines, comboLevel) {
    const base = 360 + Math.min(comboLevel, 8) * 38;
    const steps = Math.min(lines + 1, 5);
    for (let i = 0; i < steps; i++) {
      this.playTone(base + i * 95, 0.14, "triangle", 0.075, i * 0.055);
    }
  }

  allClear() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.22, "sine", 0.08, idx * 0.07);
    });
  }

  gameOver() {
    this.playTone(280, 0.18, "sawtooth", 0.06, 0);
    this.playTone(220, 0.22, "sawtooth", 0.06, 0.15);
    this.playTone(165, 0.35, "triangle", 0.07, 0.3);
  }
}

window.soundEngine = new SoundEngine();
