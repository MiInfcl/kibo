// Efectos de sonido sintetizados con Web Audio API
class RoadSoundEngine {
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

  laneShift() {
    this.playTone(260, 0.05, "triangle", 0.045);
    this.playTone(340, 0.05, "sine", 0.03, 0.02);
  }

  overtake(closeCall = false) {
    if (closeCall) {
      this.playTone(620, 0.08, "triangle", 0.075);
      this.playTone(930, 0.1, "sine", 0.06, 0.04);
    } else {
      this.playTone(490, 0.07, "sine", 0.05);
    }
  }

  crash() {
    this.playTone(130, 0.22, "sawtooth", 0.11, 0);
    this.playTone(85, 0.3, "triangle", 0.12, 0.05);
  }
}

window.roadSound = new RoadSoundEngine();
