// sound.js — a tiny WebAudio synth: engine hum tied to speed, countdown
// and lap beeps, a finish jingle and a soft drift hiss. No audio files,
// everything is oscillators and filtered noise. Starts on first gesture.

export function createSound() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let muted = false;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 640;
      engineOsc.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(ctx.destination);
      engineOsc.start();
      return true;
    } catch {
      return false;
    }
  }

  function beep(freq, dur, type = 'square', vol = 0.12, when = 0) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g);
    g.connect(ctx.destination);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  return {
    unlock() { ensure(); },
    setMuted(m) {
      muted = m;
      if (engineGain) engineGain.gain.value = 0;
    },
    get muted() { return muted; },
    engine(speedRatio, boosting) {
      if (!ctx || !engineOsc || muted) return;
      const target = 55 + speedRatio * 165 + (boosting ? 30 : 0);
      engineOsc.frequency.setTargetAtTime(target, ctx.currentTime, 0.06);
      engineGain.gain.setTargetAtTime(
        0.015 + speedRatio * 0.035, ctx.currentTime, 0.09);
    },
    engineStop() {
      if (engineGain && ctx) {
        engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
      }
    },
    countBeep(final) { beep(final ? 880 : 440, final ? 0.34 : 0.16); },
    lapBeep() { beep(660, 0.12, 'square', 0.1); beep(990, 0.16, 'square', 0.1, 0.1); },
    nearMiss() { beep(1180, 0.07, 'triangle', 0.09); },
    draftOn() { beep(520, 0.09, 'sine', 0.1); beep(780, 0.12, 'sine', 0.1, 0.07); },
    jingle() {
      beep(523, 0.14, 'square', 0.11);
      beep(659, 0.14, 'square', 0.11, 0.13);
      beep(784, 0.14, 'square', 0.11, 0.26);
      beep(1046, 0.3, 'square', 0.12, 0.39);
    },
  };
}
