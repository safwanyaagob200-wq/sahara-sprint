// Boot, and the one loop that runs everything. Input is read each frame; the
// race advances in fixed 1/60 s steps (several after a slow frame, none after a
// fast one); the renderer paints whatever state that leaves. The game lives on
// four screens — title, race, paused, finish. Two URL switches matter:
// ?seed=N fixes the race's deals, and ?shot=grid|race|duel|finish (with &seed=N)
// stages that screenshot scene instead of running the loop, paints it twice and
// raises window.__shotReady when it is ready to be photographed.
import { BEST_KEY, STEP, TOUCH } from './config.js';
import { createSeededRandom } from './random.js';
import { createTrack } from './track.js';
import { angleGap } from './cars.js';
import { createRace, EVENT_COUNT, EVENT_FINAL_LAP, EVENT_FINISH, EVENT_GO, EVENT_LAP } from './race.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createRenderer, SCREEN_FINISH, SCREEN_PAUSED, SCREEN_RACE, SCREEN_TITLE } from './render.js';
import { createSound } from './sound.js';
import { stageShot } from './shots.js';

/** The longest frame the loop will catch up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const track = createTrack();
const race = createRace(track, createSeededRandom(seed));
const renderer = createRenderer(canvas);
renderer.prepare(track);
const sound = createSound();

// A handle for playtests and the curious: the live race and track, on the console.
window.__sahara = { race, track };

function readBest() {
  try {
    return Number.parseFloat(window.localStorage.getItem(BEST_KEY) ?? '0') || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be unavailable (private windows): the best time then lasts the visit.
  }
}

function runShot(name) {
  const screen = stageShot(name, race, createSeededRandom(seed));
  let painted = 0;
  function paint() {
    renderer.draw({ race, screen, best: 0, time: 0, flash: '', flashT: 0, justGo: false, shotMode: true });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, (x, y) => renderer.toLogical(x, y));
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let flash = '';
  let flashT = 0;
  let goT = 0;

  function announce(message) {
    status.textContent = message;
  }

  function startRace() {
    race.reset();
    race.startCountdown();
    screen = SCREEN_RACE;
    flash = '';
    flashT = 0;
    sound.unlock();
    announce('Race starting. Three laps.');
  }

  // Your touch steer, smoothed across steps (see TOUCH in config.js).
  let touchSteer = 0;

  function playerControl() {
    const control = input.controls();
    if (input.touchActive()) {
      // Touch driving asks one thing of your thumbs: the car accelerates by
      // itself, you only steer and brake, and the brake beats the gas.
      control.throttle = control.brake > 0 ? 0 : 1;
      // A button is on or off; walk the car's real steer toward the button's
      // steer so a tap nudges the wheel instead of snapping it, and fade the
      // target slightly at speed so the car stays composed flat out.
      const fade = 1 - TOUCH.highSpeedFade * Math.min(1, Math.abs(race.player.speed) / 305);
      const target = control.steer * fade;
      const rate = target === 0 || Math.sign(target) !== Math.sign(touchSteer)
        ? TOUCH.steerRelease
        : TOUCH.steerEngage;
      const maxStep = rate * STEP;
      touchSteer += Math.max(-maxStep, Math.min(maxStep, target - touchSteer));
      control.steer = touchSteer;
      // And the sand forgives a touch player's small errors (see cars.js).
      race.player.gentleSand = true;
    } else {
      touchSteer = 0;
      race.player.gentleSand = false;
    }
    // The mouse drives too: hold it down and the car steers toward the pointer.
    if (input.pointer.down && !input.touchDriving()) {
      const car = race.player;
      const dx = input.pointer.x - car.x;
      const dy = input.pointer.y - car.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 24) {
        const gap = angleGap(car.angle, Math.atan2(dy, dx));
        control.steer = Math.max(-1, Math.min(1, gap * 2.3));
        control.throttle = 1;
        control.brake = 0;
      } else {
        control.throttle = 0;
      }
    }
    return control;
  }

  function handleEvents(events) {
    if (events & EVENT_COUNT) sound.count();
    if (events & EVENT_GO) {
      goT = 0.75;
      sound.go();
      sound.engineStart();
      announce('Go!');
    }
    if (events & EVENT_LAP) {
      flash = `LAP ${race.playerLap()}`;
      flashT = 1.6;
      sound.lap();
    }
    if (events & EVENT_FINAL_LAP) {
      flash = 'FINAL LAP!';
      flashT = 1.8;
      sound.finalLap();
    }
    if (events & EVENT_FINISH) {
      sound.finish();
      sound.engineStop();
      if (race.player.finishTime > 0 && (best === 0 || race.player.finishTime < best)) {
        best = race.player.finishTime;
        saveBest(best);
      }
      screen = SCREEN_FINISH;
      announce(`Finished. You placed ${race.playerPosition()} of ${race.cars.length}.`);
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (screen === SCREEN_TITLE && actions & ACTION_CONFIRM) startRace();
    else if (screen === SCREEN_RACE && actions & ACTION_PAUSE) {
      screen = SCREEN_PAUSED;
      sound.engineStop();
      announce('Paused.');
    } else if (screen === SCREEN_PAUSED && actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
      screen = SCREEN_RACE;
      sound.engineStart();
      announce('Racing.');
    } else if (screen === SCREEN_FINISH && actions & (ACTION_CONFIRM | ACTION_RESTART)) startRace();
    else if (screen === SCREEN_RACE && actions & ACTION_RESTART && race.phase === 'finished') startRace();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    if (flashT > 0) flashT -= dt;
    if (goT > 0) goT -= dt;
    handleActions();
    if (screen === SCREEN_RACE) {
      accumulator += dt;
      while (accumulator >= STEP && screen === SCREEN_RACE) {
        handleEvents(race.step(STEP, playerControl(), null));
        accumulator -= STEP;
      }
      sound.engine(Math.abs(race.player.speed) / 305, race.player.offroad);
    } else {
      accumulator = 0;
    }
    renderer.draw({
      race,
      screen,
      best,
      time: now / 1000,
      flash: flashT > 0 ? flash : '',
      flashT,
      justGo: goT > 0,
      shotMode: false,
    });
  }

  // Leaving the tab pauses a running race rather than letting it run unwatched.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_RACE) {
      screen = SCREEN_PAUSED;
      sound.engineStop();
      announce('Paused.');
    }
  });

  announce('Sahara Sprint. Press Enter or tap to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
