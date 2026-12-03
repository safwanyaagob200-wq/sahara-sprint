// shots.js — staged scenes for the entry's screenshots. A URL like
// ?shot=duel&seed=7 freezes the game in a composed, deterministic moment —
// the grid, a mid-race scrap, a final-lap duel, the finish — so the
// pictures are real renders of the game's own code, taken the same way
// every time. Nothing here runs during normal play.

import { RACE_LAPS } from './config.js';
import { Rng } from './random.js';

// Put a car on the line at a sample, with a lateral offset and a speed
// along the tangent, and make its bookkeeping agree with where it stands.
function place(race, car, sampleIdx, lateral, speed, lapsDone) {
  const t = race.track;
  const s = t.samples[((sampleIdx % t.count) + t.count) % t.count];
  car.x = s.x - s.ty * lateral;
  car.y = s.y + s.tx * lateral;
  car.angle = Math.atan2(s.ty, s.tx);
  car.vx = s.tx * speed;
  car.vy = s.ty * speed;
  car.sample = ((sampleIdx % t.count) + t.count) % t.count;
  car.progress = lapsDone * t.length + sampleIdx * (t.length / t.count);
  car.lap = Math.min(RACE_LAPS, lapsDone + 1);
}

export function stageScene(race, name, seed = 7) {
  const rng = new Rng(seed * 977 + 13);
  const [player, sirocco, mirage, nomad] = race.cars;
  const N = race.track.count;

  if (name === 'grid') {
    race.state = 'countdown';
    race.countT = 0.4; // the "3" is up, engines ready
    return;
  }

  if (name === 'race') {
    race.state = 'racing';
    race.raceTime = 49.62;
    place(race, player, 196, -8, 246, 1);
    place(race, sirocco, 214, 10, 252, 1);
    place(race, mirage, 178, 16, 238, 1);
    place(race, nomad, 236, -14, 230, 1);
    player.lapTime = 7.4;
    player.bestLap = 42.31;
    sirocco.lapTime = 7.1;
    mirage.lapTime = 7.9;
    nomad.lapTime = 6.8;
    addLife(race, rng, player);
    return;
  }

  if (name === 'duel') {
    race.state = 'racing';
    race.raceTime = 131.05;
    race.finalLapFlash = 1.6; // the banner is part of the story here
    place(race, player, 402, -10, 268, RACE_LAPS - 1);
    place(race, sirocco, 409, 8, 262, RACE_LAPS - 1);
    place(race, mirage, 356, -16, 244, RACE_LAPS - 1);
    place(race, nomad, 300, 12, 236, RACE_LAPS - 1);
    player.lapTime = 24.6;
    player.bestLap = 41.87;
    player.sliding = true;
    addLife(race, rng, player);
    return;
  }

  // finish: the Falcon home first, the field strung out behind the line.
  race.state = 'finished';
  race.raceTime = 138.42;
  place(race, player, 26, -6, 120, RACE_LAPS);
  place(race, sirocco, N - 30, 10, 210, RACE_LAPS - 1);
  place(race, mirage, N - 74, -12, 205, RACE_LAPS - 1);
  place(race, nomad, N - 130, 6, 190, RACE_LAPS - 1);
  const times = [138.42, 141.07, 145.63, 150.28];
  race.cars.forEach((car, i) => {
    car.finished = true;
    car.finishTime = times[i];
    car.lap = RACE_LAPS;
  });
  player.bestLap = 41.87;
  player.lastLap = 44.9;
}

// A lived-in frame: a few skid arcs behind the player and dust in the air,
// scattered by the seeded stream so every capture matches.
function addLife(race, rng, car) {
  const t = race.track;
  for (let i = 0; i < 26; i++) {
    const idx = ((car.sample - 4 - i * 2) % t.count + t.count) % t.count;
    const s = t.samples[idx];
    const nx = ((car.sample - 2 - i * 2) % t.count + t.count) % t.count;
    const s2 = t.samples[nx];
    race.skids.push({ x1: s.x, y1: s.y, x2: s2.x, y2: s2.y, life: 5 });
  }
  for (let i = 0; i < 14; i++) {
    race.particles.push({
      x: car.x + rng.range(-70, 20),
      y: car.y + rng.range(-26, 26),
      vx: 0, vy: 0,
      life: 0.55,
      age: rng.range(0, 0.3),
      size: rng.range(5, 13),
    });
  }
}
