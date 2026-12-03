// Sahara Sprint — staged screenshot scenes. The four entry screenshots
// are real renders of the live game: each scene arranges a genuine race
// state (positions, speeds, HUD values, particles) with a seeded hand,
// then the game renders it exactly as it renders play.

import { ROSTER } from './cars.js';
import { createChampionship, createRace, recordLeg, standings } from './race.js';
import { makeRng } from './random.js';
import { nearestIndex, pointAt, trackById } from './tracks.js';

function stageCar(race, car, lapBase, d, lat, speed, slip = 0) {
  const track = race.track;
  const p = pointAt(track, d);
  car.x = p.x + Math.cos(p.ang + Math.PI / 2) * lat;
  car.y = p.y + Math.sin(p.ang + Math.PI / 2) * lat;
  car.ang = p.ang + slip;
  car.vx = Math.cos(car.ang) * speed;
  car.vy = Math.sin(car.ang) * speed;
  car.f = speed;
  car.prog = lapBase + d;
  car.lap = lapBase >= track.length ? 2 : 1;
  const near = nearestIndex(track, car.x, car.y, 0);
  car.idxHint = Math.floor(near.index);
  car._prevIdx = near.index;
}

function packScene(game, trackId, baseD, seed) {
  const race = createRace({ mode: 'quick', trackId, playerDef: ROSTER[0], seed });
  race.state = 'run';
  race.time = 74.2;
  race.boost = 68;
  race.driftChain = 1.7;
  race.driftMult = 3;
  race.driftScore = 842;
  race.bestLap = 38.42;
  const track = race.track;
  const L = track.length;
  // Player second, tucked inside a sliding rival at the bend; the rest
  // of the pack strings out ahead and behind.
  const layout = [
    { car: race.cars[1], ahead: 96, lat: -8, speed: 262 },
    { car: race.player, ahead: 44, lat: 13, speed: 268, slip: 0.16 },
    { car: race.cars[2], ahead: 38, lat: -17, speed: 258, slip: 0.1 },
    { car: race.cars[3], ahead: -6, lat: 4, speed: 252 },
    { car: race.cars[4], ahead: -58, lat: -12, speed: 244 },
    { car: race.cars[5], ahead: -112, lat: 10, speed: 238 },
    { car: race.cars[6], ahead: -168, lat: -6, speed: 230 },
    { car: race.cars[7], ahead: -230, lat: 2, speed: 224 },
  ];
  for (const item of layout) {
    stageCar(race, item.car, L, baseD + item.ahead, item.lat, item.speed, item.slip ?? 0);
    if (item.car.isPlayer) item.car.drifting = true;
  }
  race.cars[1].prog = L + baseD + 150; // race leader, a car-length clear
  return race;
}

export function applyShot(game, name, seed = 7) {
  const rng = makeRng(seed * 977 + 13);
  if (name === 'select') {
    game.screen = 'select';
    game.carSel = 0;
    return;
  }
  if (name === 'neon') {
    const race = packScene(game, 'neon', trackById('neon').length * 0.1, seed);
    game.screen = 'race';
    game.race = race;
    // Boost streaks behind the player on the wet neon straight.
    for (let i = 0; i < 7; i++) game.particles.streak(race.player.x - i * 9, race.player.y + (rng() - 0.5) * 6, race.player.ang);
    return;
  }
  if (name === 'podium') {
    const champ = createChampionship(ROSTER[0]);
    // A believable four-leg season, recorded through the real pipeline.
    const script = [
      ['viper', 'falcon', 'mirage', 'sirocco', 'runner', 'komodo', 'barong', 'nomad'],
      ['falcon', 'mirage', 'viper', 'runner', 'sirocco', 'komodo', 'nomad', 'barong'],
      ['falcon', 'viper', 'sirocco', 'mirage', 'komodo', 'runner', 'barong', 'nomad'],
      ['mirage', 'falcon', 'viper', 'komodo', 'sirocco', 'runner', 'nomad', 'barong'],
    ];
    for (const orderIds of script) {
      const fakeRace = {
        cars: orderIds.map((id) => ROSTER.find((c) => c.id === id)).map((def) => ({ def, isPlayer: def.id === 'falcon' })),
      };
      fakeRace.cars.forEach((c) => { c.prog = 0; });
      // recordLeg reads positions(); emulate by ordering progs.
      fakeRace.cars.forEach((c, i) => { c.prog = 1000 - i * 10; });
      recordLeg(champ, fakeRace);
    }
    game.champ = champ;
    game.screen = 'podium';
    const table = standings(champ);
    game.podiumData = {
      title: 'SAHARA CUP CHAMPION',
      subtitle: 'Golden Falcon takes the Golden Dunes crown',
      topDefs: table.slice(0, 3).map((r) => r.def),
      rows: table.map((r) => ({
        id: r.def.id, color: r.def.body,
        name: r.def.name + (r.def.id === 'falcon' ? ' (YOU)' : ''),
        value: `${r.pts} PTS`,
      })),
      playerId: 'falcon',
    };
    // Confetti already in the air.
    for (let i = 0; i < 5; i++) game.particles.confetti(640, 130, rng);
    for (const p of game.particles.list) p.life = rng() * p.max * 0.7;
    return;
  }
  // Default: the touge hero scene.
  const race = packScene(game, 'touge', trackById('touge').length * 0.315, seed);
  game.screen = 'race';
  game.race = race;
  // Big drift-smoke clouds behind the sliding pair, spray off the pack.
  for (let i = 0; i < 26; i++) {
    game.particles.smoke(
      race.player.x - Math.cos(race.player.ang) * (8 + rng() * 30),
      race.player.y - Math.sin(race.player.ang) * (8 + rng() * 30),
      race.player.vx, race.player.vy,
    );
    game.particles.dust(
      race.cars[2].x - Math.cos(race.cars[2].ang) * 10,
      race.cars[2].y - Math.sin(race.cars[2].ang) * 10,
      race.cars[2].vx, race.cars[2].vy, true,
    );
  }
  for (const p of game.particles.list) p.life = rng() * p.max * 0.55;
}
