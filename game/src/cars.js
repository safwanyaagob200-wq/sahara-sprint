// Cars and the people (well, the code) that drive the other three. A car is a
// point with a heading and a speed; a control is a steer (-1..1), a throttle
// (0..1) and a brake (0..1). Whoever made the control — your keys, your finger,
// the pointer, a rival's brain — the physics below treats it the same.
import { CAR } from './config.js';

export function createCar(racer, isPlayer) {
  return {
    name: racer.name,
    short: racer.short,
    body: racer.body,
    trim: racer.trim,
    stripe: racer.stripe,
    isPlayer,
    topSpeed: 305,
    x: 0,
    y: 0,
    angle: 0,
    speed: 0,
    steer: 0,
    offroad: false,
    gentleSand: false,
    nearIndex: 0,
    lateral: 0,
    dust: 0,
  };
}

export function placeCar(car, pose) {
  car.x = pose.x;
  car.y = pose.y;
  car.angle = pose.angle;
  car.speed = 0;
  car.steer = 0;
}

/** The shortest signed turn from heading `from` to heading `to`, in (-pi, pi]. */
export function angleGap(from, to) {
  let gap = (to - from) % (Math.PI * 2);
  if (gap > Math.PI) gap -= Math.PI * 2;
  if (gap < -Math.PI) gap += Math.PI * 2;
  return gap;
}

/**
 * Move one car dt seconds under `control`, against the track. The answer is
 * written back into the car: offroad, lateral and nearIndex are what the
 * renderer and the engine sound read afterwards.
 */
export function stepCar(car, control, track, dt) {
  const near = track.nearest(car.x, car.y, car.nearIndex);
  car.nearIndex = near.index;
  car.lateral = near.lateral;
  car.offroad = Math.abs(near.lateral) > track.halfWidth;

  if (control.throttle > 0) car.speed += CAR.accel * control.throttle * dt;
  if (control.brake > 0) {
    if (car.speed > 12) car.speed -= CAR.brake * control.brake * dt;
    else car.speed = Math.max(-CAR.maxReverse, car.speed - CAR.reverseAccel * control.brake * dt);
  }
  // Drag and rolling resistance; off the road the sand does most of the braking.
  car.speed -= car.speed * CAR.drag * dt;
  if (Math.abs(car.speed) > 1 && control.throttle === 0 && control.brake === 0) {
    car.speed -= Math.sign(car.speed) * Math.min(Math.abs(car.speed), CAR.rollDrag * 14 * dt);
  }
  if (car.offroad) {
    // The touch player's sand (the *Touch numbers in config) is the same idea at
    // a gentler setting: still a real penalty, never a race-ender for one slip.
    const sandMax = car.gentleSand ? CAR.offroadMaxTouch : CAR.offroadMax;
    const sandDrag = car.gentleSand ? CAR.offroadDragTouch : CAR.offroadDrag;
    const sandDecel = car.gentleSand ? CAR.offroadDecelTouch : CAR.offroadDecel;
    car.speed -= car.speed * sandDrag * dt;
    if (car.speed > sandMax) car.speed = Math.max(sandMax, car.speed - sandDecel * dt);
  }
  const topSpeed = car.topSpeed;
  if (car.speed > topSpeed) car.speed = topSpeed;

  // Steering: no bite standing still, full bite at town speed, a touch less flat out.
  const speedAbs = Math.abs(car.speed);
  const bite = Math.min(1, speedAbs / CAR.turnGripSpeed) * (1 - 0.22 * Math.min(1, speedAbs / topSpeed));
  car.steer = control.steer;
  car.angle += control.steer * CAR.maxTurn * bite * dt * (car.speed < 0 ? -1 : 1);

  car.x += Math.cos(car.angle) * car.speed * dt;
  car.y += Math.sin(car.angle) * car.speed * dt;
  car.dust = car.offroad && speedAbs > 40 ? Math.min(1, car.dust + dt * 5) : Math.max(0, car.dust - dt * 4);
}

/** Two cars that touch: push them apart and average away a little of their speed. */
export function collideCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const min = CAR.collisionRadius * 2;
  if (dist === 0 || dist >= min) return;
  const push = (min - dist) / 2;
  const ux = dx / dist;
  const uy = dy / dist;
  a.x -= ux * push;
  a.y -= uy * push;
  b.x += ux * push;
  b.y += uy * push;
  const shared = (a.speed + b.speed) / 2;
  a.speed = a.speed * 0.6 + shared * 0.4;
  b.speed = b.speed * 0.6 + shared * 0.4;
}

/**
 * A rival driver. It steers for a point a short way ahead on the centreline,
 * drifts between lanes on the straights, reads the corner coming up and brakes
 * for it, and lifts off (and edges sideways) rather than drive through the car
 * in front. The race deals each rival its pace through the car's topSpeed and
 * rubber-bands the field through that same knob.
 */
export function createDriver(rng, skill) {
  const driver = {
    lane: rng.range(-13, 13),
    laneTimer: rng.range(2, 5),
    skill,
    control(car, track, others, dt) {
      driver.laneTimer -= dt;
      if (driver.laneTimer <= 0) {
        driver.laneTimer = rng.range(2.5, 6);
        driver.lane = rng.range(-14, 14);
      }
      const lookAhead = 46 + Math.max(0, car.speed) * 0.42;
      const here = track.samples[car.nearIndex];
      const target = track.pointAt(here.s + lookAhead, driver.lane);
      const gap = angleGap(car.angle, Math.atan2(target.y - car.y, target.x - car.x));
      const steer = Math.max(-1, Math.min(1, gap * 2.4));

      // How hard does the road bend over the next stretch? Sample it and slow for it.
      const far = track.pointAt(here.s + lookAhead * 2.1, 0);
      const corner = Math.abs(angleGap(Math.atan2(target.y - car.y, target.x - car.x), far.angle));
      let throttle = 1;
      let brake = 0;
      if (corner > 0.34 && car.speed > 168) {
        throttle = 0;
        brake = car.speed > 235 ? 0.85 : 0.35;
      } else if (corner > 0.2 && car.speed > 235) {
        throttle = 0.15;
      }
      // Traffic sense: a car close ahead and roughly in line is not to be hit.
      for (const other of others) {
        if (other === car) continue;
        const aheadX = other.x - car.x;
        const aheadY = other.y - car.y;
        const forward = aheadX * Math.cos(car.angle) + aheadY * Math.sin(car.angle);
        const side = -aheadX * Math.sin(car.angle) + aheadY * Math.cos(car.angle);
        if (forward > 0 && forward < 52 && Math.abs(side) < 17) {
          if (car.speed > other.speed + 6) {
            throttle = Math.min(throttle, 0.25);
            if (car.speed > other.speed + 42) brake = Math.max(brake, 0.5);
          }
          driver.lane += side > 0 ? -8 * dt * 4 : 8 * dt * 4;
          driver.lane = Math.max(-17, Math.min(17, driver.lane));
        }
      }
      if (car.offroad) throttle = Math.min(throttle, 0.8);
      return { steer, throttle, brake };
    },
  };
  return driver;
}
