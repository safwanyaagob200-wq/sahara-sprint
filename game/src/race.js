// race.js — the session: screen flow (title → track → car → race → podium),
// the race simulation step (countdown, driving, laps, positions, finishes),
// the four-leg championship with points and standings, and the time trial
// with its ghost. render.js draws whatever state this module is in; the
// headless test driver steers it through the debug handle at the bottom.

import { FIELD, LAPS, PLAYER_GRID_SLOT, POINTS } from './config.js';
import { ROSTER, aiControl, makeCar, placeOnGrid, resolveCollisions, rubberBand, stepCar } from './cars.js';
import { buildTracks } from './tracks.js';
import { consumeClick, gameControl, press, updateInput } from './input.js';
import { initRain, resetParticles, spawnConfetti, updateParticles } from './particles.js';
import { liveRng, mulberry32, seedFromString, shuffle } from './random.js';
import { countBeep, engineUpdate, finishJingle, lapJingle, menuConfirm, menuMove } from './sound.js';
import { createCarSelect, createTrackSelect, updateCarSelect, updateTrackSelect } from './select.js';

export const TITLE_ITEMS = ['QUICK RACE', 'CHAMPIONSHIP', 'TIME TRIAL'];
export function titleRowRect(i) {
  return { x: 430, y: 316 + i * 66, w: 420, h: 54 };
}

const AI_SKILLS = [0.97, 0.955, 0.94, 0.925, 0.905, 0.885, 0.87];
const LINE_OFFSETS = [-14, 12, -6, 18, -20, 6, -11, 15];

export function createSession() {
  const S = {
    tracks: buildTracks(),
    screen: 'title',
    titleCursor: 0,
    mode: 'quick',
    trackIdx: 0,
    carIdx: 0,
    trackSel: null,
    carSel: null,
    cars: [],
    player: null,
    track: null,
    phase: 'countdown',
    countT: 0,
    lastCount: 9,
    raceTime: 0,
    finishT: 0,
    finalLapT: 0,
    champ: null,
    tt: null,
    podium: null,
    standings: null,
    paused: false,
    time: 0,
    message: '',
    messageT: 0,
    rng: liveRng(),
    debugHold: false,
    autopilot: false,
  };

  // --- flow -----------------------------------------------------------------

  function gotoTitle() {
    S.screen = 'title';
    S.champ = null;
    S.podium = null;
    S.standings = null;
    engineUpdate(0, false);
  }

  function afterModePicked() {
    if (S.mode === 'champ') {
      S.carSel = createCarSelect();
      S.screen = 'select';
    } else {
      S.trackSel = createTrackSelect(S.tracks.length);
      S.screen = 'track';
    }
  }

  function startRace(trackIdx) {
    S.trackIdx = trackIdx;
    S.track = S.tracks[trackIdx];
    resetParticles();
    if (S.track.theme === 'rain') initRain(seedFromString(S.track.id));
    const playerDef = ROSTER[S.carIdx];
    S.cars = [];
    if (S.mode === 'tt') {
      const p = makeCar(playerDef, { isPlayer: true });
      placeOnGrid(p, S.track, 1);
      S.cars = [p];
      S.player = p;
      S.tt = { lapSamples: [], bestSamples: null, bestTime: Infinity, delta: null, deltaT: 0 };
    } else {
      const rivals = shuffle(S.rng, ROSTER.filter((d) => d !== playerDef)).slice(0, FIELD - 1);
      const skills = shuffle(S.rng, AI_SKILLS);
      let slot = 0;
      const grid = [];
      for (let s = 0; s < FIELD; s++) {
        if (s === PLAYER_GRID_SLOT) {
          grid.push(makeCar(playerDef, { isPlayer: true }));
        } else {
          const def = rivals[slot];
          grid.push(makeCar(def, { skill: skills[slot], lineOffset: LINE_OFFSETS[slot % LINE_OFFSETS.length] }));
          slot++;
        }
      }
      grid.forEach((car, s) => placeOnGrid(car, S.track, s));
      S.cars = grid;
      S.player = grid[PLAYER_GRID_SLOT];
    }
    for (const car of S.cars) {
      car.lastMark = 0;
      car.lapStart = 0;
    }
    S.phase = 'countdown';
    S.countT = 0;
    S.lastCount = 9;
    S.raceTime = 0;
    S.finishT = 0;
    S.finalLapT = 0;
    S.paused = false;
    S.screen = 'race';
    computePositions();
  }

  function computePositions() {
    const order = S.cars.slice().sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
    order.forEach((car, i) => { car.pos = i + 1; });
    S.positions = order;
    return order;
  }

  function finishRace() {
    const order = computePositions();
    if (S.mode === 'tt') {
      S.screen = 'ttResults';
      return;
    }
    if (S.mode === 'champ') {
      const champ = S.champ;
      order.forEach((car, i) => {
        const pts = POINTS[i] || 0;
        champ.points.set(car.def.id, (champ.points.get(car.def.id) || 0) + pts);
      });
      champ.legWinners.push(order[0].def);
      const rows = ROSTER
        .filter((d) => champ.points.has(d.id))
        .map((d) => ({ def: d, pts: champ.points.get(d.id) }))
        .sort((a, b) => b.pts - a.pts);
      const lastLeg = champ.leg >= S.tracks.length;
      S.podium = {
        title: lastLeg ? 'CHAMPION' : `LEG ${champ.leg} RESULT`,
        top3: order.slice(0, 3).map((c) => c.def),
        rows,
        champion: lastLeg ? rows[0].def : null,
        legWinners: champ.legWinners.slice(),
        final: lastLeg,
      };
    } else {
      S.podium = {
        title: 'FINISH',
        top3: order.slice(0, 3).map((c) => c.def),
        rows: order.map((c) => ({ def: c.def, time: c.finishTime, done: c.finished })),
        champion: null,
        legWinners: [],
        final: true,
      };
    }
    S.screen = 'podium';
    const confettiRng = mulberry32(1234 + S.raceTime * 0 + (S.champ ? S.champ.leg * 77 : 5));
    spawnConfetti(confettiRng, 90);
  }

  // --- per-screen updates -----------------------------------------------------

  function updateTitle(click) {
    let moved = false;
    if (press('ArrowUp') || press('KeyW')) { S.titleCursor = (S.titleCursor + TITLE_ITEMS.length - 1) % TITLE_ITEMS.length; moved = true; }
    if (press('ArrowDown') || press('KeyS')) { S.titleCursor = (S.titleCursor + 1) % TITLE_ITEMS.length; moved = true; }
    if (click) {
      for (let i = 0; i < TITLE_ITEMS.length; i++) {
        const r = titleRowRect(i);
        if (click.x >= r.x && click.x <= r.x + r.w && click.y >= r.y && click.y <= r.y + r.h) {
          if (S.titleCursor === i) {
            menuConfirm();
            S.mode = ['quick', 'champ', 'tt'][i];
            afterModePicked();
            return;
          }
          S.titleCursor = i;
          moved = true;
        }
      }
    }
    if (moved) menuMove();
    if (press('Enter') || press('Space')) {
      menuConfirm();
      S.mode = ['quick', 'champ', 'tt'][S.titleCursor];
      afterModePicked();
    }
  }

  function updateRace(dt) {
    if (press('KeyP')) S.paused = !S.paused;
    if (S.paused) return;
    if (press('KeyR')) {
      startRace(S.trackIdx);
      return;
    }
    const track = S.track;
    if (S.phase === 'countdown') {
      S.countT += dt;
      const n = 3 - Math.floor(S.countT / 0.8);
      if (n !== S.lastCount && n >= 0) {
        S.lastCount = n;
        countBeep(n === 0);
      }
      if (S.countT >= 2.9) {
        S.phase = 'run';
        for (const car of S.cars) car.lapStart = 0;
      }
      updateParticles(dt);
      return;
    }

    S.raceTime += dt;
    const player = S.player;
    const fxRng = S.rng;

    for (const car of S.cars) {
      if (car.isPlayer) continue;
      rubberBand(car, player);
    }
    for (const car of S.cars) {
      let ctrl;
      if (car.isPlayer) {
        if (S.phase === 'done') {
          ctrl = { throttle: false, brake: player.vf > 12, steer: 0, handbrake: false, touch: false };
        } else if (S.autopilot) {
          player.topEff = player.phys.top;
          ctrl = aiControl(player, track, player, S.cars);
        } else {
          ctrl = gameControl(true);
        }
      } else {
        ctrl = aiControl(car, track, player, S.cars);
      }
      stepCar(car, ctrl, dt, track, fxRng);
    }
    resolveCollisions(S.cars, fxRng);

    // Lap crossings, timing and finishes.
    const L = track.length;
    for (const car of S.cars) {
      if (car.progress - car.lastMark >= L) {
        car.lastMark += L;
        const lapTime = S.raceTime - car.lapStart;
        car.lapStart = S.raceTime;
        car.lapTimes.push(lapTime);
        if (lapTime < car.bestLap) car.bestLap = lapTime;
        if (car.isPlayer) {
          if (S.mode === 'tt' && S.tt) onTTLap(lapTime);
          if (car.lapTimes.length === LAPS - 1) S.finalLapT = 2.4;
          if (car.lapTimes.length < LAPS) lapJingle();
        }
      }
      if (!car.finished && car.progress >= LAPS * L) {
        car.finished = true;
        car.finishTime = S.raceTime;
        if (car.isPlayer && S.phase === 'run') {
          S.phase = 'done';
          S.finishT = 0;
          finishJingle();
        }
      }
    }
    computePositions();

    if (S.mode === 'tt' && S.tt && S.phase !== 'done') {
      S.tt.lapSamples.push({ x: player.x, y: player.y, a: player.angle });
    }
    if (S.tt && S.tt.deltaT > 0) S.tt.deltaT -= dt;
    if (S.finalLapT > 0) S.finalLapT -= dt;
    if (S.messageT > 0) S.messageT -= dt;

    updateParticles(dt);
    engineUpdate(Math.min(1, Math.abs(player.vf) / player.phys.top), S.phase === 'run');

    if (S.phase === 'done') {
      S.finishT += dt;
      if (S.finishT > 1.6) finishRace();
    }
  }

  function onTTLap(lapTime) {
    const tt = S.tt;
    if (tt.bestTime !== Infinity) {
      tt.delta = lapTime - tt.bestTime;
      tt.deltaT = 2.6;
    }
    if (lapTime < tt.bestTime) {
      tt.bestTime = lapTime;
      tt.bestSamples = tt.lapSamples.slice();
    }
    tt.lapSamples = [];
  }

  function update(dt) {
    S.time += dt;
    updateInput(dt);
    const click = consumeClick();
    switch (S.screen) {
      case 'title':
        updateTitle(click);
        break;
      case 'track': {
        const picked = updateTrackSelect(S.trackSel, click);
        if (picked >= 0) {
          S.trackIdx = picked;
          S.carSel = createCarSelect();
          S.screen = 'select';
        }
        if (press('Escape')) gotoTitle();
        break;
      }
      case 'select': {
        const picked = updateCarSelect(S.carSel, click);
        if (picked >= 0) {
          S.carIdx = picked;
          if (S.mode === 'champ') {
            S.champ = { leg: 1, points: new Map(), legWinners: [] };
            startRace(0);
          } else {
            startRace(S.trackIdx);
          }
        }
        if (press('Escape')) gotoTitle();
        break;
      }
      case 'race':
        updateRace(dt);
        break;
      case 'podium': {
        updateParticles(dt);
        if (S.podium && !S.podium.final && (press('Enter') || press('Space'))) {
          // Show cumulative standings before the next leg.
          const champ = S.champ;
          S.standings = {
            rows: S.podium.rows,
            nextLeg: champ.leg + 1,
            nextTrack: S.tracks[champ.leg].name,
          };
          S.screen = 'standings';
        } else if (press('Enter') || press('Space')) {
          gotoTitle();
        }
        break;
      }
      case 'standings': {
        if (press('Enter') || press('Space')) {
          S.champ.leg += 1;
          startRace(S.champ.leg - 1);
        }
        break;
      }
      case 'ttResults': {
        updateParticles(dt);
        if (press('Enter') || press('Space')) gotoTitle();
        break;
      }
      default:
        break;
    }
  }

  S.update = update;
  S.startRace = startRace;
  S.gotoTitle = gotoTitle;

  // Debug handle for the headless test driver (and curious players).
  S.debug = {
    state() {
      return {
        screen: S.screen,
        mode: S.mode,
        phase: S.phase,
        track: S.track ? S.track.name : null,
        lap: S.player ? S.player.lap : 0,
        pos: S.player ? S.player.pos || 0 : 0,
        playerFinished: S.player ? S.player.finished : false,
        progress: S.player ? Math.round(S.player.progress) : 0,
        trackLength: S.track ? Math.round(S.track.length) : 0,
        leg: S.champ ? S.champ.leg : 0,
        carIdx: S.carIdx,
        playerTop: S.player ? Math.round(S.player.phys.top) : 0,
        playerSpeed: S.player ? Math.round(Math.abs(S.player.vf)) : 0,
        podiumFinal: S.podium ? !!S.podium.final : false,
      };
    },
    start(mode, trackIdx, carIdx) {
      S.mode = mode;
      S.carIdx = carIdx || 0;
      if (mode === 'champ') {
        S.champ = { leg: 1, points: new Map(), legWinners: [] };
        startRace(0);
      } else {
        startRace(trackIdx || 0);
      }
    },
    setAutopilot(on) { S.autopilot = !!on; },
    setHold(on) { S.debugHold = !!on; },
    step(n) {
      for (let i = 0; i < n; i++) update(FIXED_DT_STEP);
    },
    enter() {
      // Route a synthetic confirmation through the same press queue the
      // keyboard uses, by dispatching a real key event.
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter' }));
      window.dispatchEvent(new KeyboardEvent('keyup', { code: 'Enter' }));
    },
  };
  return S;
}

const FIXED_DT_STEP = 1 / 60;
