// cars.js — the nine selectable cars, the eight named rival drivers, and
// the arcade car physics every car on the grid shares.

import { clamp, angleDiff } from './random.js';
import {
  BOOST_MAX, BOOST_DRAIN_PER_SEC, BOOST_DRIFT_CHARGE, BOOST_DRAFT_MULT,
  DRAFT_TOP_BONUS, DRAFT_ACCEL_BONUS, DRIFT_MULT_STEP_SEC, DRIFT_MULT_MAX,
} from './config.js';
import { nearestOnTrack } from './tracks.js';

// Stats are 1..10 on the select screen: SPEED / ACCEL / BRAKES / GRIP / DRIFT.
export const CARS = [
  { name: 'Falcon GT', body: '#e8b13a', trim: '#2b2b30', stats: [7, 7, 7, 7, 6] },
  { name: 'Viper S', body: '#3fae5a', trim: '#0f2c18', stats: [9, 8, 5, 6, 7] },
  { name: 'Dune Runner', body: '#c96f35', trim: '#3a2415', stats: [6, 7, 8, 9, 5] },
  { name: 'Sakura RS', body: '#e58bb1', trim: '#4a1f33', stats: [7, 9, 6, 7, 9] },
  { name: 'Neon Hawk', body: '#39c2d7', trim: '#0d2f3a', stats: [8, 8, 6, 8, 8] },
  { name: 'Canyon King', body: '#b8452e', trim: '#33120c', stats: [8, 6, 9, 7, 5] },
  { name: 'Monsoon', body: '#4a6fd4', trim: '#16233f', stats: [7, 7, 8, 8, 7] },
  { name: 'Sand Wraith', body: '#d8d3c3', trim: '#4c4636', stats: [10, 7, 5, 6, 8] },
  { name: 'Torii GT-R', body: '#8a4fd0', trim: '#241239', stats: [9, 9, 7, 7, 9] },
];

// The seven rivals who fill every grid beside the player, plus one reserve
// name so results and podiums always read as people, not placeholders.
export const RIVALS = [
  { name: 'Kaito Mori', nick: 'TORII', skill: 0.965, car: 7 },
  { name: 'Zara Ahmed', nick: 'DUSTLINE', skill: 0.95, car: 1 },
  { name: 'Marco Ruiz', nick: 'EL RAPIDO', skill: 0.94, car: 4 },
  { name: 'Yuki Tanaka', nick: 'SAKURA', skill: 0.93, car: 3 },
  { name: 'Omar Haddad', nick: 'MIRAGE', skill: 0.915, car: 0 },
  { name: 'Lena Fischer', nick: 'APEX', skill: 0.90, car: 5 },
  { name: 'Diego Sosa', nick: 'CONDOR', skill: 0.885, car: 2 },
  { name: 'Priya Nair', nick: 'MONSOON', skill: 0.87, car: 6 },
];

// Turn a stat line into the numbers the physics step uses.
export function carPerformance(car) {
  const [speed, accel, brakes, grip, drift] = car.stats;
  return {
    topSpeed: 238 + speed * 17, // px/s
    accel: 118 + accel * 17, // px/s^2
    brake: 210 + brakes * 26, // px/s^2
    grip: 6.4 + grip * 0.55, // lateral velocity damping /s
    driftGrip: 3.4 - drift * 0.16, // lower = slidier on the handbrake
    steerRate: 2.35 + grip * 0.055, // rad/s at full lock
  };
}

export function makeCar({ carDef, driver, isPlayer }) {
  const perf = carPerformance(carDef);
  return {
    carDef,
    perf,
    driver, // { name, nick } — the player gets YOU
    isPlayer: !!isPlayer,
    x: 0, y: 0, ang: 0,
    vx: 0, vy: 0,
    speed: 0, // forward speed, for HUD and gaps
    steerVis: 0,
    throttle: 0,
    braking: false,
    boosting: false,
    drifting: false,
    driftTime: 0,
    driftMult: 1,
    driftScore: 0,
    driftBank: 0, // points in the current unbroken drift
    boost: 35,
    drafting: false,
    draftTime: 0,
    seg: 0,
    lap: 1,
    raceDist: 0,
    lastAlong: 0,
    lapStart: 0,
    lastLap: null,
    bestLap: null,
    lapTimes: [],
    finished: false,
    finishTime: null,
    offTrack: false,
    nearMissCool: 0,
    aiOffset: 0,
    aiPhase: 0,
    aiSkill: driver && driver.skill ? driver.skill : 1,
  };
}

// One physics step. input = { steer -1..1, throttle 0..1, brake bool,
// handbrake bool, boost bool }. surface is 'road' | 'offroad'.
export function stepCar(car, input, dt, track) {
  const perf = car.perf;
  const fx = Math.cos(car.ang);
  const fy = Math.sin(car.ang);
  const px = -fy;
  const py = fx;
  let vf = car.vx * fx + car.vy * fy;
  let vl = car.vx * px + car.vy * py;

  const topSpeed = perf.topSpeed *
    (car.drafting ? 1 + DRAFT_TOP_BONUS / perf.topSpeed : 1);
  const boosting = input.boost && car.boost > 0 && vf > 20;
  car.boosting = boosting;

  // Longitudinal forces.
  if (input.throttle > 0) {
    let a = perf.accel * input.throttle;
    if (car.drafting) a += DRAFT_ACCEL_BONUS * input.throttle;
    if (boosting) a += 210;
    vf += a * dt;
  }
  if (input.brake) {
    if (vf > 12) vf -= perf.brake * dt;
    else vf -= 90 * dt; // reverse
  }
  vf -= vf * 0.22 * dt; // rolling drag
  if (vf > topSpeed * (boosting ? 1.22 : 1)) {
    vf = Math.max(topSpeed * (boosting ? 1.22 : 1), vf - 260 * dt);
  }
  if (vf < -70) vf = -70;
  if (boosting) car.boost = Math.max(0, car.boost - BOOST_DRAIN_PER_SEC * dt);

  // Steering: authority grows with speed, fades at the very top end.
  const steerAuthority = clamp(Math.abs(vf) / 130, 0, 1) * (vf < 0 ? -1 : 1);
  const wantDrift = input.handbrake && Math.abs(input.steer) > 0.25 && vf > 135;
  car.drifting = wantDrift || (car.drifting && input.handbrake && vf > 90);
  const steerRate = perf.steerRate * (car.drifting ? 1.45 : 1);
  car.ang += input.steer * steerRate * steerAuthority * dt;
  car.steerVis = input.steer;

  // Grip kills lateral slide; the handbrake loosens it and feeds the score.
  const grip = car.drifting ? perf.driftGrip : perf.grip;
  vl *= Math.exp(-grip * dt);
  if (car.drifting) {
    car.driftTime += dt;
    car.driftMult = Math.min(
      DRIFT_MULT_MAX, 1 + Math.floor(car.driftTime / DRIFT_MULT_STEP_SEC));
    const gain = Math.abs(vf) * dt * car.driftMult;
    car.driftBank += gain;
    car.driftScore += gain;
    const charge = BOOST_DRIFT_CHARGE * (car.drafting ? BOOST_DRAFT_MULT : 1);
    car.boost = clamp(car.boost + charge * dt, 0, BOOST_MAX);
  } else {
    car.driftTime = 0;
    car.driftMult = 1;
    car.driftBank = 0;
  }

  // Recompose velocity on the (possibly new) heading.
  const nfx = Math.cos(car.ang);
  const nfy = Math.sin(car.ang);
  car.vx = nfx * vf + (-nfy) * vl;
  car.vy = nfy * vf + nfx * vl;

  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = vf;

  // Surface: off the asphalt the car drags and kicks up dust (particles are
  // the caller's job — race.js reads car.offTrack).
  const near = nearestOnTrack(track, car.x, car.y, car.seg);
  car.seg = near.seg;
  car.lat = near.lateral;
  car.offTrack = Math.abs(near.lateral) > track.halfWidth - 4;
  if (Math.abs(near.lateral) > track.halfWidth + 6) {
    car.vx *= 1 - 2.4 * dt;
    car.vy *= 1 - 2.4 * dt;
  }
  // Soft wall: past the run-off, ease the car back toward the asphalt.
  const wallAt = track.halfWidth + 64;
  if (Math.abs(near.lateral) > wallAt) {
    const segAng = track.points[near.seg].ang;
    const perpX = -Math.sin(segAng);
    const perpY = Math.cos(segAng);
    const excess = (Math.abs(near.lateral) - wallAt) * Math.sign(near.lateral);
    car.x -= perpX * excess;
    car.y -= perpY * excess;
  }
  if (car.nearMissCool > 0) car.nearMissCool -= dt;
  return car;
}
