// Sonidos sintetizados con Web Audio API (sin archivos externos)
class AimSoundEngine {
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

  playTone(freq, duration, type = "sine", gainVal = 0.07, delay = 0) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  hit(ring, streak) {
    const pitchBoost = Math.min(streak, 10) * 22;
    if (ring === "bull") {
      this.playTone(740 + pitchBoost, 0.09, "triangle", 0.09);
      this.playTone(1080 + pitchBoost, 0.12, "sine", 0.07, 0.03);
    } else if (ring === "mid") {
      this.playTone(540 + pitchBoost, 0.08, "triangle", 0.075);
    } else {
      this.playTone(390 + pitchBoost, 0.075, "sine", 0.065);
    }
  }

  goldenHit() {
    this.playTone(880, 0.09, "triangle", 0.085);
    this.playTone(1318.5, 0.14, "sine", 0.08, 0.04);
  }

  miss() {
    this.playTone(145, 0.09, "sawtooth", 0.045);
  }

  tick() {
    this.playTone(620, 0.04, "sine", 0.04);
  }

  roundEnd() {
    const notes = [440, 554.37, 659.25];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.16, "triangle", 0.075, idx * 0.08);
    });
  }

  fanfare() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.22, "sine", 0.085, idx * 0.08);
    });
  }
}

window.aimSound = new AimSoundEngine();
