// main.js — boot and the frame loop. Creates the canvas context, the
// game state, input and sound, then runs the simulation in fixed
// 1/60 s steps (accumulated from rAF timestamps) and draws every
// frame. When the URL carries ?shot=<scene>, the staged scene is set
// up instead and frozen once rendered, and window.__shotReady is set
// so the screenshot harness knows the frame is final.
//
// window.__sahara exposes the live game for the local test driver.

import { FIXED_DT, VIEW_H, VIEW_W } from './config.js';
import { createInput, updateInput } from './input.js';
import { createGame, updateGame } from './race.js';
import { drawGame } from './render.js';
import { setupShot, shotFromUrl } from './shots.js';
import { createSound } from './sound.js';

const canvas = document.getElementById('game');
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const ctx = canvas.getContext('2d');

const game = createGame();
const input = createInput(canvas);
const sound = createSound();

window.__sahara = { game, input, sound };

const shot = shotFromUrl();
if (shot) {
  setupShot(game, shot.name, shot.seed);
  // Draw a few frames so gradients and the track layer settle, then
  // flag readiness; keep redrawing the same frozen scene.
  let frames = 0;
  const drawFrozen = () => {
    drawGame(ctx, game, input);
    frames += 1;
    if (frames >= 3) window.__shotReady = true;
    requestAnimationFrame(drawFrozen);
  };
  requestAnimationFrame(drawFrozen);
} else {
  let last = performance.now();
  let acc = 0;
  const frame = (now) => {
    const delta = Math.min(0.25, (now - last) / 1000);
    last = now;
    acc += delta;
    while (acc >= FIXED_DT) {
      const speed = game.player ? game.player.vf : 0;
      updateInput(input, FIXED_DT, speed);
      updateGame(game, input, sound, FIXED_DT);
      acc -= FIXED_DT;
    }
    drawGame(ctx, game, input);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
