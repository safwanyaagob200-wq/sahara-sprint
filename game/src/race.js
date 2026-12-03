// Sahara Sprint — race logic: fields, grids, countdowns, laps, boost
// and drift scoring, near-miss detection, time-trial ghosts and the
// four-leg championship. Rendering and sound live elsewhere; this module
// owns the state every screen reads.

import {
  BOOST_DRAIN, BOOST_DRIFT_GAIN, BOOST_MAX, BOOST_NEAR_MISS_GAIN,
  CHAMPIONSHIP_ORDER, FIELD_SIZE, PLAYER_GRID_SLOT, POINTS_TABLE, RACE_LAPS,
} from './config.js';
import { aiControl, collideCars, makeCar, placeOnGrid, ROSTER, stepCar } from './cars.js';
import { clamp, makeRng, shuffle } from './random.js';
import { trackById } from './tracks.js';

export function gearOf(car) {
  const ratio = Math.abs(car.f) / Math.max(1, car.phys.topSpeed);
  return clamp(1 + Math.floor(ratio * 5), 1, 5);
}

export function kmhOf(car) {
  return Math.round(Math.abs(car.f) * 0.52);
}

function buildField(track, playerDef, seed) {
  const rng = makeRng(seed);
  const rivals = shuffle(rng, ROSTER.filter((c) => c.id !== playerDef.id));
  const skills = [0.97, 0.955, 0.94, 0.925, 0.91, 0.895, 0.87];
  const cars = [];
  const player = makeCar(playerDef, true, 1);
  cars.push(player);
  rivals.slice(0, FIELD_SIZE - 1).forEach((def, i) => {
    const car = makeCar(def, false, skills[i]);
    car.aiLine = (rng() * 2 - 1) * (track.roadHalf - 20);
    cars.push(car);
  });
  // Grid order: strongest rivals ahead, the player in PLAYER_GRID_SLOT.
  const order = cars.slice(1).sort((a, b) => b.skill - a.skill);
  order.splice(PLAYER_GRID_SLOT, 0, player);
  order.forEach((car, slot) => {
    const row = Math.floor(slot / 2);
    const lat = (slot % 2 === 0 ? -1 : 1) * (track.roadHalf * 0.42);
    placeOnGrid(car, track, 36 + row * 30, lat);
    car._prevIdx = undefined;
    const near = Math.floor((track.count - (36 + row * 30) / track.step) % track.count);
    car.idxHint = near;
  });
  return { cars, player };
}

export function createRace({ mode, trackId, playerDef, seed = 7, legIndex = 0 }) {
  const track = trackById(trackId);
  const field = buildField(track, playerDef, seed + legIndex * 131);
  const cars = mode === 'timetrial' ? [field.player] : field.cars;
  const player = field.player;
  return {
    mode, track, cars, player, legIndex,
    state: 'count', // count -> run -> done
    countT: 3.4, lastCount: 4,
    time: 0, doneT: 0,
    boost: 35, driftChain: 0, driftScore: 0, driftBest: 0, driftBanked: 0,
    popups: [],
    lapStart: 0, lapTimes: [], bestLap: null,
    prevProgs: new Map(cars.map((c) => [c, c.prog])),
    bumpTimes: new Map(),
    ghostRecord: [], ghostReplay: null, ghostStep: 0, lapStep: 0,
    events: { bumps: [], lap: false, finalLap: false, finished: false, nearMiss: false, countTick: 0 },
    tips: [
      'DRIFT TO CHARGE BOOST', 'SPACE — SPEND BOOST ON THE STRAIGHT',
      'NEAR MISS — +BOOST', 'RUB THE KERB, NOT THE WALL',
      'LATE BRAKE INTO THE HAIRPIN', 'SLIPSTREAM THE CAR AHEAD',
    ],
    tipIndex: seed % 6,
  };
}

export function positions(race) {
  return race.cars.slice().sort((a, b) => b.prog - a.prog);
}

export function playerPosition(race) {
  return positions(race).indexOf(race.player) + 1;
}

function popup(race, text, sub = '', big = false) {
  race.popups.push({ text, sub, big, t: 0, max: big ? 1.9 : 1.35 });
}

export function updateRace(race, playerCtrl, dt, sound) {
  const ev = race.events;
  ev.bumps = [];
  ev.lap = false;
  ev.finalLap = false;
  ev.finished = false;
  ev.nearMiss = false;
  ev.countTick = 0;

  for (let i = race.popups.length - 1; i >= 0; i--) {
    race.popups[i].t += dt;
    if (race.popups[i].t >= race.popups[i].max) race.popups.splice(i, 1);
  }

  if (race.state === 'count') {
    race.countT -= dt;
    const c = Math.ceil(race.countT);
    if (c !== race.lastCount && c >= 0) {
      race.lastCount = c;
      ev.countTick = c === 0 ? 0 : c;
      if (sound) sound.countBeep(c === 0);
    }
    if (race.countT <= 0) {
      race.state = 'run';
      race.lapStart = 0;
    }
    return ev;
  }

  race.time += dt;
  const track = race.track;
  const totalDist = RACE_LAPS * track.length;

  // Player boost: drain while held with charge, refill from style.
  const p = race.player;
  const wantBoost = playerCtrl.boost && race.boost > 0 && p.f > 30;
  if (wantBoost) race.boost = Math.max(0, race.boost - BOOST_DRAIN * dt);
  const ctrl = { ...playerCtrl, boost: wantBoost };

  const playerLapBefore = p.lap;
  for (const car of race.cars) {
    if (car.isPlayer) stepCar(car, ctrl, track, dt);
    else if (!car.finished) stepCar(car, aiControl(car, track, race.cars, p.prog, race.time), track, dt);
    else stepCar(car, { steer: 0, throttle: 0.35, brake: 0, boost: false }, track, dt);
    if (!car.finished && car.prog >= totalDist) {
      car.finished = true;
      car.finishTime = race.time;
    }
  }
  ev.bumps = collideCars(race.cars);
  for (const b of ev.bumps) race.bumpTimes.set(b.a, race.time), race.bumpTimes.set(b.b, race.time);

  // Drift scoring and boost gain for the player.
  if (p.drifting && !p.finished) {
    race.driftChain += dt;
    race.boost = Math.min(BOOST_MAX, race.boost + BOOST_DRIFT_GAIN * dt);
    const mult = Math.min(5, 1 + Math.floor(race.driftChain * 1.15));
    race.driftScore += mult * dt * 42;
  } else if (race.driftChain > 0.4) {
    const gained = Math.round(race.driftScore - race.driftBanked);
    if (gained > 30) popup(race, `DRIFT ×${Math.min(5, 1 + Math.floor(race.driftChain * 1.15))}`, `+${gained} PTS`);
    race.driftBest = Math.max(race.driftBest, race.driftChain);
    race.driftBanked = race.driftScore;
    race.driftChain = 0;
  } else {
    race.driftChain = 0;
  }
  race.driftMult = Math.min(5, 1 + Math.floor(race.driftChain * 1.15));

  // Near-miss overtakes: a rival's progress crosses the player's with
  // clear air between the cars.
  for (const car of race.cars) {
    if (car.isPlayer) continue;
    const before = race.prevProgs.get(car) - race.prevProgs.get(p);
    const after = car.prog - p.prog;
    if (before > 0 && after <= 0) {
      const dist = Math.hypot(car.x - p.x, car.y - p.y);
      const bumped = race.time - (race.bumpTimes.get(car) ?? -9) < 0.7;
      if (dist > 34 && dist < 62 && !bumped && Math.abs(p.f) > 150) {
        race.boost = Math.min(BOOST_MAX, race.boost + BOOST_NEAR_MISS_GAIN);
        ev.nearMiss = true;
        popup(race, 'NEAR MISS', '+BOOST');
      }
    }
    race.prevProgs.set(car, car.prog);
  }
  race.prevProgs.set(p, p.prog);

  // Player lap bookkeeping (the finishing crossing counts too — it is
  // the final lap's time).
  if (p.lap !== playerLapBefore) {
    const lapTime = race.time - race.lapStart;
    race.lapTimes.push(lapTime);
    race.lapStart = race.time;
    if (!race.bestLap || lapTime < race.bestLap) race.bestLap = lapTime;
    ev.lap = true;
    if (p.lap === RACE_LAPS) {
      ev.finalLap = true;
      popup(race, 'FINAL LAP', '', true);
    }
    if (race.mode === 'timetrial') finishGhostLap(race, lapTime);
  }

  // Time-trial ghost: record every step, replay the best lap.
  if (race.mode === 'timetrial') {
    race.ghostRecord.push({ x: p.x, y: p.y, ang: p.ang });
    race.lapStep++;
  }

  if (p.finished && race.state === 'run') {
    race.state = 'done';
    ev.finished = true;
    const pos = playerPosition(race);
    popup(race, pos === 1 ? 'VICTORY' : `FINISH — P${pos}`, '', true);
  }
  if (race.state === 'done') race.doneT += dt;
  return ev;
}

function finishGhostLap(race, lapTime) {
  const prevBest = race._ghostBestTime;
  if (!prevBest || lapTime < prevBest) {
    race._ghostBestTime = lapTime;
    race.ghostReplay = race.ghostRecord.slice();
    popup(race, 'GHOST SET', fmtTime(lapTime));
  } else {
    const delta = lapTime - prevBest;
    popup(race, delta <= 0 ? 'LAP — BEST' : 'LAP', `${delta > 0 ? '+' : ''}${delta.toFixed(2)} vs ghost`);
  }
  race.ghostRecord = [];
  race.lapStep = 0;
}

export function ghostPose(race) {
  if (!race.ghostReplay || race.ghostReplay.length === 0) return null;
  const i = Math.min(race.lapStep, race.ghostReplay.length - 1);
  return race.ghostReplay[i];
}

export function fmtTime(t) {
  if (t == null || !isFinite(t)) return '--:--.--';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}

// ---- Championship ----------------------------------------------------

export function createChampionship(playerDef) {
  return {
    playerDef,
    legIndex: 0,
    legs: CHAMPIONSHIP_ORDER.slice(),
    points: new Map(), // car id -> {def, pts, wins}
    results: [], // per-leg finishing orders (arrays of cars)
    done: false,
  };
}

export function recordLeg(champ, race) {
  const order = positions(race);
  race.cars.forEach((car) => {
    if (!champ.points.has(car.def.id)) champ.points.set(car.def.id, { def: car.def, pts: 0, wins: 0 });
  });
  order.forEach((car, i) => {
    const row = champ.points.get(car.def.id);
    row.pts += POINTS_TABLE[i] ?? 0;
    if (i === 0) row.wins++;
  });
  champ.results.push(order.map((c) => c.def.id));
  champ.legIndex++;
  if (champ.legIndex >= champ.legs.length) champ.done = true;
  return order;
}

export function standings(champ) {
  return [...champ.points.values()].sort((a, b) => b.pts - a.pts || b.wins - a.wins);
}
