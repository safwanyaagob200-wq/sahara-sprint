// sound.js — the whole soundtrack is a handful of Web Audio bleeps: no
// audio files, nothing to load. The context is created lazily on the first
// note (browsers refuse sound before a gesture), every note is a short
// oscillator blip through one master gain, and M — or the speaker button —
// mutes the lot.

export class SoundFX {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return true;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.16;
      this.master.connect(this.ctx.destination);
      return true;
    } catch {
      return false;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  // One blip: freq in Hz, dur in seconds, delay offsets it from now.
  blip(freq, dur = 0.12, type = 'square', vol = 1, delay = 0) {
    if (this.muted || !this.ensure()) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  count(final) {
    if (final) { this.blip(880, 0.34, 'square', 1); this.blip(1320, 0.34, 'square', 0.5); }
    else this.blip(440, 0.14, 'square', 0.9);
  }

  lap() {
    this.blip(660, 0.1, 'square', 0.8);
    this.blip(990, 0.16, 'square', 0.8, 0.09);
  }

  finalLap() {
    this.blip(587, 0.1, 'square', 0.85);
    this.blip(880, 0.1, 'square', 0.85, 0.1);
    this.blip(1174, 0.2, 'square', 0.85, 0.2);
  }

  finish() {
    const notes = [523, 659, 784, 1046];
    notes.forEach((f, i) => this.blip(f, 0.22, 'square', 0.9, i * 0.13));
  }

  bump() {
    this.blip(110, 0.09, 'sawtooth', 0.9);
    this.blip(74, 0.12, 'square', 0.6, 0.02);
  }

  click() {
    this.blip(740, 0.05, 'square', 0.5);
  }
}
