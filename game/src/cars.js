// cars.js — the cars themselves: the three player-selectable machines
// with honest stat differences, the seven named rivals, the arcade
// physics step every car shares, the AI driver (racing line, corner
// braking, overtaking, rubber-banding) and soft car-to-car bumps.
//
// A car state is a plain object:
//   def        definition (name, colours, number, stats or skill)
//   isPlayer   true for the human's car
//   x, y       position (px, screen space)
//   angle      heading (rad)
//   vx, vy     velocity (px/s)
//   vf         forward speed (kept for HUD / engine pitch)
//   sampleIdx  last known centreline sample (progress tracking)
//   progress   px along the centreline this lap
//   lapsDone   completed laps
//   lapStart   race-clock time the current lap began
//   lapTimes   finished lap times (s)
//   bestLap    fastest lap (s) or Infinity
//   finished   has crossed the line for the last time
//   finishTime total race time when finished
//   offTrack   centre is beyond the asphalt edge
//   drift      0..1 how sideways the car is travelling
//   steerVis   smoothed steering for the front-wheel drawing

import { AI, OFFTRACK_DIST, PHYS } from './config.js';
import { angleDelta, clamp } from './random.js';
import { nearestSample, pointAtInto, sampleProgress } from './tracks.js';

// The three cars the player can pick on the select screen. Stats are
// real: top = top speed px/s, accel = px/s^2, grip = lateral velocity
// killed per second, turn = steering rate at full lock.
export const PLAYER_CARS = [
  {
    id: 'falcon',
    name: 'Falcon GT',
    tag: 'Balanced all-rounder',
    color: '#f2b705',
    accent: '#23262d',
    stripe: '#23262d',
    number: 7,
    stats: { top: 302, accel: 158, grip: 7.6, turn: 3.15 },
  },
  {
    id: 'viper',
    name: 'Viper S',
    tag: 'Top speed, loose tail',
    color: '#d93425',
    accent: '#f4f1ea',
    stripe: '#f4f1ea',
    number: 3,
    stats: { top: 328, accel: 146, grip: 6.1, turn: 2.95 },
  },
  {
    id: 'runner',
    name: 'Dune Runner',
    tag: 'Grip and launch',
    color: '#2e9e5b',
    accent: '#ffe9a8',
    stripe: '#ffe9a8',
    number: 11,
    stats: { top: 284, accel: 178, grip: 8.8, turn: 3.4 },
  },
];

// The seven rivals. Skill scales their top speed, cornering and
// reaction; each has a stable personality offset on the racing line.
export const RIVALS = [
  { name: 'Sirocco', color: '#ff7a1a', accent: '#1d1d24', stripe: '#ffffff', number: 1, skill: 0.97, lineBias: -6 },
  { name: 'Mirage', color: '#8b46c7', accent: '#f2e8ff', stripe: '#f2e8ff', number: 5, skill: 0.95, lineBias: 7 },
  { name: 'Nomad', color: '#1f9e9a', accent: '#083b39', stripe: '#083b39', number: 9, skill: 0.93, lineBias: -11 },
  { name: 'Dune Viper', color: '#2b2b30', accent: '#ffd21f', stripe: '#ffd21f', number: 13, skill: 0.915, lineBias: 10 },
  { name: 'Sandstorm', color: '#e8e3d8', accent: '#c22f1e', stripe: '#c22f1e', number: 21, skill: 0.9, lineBias: -3 },
  { name: 'Zephyr', color: '#2f6fd0', accent: '#ffffff', stripe: '#ffffff', number: 17, skill: 0.885, lineBias: 5 },
  { name: 'Boulder', color: '#8a5a33', accent: '#2e1c0d', stripe: '#2e1c0d', number: 27, skill: 0.87, lineBias: -8 },
];

// Rival physics derived from skill: quick but never superhuman.
function rivalStats(skill) {
  return {
    top: 238 + skill * 72, // 301 .. 308 px/s at the sharp end
    accel: 118 + skill * 44,
    grip: 6.4 + skill * 1.6,
    turn: 2.8 + skill * 0.5,
  };
}

// Create a fresh car state for a definition.
export function makeCar(def, isPlayer) {
  const stats = isPlayer ? def.stats : rivalStats(def.skill);
  return {
    def,
    isPlayer,
    stats,
    x: 0, y: 0, angle: 0,
    vx: 0, vy: 0, vf: 0,
    sampleIdx: 0,
    progress: 0,
    totalProgress: 0,
    lapsDone: 0,
    lapStart: 0,
    lapTimes: [],
    bestLap: Infinity,
    finished: false,
    finishTime: 0,
    offTrack: false,
    drift: 0,
    steerVis: 0,
    band: 1, // current rubber-band multiplier (AI only)
    wobble: 0, // seeded per-driver phase, assigned at grid time
  };
}

// Place a car on the starting grid: slot 0 is pole, two columns,
// staggered rows behind the start line. Facing along the track.
const _gridPoint = { x: 0, y: 0, tx: 0, ty: 0, nx: 0, ny: 0, angle: 0 };
export function placeOnGrid(car, track, slot) {
  const row = Math.floor(slot / 2);
  const col = slot % 2;
  const back = 34 + row * 40;
  const lateral = col === 0 ? -22 : 22;
  const progress = track.length - back;
  pointAtInto(track, progress, _gridPoint);
  car.x = _gridPoint.x + _gridPoint.nx * lateral;
  car.y = _gridPoint.y + _gridPoint.ny * lateral;
  car.angle = _gridPoint.angle;
  car.vx = 0; car.vy = 0; car.vf = 0;
  const near = nearestSample(track, car.x, car.y, 0);
  car.sampleIdx = near.index;
  car.progress = sampleProgress(track, near.index);
  car.totalProgress = car.progress - track.length; // behind the line
  car.lapsDone = 0;
  car.lapTimes = [];
  car.bestLap = Infinity;
  car.finished = false;
  car.finishTime = 0;
  car.drift = 0;
  car.steerVis = 0;
  car.band = 1;
}

// Refresh a car's progress/lap bookkeeping after it has moved.
// Handles the start/finish wrap in both directions.
export function updateProgress(car, track, raceTime) {
  const near = nearestSample(track, car.x, car.y, car.sampleIdx);
  car.sampleIdx = near.index;
  car.offTrack = near.dist > OFFTRACK_DIST;
  const p = sampleProgress(track, near.index);
  const len = track.length;
  const prev = car.progress;
  // Forward wrap: crossed the start line.
  if (prev > len * 0.72 && p < len * 0.28) {
    if (car.lapsDone > 0 || car.totalProgress > -len * 0.5) {
      const lapTime = raceTime - car.lapStart;
      if (car.lapsDone >= 1 && lapTime > 5) {
        car.lapTimes.push(lapTime);
        if (lapTime < car.bestLap) car.bestLap = lapTime;
      }
      car.lapsDone += 1;
      car.lapStart = raceTime;
    }
    car.totalProgress += p + len - prev;
  } else if (prev < len * 0.28 && p > len * 0.72) {
    car.totalProgress -= prev + len - p;
  } else {
    car.totalProgress += p - prev;
  }
  car.progress = p;
}

// The arcade physics step shared by every car. input is
// { throttle: 0..1, brake: 0..1, steer: -1..1 }. touchMode softens the
// sand penalty for the player. fx collects effect intensities the
// caller turns into particles: { dust, smoke } rates for this step.
export function stepCar(car, input, track, dt, touchMode, fx) {
  const stats = car.stats;
  const fxv = Math.cos(car.angle);
  const fyv = Math.sin(car.angle);
  const rxv = -fyv; // right vector
  const ryv = fxv;
  let vf = car.vx * fxv + car.vy * fyv;
  let vl = car.vx * rxv + car.vy * ryv;

  const off = car.offTrack;
  let top = stats.top;
  let drag = PHYS.drag;
  if (off) {
    drag += PHYS.sandDrag;
    top *= touchMode && car.isPlayer ? 0.62 : PHYS.sandTopFactor;
  }
  // Engine and brakes.
  if (input.throttle > 0) vf += input.throttle * stats.accel * dt * (vf < top ? 1 : 0);
  if (input.brake > 0) {
    if (vf > 4) vf -= PHYS.brakeForce * input.brake * dt;
    else vf = Math.max(-PHYS.reverseTop, vf - stats.accel * 0.55 * input.brake * dt);
  }
  // Drag and rolling resistance; soft cap at top speed.
  vf -= vf * drag * dt;
  if (vf > 0) vf = Math.max(0, vf - PHYS.rollDrag * dt);
  if (vf < 0) vf = Math.min(0, vf + PHYS.rollDrag * dt);
  if (vf > top) vf = Math.max(top, vf - 130 * dt);

  // Steering: authority grows with speed, fades gently at the top end.
  const speedRatio = clamp(Math.abs(vf) / 300, 0, 1);
  const authority = clamp(Math.abs(vf) / 55, 0, 1) * (1 - 0.12 * speedRatio);
  const steerRate = stats.turn * authority * (vf < 0 ? -1 : 1);
  car.angle += input.steer * steerRate * dt;
  car.steerVis += (input.steer - car.steerVis) * Math.min(1, dt * 10);

  // Grip kills sideways velocity; less of it off-track or at big angles.
  const grip = stats.grip * (off ? PHYS.sandGripFactor : 1);
  const driftNow = clamp(Math.abs(vl) / 120, 0, 1);
  car.drift = driftNow;
  vl -= vl * Math.min(1, grip * dt);
  // Recompose velocity along the (possibly new) heading.
  const nfx = Math.cos(car.angle);
  const nfy = Math.sin(car.angle);
  car.vx = nfx * vf + -nfy * vl;
  car.vy = nfy * vf + nfx * vl;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.vf = vf;

  if (fx) {
    fx.dust = off && Math.abs(vf) > 26 ? clamp(Math.abs(vf) / 170, 0.25, 1.3) : 0;
    fx.smoke = driftNow > 0.34 && Math.abs(vf) > 90 ? (driftNow - 0.34) * 1.6 : 0;
  }
}

// Build the AI input for one rival. The driver aims at a lookahead
// point on the centreline (with its own lateral bias and an avoidance
// shift when a car is close ahead), brakes for curvature, and gets a
// rubber-band skill adjustment relative to the player's progress.
const _aiPoint = { x: 0, y: 0, tx: 0, ty: 0, nx: 0, ny: 0, angle: 0 };
export function aiInput(car, track, cars, player, rng) {
  const stats = car.stats;
  // Rubber banding: compare total progress with the player's.
  const gap = player.totalProgress - car.totalProgress;
  const bandT = clamp(gap / AI.rubberRange, -1, 1);
  car.band = 1 + bandT * AI.rubberBand;

  const speed = Math.abs(car.vf);
  const look = AI.lookaheadBase + speed * AI.lookaheadPerSpeed;
  // Player definitions carry no lineBias/skill; the AI only drives
  // them in staged scenes, so fall back to neutral values.
  let lateral = (car.def.lineBias || 0) + Math.sin(car.totalProgress * 0.004 + car.wobble) * 5;

  // Avoidance: if a car is just ahead and close laterally, shift away.
  for (const other of cars) {
    if (other === car) continue;
    const dx = other.x - car.x;
    const dy = other.y - car.y;
    const ahead = dx * Math.cos(car.angle) + dy * Math.sin(car.angle);
    const side = dx * -Math.sin(car.angle) + dy * Math.cos(car.angle);
    if (ahead > 4 && ahead < AI.avoidRadius && Math.abs(side) < 26) {
      lateral += side > 0 ? -20 : 20;
    }
  }
  lateral = clamp(lateral, -34, 34);

  pointAtInto(track, car.progress + look, _aiPoint);
  const txp = _aiPoint.x + _aiPoint.nx * lateral;
  const typ = _aiPoint.y + _aiPoint.ny * lateral;
  const want = Math.atan2(typ - car.y, txp - car.x);
  const delta = angleDelta(car.angle, want);
  const steer = clamp(delta * 2.4, -1, 1);

  // Corner braking: sample curvature a little ahead.
  const aheadIdx = (car.sampleIdx + 14) % track.count;
  const curv = Math.abs(track.samples[aheadIdx].curv);
  const cornerSpeed = clamp(1.6 / (curv * 900 + 0.35), 120, 400);
  const topNow = stats.top * car.band * (0.94 + (car.def.skill ?? 0.93) * 0.06);
  let throttle = 1;
  let brake = 0;
  if (car.vf > Math.min(topNow, cornerSpeed)) {
    throttle = 0;
    if (car.vf > cornerSpeed + 26) brake = 0.85;
  }
  if (car.offTrack) throttle = 1;
  return { throttle, brake, steer };
}

// Soft circle collisions between every pair of cars. Overlapping cars
// are pushed apart and trade a little velocity; a hard enough contact
// reports a spark through onSpark(x, y, strength).
export function collideCars(cars, onSpark) {
  const R = 15.5;
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      if (!Number.isFinite(d2) || d2 >= (R * 2) * (R * 2) || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const nx = dx / d;
      const ny = dy / d;
      const push = (R * 2 - d) / 2;
      a.x -= nx * push; a.y -= ny * push;
      b.x += nx * push; b.y += ny * push;
      const rvx = b.vx - a.vx;
      const rvy = b.vy - a.vy;
      const rel = rvx * nx + rvy * ny;
      if (rel < 0) {
        const impulse = -rel * 0.62;
        a.vx -= nx * impulse; a.vy -= ny * impulse;
        b.vx += nx * impulse; b.vy += ny * impulse;
        if (rel < -64 && onSpark) {
          onSpark((a.x + b.x) / 2, (a.y + b.y) / 2, clamp(-rel / 190, 0.3, 1));
        }
      }
    }
  }
}
