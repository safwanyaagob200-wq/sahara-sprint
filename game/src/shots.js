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
    // Three abreast straddling the line on the final lap: Falcon centre
    // with its nose over the checkers, Sirocco low, Mirage high.
    placeOnTrack(race, player, L - 3, 0, 285);
    placeOnTrack(race, sirocco, L - 11, -27, 274);
    placeOnTrack(race, mirage, L - 19, 27, 268);
    placeOnTrack(race, nomad, L - 95, -14, 244);
    placeOnTrack(race, viper, L - 140, 18, 236);
    placeOnTrack(race, sand, L - 215, -4, 220);
    for (const [car, s] of [[player, L - 3], [sirocco, L - 11], [mirage, L - 19], [nomad, L - 95], [viper, L - 140], [sand, L - 215]]) {
      car.sCont = (LAPS - 1) * L + s;
      car.totalProg = car.sCont;
      car.lapsDone = LAPS - 1;
    }
    computePositions(race.cars);
    race.order = [...race.cars].sort((a, b) => a.pos - b.pos);
    burstDust(race, player, 11);
    burstDust(race, sirocco, 9);
    burstDust(race, mirage, 9);
    burstDust(race, nomad, 5);
    race.spawnSmoke(player.x - 12, player.y + 6);
    race.spawnSmoke(player.x - 20, player.y - 4);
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
    // The pack strung through a bend in the canyon on lap 2: pick a sharp
    // sample in the middle of the frame (never the start corner) so the
    // composition stays central.
    let bend = 0, bestScore = -Infinity;
    track.samples.forEach((s) => {
      if (s.curv < 0.045) return;
      if (s.cum < L * 0.15 || s.cum > L * 0.88) return;
      const score = s.curv * 1000 - Math.hypot(s.x - 620, s.y - 310) * 0.05;
      if (score > bestScore) { bestScore = score; bend = track.samples.indexOf(s); }
    });
    const baseS = track.samples[bend].cum;
    const spots = [
      [0, 0, 0, 254], [1, -36, -16, 247], [2, -72, 14, 259], [3, -110, -9, 231], [4, -148, 20, 238], [5, -190, -18, 216],
    ];
    for (const [carI, off, lat, vF] of spots) {
      const car = race.cars[carI];
      const s = baseS + off;
      placeOnTrack(race, car, s, lat, vF);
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
