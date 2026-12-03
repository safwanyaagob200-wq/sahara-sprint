// main.js — the boot and the loop. It wires the pieces together (race,
// renderer, input, sound), answers the keys that are not driving (start,
// pause, restart, mute), and either runs the animation loop or, when the
// URL asks for a staged scene (?shot=...), paints exactly one frame for
// the screenshotter and says so on window.__shotReady.

import { MAX_SPEED } from './config.js';
import { Race } from './race.js';
import { Renderer } from './render.js';
import { Input } from './input.js';
import { SoundFX } from './sound.js';
import { stageScene } from './shots.js';
import { forwardSpeed } from './cars.js';

const canvas = document.getElementById('stage');
const race = new Race();
const renderer = new Renderer(canvas);
const input = new Input(document);
const sfx = new SoundFX();

input.bindButton(document.getElementById('btn-left'), 'left');
input.bindButton(document.getElementById('btn-right'), 'right');
input.bindButton(document.getElementById('btn-gas'), 'gas');
input.bindButton(document.getElementById('btn-brake'), 'brake');

const startBtn = document.getElementById('btn-start');
const muteBtn = document.getElementById('btn-mute');
function begin() {
  sfx.ensure();
  sfx.click();
  race.startRace();
}
startBtn.addEventListener('click', begin);
canvas.addEventListener('pointerdown', () => {
  if (race.state === 'title') begin();
});
muteBtn.addEventListener('click', () => {
  sfx.toggleMute();
  muteBtn.textContent = sfx.muted ? '🔇' : '🔊';
});

const ui = () => ({ touchMode: input.touchMode, muted: sfx.muted });

// A small handle for automated playtests (and curious players in the
// console): the live race and input objects, nothing more.
window.__game = { race, input };

const params = new URLSearchParams(location.search);
if (params.has('shot')) {
  stageScene(race, params.get('shot'), Number(params.get('seed') || 7));
  renderer.draw(race, ui());
  window.__shotReady = true;
} else {
  let last = performance.now();
  const loop = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;

    if (input.wasPressed('KeyM')) {
      sfx.toggleMute();
      muteBtn.textContent = sfx.muted ? '🔇' : '🔊';
    }
    if (input.wasPressed('KeyP')) race.togglePause();
    if (input.wasPressed('KeyR') && race.state !== 'countdown') begin();
    if ((input.wasPressed('Enter') || input.wasPressed('Space')) && race.state === 'title') begin();
    if (race.state === 'finished' && input.wasPressed('Enter')) begin();

    const speedRatio = Math.min(1, Math.abs(forwardSpeed(race.player)) / MAX_SPEED);
    const ctl = input.control(dt, speedRatio, race.state === 'racing');
    race.frame(dt, ctl, input.touchMode, sfx);
    renderer.draw(race, ui());

    document.body.classList.toggle('touch', input.touchMode);
    startBtn.style.display = race.state === 'title' ? 'block' : 'none';
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}
