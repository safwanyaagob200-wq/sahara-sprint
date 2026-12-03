// race.js — a single race: the grid, the countdown, AI drivers, progress
// and lap tracking, the live running order with time gaps, slipstream
// (DRAFT) detection, near-miss bonuses and car-to-car contact.

import { CARS, RIVALS, makeCar, stepCar } from './cars.js';
import { pointAt, nearestOnTrack } from './tracks.js';
import { clamp, angleDiff } from './random.js';
import {
  RACE_LAPS, FIELD_SIZE, BOOST_NEAR_MISS,
  DRAFT_RANGE, DRAFT_LANE, DRAFT_ENGAGE_SEC, COUNTDOWN_SEC,
} from './config.js';

export function createRace({ track, playerCarDef, rng, playerSkill = 0.95 }) {
  const cars = [];
  // Grid order: strongest rivals at the front, the player slotted P6 so
  // there is a field to fight through, the rest behind.
  const order = [...RIVALS].sort((a, b) => b.skill - a.skill);
  const gridDrivers = [
    order[0], order[1], order[2], order[3], order[4],
    null, // the player
    order[5], order[6],
  ];
  for (let slot = 0; slot < FIELD_SIZE; slot++) {
    const driver = gridDrivers[slot];
    let car;
    if (driver === null) {
      car = makeCar({
        carDef: playerCarDef,
        driver: { name: 'YOU', nick: 'PLAYER ONE', skill: playerSkill },
        isPlayer: true,
      });
    } else {
      car = makeCar({
        carDef: CARS[driver.car % CARS.length],
        driver,
        isPlayer: false,
      });
      car.aiOffset = (rng() - 0.5) * (track.halfWidth - 16);
      car.aiPhase = rng() * Math.PI * 2;
    }
    placeOnGrid(track, car, slot);
    cars.push(car);
  }

  const race = {
    track,
    cars,
    player: cars.find((c) => c.isPlayer),
    laps: RACE_LAPS,
    time: 0,
    countdown: COUNTDOWN_SEC,
    state: 'countdown', // countdown -> running -> finished
    events: [],
    floaters: [],
    prevRel: new Map(),
    update(dt, playerInput) {
      stepRace(race, dt, playerInput);
    },
  };
  return race;
}

function placeOnGrid(track, car, slot) {
  const row = Math.floor(slot / 2);
  const col = slot % 2;
  const back = 26 + row * 30;
  const at = pointAt(track, -back);
  const lat = (col === 0 ? -1 : 1) * (track.halfWidth * 0.42);
  car.x = at.x + at.px * lat;
  car.y = at.y + at.py * lat;
  car.ang = at.ang;
  car.vx = 0;
  car.vy = 0;
  const near = nearestOnTrack(track, car.x, car.y, -1);
  car.seg = near.seg;
  car.lastAlong = near.along;
  car.raceDist = near.along > track.length / 2 ? near.along - track.length : near.along;
  car.lat = near.lateral;
}

// The AI's control input for any car — used for rivals every frame and
// for the player's car in attract mode and staged screenshot scenes.
export function aiInputFor(race, car) {
  return aiInput(race, car, 0);
}

export function gridPlace(track, car, slot) {
  placeOnGrid(track, car, slot);
}

function aiInput(race, car, dt) {
  const track = race.track;
  const look = 55 + Math.abs(car.speed) * 0.55;
  const aheadDist = car.raceDist + look;
  const pose = pointAt(track, aheadDist);
  const farPose = pointAt(track, car.raceDist + look + 130);

  // Lane choice: a slow personal wander plus a dodge away from traffic.
  let offset = car.aiOffset + Math.sin(car.raceDist * 0.004 + car.aiPhase) * 7;
  for (const other of race.cars) {
    if (other === car) continue;
    const gap = other.raceDist - car.raceDist;
    if (gap > 0 && gap < 62 && Math.abs(other.lat - car.lat) < 27) {
      offset += (car.lat < other.lat ? -1 : 1) * 30;
    }
  }
  offset = clamp(offset, -track.halfWidth + 13, track.halfWidth - 13);

  const tx = pose.x + pose.px * offset;
  const ty = pose.y + pose.py * offset;
  const want = Math.atan2(ty - car.y, tx - car.x);
  const steer = clamp(angleDiff(want, car.ang) * 2.3, -1, 1);

  const speedFactor = Math.min(pose.speedFactor, farPose.speedFactor + 0.12);
  let target = car.perf.topSpeed * car.aiSkill * speedFactor;
  // Gentle rubber-banding keeps the field close for a whole race.
  if (!car.isPlayer) {
    const rel = car.raceDist - race.player.raceDist;
    if (rel < -280) target *= 1.035;
    else if (rel > 330) target *= 0.965;
  }
  const vf = car.speed;
  return {
    steer,
    throttle: vf < target ? 1 : 0,
    brake: vf > target + 30,
    handbrake: false,
    boost: false,
  };
}

// Is `ahead` car sitting in the player's slipstream window right now?
function draftTarget(race) {
  const p = race.player;
  let best = null;
  for (const other of race.cars) {
    if (other === p || other.finished) continue;
    const gap = other.raceDist - p.raceDist;
    if (gap < 4 || gap > DRAFT_RANGE) continue;
    if (Math.abs(other.lat - p.lat) > DRAFT_LANE) continue;
    if (!best || gap < best.gap) best = { car: other, gap };
  }
  return best;
}

function stepRace(race, dt, playerInput) {
  const track = race.track;
  if (race.state === 'countdown') {
    const before = Math.ceil(race.countdown);
    race.countdown -= dt;
    const after = Math.ceil(race.countdown);
    if (after !== before && after > 0) race.events.push('count');
    if (race.countdown <= 0) {
      race.state = 'running';
      race.events.push('go');
    }
    return;
  }
  if (race.state === 'finished') {
    // Let the field roll to a stop behind the results.
    dt = Math.min(dt, 0.05);
    for (const car of race.cars) {
      stepCar(car, { steer: 0, throttle: 0, brake: true, handbrake: false, boost: false }, dt, track);
    }
    return;
  }

  race.time += dt;

  // Slipstream state for the player, judged on current positions.
  const p = race.player;
  const draft = draftTarget(race);
  if (draft) {
    const wasDrafting = p.drafting;
    p.draftTime += dt;
    p.drafting = p.draftTime >= DRAFT_ENGAGE_SEC;
    if (p.drafting && !wasDrafting) race.events.push('draft');
    if (p.drafting) p.boost = Math.min(100, p.boost + 5 * dt);
  } else {
    p.draftTime = Math.max(0, p.draftTime - dt * 2);
    p.drafting = false;
  }

  for (const car of race.cars) {
    const input = car.isPlayer ? playerInput : aiInput(race, car, dt);
    stepCar(car, input, dt, track);
    updateProgress(race, car);
  }
  resolveContacts(race);
  updateStandings(race);
  updateNearMisses(race);

  // Dust, smoke and spray hooks are read by the renderer via car flags.
  if (p.finished && race.state === 'running') {
    race.state = 'finished';
    race.events.push('finish');
  }
}

function updateProgress(race, car) {
  const track = race.track;
  const near = nearestOnTrack(track, car.x, car.y, car.seg);
  car.seg = near.seg;
  let delta = near.along - car.lastAlong;
  if (delta < -track.length / 2) delta += track.length;
  if (delta > track.length / 2) delta -= track.length;
  car.raceDist += delta;
  car.lastAlong = near.along;

  const lapNow = Math.floor(car.raceDist / track.length) + 1;
  if (lapNow > car.lap && car.raceDist > 0) {
    const lapTime = race.time - car.lapStart;
    car.lapTimes.push(lapTime);
    car.lastLap = lapTime;
    if (!car.bestLap || lapTime < car.bestLap) car.bestLap = lapTime;
    car.lapStart = race.time;
    car.lap = lapNow;
    if (car.isPlayer) race.events.push('lap');
  }
  const total = race.laps * track.length;
  if (!car.finished && car.raceDist >= total) {
    car.finished = true;
    car.finishTime = race.time;
    if (car.isPlayer) race.events.push('playerFinish');
  }
}

function resolveContacts(race) {
  const cars = race.cars;
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      const min = 30;
      if (d2 > min * min || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const push = (min - d) / 2;
      const nx = dx / d;
      const ny = dy / d;
      a.x -= nx * push;
      a.y -= ny * push;
      b.x += nx * push;
      b.y += ny * push;
      const relV = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (relV < 0) {
        const impulse = -relV * 0.42;
        a.vx -= nx * impulse;
        a.vy -= ny * impulse;
        b.vx += nx * impulse;
        b.vy += ny * impulse;
        if (relV < -60 && (a.isPlayer || b.isPlayer)) race.events.push('bump');
      }
    }
  }
}

// Running order and the gaps the tower shows: interval to the car ahead,
// estimated from the distance gap and the chasing car's speed.
function updateStandings(race) {
  const sorted = [...race.cars].sort((a, b) => b.raceDist - a.raceDist);
  sorted.forEach((car, i) => {
    car.place = i + 1;
    if (i === 0) {
      car.gapAhead = null;
    } else {
      const ahead = sorted[i - 1];
      const distGap = ahead.raceDist - car.raceDist;
      car.gapAhead = distGap / Math.max(Math.abs(car.speed), 85);
    }
  });
  race.standings = sorted;
}

function updateNearMisses(race) {
  const p = race.player;
  for (const other of race.cars) {
    if (other === p) continue;
    const rel = other.raceDist - p.raceDist;
    const prev = race.prevRel.get(other);
    if (prev !== undefined && prev > 0 && rel <= 0) {
      // The player just slipped past: score it if it was close and quick.
      if (Math.abs(other.lat - p.lat) < 46 && p.speed > other.speed + 18 &&
        p.nearMissCool <= 0) {
        p.boost = Math.min(100, p.boost + BOOST_NEAR_MISS);
        p.nearMissCool = 1.2;
        race.events.push('nearmiss');
        race.floaters.push({
          x: p.x, y: p.y - 30, text: 'NEAR MISS +BOOST',
          t: 0, color: '#7ce7ff',
        });
      }
    }
    race.prevRel.set(other, rel);
  }
  for (const f of race.floaters) f.t += 1 / 60;
  race.floaters = race.floaters.filter((f) => f.t < 1.1);
}

// Final classification: finishers by time, the rest by distance covered.
export function raceResults(race) {
  const sorted = [...race.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.raceDist - a.raceDist;
  });
  return sorted.map((car, i) => ({ place: i + 1, car }));
}
