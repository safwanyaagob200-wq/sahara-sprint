// cars.js — the four racers: how a car is built, how it moves, how the
// three AI drivers steer theirs, and what happens when two cars meet.
// A car's motion is kept as a velocity vector split each step into a
// forward part (engine, brakes, drag) and a lateral part (grip eats it,
// which is what makes the car feel planted, or slide when pushed hard).

import {
  ACCEL, BRAKE_DECEL, COAST_DECEL, REVERSE_ACCEL, MAX_SPEED, MAX_REVERSE,
  TURN_RATE, TURN_SPEED_FADE, GRIP, DRIFT_GRIP,
  SAND_MAX_SPEED, SAND_MAX_SPEED_TOUCH, SAND_ACCEL_MULT, SAND_TURN_MULT,
  SAND_GRACE, ROAD_HALF, RUBBER_BAND, RUBBER_RANGE,
} from './config.js';
import { nearestSample } from './track.js';

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const wrapAngle = (a) => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};

// Build a car on its grid slot. Progress is measured in pixels along the
// racing line and starts negative: the grid sits behind the start line,
// so crossing it the first time is what begins lap one.
export function makeCar(entrant, pose, track) {
  return {
    name: entrant.name,
    arabic: entrant.arabic,
    body: entrant.body,
    trim: entrant.trim,
    skill: entrant.skill,
    human: entrant.human,
    x: pose.x,
    y: pose.y,
    angle: pose.angle,
    vx: 0,
    vy: 0,
    steerVis: 0,               // smoothed steering, for the wheel graphics
    sample: pose.index,        // nearest line sample, the search hint
    progress: -Math.round((track.count - pose.index) % track.count) * (track.length / track.count),
    lap: 1,
    lapTime: 0,                // seconds on the current lap
    lastLap: 0,
    bestLap: 0,
    finished: false,
    finishTime: 0,
    offroad: false,
    sliding: false,
    dust: false,
    topSpeed: MAX_SPEED,
    lineOffset: 0,             // AI: preferred side of the road
    bumpCooldown: 0,
  };
}

// Speed along the nose, signed. Everything else derives from this and the
// lateral remainder.
export function forwardSpeed(car) {
  return car.vx * Math.cos(car.angle) + car.vy * Math.sin(car.angle);
}

// Advance one car by dt under a control { gas, brake, steer } where steer
// is -1 (full left) .. 1 (full right). touchMode softens the sand penalty.
export function stepCar(car, ctl, dt, track, touchMode) {
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  const lx = -fy; // lateral axis, 90 degrees from the nose
  const ly = fx;
  let vf = car.vx * fx + car.vy * fy;
  let vl = car.vx * lx + car.vy * ly;

  const accelMult = car.offroad ? SAND_ACCEL_MULT : 1;
  if (ctl.gas) {
    vf += ACCEL * accelMult * dt;
  } else if (ctl.brake) {
    vf += (vf > 12 ? -BRAKE_DECEL : -REVERSE_ACCEL) * dt;
  } else {
    // No pedal: engine braking bleeds speed toward a stop.
    const bleed = COAST_DECEL * dt;
    vf = Math.abs(vf) <= bleed ? 0 : vf - Math.sign(vf) * bleed;
  }
  vf -= vf * 0.22 * dt; // air and rolling drag, gentle

  // Caps: the surface decides the ceiling; arriving on sand over the cap
  // scrubs speed off fast, which is the real punishment for leaving road.
  const cap = car.offroad
    ? (touchMode ? SAND_MAX_SPEED_TOUCH : SAND_MAX_SPEED)
    : (car.human ? MAX_SPEED : car.topSpeed);
  if (vf > cap) vf = Math.max(cap, vf - 340 * dt);
  if (vf < -MAX_REVERSE) vf = -MAX_REVERSE;

  // Steering: full lock at a crawl, fading as speed builds so the car is
  // stable on the straights; reversed when rolling backwards, as a real
  // car's wheel would be.
  const speedRatio = clamp(Math.abs(vf) / MAX_SPEED, 0, 1);
  const authority = clamp(Math.abs(vf) / 85, 0, 1) * (1 - TURN_SPEED_FADE * speedRatio);
  const yaw = ctl.steer * TURN_RATE * authority * (car.offroad ? SAND_TURN_MULT : 1);
  car.angle = wrapAngle(car.angle + yaw * dt * (vf < 0 ? -1 : 1));
  car.steerVis += (ctl.steer - car.steerVis) * Math.min(1, dt * 10);

  // Grip: the lateral part decays. Hard steering at speed overwhelms it
  // and the car slides — that slide is what lays skid marks.
  car.sliding = Math.abs(vl) > 52 && Math.abs(vf) > 120;
  const grip = car.sliding ? DRIFT_GRIP : GRIP;
  vl *= Math.exp(-grip * dt);

  const nfx = Math.cos(car.angle);
  const nfy = Math.sin(car.angle);
  car.vx = nfx * vf + (-nfy) * vl;
  car.vy = nfy * vf + nfx * vl;
  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // Track position: nearest sample, then unwrap the index step into
  // progress so laps accumulate instead of wrapping.
  const near = nearestSample(track, car.x, car.y, car.sample);
  let delta = near.index - car.sample;
  const half = track.count / 2;
  if (delta > half) delta -= track.count;
  if (delta < -half) delta += track.count;
  car.progress += delta * (track.length / track.count);
  car.sample = near.index;
  car.offroad = near.dist > ROAD_HALF + SAND_GRACE;
  car.dust = car.offroad && Math.abs(vf) > 55;
  car.bumpCooldown = Math.max(0, car.bumpCooldown - dt);
}

// The AI driver: aim at a point on the line ahead of the car, steer toward
// it proportionally, and brake when the road bends harder than the speed
// allows. Its top speed is set here too: skill first, then the rubber band
// against the player's progress so the field stays close.
export function aiControl(car, track, playerProgress) {
  const speed = Math.abs(forwardSpeed(car));
  const look = Math.round(7 + speed / 16);
  const ahead = track.samples[(car.sample + look) % track.count];
  const further = track.samples[(car.sample + look + 16) % track.count];
  const tx = ahead.x - ahead.ty * car.lineOffset;
  const ty = ahead.y + ahead.tx * car.lineOffset;
  const desired = Math.atan2(ty - car.y, tx - car.x);
  const diff = wrapAngle(desired - car.angle);
  const steer = clamp(diff * 2.4, -1, 1);

  // How much the line itself turns over the next stretch: the braking cue.
  const bend = Math.abs(wrapAngle(Math.atan2(further.ty, further.tx) - Math.atan2(ahead.ty, ahead.tx)));
  const mustSlow = (Math.abs(diff) > 0.85 && speed > 165) || (bend > 0.5 && speed > 205);

  const gap = car.progress - playerProgress;
  const band = 1 - RUBBER_BAND * clamp(gap / RUBBER_RANGE, -1, 1);
  car.topSpeed = MAX_SPEED * car.skill * band;

  return { gas: !mustSlow, brake: mustSlow, steer };
}

// Soft car-to-car bumps: circles that push apart and trade a little of
// their closing speed. onBump fires (for the sound) when the player is in
// the scuffle and the hit was firm enough to notice.
export function collideCars(cars, onBump) {
  const R = 15;
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      let dx = b.x - a.x;
      let dy = b.y - a.y;
      let d = Math.hypot(dx, dy);
      if (d >= R * 2 || d === 0) continue;
      dx /= d; dy /= d;
      const push = (R * 2 - d) / 2;
      a.x -= dx * push; a.y -= dy * push;
      b.x += dx * push; b.y += dy * push;
      const closing = (a.vx - b.vx) * dx + (a.vy - b.vy) * dy;
      if (closing > 0) {
        const trade = closing * 0.42;
        a.vx -= dx * trade; a.vy -= dy * trade;
        b.vx += dx * trade; b.vy += dy * trade;
        if ((a.human || b.human) && closing > 55) {
          const other = a.human ? b : a;
          if (other.bumpCooldown <= 0) { other.bumpCooldown = 0.35; onBump(); }
        }
      }
      d = 0; // positions changed; nothing else needs the old distance
    }
  }
}
