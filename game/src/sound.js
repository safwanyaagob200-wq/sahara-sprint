// Sahara Sprint — sound: tiny Web Audio bleeps and an engine hum, all
// synthesized live. The context is created lazily on the first user gesture
// (browsers refuse audio before one). M toggles a master mute.

export class Sound {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;
    this.master.connect(this.ctx.destination);
    return true;
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.9, this.ctx.currentTime, 0.02);
    }
    return this.muted;
  }

  beep(freq, dur = 0.12, type = 'square', vol = 0.12, delay = 0, slideTo = 0) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  click() { this.beep(660, 0.05, 'square', 0.06); }
  countBeep() { this.beep(440, 0.14, 'square', 0.14); }
  goBeep() { this.beep(880, 0.34, 'square', 0.16); }
  lapBeep() { this.beep(740, 0.09, 'triangle', 0.14); this.beep(990, 0.12, 'triangle', 0.12, 0.08); }
  bump() { this.beep(95, 0.09, 'triangle', 0.22, 0, 55); }
  jingle() {
    const notes = [523, 659, 784, 1046];
    notes.forEach((f, i) => this.beep(f, 0.16, 'triangle', 0.14, i * 0.11));
  }

  engineStart() {
    if (!this.ctx || this.engineOsc) return;
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 55;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0.0;
    this.engineOsc.connect(filter);
    filter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engineOsc.start();
  }

  engineSet(frac) {
    if (!this.engineOsc || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.engineOsc.frequency.setTargetAtTime(55 + frac * 165, t, 0.06);
    this.engineGain.gain.setTargetAtTime(0.012 + frac * 0.02, t, 0.09);
  }

  engineStop() {
    if (!this.engineOsc || !this.ctx) return;
    const osc = this.engineOsc;
    const gain = this.engineGain;
    gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
    window.setTimeout(() => { try { osc.stop(); } catch { /* already gone */ } }, 220);
    this.engineOsc = null;
    this.engineGain = null;
  }
}
