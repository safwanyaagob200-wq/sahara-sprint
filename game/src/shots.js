// shots.js — staged screenshot scenes. With ?shot=<name>&seed=<n> the
// game sets up one deterministic scene, runs the real simulation to a
// dramatic moment, draws a single frame and flags window.__shotReady so
// the maker's capture script knows the render is final. Scenes:
//   neon   — Neon City pack action, standings tower live (the cover)
//   touge  — Sakura Touge rain: DRAFT engaged behind a named rival,
//            brake boards on the approach to the corner
//   select — the CHOOSE YOUR CAR grid
//   podium — the Sahara Cup podium with named rivals and confetti

import { TRACKS, nearestOnTrack } from './tracks.js';
import { CARS, RIVALS, makeCar } from './cars.js';
import { aiInputFor } from './race.js';
import { makeRng } from './random.js';

export function readShotRequest() {
  const q = new URLSearchParams(window.location.search);
  const name = q.get('shot');
  if (!name) return null;
  return { name, seed: parseInt(q.get('seed') || '7', 10) || 7 };
}

const STEP = 1 / 60;

function runSim(api, race, seconds, boostAtEnd = false) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i++) {
    const input = aiInputFor(race, race.player);
    if (boostAtEnd && i > steps - 40) input.boost = true;
    race.update(STEP, input);
    api.emitParticles(STEP);
    api.particles.update(STEP);
    race.events.length = 0;
  }
}

export function stageShot(api, req) {
  const rng = makeRng(req.seed * 977 + 13);
  switch (req.name) {
    case 'select': {
      api.showSelect(4);
      api.freeze();
      return true;
    }
    case 'neon': {
      const race = api.startRaceDirect({
        track: TRACKS[3], carDef: CARS[4], rng,
        label: 'LEG 4 · NEON CITY — FINAL',
      });
      runSim(api, race, 13.5, true);
      race.player.boost = Math.max(race.player.boost, 64);
      api.freeze();
      return true;
    }
    case 'touge': {
      const race = api.startRaceDirect({
        track: TRACKS[2], carDef: CARS[3], rng,
        label: 'LEG 3 · SAKURA TOUGE',
      });
      stageDraftScene(api, race);
      api.freeze();
      return true;
    }
    case 'podium': {
      const mk = (carDef, driver, isPlayer) =>
        makeCar({ carDef, driver, isPlayer });
      const top3 = [
        mk(CARS[0], { name: 'YOU', nick: 'PLAYER ONE' }, true),
        mk(CARS[7], RIVALS[0], false),
        mk(CARS[1], RIVALS[1], false),
      ];
      api.showPodium(top3, {
        title: 'SAHARA CUP CHAMPION',
        subtitle: 'Neon City — final leg · the Cup goes to YOU',
        footer: 'Sahara Sprint — Grand Prix of the Golden Dunes',
      });
      // Let a burst of confetti get mid-fall before the freeze.
      for (let i = 0; i < 200; i++) {
        api.particles.confetti(rng() * 1280, -10 - rng() * 70, rng);
      }
      for (let i = 0; i < 105; i++) api.particles.update(STEP);
      api.freeze();
      return true;
    }
    default:
      return false;
  }
}

// Run the touge race until the player sits in a rival's slipstream with a
// brake board on the approach ahead; if the moment never quite lines up,
// place the player on the tail of the rival nearest a board cluster.
function stageDraftScene(api, race) {
  const track = race.track;
  const boardArcs = track.boards.map((b) => {
    const near = nearestOnTrack(track, b.x, b.y, -1);
    return near.along;
  });
  const boardAhead = (fromArc, lo, hi) => boardArcs.some((a) => {
    let d = a - fromArc;
    if (d < 0) d += track.length;
    return d >= lo && d <= hi;
  });

  let staged = false;
  for (let i = 0; i < 60 * 42 && !staged; i++) {
    race.update(STEP, aiInputFor(race, race.player));
    api.emitParticles(STEP);
    api.particles.update(STEP);
    race.events.length = 0;
    const p = race.player;
    if (race.state !== 'running' || p.raceDist < 650) continue;
    for (const other of race.cars) {
      if (other === p) continue;
      const gap = other.raceDist - p.raceDist;
      if (gap < 26 || gap > 84) continue;
      if (Math.abs(other.lat - p.lat) > 26) continue;
      const myArc = ((p.raceDist % track.length) + track.length) % track.length;
      if (!boardAhead(myArc, 30, 420)) continue;
      p.draftTime = 1;
      p.drafting = true;
      staged = true;
      break;
    }
  }
  if (!staged) {
    // Fallback: park the player 55 px behind the rival closest past a
    // brake-board cluster, both pointing down the track.
    const p = race.player;
    let best = null;
    for (const other of race.cars) {
      if (other === p) continue;
      const arc = ((other.raceDist % track.length) + track.length) % track.length;
      if (!boardAhead(arc, 60, 500)) continue;
      best = other;
      break;
    }
    const target = best || race.cars.find((c) => c !== p);
    const { pointAt } = api.helpers;
    const back = target.raceDist - 55;
    const pose = pointAt(track, back);
    p.x = pose.x + pose.px * target.lat;
    p.y = pose.y + pose.py * target.lat;
    p.ang = pose.ang;
    p.vx = Math.cos(pose.ang) * Math.abs(target.speed);
    p.vy = Math.sin(pose.ang) * Math.abs(target.speed);
    p.draftTime = 1;
    p.drafting = true;
  }
}
