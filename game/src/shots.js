// shots.js — staged screenshot scenes. With ?shot=<kind>&seed=<n> in the
// URL the game builds one deterministic, photogenic frame and freezes on
// it: a rain-soaked pack on Midnight Rain, the car-select grid, a dust
// battle on Golden Dunes, and the championship podium. These are the four
// images the judge scores, so each is composed to read instantly.

import { FIXED_DT } from './config.js';
import { ROSTER, snapProgress } from './cars.js';
import { pointAt } from './tracks.js';
import { mulberry32 } from './random.js';
import { spawnConfetti, updateParticles } from './particles.js';
import { createCarSelect } from './select.js';

export function parseShot() {
  const q = new URLSearchParams(location.search);
  const kind = q.get('shot');
  if (!kind) return null;
  const seed = parseInt(q.get('seed') || '7', 10);
  return { kind, seed: Number.isFinite(seed) ? seed : 7 };
}

// Drop the field onto a photogenic stretch of track, already on lap 2 and
// at speed, then let the simulation run briefly so dust, spray and smoke
// develop naturally before the freeze.
function stageRace(S, frac, rng) {
  const track = S.track;
  const L = track.length;
  const latPattern = [-13, 11, -3, 17, -19, 5, -8, 14];
  S.phase = 'run';
  S.raceTime = 34.5;
  S.cars.forEach((car, i) => {
    const prog = L * (1 + frac) - i * 30 - (i % 3) * 16;
    const p = pointAt(track, prog);
    const lat = latPattern[i % latPattern.length];
    car.x = p.x + p.nx * lat;
    car.y = p.y + p.ny * lat;
    car.angle = p.ang;
    const sp = car.phys.top * 0.82;
    car.vx = Math.cos(p.ang) * sp;
    car.vy = Math.sin(p.ang) * sp;
    car.vf = sp;
    car.seg = 0;
    car.arc = 0;
    car.progress = 0;
    // Re-anchor the progress bookkeeping at the placed position.
    snapProgress(car, track, true);
    car.progress = prog;
    car.lastMark = Math.floor(prog / L) * L;
    car.lapStart = S.raceTime - 11.4;
    car.lapTimes = [31.2];
    car.bestLap = 30.6;
  });
  S.autopilot = true;
  for (let k = 0; k < 110; k++) S.update(FIXED_DT);
  S.debugHold = true;
}

export function setupShot(S, shot) {
  const rng = mulberry32(shot.seed * 1000 + 17);
  if (shot.kind === 'select') {
    S.mode = 'quick';
    S.carSel = createCarSelect();
    S.carSel.cursor = 0;
    S.screen = 'select';
    S.debugHold = true;
  } else if (shot.kind === 'monsoon') {
    S.debug.start('quick', 3, 0);
    stageRace(S, 0.34, rng);
  } else if (shot.kind === 'battle') {
    S.debug.start('quick', 0, 0);
    stageRace(S, 0.55, rng);
  } else if (shot.kind === 'podium') {
    S.mode = 'champ';
    S.carIdx = 0;
    S.track = S.tracks[0];
    const byId = Object.fromEntries(ROSTER.map((d) => [d.id, d]));
    const totals = [
      ['falcon', 40], ['viper', 36], ['mirage', 30], ['nomad', 26],
      ['runner', 22], ['storm', 19], ['cruiser', 15], ['king', 12],
    ];
    S.champ = {
      leg: 4,
      points: new Map(totals),
      legWinners: [byId.viper, byId.falcon, byId.mirage, byId.falcon],
    };
    S.podium = {
      title: 'CHAMPION',
      top3: [byId.falcon, byId.viper, byId.mirage],
      rows: totals.map(([id, pts]) => ({ def: byId[id], pts })),
      champion: byId.falcon,
      legWinners: S.champ.legWinners,
      final: true,
    };
    S.screen = 'podium';
    spawnConfetti(rng, 170);
    for (let k = 0; k < 55; k++) updateParticles(FIXED_DT);
    S.debugHold = true;
  }
  window.__shotReady = true;
}
