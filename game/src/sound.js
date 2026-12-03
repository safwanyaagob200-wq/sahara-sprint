// Sound from almost nothing: a sawtooth through a low-pass filter sings the
// engine note, and short beeps mark the countdown, the laps and the finish.
// Nothing is built until the first user gesture (browsers refuse audio before
// one) and every call is guarded, so a machine with no sound plays in silence
// instead of erroring.

export function createSound() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let engineFilter = null;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return true;
    }
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      ctx = new AudioContext();
      return true;
    } catch {
      return false;
    }
  }

  function beep(freq, seconds, { type = 'sine', gain = 0.16, when = 0, slideTo = 0 } = {}) {
    if (!ensure()) return;
    try {
      const osc = ctx.createOscillator();
      const amp = ctx.createGain();
      const start = ctx.currentTime + when;
      osc.type = type;
      osc.frequency.setValueAtTime(freq, start);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + seconds);
      amp.gain.setValueAtTime(gain, start);
      amp.gain.exponentialRampToValueAtTime(0.001, start + seconds);
      osc.connect(amp).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + seconds + 0.02);
    } catch {
      // A beep that fails is just silence; the game never notices.
    }
  }

  return {
    unlock() {
      ensure();
    },
    count() {
      beep(440, 0.14, { type: 'square', gain: 0.1 });
    },
    go() {
      beep(880, 0.34, { type: 'square', gain: 0.12 });
    },
    lap() {
      beep(660, 0.1, { gain: 0.12 });
      beep(990, 0.16, { gain: 0.12, when: 0.09 });
    },
    finalLap() {
      beep(587, 0.1, { gain: 0.12 });
      beep(880, 0.1, { gain: 0.12, when: 0.1 });
      beep(1174, 0.2, { gain: 0.12, when: 0.2 });
    },
    finish() {
      beep(523, 0.12, { gain: 0.13 });
      beep(659, 0.12, { gain: 0.13, when: 0.12 });
      beep(784, 0.12, { gain: 0.13, when: 0.24 });
      beep(1046, 0.3, { gain: 0.13, when: 0.36 });
    },
    /** Start the engine note (once); call it when a race gets going. */
    engineStart() {
      if (!ensure() || engineOsc) return;
      try {
        engineOsc = ctx.createOscillator();
        engineFilter = ctx.createBiquadFilter();
        engineGain = ctx.createGain();
        engineOsc.type = 'sawtooth';
        engineOsc.frequency.value = 55;
        engineFilter.type = 'lowpass';
        engineFilter.frequency.value = 420;
        engineGain.gain.value = 0;
        engineOsc.connect(engineFilter).connect(engineGain).connect(ctx.destination);
        engineOsc.start();
      } catch {
        engineOsc = null;
      }
    },
    /** Feed the engine: speedRatio 0..1, and whether the car is churning sand. */
    engine(speedRatio, offroad) {
      if (!ctx || !engineOsc) return;
      try {
        const now = ctx.currentTime;
        const freq = 52 + speedRatio * 118 + (offroad ? 9 : 0);
        engineOsc.frequency.setTargetAtTime(freq, now, 0.06);
        engineFilter.frequency.setTargetAtTime(340 + speedRatio * 640, now, 0.08);
        engineGain.gain.setTargetAtTime(0.028 + speedRatio * 0.03, now, 0.09);
      } catch {
        // Silence again.
      }
    },
    engineStop() {
      if (!ctx || !engineOsc) return;
      try {
        engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
        const osc = engineOsc;
        window.setTimeout(() => {
          try {
            osc.stop();
          } catch {
            // Already stopped.
          }
        }, 220);
      } catch {
        // Nothing to stop.
      }
      engineOsc = null;
    },
  };
}
