// Sahara Sprint — Web Audio sound: countdown bleeps, lap jingles, bump
// thuds, near-miss whooshes and a two-oscillator engine hum whose pitch
// follows the player's speed. Everything is synthesised; no audio files.
// The context unlocks on the first key or pointer gesture, and the mute
// choice persists in localStorage.

import { STORAGE_MUTED } from './config.js';

export class Sound {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.engineOsc = null;
    this.engineOsc2 = null;
    this.engineGain = null;
    this.muted = false;
    try {
      this.muted = localStorage.getItem(STORAGE_MUTED) === '1';
    } catch { /* storage unavailable */ }
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.5;
      this.master.connect(this.ctx.destination);
    } catch { /* audio unavailable */ }
  }

  toggleMute() {
    this.muted = !this.muted;
    try {
      localStorage.setItem(STORAGE_MUTED, this.muted ? '1' : '0');
    } catch { /* ignore */ }
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.5, this.ctx.currentTime, 0.02);
    }
    return this.muted;
  }

  beep(freq, dur = 0.12, type = 'square', vol = 0.2, delay = 0, slide = 0) {
    if (!this.ctx || this.muted) return;
    try {
      const t0 = this.ctx.currentTime + delay;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
      gain.gain.setValueAtTime(vol, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      osc.connect(gain).connect(this.master);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    } catch { /* ignore */ }
  }

  countBeep(final) {
    this.beep(final ? 880 : 440, final ? 0.34 : 0.14, 'square', 0.22);
  }

  lapJingle() {
    this.beep(660, 0.1, 'square', 0.16);
    this.beep(880, 0.16, 'square', 0.16, 0.09);
  }

  finishJingle() {
    const notes = [523, 659, 784, 1047];
    notes.forEach((n, i) => this.beep(n, 0.22, 'square', 0.18, i * 0.13));
  }

  bump(hard) {
    if (!this.ctx || this.muted) return;
    try {
      const dur = hard ? 0.16 : 0.09;
      const buffer = this.ctx.createBuffer(1, this.ctx.sampleRate * dur, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = hard ? 500 : 800;
      const gain = this.ctx.createGain();
      gain.gain.value = hard ? 0.5 : 0.28;
      src.connect(filter).connect(gain).connect(this.master);
      src.start();
    } catch { /* ignore */ }
  }

  whoosh() {
    this.beep(300, 0.18, 'sawtooth', 0.07, 0, 500);
  }

  boostLoop(on) {
    if (!this.ctx || this.muted) return;
    if (on) this.beep(180, 0.3, 'sawtooth', 0.1, 0, 420);
  }

  engine(on, speedRatio) {
    if (!this.ctx) return;
    try {
      if (on && !this.engineOsc) {
        this.engineOsc = this.ctx.createOscillator();
        this.engineOsc2 = this.ctx.createOscillator();
        this.engineGain = this.ctx.createGain();
        const filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 420;
        this.engineOsc.type = 'sawtooth';
        this.engineOsc2.type = 'square';
        this.engineGain.gain.value = 0.0;
        this.engineOsc.connect(filter);
        this.engineOsc2.connect(filter);
        filter.connect(this.engineGain).connect(this.master);
        this.engineOsc.start();
        this.engineOsc2.start();
      }
      if (this.engineOsc) {
        const f = 55 + speedRatio * 165;
        const t = this.ctx.currentTime;
        this.engineOsc.frequency.setTargetAtTime(f, t, 0.06);
        this.engineOsc2.frequency.setTargetAtTime(f * 1.5 + 3, t, 0.06);
        this.engineGain.gain.setTargetAtTime(on ? 0.055 + speedRatio * 0.05 : 0, t, 0.09);
      }
    } catch { /* ignore */ }
  }
}
