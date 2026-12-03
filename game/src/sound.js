// sound.js — all audio is synthesized with Web Audio: a low engine
// hum whose pitch follows the player's speed, short bleeps for the
// countdown and UI, a thud for bumps, a skid hiss at big drift angles
// and a little fanfare on the podium. No audio files, no network.
//
// The context is created lazily on the first user gesture (browsers
// refuse audio before that) and every call is guarded, so the game —
// and especially the screenshot harness, which never gestures — runs
// silently and safely when audio is unavailable.

export function createSound() {
  const sound = {
    ctx: null,
    master: null,
    engineOsc: null,
    engineGain: null,
    skidGain: null,
    muted: false,
  };

  function ensure() {
    if (sound.ctx || typeof window === 'undefined') return sound.ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      sound.ctx = new AC();
      sound.master = sound.ctx.createGain();
      sound.master.gain.value = 0.5;
      sound.master.connect(sound.ctx.destination);
      // Engine: a sawtooth through a lowpass, gain tied to throttle.
      sound.engineOsc = sound.ctx.createOscillator();
      sound.engineOsc.type = 'sawtooth';
      sound.engineOsc.frequency.value = 55;
      const engineFilter = sound.ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 420;
      sound.engineGain = sound.ctx.createGain();
      sound.engineGain.gain.value = 0;
      sound.engineOsc.connect(engineFilter).connect(sound.engineGain).connect(sound.master);
      sound.engineOsc.start();
      // Skid: filtered noise, silent unless drifting.
      const noiseLen = sound.ctx.sampleRate * 0.5;
      const noiseBuf = sound.ctx.createBuffer(1, noiseLen, sound.ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < noiseLen; i++) data[i] = Math.random() * 2 - 1;
      const noise = sound.ctx.createBufferSource();
      noise.buffer = noiseBuf;
      noise.loop = true;
      const noiseFilter = sound.ctx.createBiquadFilter();
      noiseFilter.type = 'bandpass';
      noiseFilter.frequency.value = 900;
      sound.skidGain = sound.ctx.createGain();
      sound.skidGain.gain.value = 0;
      noise.connect(noiseFilter).connect(sound.skidGain).connect(sound.master);
      noise.start();
    } catch {
      sound.ctx = null;
    }
    return sound.ctx;
  }

  // Call from any user-gesture handler (key press, tap).
  sound.unlock = () => {
    const ctx = ensure();
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
  };

  sound.toggleMute = () => {
    sound.muted = !sound.muted;
    if (sound.master && sound.ctx) {
      sound.master.gain.setValueAtTime(sound.muted ? 0 : 0.5, sound.ctx.currentTime);
    }
    return sound.muted;
  };

  // One short tone. freq Hz, dur seconds, type, volume, slideTo.
  sound.beep = (freq, dur = 0.12, type = 'square', vol = 0.16, slideTo = 0) => {
    const ctx = ensure();
    if (!ctx || sound.muted) return;
    try {
      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(gain).connect(sound.master);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    } catch { /* audio is decoration; never break the game */ }
  };

  sound.countBeep = (final) => sound.beep(final ? 880 : 440, final ? 0.34 : 0.14, 'square', 0.2);
  sound.uiMove = () => sound.beep(660, 0.05, 'square', 0.07);
  sound.uiPick = () => sound.beep(990, 0.09, 'square', 0.12, 1320);
  sound.bump = () => sound.beep(90, 0.14, 'sine', 0.3, 48);
  sound.lapChime = () => { sound.beep(784, 0.1, 'square', 0.12); setTimeout(() => sound.beep(1175, 0.16, 'square', 0.12), 90); };
  sound.fanfare = () => {
    const notes = [523, 659, 784, 1047];
    notes.forEach((n, i) => setTimeout(() => sound.beep(n, 0.22, 'triangle', 0.18), i * 130));
  };

  // Per-frame: engine pitch/gain from the player's speed and throttle,
  // skid hiss from drift. Cheap and safe to call every step.
  sound.updateEngine = (speedRatio, throttle, drift, racing) => {
    if (!sound.ctx || !sound.engineOsc) return;
    const t = sound.ctx.currentTime;
    const freq = 52 + Math.abs(speedRatio) * 165;
    sound.engineOsc.frequency.setTargetAtTime(freq, t, 0.06);
    const target = racing && !sound.muted ? 0.028 + throttle * 0.05 + Math.abs(speedRatio) * 0.03 : 0;
    sound.engineGain.gain.setTargetAtTime(target, t, 0.09);
    if (sound.skidGain) {
      sound.skidGain.gain.setTargetAtTime(racing && drift > 0.4 ? 0.05 : 0, t, 0.05);
    }
  };

  return sound;
}
