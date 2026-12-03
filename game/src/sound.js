// sound.js — Web Audio bleeps and an engine hum, all synthesised, no
// files. One job: noise. The context is created lazily on the first user
// gesture; M (handled by the race module) flips `muted`.

export class SoundFX {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.engineFilter = null;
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
    this.master.gain.value = this.muted ? 0 : 0.5;
    this.master.connect(this.ctx.destination);
    return true;
  }

  setMuted(m) {
    this.muted = m;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(m ? 0 : 0.5, this.ctx.currentTime, 0.02);
    }
  }

  tone(freq, dur, { type = 'square', vol = 0.16, slide = 0, delay = 0 } = {}) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  click() { this.tone(660, 0.06, { vol: 0.10 }); }
  count(final) { this.tone(final ? 880 : 440, final ? 0.34 : 0.16, { vol: 0.20 }); }
  lap() { this.tone(740, 0.10, { vol: 0.14 }); this.tone(990, 0.14, { vol: 0.14, delay: 0.09 }); }
  split(good) { this.tone(good ? 1040 : 520, 0.12, { type: 'triangle', vol: 0.16 }); }
  finish() {
    [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.22, { vol: 0.16, delay: i * 0.11 }));
  }
  bump() {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * 0.07);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    const g = this.ctx.createGain();
    g.gain.value = 0.22;
    src.connect(filter).connect(g).connect(this.master);
    src.start(t0);
  }

  engineStart() {
    if (!this.ctx || this.engineOsc) return;
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 55;
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 320;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0.0;
    this.engineOsc.connect(this.engineFilter).connect(this.engineGain).connect(this.master);
    this.engineOsc.start();
  }

  // frac: 0..1 of top speed. Off-road adds a rattle by wobbling the filter.
  engineSet(frac, offroad, running) {
    if (!this.ctx || !this.engineOsc) return;
    const t = this.ctx.currentTime;
    const f = 52 + frac * 128;
    this.engineOsc.frequency.setTargetAtTime(f, t, 0.06);
    this.engineFilter.frequency.setTargetAtTime(280 + frac * 640 + (offroad ? 90 : 0), t, 0.06);
    this.engineGain.gain.setTargetAtTime(running && !this.muted ? 0.045 + frac * 0.05 : 0, t, 0.09);
  }

  engineStop() {
    if (this.engineOsc) {
      try { this.engineOsc.stop(); } catch { /* already stopped */ }
      this.engineOsc = null;
    }
  }
}
