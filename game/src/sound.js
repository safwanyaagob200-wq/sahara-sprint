// sound.js — all audio is synthesized with Web Audio: short bleeps for the
// countdown, laps and menus, a thud for car-to-car bumps, a little jingle at
// the finish, and a two-oscillator engine hum whose pitch follows the
// player's speed. M toggles mute. Everything is best-effort: if the browser
// refuses an AudioContext (headless runs, autoplay policy) the game simply
// stays silent instead of failing.

let ctx = null;
let master = null;
let engineOsc = null;
let engineOsc2 = null;
let engineGain = null;
let muted = false;

export function isMuted() {
  return muted;
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}

// Create the context on the first user gesture; safe to call every frame.
export function ensureAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return;
  }
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
  } catch {
    ctx = null;
  }
}

function tone(freq, dur, type, vol, when = 0, slideTo = 0) {
  if (!ctx || muted) return;
  try {
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo > 0) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  } catch {
    /* silent */
  }
}

export function beep(freq = 660, dur = 0.09) {
  tone(freq, dur, 'square', 0.16);
}

export function countBeep(final) {
  if (final) {
    tone(880, 0.34, 'square', 0.2, 0, 1320);
  } else {
    tone(440, 0.14, 'square', 0.18);
  }
}

export function lapJingle() {
  tone(660, 0.09, 'square', 0.14);
  tone(880, 0.12, 'square', 0.14, 0.08);
}

export function finishJingle() {
  const notes = [523, 659, 784, 1046];
  notes.forEach((n, i) => tone(n, 0.16, 'square', 0.16, i * 0.11));
  tone(1318, 0.4, 'square', 0.14, 0.48);
}

export function bumpThud(strength = 1) {
  if (!ctx || muted) return;
  try {
    const t0 = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(120, t0);
    osc.frequency.exponentialRampToValueAtTime(38, t0 + 0.16);
    gain.gain.setValueAtTime(0.3 * Math.min(1, strength), t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.18);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + 0.2);
  } catch {
    /* silent */
  }
}

export function menuMove() {
  tone(520, 0.05, 'square', 0.1);
}

export function menuConfirm() {
  tone(740, 0.07, 'square', 0.13);
  tone(990, 0.1, 'square', 0.12, 0.06);
}

// Engine hum: call every frame with the player's speed ratio (0..1) and
// whether a race is running. The oscillators are created lazily and parked
// at zero gain whenever no race is on.
export function engineUpdate(ratio, running) {
  if (!ctx) return;
  try {
    if (!engineOsc) {
      engineOsc = ctx.createOscillator();
      engineOsc2 = ctx.createOscillator();
      engineGain = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      engineOsc.type = 'sawtooth';
      engineOsc2.type = 'square';
      engineGain.gain.value = 0;
      engineOsc.connect(filter);
      engineOsc2.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(master);
      engineOsc.start();
      engineOsc2.start();
    }
    const target = running && !muted ? 0.05 + ratio * 0.03 : 0;
    const freq = 55 + ratio * 165;
    engineOsc.frequency.setTargetAtTime(freq, ctx.currentTime, 0.06);
    engineOsc2.frequency.setTargetAtTime(freq * 1.5 + 3, ctx.currentTime, 0.06);
    engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.09);
  } catch {
    /* silent */
  }
}
