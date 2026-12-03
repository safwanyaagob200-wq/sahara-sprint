// race.js — the game's state machine and race simulation. It owns
// the screens (title, car select, mode, track, countdown, race,
// results, standings, podium), the championship bookkeeping, the
// time-trial ghost, and the per-step update of every car. Drawing is
// render.js's job; this module only decides what is true.

import { BANNER_TIME, COUNTDOWN_STEP, FIXED_DT, LAPS_PER_RACE, POINTS_TABLE } from './config.js';
import { PLAYER_CARS, RIVALS, aiInput, collideCars, makeCar, placeOnGrid, stepCar, updateProgress } from './cars.js';
import { takeFlags } from './input.js';
import { addSkid, createParticles, emitConfetti, emitDust, emitSmoke, emitSparks, emitStreak, updateParticles } from './particles.js';
import { clamp, mulberry32 } from './random.js';
import { selectedCarDef } from './select.js';
import { TRACKS } from './tracks.js';

export const CONFETTI_COLORS = ['#f2b705', '#d93425', '#2e9e5b', '#2f6fd0', '#ff7a1a', '#ffffff'];

export function createGame() {
  return {
    screen: 'title',
    carChoice: 0,
    modeChoice: 0, // 0 quick race, 1 championship, 2 time trial
    trackChoice: 0,
    mode: 'quick',
    track: null,
    cars: [],
    player: null,
    particles: createParticles(),
    rng: mulberry32(99),
    countdownT: 0,
    countShown: 4,
    raceTime: 0,
    running: false,
    paused: false,
    banner: { text: '', sub: '', t: 0 },
    positions: [],
    playerPos: 1,
    leg: 0,
    champPoints: {},
    champOrders: [],
    tt: null,
    results: null, // finishing order of the last race
    confettiT: 0,
    menuCoolX: 0, // per-axis menu repeat cooldowns: the mode menu polls
    menuCoolY: 0, // both axes each step, so they must not share one timer
    finishDelay: -1,
    quitting: false,
  };
}

// ---- menu helpers -------------------------------------------------

function axisX(input) {
  let x = 0;
  if (input._held.has('left') || input.buttons.left) x -= 1;
  if (input._held.has('right') || input.buttons.right) x += 1;
  return x;
}

function axisY(input) {
  let y = 0;
  if (input._held.has('up')) y -= 1;
  if (input._held.has('down')) y += 1;
  return y;
}

// One menu step: handles a directional move. A latched one-shot
// press (flags.press) always registers, even if the key was released
// between frames; a held key repeats after a short cooldown. The
// cooldown is per-axis: the mode menu polls both axes every step,
// and one shared timer let the idle axis reset the active axis's
// cooldown, spinning the cursor several steps per tap.
function menuMove(game, input, axis, dt, flags) {
  const key = axis === 'x' ? 'menuCoolX' : 'menuCoolY';
  game[key] -= dt;
  if (flags && flags.press) {
    const p = axis === 'x'
      ? (flags.press.right ? 1 : 0) - (flags.press.left ? 1 : 0)
      : (flags.press.down ? 1 : 0) - (flags.press.up ? 1 : 0);
    if (p !== 0) {
      game[key] = 0.24;
      return p;
    }
  }
  const v = axis === 'x' ? axisX(input) : axisY(input);
  if (v === 0) {
    game[key] = 0;
    return 0;
  }
  if (game[key] <= 0) {
    game[key] = 0.24;
    return v;
  }
  return 0;
}

// ---- race setup ---------------------------------------------------

// Build the field for a race on `track`: the player's chosen car plus
// all seven rivals (or nobody, for a time trial). Grid order puts the
// player 4th, with the strongest rivals around them.
export function setupRace(game, track, mode) {
  game.track = track;
  game.mode = mode;
  game.particles = createParticles();
  game.rng = mulberry32(track.def.seed * 31 + game.leg * 977 + (mode === 'tt' ? 7 : 13));
  game.cars = [];
  game.results = null;
  game.finishDelay = -1;
  game.paused = false;

  const playerDef = selectedCarDef(game);
  const player = makeCar(playerDef, true);
  game.player = player;

  if (mode === 'tt') {
    game.cars = [player];
    placeOnGrid(player, track, 0);
    game.tt = {
      record: [],
      ghost: [],
      ghostHalf: Infinity,
      ghostBest: Infinity,
      sampleClock: 0,
      lapStartProgress: 0,
      deltaText: '',
      deltaT: 0,
      halfShown: false,
      lapTimesAll: [],
    };
  } else {
    const rivals = RIVALS.map((def) => makeCar(def, false));
    for (const r of rivals) r.wobble = game.rng() * Math.PI * 2;
    // Grid: pole Sirocco, Mirage, player, Nomad, then the rest.
    const order = [rivals[0], rivals[1], player, rivals[2], rivals[3], rivals[4], rivals[5], rivals[6]];
    order.forEach((car, slot) => placeOnGrid(car, track, slot));
    game.cars = order;
    game.tt = null;
  }
  player.wobble = 0;
  game.positions = game.cars.slice();
  game.playerPos = game.cars.indexOf(player) + 1;
  game.raceTime = 0;
  game.running = false;
  game.countdownT = 0;
  game.countShown = 4;
  game.banner = { text: '', sub: '', t: 0 };
  game.screen = 'countdown';
}

function startChampionship(game) {
  game.leg = 0;
  game.champPoints = {};
  game.champOrders = [];
  const names = ['YOU', ...RIVALS.map((r) => r.name)];
  for (const n of names) game.champPoints[n] = 0;
  setupRace(game, TRACKS[0], 'champ');
}

function driverName(car) {
  return car.isPlayer ? 'YOU' : car.def.name;
}

// ---- finishing ----------------------------------------------------

// Current running order: finished cars by finish time, then everyone
// else by total progress.
export function computePositions(game) {
  const sorted = game.cars.slice().sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.totalProgress - a.totalProgress;
  });
  game.positions = sorted;
  game.playerPos = sorted.indexOf(game.player) + 1;
  return sorted;
}

function finishRace(game, sound) {
  const order = computePositions(game);
  game.results = order;
  if (game.mode === 'champ') {
    order.forEach((car, i) => {
      game.champPoints[driverName(car)] += POINTS_TABLE[i] || 0;
    });
    game.champOrders.push(order.map(driverName));
    if (game.leg < TRACKS.length - 1) {
      game.screen = 'standings';
    } else {
      game.screen = 'podium';
      sound.fanfare();
    }
  } else {
    game.screen = 'podium';
    sound.fanfare();
  }
  game.confettiT = 0;
}

// Championship standings as a sorted table of {name, points, isPlayer}.
export function champTable(game) {
  return Object.entries(game.champPoints)
    .map(([name, points]) => ({ name, points, isPlayer: name === 'YOU' }))
    .sort((a, b) => b.points - a.points);
}

// ---- per-step simulation ------------------------------------------

function stepRace(game, input, sound, dt) {
  const track = game.track;
  const player = game.player;

  if (!game.running) {
    // Countdown: cars hold still, the count ticks down.
    game.countdownT += dt;
    const step = Math.floor(game.countdownT / COUNTDOWN_STEP);
    const shown = 3 - step;
    if (shown !== game.countShown) {
      game.countShown = shown;
      if (shown > 0) sound.countBeep(false);
      else if (shown === 0) {
        sound.countBeep(true);
        game.running = true;
        for (const car of game.cars) car.lapStart = 0;
      }
    }
    return;
  }

  game.raceTime += dt;
  const fx = { dust: 0, smoke: 0 };

  // Player.
  const pInput = {
    throttle: input.throttle,
    brake: input.brake,
    steer: input.effectiveSteer !== undefined ? input.effectiveSteer : input.steer,
  };
  const prevPlayerLaps = player.lapsDone;
  stepCar(player, pInput, track, dt, input.touchMode, fx);
  applyFx(game, player, fx);
  updateProgress(player, track, game.raceTime);
  if (player.lapsDone !== prevPlayerLaps) onPlayerLap(game, sound);

  // Rivals.
  if (game.mode !== 'tt') {
    for (const car of game.cars) {
      if (car.isPlayer || car.finished) continue;
      const inp = aiInput(car, track, game.cars, player, game.rng);
      fx.dust = 0; fx.smoke = 0;
      stepCar(car, inp, track, dt, false, fx);
      applyFx(game, car, fx);
      updateProgress(car, track, game.raceTime);
      if (!car.finished && car.lapsDone > LAPS_PER_RACE) {
        car.finished = true;
        car.finishTime = game.raceTime;
      }
    }
    collideCars(game.cars, (x, y, s) => {
      emitSparks(game.particles, game.rng, x, y, s);
      sound.bump();
    });
  }

  // The player finishes: start a short celebration delay, then results.
  if (!player.finished && player.lapsDone > LAPS_PER_RACE) {
    player.finished = true;
    player.finishTime = game.raceTime;
    if (game.mode === 'tt') recordTtLap(game, true);
    game.finishDelay = 1.5;
    showBanner(game, 'FINISH!', `P${game.playerPos} — ${formatTime(player.finishTime)}`);
    sound.lapChime();
  }
  if (game.finishDelay > 0) {
    game.finishDelay -= dt;
    if (game.finishDelay <= 0) finishRace(game, sound);
  }

  if (game.mode === 'tt') updateTt(game, dt);
  computePositions(game);
  updateParticles(game.particles, dt);
  if (game.banner.t > 0) game.banner.t -= dt;

  sound.updateEngine(player.vf / player.stats.top, input.throttle, player.drift, true);
}

// Turn a car's step effects into particles and skid marks.
function applyFx(game, car, fx) {
  const sys = game.particles;
  const backX = car.x - Math.cos(car.angle) * 12;
  const backY = car.y - Math.sin(car.angle) * 12;
  if (fx.dust > 0) emitDust(sys, game.rng, backX, backY, fx.dust);
  if (fx.smoke > 0) emitSmoke(sys, game.rng, backX, backY, fx.smoke);
  // Speed streaks behind genuinely fast cars.
  if (Math.abs(car.vf) > 238 && game.rng() < 0.4) {
    emitStreak(sys, game.rng, backX, backY, car.vx, car.vy);
  }
  // Skid marks from the rear tyres while drifting.
  const rx = -Math.sin(car.angle);
  const ry = Math.cos(car.angle);
  const lx = backX + rx * 8, ly = backY + ry * 8;
  const gx = backX - rx * 8, gy = backY - ry * 8;
  if (car._skid && car.drift > 0.27 && Math.abs(car.vf) > 66) {
    addSkid(sys, car._skid.lx, car._skid.ly, lx, ly, car.drift);
    addSkid(sys, car._skid.gx, car._skid.gy, gx, gy, car.drift);
  }
  car._skid = { lx, ly, gx, gy };
}

function onPlayerLap(game, sound) {
  const player = game.player;
  if (game.mode === 'tt') {
    recordTtLap(game, false);
    return;
  }
  if (player.lapsDone === LAPS_PER_RACE) {
    showBanner(game, 'FINAL LAP', '');
    sound.lapChime();
  } else if (player.lapsDone > 1 && player.lapsDone < LAPS_PER_RACE) {
    showBanner(game, `LAP ${player.lapsDone}`, `best ${formatTime(player.bestLap)}`);
    sound.lapChime();
  }
}

function showBanner(game, text, sub) {
  game.banner = { text, sub, t: BANNER_TIME };
}

// ---- time trial -----------------------------------------------------

function recordTtLap(game, finalCrossing) {
  const tt = game.tt;
  const player = game.player;
  if (!tt) return;
  const lapTime = player.lapTimes.length ? player.lapTimes[player.lapTimes.length - 1] : Infinity;
  if (!finalCrossing && lapTime !== Infinity) {
    if (lapTime < tt.ghostBest) {
      tt.ghost = tt.record.slice();
      tt.ghostBest = lapTime;
      tt.deltaText = `LAP ${formatTime(lapTime)} — NEW BEST`;
    } else if (tt.ghostBest !== Infinity) {
      const d = lapTime - tt.ghostBest;
      tt.deltaText = `LAP ${formatTime(lapTime)}  (${d >= 0 ? '+' : '−'}${Math.abs(d).toFixed(2)})`;
    } else {
      tt.deltaText = `LAP ${formatTime(lapTime)}`;
    }
    tt.deltaT = 2.4;
  }
  tt.record = [];
  tt.halfShown = false;
}

function updateTt(game, dt) {
  const tt = game.tt;
  const player = game.player;
  if (!tt) return;
  tt.sampleClock += dt;
  // Half-lap split flash against the ghost lap.
  if (!tt.halfShown && player.progress > game.track.length / 2 && player.lapsDone >= 1) {
    tt.halfShown = true;
    if (tt.ghostHalf !== Infinity) {
      const now = game.raceTime - player.lapStart;
      const d = now - tt.ghostHalf;
      tt.deltaText = `SPLIT ${d >= 0 ? '+' : '−'}${Math.abs(d).toFixed(2)}`;
      tt.deltaT = 1.8;
    }
  }
  if (player.lapsDone >= 1 && tt.sampleClock >= FIXED_DT * 2) {
    tt.sampleClock = 0;
    tt.record.push({ x: player.x, y: player.y, angle: player.angle });
    if (player.progress < game.track.length / 2 && tt.ghostHalf === Infinity) {
      // still first half; nothing to store yet
    }
  }
  // Remember the half-split of the lap that becomes the ghost.
  if (tt.halfShown && player.lapsDone >= 1) {
    const lapElapsed = game.raceTime - player.lapStart;
    if (player.progress >= game.track.length / 2 && tt._halfCandidate === undefined) {
      tt._halfCandidate = lapElapsed;
    }
  }
  if (player.lapTimes.length && tt._halfCandidate !== undefined) {
    // The lap just ended; if it was the best, its half split is the ghost's.
    if (player.lapTimes[player.lapTimes.length - 1] === tt.ghostBest || tt.ghostBest === Infinity) {
      tt.ghostHalf = tt._halfCandidate;
    }
    tt._halfCandidate = undefined;
  }
  if (tt.deltaT > 0) tt.deltaT -= dt;

  // Ghost pose for the renderer: replay the best lap's recording.
  if (tt.ghost.length > 2 && player.lapsDone >= 1) {
    const lapElapsed = game.raceTime - player.lapStart;
    const idx = Math.min(tt.ghost.length - 1, Math.floor(lapElapsed / (FIXED_DT * 2)));
    tt.ghostPose = tt.ghost[idx];
  } else {
    tt.ghostPose = null;
  }
}

// ---- top-level update ----------------------------------------------

export function updateGame(game, input, sound, dt) {
  const flags = takeFlags(input);
  if (flags.mute) sound.toggleMute();
  if (flags.any) sound.unlock();

  switch (game.screen) {
    case 'title': {
      if (flags.confirm) { game.screen = 'select'; sound.uiPick(); }
      break;
    }
    case 'select': {
      const move = menuMove(game, input, 'x', dt, flags);
      if (move !== 0) { game.carChoice = (game.carChoice + move + PLAYER_CARS.length) % PLAYER_CARS.length; sound.uiMove(); }
      if (flags.digit >= 1 && flags.digit <= PLAYER_CARS.length) game.carChoice = flags.digit - 1;
      if (flags.confirm) { game.screen = 'mode'; sound.uiPick(); }
      if (flags.back) game.screen = 'title';
      break;
    }
    case 'mode': {
      const move = menuMove(game, input, 'y', dt, flags) || menuMove(game, input, 'x', dt, flags);
      if (move !== 0) { game.modeChoice = (game.modeChoice + move + 3) % 3; sound.uiMove(); }
      if (flags.digit >= 1 && flags.digit <= 3) game.modeChoice = flags.digit - 1;
      if (flags.confirm) {
        sound.uiPick();
        if (game.modeChoice === 1) startChampionship(game);
        else game.screen = 'track';
      }
      if (flags.back) game.screen = 'select';
      break;
    }
    case 'track': {
      const move = menuMove(game, input, 'x', dt, flags);
      if (move !== 0) { game.trackChoice = (game.trackChoice + move + TRACKS.length) % TRACKS.length; sound.uiMove(); }
      if (flags.digit >= 1 && flags.digit <= TRACKS.length) game.trackChoice = flags.digit - 1;
      if (flags.confirm) {
        sound.uiPick();
        const mode = game.modeChoice === 2 ? 'tt' : 'quick';
        setupRace(game, TRACKS[game.trackChoice], mode);
      }
      if (flags.back) game.screen = 'mode';
      break;
    }
    case 'countdown':
    case 'race': {
      if (flags.pause && game.screen === 'race') game.paused = !game.paused;
      if (flags.restart) {
        const mode = game.mode;
        setupRace(game, game.track, mode);
        break;
      }
      if (flags.back) { game.screen = 'title'; game.cars = []; break; }
      if (!game.paused) stepRace(game, input, sound, dt);
      break;
    }
    case 'standings': {
      updateParticles(game.particles, dt);
      if (flags.confirm) {
        game.leg += 1;
        setupRace(game, TRACKS[game.leg], 'champ');
      }
      break;
    }
    case 'podium': {
      game.confettiT += dt;
      if (game.confettiT > 0.14) {
        game.confettiT = 0;
        emitConfetti(game.particles, game.rng, 640 + (game.rng() - 0.5) * 500, -12, CONFETTI_COLORS);
      }
      updateParticles(game.particles, dt);
      if (flags.confirm) {
        game.screen = 'title';
        game.cars = [];
      }
      break;
    }
    default:
      break;
  }
  // The countdown screen is a phase of the race screen internally.
  if (game.screen === 'countdown' && game.running) game.screen = 'race';
}

// Format seconds as m:ss.t (or ss.t under a minute).
export function formatTime(sec) {
  if (!isFinite(sec)) return '—';
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  const ss = s < 10 ? `0${s.toFixed(1)}` : s.toFixed(1);
  return m > 0 ? `${m}:${ss}` : `${ss}s`;
}
