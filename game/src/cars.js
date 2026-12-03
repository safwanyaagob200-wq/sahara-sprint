// cars.js — the nine-car roster, the arcade physics every car shares, the
// AI that drives the rivals, and the progress/lap bookkeeping that turns a
// position on the centreline into a race order. A car's five stat bars are
// not decoration: they are converted into real physics numbers here, so the
// CHOOSE YOUR CAR screen genuinely changes how the chosen car drives.

import {
  CAR_RADIUS, OFFROAD_CAP, OFFROAD_CAP_RAIN, OFFROAD_CAP_TOUCH, ROAD_HALF,
  RUBBER_BAND, TOUCH_STEER_FADE,
} from './config.js';
import { pointAt } from './tracks.js';
import { addSkid, spawnDust, spawnSmoke, spawnSparks, spawnSpray } from './particles.js';
import { bumpThud } from './sound.js';

export const ROSTER = [
  { id: 'falcon', name: 'GOLDEN FALCON', cls: 'GT', num: 7, color: '#f2b01e', dark: '#9a6d08', accent: '#20242e', desc: 'Balanced desert predator, quick everywhere it goes.', stats: { spd: 7, acc: 7, brk: 7, grp: 8, drf: 6 } },
  { id: 'viper', name: 'SIROCCO VIPER', cls: 'HYPERCAR', num: 1, color: '#e33224', dark: '#8f1d14', accent: '#f5f2e8', desc: 'Top-speed missile. Brave hands only, please.', stats: { spd: 10, acc: 8, brk: 6, grp: 6, drf: 7 } },
  { id: 'mirage', name: 'MIRAGE GT', cls: 'GT', num: 3, color: '#12b5a5', dark: '#0a6e64', accent: '#083b36', desc: 'Cool-headed coupé that grips like a secret.', stats: { spd: 7, acc: 6, brk: 8, grp: 9, drf: 5 } },
  { id: 'nomad', name: 'NOMAD BRUISER', cls: 'MUSCLE', num: 8, color: '#ef7d1a', dark: '#9c4d0c', accent: '#2b1a08', desc: 'Old-school muscle. Thunders down the straights.', stats: { spd: 8, acc: 9, brk: 5, grp: 5, drf: 8 } },
  { id: 'runner', name: 'DUNE RUNNER', cls: 'RALLY', num: 5, color: '#3f7fbf', dark: '#274f78', accent: '#f5f2e8', desc: 'Born for loose surfaces and rough edges.', stats: { spd: 6, acc: 8, brk: 7, grp: 9, drf: 9 } },
  { id: 'storm', name: 'SANDSTORM X', cls: 'PROTOTYPE', num: 9, color: '#9b4dca', dark: '#5f2d80', accent: '#ffd94d', desc: 'Experimental aero. Nervous, twitchy, rapid.', stats: { spd: 9, acc: 9, brk: 6, grp: 7, drf: 6 } },
  { id: 'cruiser', name: 'OASIS CRUISER', cls: 'ROADSTER', num: 2, color: '#ff6b5e', dark: '#a03a30', accent: '#fff3e0', desc: 'Sunset roadster, smooth when the road flows.', stats: { spd: 7, acc: 6, brk: 7, grp: 7, drf: 7 } },
  { id: 'king', name: 'CANYON KING', cls: 'DESERT TRUCK', num: 4, color: '#58a05c', dark: '#356636', accent: '#10240f', desc: 'High-riding truck that shrugs off the sand.', stats: { spd: 6, acc: 7, brk: 8, grp: 8, drf: 8 } },
  { id: 'wraith', name: 'MIDNIGHT WRAITH', cls: 'STEALTH GT', num: 6, color: '#aebadd', dark: '#5d6a8c', accent: '#101623', desc: 'Night specialist with ice-cold brakes.', stats: { spd: 8, acc: 7, brk: 10, grp: 8, drf: 5 } },
];

// Stat bars (1..10) become physics. Tuned so the slowest top speed still
// feels quick and the grippiest car cannot cheat the corners entirely.
export function physFromStats(s) {
  return {
    top: 236 + s.spd * 12.5, // px/s: 261 .. 361
    accel: 126 + s.acc * 17, // px/s^2
    brake: 235 + s.brk * 30, // px/s^2
    latDamp: 4.4 + s.grp * 0.85, // lateral velocity decay, /s
    driftKeep: 0.26 + s.drf * 0.05, // how much slide survives the handbrake
    steerRate: 2.3 + s.grp * 0.07, // rad/s at full authority
  };
}

export function makeCar(def, opts = {}) {
  return {
    def,
    phys: physFromStats(def.stats),
    isPlayer: !!opts.isPlayer,
    skill: opts.skill ?? 1,
    x: 0, y: 0, angle: 0, vx: 0, vy: 0, vf: 0,
    seg: 0, arc: 0, progress: 0, dist: 0,
    offroad: false, drift: 0, topEff: 0,
    lineOffset: opts.lineOffset ?? 0,
    finished: false, finishTime: 0,
    lap: 1, lapStart: 0, lapTimes: [], bestLap: Infinity,
    emitAcc: 0, skidAcc: 0,
    name: def.name,
  };
}

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// Find the nearest centreline sample, searching a window around the last
// known one (the car can only have moved a few samples per step).
export function snapProgress(car, track, global = false) {
  const m = track.samples;
  const span = global ? m : 64;
  let best = -1;
  let bestD = Infinity;
  for (let k = global ? 0 : -span; k <= (global ? m - 1 : span); k++) {
    const i = global ? k : (((car.seg + k) % m) + m) % m;
    const dx = track.pts[i][0] - car.x;
    const dy = track.pts[i][1] - car.y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  const newArc = track.cum[best];
  let delta = newArc - car.arc;
  const L = track.length;
  if (delta > L / 2) delta -= L;
  if (delta < -L / 2) delta += L;
  car.progress += delta;
  car.arc = newArc;
  car.seg = best;
  car.dist = Math.sqrt(bestD);
  car.offroad = car.dist > ROAD_HALF + 9;
  car.lap = Math.max(1, Math.floor(car.progress / L) + 1);
  return car;
}

export function placeOnGrid(car, track, slot) {
  const row = Math.floor(slot / 2);
  const col = slot % 2;
  const back = 46 + row * 38;
  const lat = col === 0 ? -17 : 17;
  const p = pointAt(track, -back);
  car.x = p.x + p.nx * lat;
  car.y = p.y + p.ny * lat;
  car.angle = p.ang;
  car.vx = 0;
  car.vy = 0;
  car.vf = 0;
  car.seg = 0;
  car.arc = 0;
  car.progress = 0;
  snapProgress(car, track, true);
  // snapProgress measured from arc 0; the grid sits behind the line, so the
  // honest starting progress is negative the distance behind it.
  car.progress = -back;
  car.lap = 1;
}

// The shared drive model. ctrl: {throttle, brake, steer, handbrake, touch}
// where steer is -1..1 and touch marks a thumb-steered (faded) input.
export function stepCar(car, ctrl, dt, track, rng) {
  const phys = car.phys;
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  let vf = car.vx * fx + car.vy * fy;
  let lx = car.vx - fx * vf;
  let ly = car.vy - fy * vf;

  const spdRatio = Math.min(1, Math.abs(vf) / phys.top);
  let authority = Math.min(1, Math.abs(vf) / 55) * (1.18 - 0.52 * spdRatio);
  if (ctrl.touch) authority *= 1 - TOUCH_STEER_FADE * spdRatio;
  if (Math.abs(ctrl.steer) > 0.01) {
    car.angle += ctrl.steer * phys.steerRate * authority * dt * (vf < -1 ? -1 : 1);
  }

  const rain = track.theme === 'rain';
  let cap = phys.top;
  if (car.offroad) cap = phys.top * (ctrl.touch ? OFFROAD_CAP_TOUCH : rain ? OFFROAD_CAP_RAIN : OFFROAD_CAP);
  if (car.isPlayer || !car.finished) {
    if (ctrl.throttle) vf += phys.accel * dt * (vf < 0 ? 1.7 : 1);
    if (ctrl.brake) vf -= phys.brake * dt;
  }
  vf -= vf * (car.offroad ? 0.85 : 0.3) * dt;
  if (ctrl.handbrake) vf -= vf * 1.15 * dt;
  if (vf > cap) vf = Math.max(cap, vf - 300 * dt);
  if (vf < -85) vf = -85;

  let damp = phys.latDamp;
  if (ctrl.handbrake) damp = Math.max(1.1, damp * (1 - phys.driftKeep * 1.6));
  const keep = Math.exp(-damp * dt);
  lx *= keep;
  ly *= keep;

  const nfx = Math.cos(car.angle);
  const nfy = Math.sin(car.angle);
  car.vx = nfx * vf + lx;
  car.vy = nfy * vf + ly;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.vf = vf;
  car.drift = Math.min(1, Math.hypot(lx, ly) / 115);

  snapProgress(car, track);

  // --- effects -------------------------------------------------------------
  const rearX = car.x - nfx * 18;
  const rearY = car.y - nfy * 18;
  const speed = Math.abs(vf);
  if (car.offroad && speed > 42) {
    car.emitAcc += dt * (rain ? 26 : 20);
    while (car.emitAcc > 1) {
      car.emitAcc -= 1;
      if (rain) spawnSpray(rearX, rearY, car.angle + Math.PI, rng, 1.2);
      else spawnDust(rearX, rearY, rng, 1.15);
    }
  } else if (rain && speed > 120) {
    car.emitAcc += dt * 15;
    while (car.emitAcc > 1) {
      car.emitAcc -= 1;
      spawnSpray(rearX, rearY, car.angle + Math.PI, rng, 0.8);
    }
  }
  if (!car.offroad && car.drift > 0.42 && speed > 90) {
    car.emitAcc += dt * 16;
    while (car.emitAcc > 1) {
      car.emitAcc -= 1;
      spawnSmoke(rearX, rearY, rng);
    }
    car.skidAcc += dt * 34;
    while (car.skidAcc > 1) {
      car.skidAcc -= 1;
      addSkid(car.x - nfy * 9, car.y + nfx * 9, car.angle, car.drift);
      addSkid(car.x + nfy * 9, car.y - nfx * 9, car.angle, car.drift);
    }
  }
  return car;
}

// AI: chase a point ahead on the centreline, slow for the corner beyond it,
// lean away from cars alongside, and let rubber banding set the top speed.
export function aiControl(car, track, player, others) {
  const look = 54 + Math.abs(car.vf) * 0.62;
  const tp = pointAt(track, car.arc + look);
  let tx = tp.x + tp.nx * car.lineOffset;
  let ty = tp.y + tp.ny * car.lineOffset;

  let avoid = 0;
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  for (const o of others) {
    if (o === car) continue;
    const dx = o.x - car.x;
    const dy = o.y - car.y;
    const ahead = dx * fx + dy * fy;
    const side = -dx * fy + dy * fx;
    if (ahead > 4 && ahead < 62 && Math.abs(side) < 30) {
      avoid += (side >= 0 ? -1 : 1) * (1 - ahead / 62) * 0.8;
      if (ahead < 30 && Math.abs(side) < 20) avoid += (side >= 0 ? -1 : 1) * 0.5;
    }
  }

  const desired = Math.atan2(ty - car.y, tx - car.x);
  const diff = wrapAngle(desired - car.angle);
  const steer = Math.max(-1, Math.min(1, diff * 2.4 + avoid));

  const far = pointAt(track, car.arc + look * 2.1);
  const curve = Math.abs(wrapAngle(far.ang - tp.ang));
  const top = car.topEff > 0 ? car.topEff : car.phys.top * car.skill;
  const target = top * Math.max(0.34, Math.min(1, 1.24 - curve * 1.5));
  const throttle = car.vf < target;
  const brake = car.vf > target + 26;
  return { throttle, brake, steer, handbrake: false, touch: false };
}

// Rubber banding, applied to AI top speeds before their control runs.
export function rubberBand(car, player) {
  const gap = player.progress - car.progress; // px; positive: player ahead
  const f = Math.max(-1, Math.min(1, gap / 1000));
  car.topEff = car.phys.top * car.skill * (1 + f * RUBBER_BAND);
}

// Soft circle collisions: push apart, trade a little velocity, spark and
// thud when the meeting was hard enough to notice.
export function resolveCollisions(cars, rng) {
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      const min = CAR_RADIUS * 2;
      if (d2 >= min * min || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const nx = dx / d;
      const ny = dy / d;
      const push = (min - d) / 2;
      a.x -= nx * push;
      a.y -= ny * push;
      b.x += nx * push;
      b.y += ny * push;
      const rel = Math.abs((b.vx - a.vx) * nx + (b.vy - a.vy) * ny);
      const avx = (a.vx + b.vx) / 2;
      const avy = (a.vy + b.vy) / 2;
      a.vx = avx + (a.vx - avx) * 0.4;
      a.vy = avy + (a.vy - avy) * 0.4;
      b.vx = avx + (b.vx - avx) * 0.4;
      b.vy = avy + (b.vy - avy) * 0.4;
      if (rel > 55) {
        spawnSparks((a.x + b.x) / 2, (a.y + b.y) / 2, rng, Math.min(12, 4 + rel / 18));
        bumpThud(rel / 160);
      }
    }
  }
}
