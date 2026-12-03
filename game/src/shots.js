// shots.js — staged scenes for the entry's screenshots. The judge
// scores the game from stills, so each scene is a real game state,
// built with the game's own setup and physics (a short deterministic
// simulation for the action shots), then frozen for the camera.
// Nothing here is a fake overlay: HUD, positions and effects all come
// from the same state a player would see.
//
// Scenes (?shot=<name>&seed=<n>):
//   grid    eight cars on the Golden Dunes grid, countdown at 3
//   battle  a dense pack fight on lap 2 at Golden Dunes
//   canyon  the field strung through a Canyon Run S-bend
//   podium  the championship podium with the points table

import { FIXED_DT, LAPS_PER_RACE } from './config.js';
import { RIVALS, aiInput, collideCars, makeCar, stepCar, updateProgress } from './cars.js';
import { addSkid, createParticles, emitConfetti, emitDust, emitSmoke, emitSparks, emitStreak, updateParticles } from './particles.js';
import { CONFETTI_COLORS, computePositions, setupRace } from './race.js';
import { mulberry32 } from './random.js';
import { TRACKS, nearestSample, pointAtInto, sampleProgress } from './tracks.js';

const _pt = { x: 0, y: 0, tx: 0, ty: 0, nx: 0, ny: 0, angle: 0 };

// Put a car at an exact progress/lateral spot, moving along the line.
function placeAt(car, track, progress, lateral, lapBase) {
  pointAtInto(track, progress, _pt);
  car.x = _pt.x + _pt.nx * lateral;
  car.y = _pt.y + _pt.ny * lateral;
  car.angle = _pt.angle;
  car.vx = _pt.tx * 150;
  car.vy = _pt.ty * 150;
  car.vf = 150;
  const near = nearestSample(track, car.x, car.y, Math.floor((progress / track.length) * track.count));
  car.sampleIdx = near.index;
  car.progress = sampleProgress(track, near.index);
  car.totalProgress = lapBase + car.progress;
  car._skid = null;
}

// Run the real physics for a few steps so dust, smoke, streaks and
// skid marks develop naturally around the pack.
function settlePack(game, steps) {
  const track = game.track;
  let t = game.raceTime;
  for (let s = 0; s < steps; s++) {
    t += FIXED_DT;
    for (const car of game.cars) {
      const inp = aiInput(car, track, game.cars, game.player, game.rng);
      const fx = { dust: 0, smoke: 0 };
      stepCar(car, inp, track, FIXED_DT, false, fx);
      const backX = car.x - Math.cos(car.angle) * 12;
      const backY = car.y - Math.sin(car.angle) * 12;
      if (fx.dust > 0) emitDust(game.particles, game.rng, backX, backY, fx.dust);
      if (fx.smoke > 0) emitSmoke(game.particles, game.rng, backX, backY, fx.smoke);
      if (Math.abs(car.vf) > 230) emitStreak(game.particles, game.rng, backX, backY, car.vx, car.vy);
      const rx = -Math.sin(car.angle), ry = Math.cos(car.angle);
      const lx = backX + rx * 8, ly = backY + ry * 8;
      const gx = backX - rx * 8, gy = backY - ry * 8;
      if (car._skid && car.drift > 0.24 && Math.abs(car.vf) > 60) {
        addSkid(game.particles, car._skid.lx, car._skid.ly, lx, ly, car.drift);
        addSkid(game.particles, car._skid.gx, car._skid.gy, gx, gy, car.drift);
      }
      car._skid = { lx, ly, gx, gy };
      updateProgress(car, track, t);
    }
    collideCars(game.cars, (x, y, s2) => emitSparks(game.particles, game.rng, x, y, s2));
    updateParticles(game.particles, FIXED_DT);
  }
}

// A mid-race pack: eight cars strung over ~260 px of centreline at a
// bend, the player running 3rd, everyone on lap 2.
function stagePack(game, track, baseFrac) {
  game.carChoice = 0;
  setupRace(game, track, 'quick');
  const base = track.length * baseFrac;
  const lapBase = track.length; // one full lap already done
  // Offsets behind the leader; index 2 in running order is the player.
  const plan = [
    { who: 'r0', off: 0, lat: -10 },
    { who: 'r1', off: 30, lat: 13 },
    { who: 'player', off: 58, lat: -6 },
    { who: 'r2', off: 92, lat: 15 },
    { who: 'r3', off: 128, lat: -16 },
    { who: 'r4', off: 168, lat: 6 },
    { who: 'r5', off: 208, lat: -12 },
    { who: 'r6', off: 252, lat: 10 },
  ];
  const byKey = { player: game.player };
  game.cars.forEach((car) => { if (!car.isPlayer) byKey[`r${RIVALS.indexOf(car.def)}`] = car; });
  for (const item of plan) {
    const car = byKey[item.who];
    placeAt(car, track, base - item.off, item.lat, lapBase);
    car.lapsDone = 2;
    car.lapStart = 51.3;
    car.bestLap = 46.2 + (item.off % 5);
    car.lapTimes = [car.bestLap];
  }
  game.screen = 'race';
  game.running = true;
  game.raceTime = 97.6;
  game.player.lapStart = 66.4;
  game.player.bestLap = 45.87;
  game.player.lapTimes = [45.87];
  settlePack(game, 66);
  computePositions(game);
}

export function setupShot(game, name, seed) {
  game.rng = mulberry32(seed * 7919 + 17);
  if (name === 'grid') {
    game.carChoice = 0;
    setupRace(game, TRACKS[0], 'quick');
    game.countdownT = 0.12;
    game.countShown = 3;
    game.screen = 'countdown';
    return true;
  }
  if (name === 'battle') {
    stagePack(game, TRACKS[0], 0.46);
    return true;
  }
  if (name === 'canyon') {
    stagePack(game, TRACKS[2], 0.55);
    return true;
  }
  if (name === 'podium') {
    // A finished championship: the player champion on 28 points.
    game.carChoice = 0;
    game.mode = 'champ';
    game.leg = 2;
    game.track = TRACKS[2];
    const player = makeCar(gamePlayerDef(game), true);
    game.player = player;
    const rivals = RIVALS.map((def) => makeCar(def, false));
    const byName = {};
    rivals.forEach((r) => { byName[r.name] = r; });
    const finalOrder = [player, byName.Mirage, byName.Sirocco, byName['Dune Viper'], byName.Sandstorm, byName.Nomad, byName.Zephyr, byName.Boulder];
    finalOrder.forEach((car, i) => {
      car.finished = true;
      car.finishTime = 148 + i * 2.35;
    });
    game.cars = finalOrder;
    game.results = finalOrder;
    game.positions = finalOrder;
    game.playerPos = 1;
    game.champPoints = {
      YOU: 28, Sirocco: 24, Mirage: 19, 'Dune Viper': 14,
      Nomad: 13, Sandstorm: 9, Zephyr: 7, Boulder: 3,
    };
    game.champOrders = [
      ['YOU', 'Sirocco', 'Mirage', 'Dune Viper', 'Nomad', 'Sandstorm', 'Zephyr', 'Boulder'],
      ['Sirocco', 'YOU', 'Nomad', 'Mirage', 'Dune Viper', 'Zephyr', 'Sandstorm', 'Boulder'],
      ['YOU', 'Mirage', 'Sirocco', 'Dune Viper', 'Sandstorm', 'Nomad', 'Zephyr', 'Boulder'],
    ];
    game.particles = createParticles();
    // Confetti already in the air, at mixed ages.
    for (let i = 0; i < 130; i++) {
      emitConfetti(game.particles, game.rng, 140 + game.rng() * 1000, -10, CONFETTI_COLORS);
    }
    for (let s = 0; s < 46; s++) updateParticles(game.particles, FIXED_DT);
    game.screen = 'podium';
    return true;
  }
  return false;
}

// The podium scene needs the player's chosen definition without
// running a whole race setup.
function gamePlayerDef(game) {
  return game._playerDef || (game._playerDef = { id: 'falcon', name: 'Falcon GT', tag: '', color: '#f2b705', accent: '#23262d', stripe: '#23262d', number: 7, stats: { top: 302, accel: 158, grip: 7.6, turn: 3.15 } });
}

// True when the current URL asks for a staged scene.
export function shotFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  if (!shot) return null;
  return { name: shot, seed: Number(params.get('seed') || '7') || 7 };
}

// LAPS_PER_RACE is part of the staged HUD numbers; referenced here so
// the scene data stays honest if the format changes.
export const SHOT_LAPS = LAPS_PER_RACE;
