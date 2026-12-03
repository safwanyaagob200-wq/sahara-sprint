// Sahara Sprint — boot and the frame loop. Wires canvas, sound, input, the
// game state machine and the renderer together; also owns the mute key and
// the ?shot= screenshot mode (one composed frame, then window.__ready).

import { Input } from './input.js';
import { Game } from './race.js';
import { Renderer } from './render.js';
import { Sound } from './sound.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const sound = new Sound();
const input = new Input(canvas);
const game = new Game(sound);
const renderer = new Renderer();

let timeScale = 1;

// Playtest handle: lets a headless driver read state, enable an autopilot
// for the player car and stretch time. Harmless in normal play.
window.__game = {
  game,
  input,
  sound,
  setTimeScale(v) { timeScale = Math.max(0.25, Math.min(6, v || 1)); },
  setAutopilot(v) { game.autopilot = !!v; },
};

// Audio unlock + mute wiring.
const muteBtn = document.getElementById('btn-mute');
function refreshMuteIcon() {
  if (muteBtn) muteBtn.innerHTML = sound.muted ? '&#128263;' : '&#128266;';
}
window.addEventListener('pointerdown', () => sound.ensure(), { passive: true });
window.addEventListener('keydown', () => sound.ensure());
if (muteBtn) {
  muteBtn.addEventListener('click', () => {
    sound.ensure();
    sound.toggleMute();
    refreshMuteIcon();
  });
}

const params = new URLSearchParams(location.search);
const shot = params.get('shot');

if (shot) {
  stageShot(game, shot);
  renderer.draw(ctx, game);
  window.__ready = true;
} else {
  let last = performance.now();
  const frame = (now) => {
    let dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    dt *= timeScale;
    const presses = input.takePresses().filter((code) => {
      if (code === 'KeyM') {
        sound.ensure();
        sound.toggleMute();
        refreshMuteIcon();
        return false;
      }
      return true;
    });
    game.update(dt, input, presses);
    renderer.draw(ctx, game);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
