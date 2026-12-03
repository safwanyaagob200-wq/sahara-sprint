// Sahara Sprint — staged screenshot scenes. Loading the game with
// ?shot=grid|battle|dusk|champion&seed=7 freezes a composed, deterministic
// moment (the same scenes shots.json points the screenshotter at). These
// are real game states — real cars on the real tracks, the real HUD and
// the real championship maths — arranged, not drawn.

import { LAPS } from './config.js';
import { nearest, pointAt } from './tracks.js';

function placeAt(game, car, s, lat, speed, angleJitter = 0) {
  const p = pointAt(game.track, s);
  car.x = p.x + -p.dy * lat;
  car.y = p.y + p.dx * lat;
  car.angle = Math.atan2(p.dy, p.dx) + angleJitter;
  car.vx = Math.cos(car.angle) * speed;
  car.vy = Math.sin(car.angle) * speed;
  car.vf = speed;
  car.vl = 0;
  car.prog = s;
  car.lastIdx = nearest(game.track, car.x, car.y, undefined).idx;
}

// Lay a pack of cars along the track: entries are [rosterIdx, progOffset,
// lateral, speed], progOffset relative to `base`.
function layPack(game, base, entries) {
  for (const [rosterIdx, off, lat, speed] of entries) {
    const car = game.cars[rosterIdx];
    placeAt(game, car, base + off, lat, speed, ((rosterIdx * 7) % 3 - 1) * 0.045);
  }
  game.liveOrder = [...game.cars].sort((a, b) => b.prog - a.prog);
}

function dustTrail(game, fromS, toS, lat) {
  for (let s = fromS; s < toS; s += 16) {
    const p = pointAt(game.track, s);
    game.spawnDust(p.x + -p.dy * lat, p.y + p.dx * lat, 2, 18);
  }
  for (let i = 0; i < 3; i++) game.updateFx(0.09);
}

function skidTrail(game, fromS, toS, lat) {
  let prev = null;
  for (let s = fromS; s < toS; s += 9) {
    const p = pointAt(game.track, s);
    const x = p.x + -p.dy * lat;
    const y = p.y + p.dx * lat;
    if (prev) game.skids.push({ x1: prev[0], y1: prev[1], x2: x, y2: y, a: 0.4 });
    prev = [x, y];
  }
}

export function stageShot(game, name) {
  if (name === 'grid') {
    game.startQuick(0);
    game.stateT = 0.45; // countdown frozen on "3"
    return game;
  }

  if (name === 'battle') {
    game.startQuick(0);
    const L = game.track.length;
    const base = L + L * 0.40; // lap 2, into the fast right-hand sweep
    layPack(game, base, [
      [1, 74, -13, 262],  // Sirocco leads
      [0, 32, 11, 258],   // the player, hunting him down
      [2, 2, -5, 252],    // Mirage alongside
      [3, -46, 16, 244],  // Nomad
      [4, -98, -12, 236], // Dune Viper
      [5, -168, 2, 226],  // Sandstorm
    ]);
    game.state = 'racing';
    game.raceTime = 68.4;
    game.player.lapStart = 38.2;
    game.player.lastLap = 31.4;
    game.player.bestLap = 30.9;
    game.playerLapShown = 2;
    dustTrail(game, base - 190, base + 30, 20);
    dustTrail(game, base - 60, base + 60, -22);
    skidTrail(game, base - 120, base + 10, 7);
    return game;
  }

  if (name === 'dusk') {
    game.startQuick(1);
    const L = game.track.length;
    const base = L + L * 0.55; // lap 2 on the oasis course, sun going down
    layPack(game, base, [
      [4, 62, -10, 244],  // Dune Viper leads at dusk
      [1, 26, 13, 240],   // Sirocco
      [0, 0, -3, 238],    // the player, third
      [2, -42, 15, 230],  // Mirage
      [3, -88, -14, 222], // Nomad
      [5, -146, 4, 212],  // Sandstorm
    ]);
    game.state = 'racing';
    game.raceTime = 74.2;
    game.player.lapStart = 40.0;
    game.player.lastLap = 33.8;
    game.player.bestLap = 33.1;
    game.playerLapShown = 2;
    dustTrail(game, base - 150, base + 40, -19);
    skidTrail(game, base - 90, base + 20, -6);
    return game;
  }

  if (name === 'champion') {
    game.startChamp();
    // Two honest legs of championship maths:
    //   Golden Dunes:  Sirocco 1st, YOU 2nd, Mirage 3rd, Viper 4th, Nomad 5th, Sandstorm 6th
    //   Oasis Dusk:    YOU 1st, Mirage 2nd, Sirocco 3rd, Viper 4th, Nomad 5th, Sandstorm 6th
    //   Totals (10/8/6/5/4/3): YOU 18, Sirocco 16, Mirage 14, Viper 10, Nomad 8, Sandstorm 6.
    game.points = [18, 16, 14, 8, 10, 6];
    game.champOrder = [0, 1, 2, 4, 3, 5];
    game.champRace = 1;
    game.state = 'champion';
    game.stateT = 0;
    return game;
  }

  return game;
}

export { LAPS };
