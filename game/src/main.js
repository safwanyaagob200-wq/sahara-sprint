// main.js — boot: wire the canvas, input and session together and run the
// fixed-step loop. Rendering is one drawScene call per animation frame; the
// simulation always advances in FIXED_DT steps so physics is identical at
// any refresh rate. With ?shot= in the URL the staged scene is built once
// and the loop only re-renders it.

import { FIXED_DT } from './config.js';
import { debugSetTouch, debugTouchHold, initInput } from './input.js';
import { createSession } from './race.js';
import { drawScene } from './render.js';
import { initRain } from './particles.js';
import { seedFromString } from './random.js';
import { parseShot, setupShot } from './shots.js';
import { ensureAudio, toggleMute } from './sound.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

initInput(canvas);
initRain(seedFromString('midnight'));

const session = createSession();
window.__game = session.debug;
window.__session = session;
window.__input = { debugSetTouch, debugTouchHold };

window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyM') {
    ensureAudio();
    toggleMute();
  }
});

const shot = parseShot();
if (shot) setupShot(session, shot);

let last = performance.now();
let acc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.25) dt = 0.25;
  acc += dt;
  if (!session.debugHold) {
    while (acc >= FIXED_DT) {
      session.update(FIXED_DT);
      acc -= FIXED_DT;
    }
  } else {
    acc = 0;
  }
  drawScene(ctx, session);
}
requestAnimationFrame(frame);
