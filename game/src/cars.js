// Sahara Sprint — the nine-car roster, the car entity, its arcade
// physics and the rival AI. A car's five stats genuinely shape its
// physics: top speed, acceleration, braking, lateral grip and how
// willingly it slides.

import { BOOST_ACCEL_MULT, BOOST_TOP_MULT, DRIFT_MIN_SLIP, DRIFT_MIN_SPEED } from './config.js';
import { angleDiff, clamp } from './random.js';
import { curvatureAt, nearestIndex, pointAt } from './tracks.js';

export const ROSTER = [
  { id: 'falcon', name: 'GOLDEN FALCON', cls: 'GT', num: 7, body: '#f2b52e', accent: '#23262e', desc: 'The home hero. Balanced everywhere, brave anywhere.', stats: { speed: 8, accel: 7, brakes: 7, grip: 8, drift: 6 } },
  { id: 'viper', name: 'SCARLET VIPER', cls: 'HYPERCAR', num: 3, body: '#d8342c', accent: '#f5f0e6', desc: 'Top-end fury. Arrives at corners faster than sense.', stats: { speed: 10, accel: 8, brakes: 6, grip: 6, drift: 8 } },
  { id: 'runner', name: 'DUNE RUNNER', cls: 'RALLY', num: 11, body: '#eda02c', accent: '#3a2c14', desc: 'Launches like a slingshot and claws through sand.', stats: { speed: 7, accel: 9, brakes: 7, grip: 9, drift: 7 } },
  { id: 'sirocco', name: 'SIROCCO', cls: 'MUSCLE', num: 21, body: '#7a4fd0', accent: '#ffd76a', desc: 'A purple storm. Sideways is its natural state.', stats: { speed: 9, accel: 6, brakes: 5, grip: 6, drift: 9 } },
  { id: 'mirage', name: 'MIRAGE', cls: 'PROTOTYPE', num: 5, body: '#22b8a6', accent: '#0e2a26', desc: 'Laboratory precision with a turbo heartbeat.', stats: { speed: 9, accel: 9, brakes: 8, grip: 7, drift: 5 } },
  { id: 'nomad', name: 'NOMAD', cls: 'DESERT TRUCK', num: 44, body: '#8a8f4d', accent: '#2e2f1c', desc: 'A brick with a bed. Brakes late, cares little.', stats: { speed: 6, accel: 7, brakes: 8, grip: 8, drift: 4 } },
  { id: 'sandstorm', name: 'SANDSTORM', cls: 'ROADSTER', num: 9, body: '#f2d13c', accent: '#7a2c14', desc: 'Featherweight and fearless, dances on the limit.', stats: { speed: 8, accel: 8, brakes: 6, grip: 7, drift: 8 } },
  { id: 'barong', name: 'BARONG STORM', cls: 'MUSCLE COUPE', num: 17, body: '#d95f28', accent: '#1e1a24', desc: 'Thunder in a coupe. Slow to stop, quick to forgive.', stats: { speed: 9, accel: 7, brakes: 5, grip: 6, drift: 9 } },
  { id: 'komodo', name: 'KOMODO SPRINT', cls: 'HYPERCAR', num: 27, body: '#7ac74f', accent: '#14301a', desc: 'Venom-green scalpel. Cold tyres, colder nerves.', stats: { speed: 10, accel: 9, brakes: 7, grip: 7, drift: 6 } },
];

export function carById(id) {
  return ROSTER.find((c) => c.id === id) ?? ROSTER[0];
}

export function physicsOf(def) {
  const s = def.stats;
  return {
    topSpeed: 218 + s.speed * 13.5,
    accel: 105 + s.accel * 21,
    brake: 300 + s.brakes * 26,
    gripK: 5.4 + s.grip * 0.5,
    driftGripMult: 0.62 - s.drift * 0.028,
    turnRate: 2.45 + s.grip * 0.045,
    driftBias: s.drift / 10,
  };
}

export function makeCar(def, isPlayer, skill) {
  return {
    def,
    phys: physicsOf(def),
    isPlayer,
    skill,
    x: 0, y: 0, ang: 0, vx: 0, vy: 0,
    f: 0, slip: 0, steering: 0,
    drifting: false, offroad: false, boosting: false,
    prog: 0, idxHint: 0, lap: 1,
    finished: false, finishTime: 0,
    aiLine: 0, aiPhase: Math.random() * Math.PI * 2,
    boostFx: 0, bumpCool: 0,
  };
}

// Place a car on the grid: `back` px behind the start line, `lat` px to
// the side of the centreline.
export function placeOnGrid(car, track, back, lat) {
  const p = pointAt(track, -back);
  const nx = Math.cos(p.ang + Math.PI / 2);
  const ny = Math.sin(p.ang + Math.PI / 2);
  car.x = p.x + nx * lat;
  car.y = p.y + ny * lat;
  car.ang = p.ang;
  car.vx = 0;
  car.vy = 0;
  car.f = 0;
  const near = nearestIndex(track, car.x, car.y, 0);
  car.idxHint = Math.floor(near.index);
  car.prog = -back;
  car.lap = 1;
  car.finished = false;
  car.finishTime = 0;
}

// Advance one car by dt under the given control input. `events` collects
// {type:'offroad'|'driftStart'|...} flags the race layer may react to.
export function stepCar(car, ctrl, track, dt) {
  const phys = car.phys;
  const dirx = Math.cos(car.ang);
  const diry = Math.sin(car.ang);
  const rx = -diry;
  const ry = dirx;
  let f = car.vx * dirx + car.vy * diry;
  let l = car.vx * rx + car.vy * ry;

  const near = nearestIndex(track, car.x, car.y, car.idxHint);
  car.idxHint = Math.floor(near.index);
  car.offroad = near.dist > track.roadHalf + 4;

  const topSpeed = phys.topSpeed * (car.offroad ? 0.52 : 1) * (ctrl.boost ? BOOST_TOP_MULT : 1);
  const accel = phys.accel * (car.offroad ? 0.55 : 1) * (ctrl.boost ? BOOST_ACCEL_MULT : 1);
  if (ctrl.throttle > 0) {
    f += accel * ctrl.throttle * dt;
    if (f > topSpeed) f = Math.max(topSpeed, f - 260 * dt);
  } else if (ctrl.brake > 0) {
    if (f > 12) f -= phys.brake * ctrl.brake * dt;
    else f = Math.max(-92, f - 130 * ctrl.brake * dt);
  } else {
    f -= f * 0.32 * dt; // engine braking / drag
  }
  f -= f * Math.abs(f) * 0.00012 * dt * 60; // aero drag
  if (car.offroad) f -= f * 1.15 * dt;

  // Steering: authority grows with speed, fades at the very top end.
  const speedFac = clamp(f / 105, -1.1, 1.1) * (1 - clamp(Math.abs(f) / (phys.topSpeed * 1.5), 0, 0.3));
  const steerTarget = ctrl.steer * phys.turnRate * speedFac;
  car.steering = steerTarget;
  car.ang += steerTarget * dt;

  // Grip: lateral velocity decays; hard steering at speed breaks it loose.
  const hardSteer = Math.abs(ctrl.steer) > 0.72 && Math.abs(f) > 150;
  let gripK = phys.gripK;
  if (hardSteer) gripK *= phys.driftGripMult;
  l *= Math.exp(-gripK * dt);

  const ndirx = Math.cos(car.ang);
  const ndiry = Math.sin(car.ang);
  car.vx = ndirx * f + -ndiry * l;
  car.vy = ndiry * f + ndirx * l;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.f = f;
  car.slip = l;
  car.drifting = Math.abs(l) > DRIFT_MIN_SLIP && Math.abs(f) > DRIFT_MIN_SPEED;
  car.boosting = !!ctrl.boost && f > 40;

  // Progress along the centreline, integrated through index deltas so
  // laps count exactly once per crossing.
  const after = nearestIndex(track, car.x, car.y, car.idxHint);
  car.idxHint = Math.floor(after.index);
  let delta = after.index - (car._prevIdx ?? after.index);
  const n = track.count;
  if (delta > n / 2) delta -= n;
  if (delta < -n / 2) delta += n;
  car.prog += delta * track.step;
  car._prevIdx = after.index;
  car.lap = clamp(Math.floor(car.prog / track.length) + 1, 1, 99);
}

// Soft circle collision between every pair of cars. Returns bump events
// ({a, b, x, y, hard}) for sparks and sound.
export function collideCars(cars) {
  const bumps = [];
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
      const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (rel < 0) {
        const impulse = -rel * 0.42;
        a.vx -= nx * impulse;
        a.vy -= ny * impulse;
        b.vx += nx * impulse;
        b.vy += ny * impulse;
        if (rel < -55) bumps.push({ a, b, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, hard: rel < -130 });
      }
    }
  }
  return bumps;
}

// The rival driver: follows the centreline with a personal lateral line,
// brakes for curvature, rubber-bands gently toward the player's pace.
export function aiControl(car, track, cars, playerProg, raceTime) {
  const ahead = pointAt(track, car.prog + 66 + Math.abs(car.f) * 0.34);
  const wobble = Math.sin(raceTime * 0.35 + car.aiPhase) * 9;
  const targetLat = clamp(car.aiLine + wobble, -track.roadHalf + 16, track.roadHalf - 16);
  const tx = ahead.x + Math.cos(ahead.ang + Math.PI / 2) * targetLat;
  const ty = ahead.y + Math.sin(ahead.ang + Math.PI / 2) * targetLat;

  // Avoidance: shy away from a car directly in front.
  let avoid = 0;
  for (const other of cars) {
    if (other === car) continue;
    const gap = other.prog - car.prog;
    if (gap > 4 && gap < 52) {
      const lat = (other.x - car.x) * Math.cos(car.ang + Math.PI / 2) + (other.y - car.y) * Math.sin(car.ang + Math.PI / 2);
      if (Math.abs(lat) < 24) avoid = lat > 0 ? -1 : 1;
    }
  }
  const desired = Math.atan2(ty - car.y, tx - car.x);
  const diff = angleDiff(desired, car.ang);
  const steer = clamp(diff * 2.4 + avoid * 0.55, -1, 1);

  const curveAhead = curvatureAt(track, car.prog + 90 + Math.abs(car.f) * 0.55);
  const band = clamp(1 + (playerProg - car.prog) * 0.00011, 0.94, 1.06);
  const cornerSpeed = clamp(395 - curveAhead * 620, 118, 999);
  const top = car.phys.topSpeed * car.skill * band;
  const target = Math.min(top, cornerSpeed * (0.9 + car.skill * 0.14));
  let throttle = 0;
  let brake = 0;
  if (car.f < target) throttle = 1;
  else if (car.f > target + 26) brake = 0.8;
  return { steer, throttle, brake, boost: false };
}
