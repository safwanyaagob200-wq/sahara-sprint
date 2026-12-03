// main.js — boot and the frame loop. One job: wire canvas, input, sound
// and race together, step the physics at a fixed 120 Hz (accumulated from
// real frame time), and draw every frame. It also reads the URL: ?shot=
// stages a screenshot scene, and ?test=1 exposes window.__game plus an
// optional &ts= time scale and &autopilot=1 for the headless test driver.

import { STEP } from './config.js';
import { createInput } from './input.js';
import { SoundFX } from './sound.js';
import { Race } from './race.js';
import { drawScene } from './render.js';
import { createCars } from './cars.js';
import { setupShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);

const input = createInput(canvas);
const sound = new SoundFX();
const race = new Race(input, sound);

// Browsers only let audio start after a gesture; arm it on the first one.
const armAudio = () => { sound.ensure(); };
window.addEventListener('keydown', armAudio, { once: true });
window.addEventListener('pointerdown', armAudio, { once: true });

const shot = params.get('shot');
if (shot) {
  setupShot(race, shot, Number(params.get('seed') ?? 7) || 7);
} else {
  // The title screen floats over a gridded field on Golden Dunes.
  race.cars = createCars(race.track);
  race.order = [...race.cars];
}

const testMode = params.get('test') === '1';
let timeScale = 1;
if (testMode) {
  timeScale = Math.max(1, Math.min(5, Number(params.get('ts') ?? 1) || 1));
  if (params.get('autopilot') === '1') race.autopilot = true;
  window.__game = {
    race,
    state: () => race.debugState(),
    startQuick: (i) => race.startQuick(i),
    startChampionship: () => race.startChampionship(),
    startTimeTrial: (i) => race.startTimeTrial(i),
    setAutopilot: (b) => { race.autopilot = !!b; },
    press: (code) => {
      window.dispatchEvent(new KeyboardEvent('keydown', { code }));
      window.dispatchEvent(new KeyboardEvent('keyup', { code }));
    },
  };
}

let last = performance.now();
let acc = 0;
function frame(nowMs) {
  const dtReal = Math.min(0.1, (nowMs - last) / 1000);
  last = nowMs;
  if (!shot) {
    acc += dtReal * timeScale;
    let guard = 0;
    while (acc >= STEP && guard++ < 80) {
      race.update(STEP);
      acc -= STEP;
    }
    if (guard >= 80) acc = 0;
  }
  drawScene(ctx, race, input, nowMs / 1000);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
