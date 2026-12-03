// shots.js — staged scenes for the screenshots. One job: given a scene
// name and a seed, arrange the race module into one photogenic frozen
// moment (the render loop draws it; the race is never updated). Every
// screenshot in screenshots/ is a real render of one of these scenes.

import { LAPS } from './config.js';
import { getTrack } from './tracks.js';
import { createCars, computePositions } from './cars.js';
import { makeRng } from './random.js';

function placeOnTrack(race, car, s, lateral, vF) {
  const track = race.track;
  const p = track.pointAt(s);
  car.x = p.x + Math.cos(p.ang + Math.PI / 2) * lateral;
  car.y = p.y + Math.sin(p.ang + Math.PI / 2) * lateral;
  car.ang = p.ang;
  car.idx = track.nearest(car.x, car.y, -1).idx;
  car.vF = vF;
  car.speed = vF;
}

function burstDust(race, car, n, big = true) {
  for (let i = 0; i < n; i++) {
    race.spawnDust(car.x - Math.cos(car.ang) * (10 + i * 3), car.y - Math.sin(car.ang) * (10 + i * 3), -Math.cos(car.ang) * 30, -Math.sin(car.ang) * 30, big);
  }
}

export function setupShot(race, name, seed) {
  const rng = makeRng(seed * 7919 + 13);
  race.autopilot = false;
  race.paused = false;

  if (name === 'grid') {
    race.trackIndex = 0;
    race.track = getTrack(0);
    race.mode = 'quick';
    race.champ = null;
    race.cars = createCars(race.track);
    race.order = [...race.cars];
    race.screen = 'countdown';
    race.countT = 2.55; // the "3" hangs over the grid
    race.raceTime = 0;
    race.lapStart = 0;
    return;
  }

  if (name === 'finish') {
    race.trackIndex = 0;
    race.track = getTrack(0);
    race.mode = 'quick';
    race.champ = null;
    const track = race.track, L = track.length;
    race.cars = createCars(track);
    const [sirocco, mirage, player, nomad, viper, sand] = race.cars;
    // Three abreast at the line on the final lap: Falcon centre, Sirocco
    // low, Mirage high, all but touching the checkers.
    placeOnTrack(race, player, L - 12, 0, 278);
    placeOnTrack(race, sirocco, L - 19, -27, 271);
    placeOnTrack(race, mirage, L - 26, 27, 266);
    placeOnTrack(race, nomad, L - 120, -14, 240);
    placeOnTrack(race, viper, L - 165, 18, 232);
    placeOnTrack(race, sand, L - 260, -4, 218);
    for (const [car, s] of [[player, L - 12], [sirocco, L - 19], [mirage, L - 26], [nomad, L - 120], [viper, L - 165], [sand, L - 260]]) {
      car.sCont = (LAPS - 1) * L + s;
      car.totalProg = car.sCont;
      car.lapsDone = LAPS - 1;
    }
    computePositions(race.cars);
    race.order = [...race.cars].sort((a, b) => a.pos - b.pos);
    burstDust(race, player, 7);
    burstDust(race, sirocco, 6);
    burstDust(race, mirage, 6);
    race.spawnSmoke(player.x - 12, player.y + 6);
    race.spawnSmoke(sirocco.x - 10, sirocco.y - 8);
    race.screen = 'racing';
    race.raceTime = 186.4;
    race.lapStart = 122.9;
    race.playerBest = 61.8;
    return;
  }

  if (name === 'canyon') {
    race.trackIndex = 2;
    race.track = getTrack(2);
    race.mode = 'quick';
    race.champ = null;
    const track = race.track, L = track.length;
    race.cars = createCars(track);
    // The pack, mid-bend in the canyon on lap 2.
    let bend = 0, worst = -1;
    track.samples.forEach((s, i) => {
      if (i > L / 18 && i < track.samples.length - 40 && s.curv > worst) { worst = s.curv; bend = i; }
    });
    const baseS = track.samples[bend].cum;
    const spots = [
      [0, 2, 252], [1, -16, 246], [2, 14, 258], [3, -30, 228], [4, 34, 236], [5, -52, 214],
    ];
    for (const [carI, off, vF] of spots) {
      const car = race.cars[carI];
      const s = baseS + off;
      placeOnTrack(race, car, s, [0, -17, 15, -8, 22, -24][carI], vF);
      car.sCont = L + s;
      car.totalProg = car.sCont;
      car.lapsDone = 1;
    }
    computePositions(race.cars);
    race.order = [...race.cars].sort((a, b) => a.pos - b.pos);
    burstDust(race, race.cars[2], 6);
    burstDust(race, race.cars[0], 5);
    race.spawnSmoke(race.cars[1].x - 10, race.cars[1].y);
    race.screen = 'racing';
    race.raceTime = 97.3;
    race.lapStart = 63.1;
    race.playerBest = 63.9;
    void rng;
    return;
  }

  if (name === 'podium') {
    race.trackIndex = 0;
    race.track = getTrack(0);
    race.mode = 'champ';
    race.cars = createCars(race.track);
    // A three-leg championship the Falcon won: 28 points from 1st/2nd/1st.
    race.champ = {
      leg: 2,
      points: [24, 20, 28, 15, 12, 9],
      legWinners: ['Golden Falcon', 'Sirocco', 'Golden Falcon'],
    };
    race.results = computePositions(race.cars);
    // Confetti already mid-fall all over the frame.
    for (let i = 0; i < 110; i++) {
      race.spawnConfetti();
      const p = race.particles[race.particles.length - 1];
      p.y = rng() * 700;
      p.life = rng() * 2.4;
    }
    race.screen = 'champion';
    race.raceTime = 0;
    return;
  }

  // Unknown scene: fall back to the grid.
  setupShot(race, 'grid', seed);
}
