// Sahara Sprint — cars: state, arcade physics and the AI drivers.
//
// Every car (player and rivals alike) runs the same integrator: velocity is
// split into forward and lateral parts, the engine pushes the forward part,
// grip bleeds the lateral part (less grip = more drift), and steering turns
// the nose in proportion to speed. Progress is tracked as a continuous
// distance along the track centreline, which gives laps and positions.

import { PHYS, ROAD_HALF } from './config.js';
import { nearest, pointAt } from './tracks.js';

export function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function makeCar(rosterEntry, rng) {
  return {
    name: rosterEntry.name,
    tag: rosterEntry.tag,
    color: rosterEntry.color,
    trim: rosterEntry.trim,
    skill: rosterEntry.skill,
    player: !!rosterEntry.player,
    x: 0, y: 0, angle: 0,
    vx: 0, vy: 0, vf: 0, vl: 0,
    prog: 0, lastIdx: 0, nearDist: 0, lateral: 0,
    offTrack: false, sliding: false, bumped: false,
    topSpeedNow: PHYS.maxSpeed,
    finished: false, finishTime: 0,
    lapStart: 0, lastLap: 0, bestLap: 0,
    aiPhase: rng.range(0, Math.PI * 2),
    aiBase: rng.range(-15, 15),
  };
}

// Line the field up behind the start line: two columns, three rows.
export function placeOnGrid(cars, track, order) {
  for (let slot = 0; slot < order.length; slot++) {
    const car = cars[order[slot]];
    const back = 30 + Math.floor(slot / 2) * 32;
    const lat = (slot % 2 === 0 ? -1 : 1) * 21;
    const p = pointAt(track, -back);
    car.x = p.x + -p.dy * lat;
    car.y = p.y + p.dx * lat;
    car.angle = Math.atan2(p.dy, p.dx);
    car.vx = 0; car.vy = 0; car.vf = 0; car.vl = 0;
    car.prog = -back;
    car.finished = false;
    car.finishTime = 0;
    car.lastLap = 0;
    car.bestLap = 0;
    const near = nearest(track, car.x, car.y, undefined);
    car.lastIdx = near.idx;
  }
}

// Advance one car by dt under control {steer, throttle, brake, touch}.
export function stepCar(car, ctrl, dt, track) {
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  let vf = car.vx * fx + car.vy * fy;
  let vl = car.vx * -fy + car.vy * fx;

  const cap = car.offTrack
    ? (ctrl.touch ? PHYS.sandMaxTouch : PHYS.sandMaxKeys)
    : car.topSpeedNow;

  if (ctrl.throttle > 0) {
    if (vf >= 0) vf += PHYS.engine * ctrl.throttle * Math.max(0, 1 - vf / cap) * dt;
    else vf += PHYS.engine * 1.5 * ctrl.throttle * dt; // throttle brakes a reverse
  }
  if (ctrl.brake) {
    if (vf > 4) vf -= PHYS.brake * dt;
    else vf = Math.max(-PHYS.reverseMax, vf - PHYS.engine * 0.65 * dt);
  }
  vf -= vf * PHYS.rollDrag * dt;
  if (car.offTrack) vf -= vf * PHYS.sandDrag * dt;
  if (vf > cap) vf -= (vf - cap) * 3.2 * dt;

  const speedK = clamp(Math.abs(vf) / 110, 0, 1) / (1 + Math.abs(vf) / 520);
  car.angle += ctrl.steer * PHYS.steerRate * speedK * dt * (vf < 0 ? -1 : 1);

  const grip = car.offTrack ? PHYS.gripSand : PHYS.gripRoad;
  vl *= Math.exp(-grip * dt);
  car.sliding = Math.abs(vl) > 52 && !car.offTrack && Math.abs(vf) > 90;

  const nfx = Math.cos(car.angle);
  const nfy = Math.sin(car.angle);
  car.vx = nfx * vf + -nfy * vl;
  car.vy = nfy * vf + nfx * vl;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.vf = vf;
  car.vl = vl;

  // Continuous progress along the centreline.
  const near = nearest(track, car.x, car.y, car.lastIdx);
  const L = track.length;
  let d = track.cum[near.idx] - track.cum[car.lastIdx];
  if (d > L / 2) d -= L;
  if (d < -L / 2) d += L;
  car.prog += d;
  car.lastIdx = near.idx;
  car.nearDist = near.dist;
  car.lateral = near.lateral;
  car.offTrack = near.dist > ROAD_HALF - 2;
}

// The AI driver: chase a lookahead point on the racing line (with a personal
// lateral wander), and brake for the bend that is coming, not the one arrived.
export function aiControl(car, track) {
  const look = 36 + Math.max(0, car.vf) * 0.42;
  const wander = Math.sin(car.prog * 0.0032 + car.aiPhase) * 13;
  const off = clamp(car.aiBase + wander, -(ROAD_HALF - 15), ROAD_HALF - 15);
  const tp = pointAt(track, car.prog + look);
  const tx = tp.x + -tp.dy * off;
  const ty = tp.y + tp.dx * off;
  const desired = Math.atan2(ty - car.y, tx - car.x);
  const steer = clamp(wrapAngle(desired - car.angle) * 2.3, -1, 1);

  const ahead = pointAt(track, car.prog + 100 + Math.max(0, car.vf) * 0.35);
  const bend = Math.abs(wrapAngle(Math.atan2(ahead.dy, ahead.dx) - Math.atan2(tp.dy, tp.dx)));
  let target = car.topSpeedNow * clamp(1 - bend * 1.25, 0.40, 1);
  if (car.offTrack) target = Math.min(target, PHYS.sandMaxKeys + 26);

  return {
    steer,
    throttle: car.vf < target ? 1 : 0,
    brake: car.vf > target + 30,
    touch: false,
  };
}

// Soft pairwise bumps: separate overlapping cars and scrub a little speed.
export function collide(cars) {
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      const min = 27;
      if (d2 >= min * min || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const push = (min - d) / 2;
      const ux = dx / d;
      const uy = dy / d;
      a.x -= ux * push; a.y -= uy * push;
      b.x += ux * push; b.y += uy * push;
      const scrub = 0.82;
      a.vx *= scrub; a.vy *= scrub;
      b.vx *= scrub; b.vy *= scrub;
      a.bumped = true;
      b.bumped = true;
    }
  }
}

// Rubber-band factor for an AI car: up to ±PHYS.rubberBand of pace, scaled
// by how far it trails or leads the player's race progress.
export function rubberFactor(car, playerProg) {
  const gap = clamp((playerProg - car.prog) / PHYS.rubberRange, -1, 1);
  return 1 + gap * PHYS.rubberBand;
}
