// cars.js — the six cars: creation on the grid, arcade physics with real
// drift, the AI drivers, car-to-car bumps and live positions. One job:
// move cars; it knows nothing about menus, modes or drawing.

import { ROSTER, PLAYER_INDEX, PLAYER_TOP, PHYS, CAR_R, BAND, BAND_PER_PX } from './config.js';
import { makeRng, range } from './random.js';

const TAU = Math.PI * 2;

export function wrapAngle(a) {
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return a;
}

// Build the field on a track's grid. Roster order is grid order, so the
// player (roster index 2) starts 3rd.
export function createCars(track) {
  const rng = makeRng(1000 + track.index * 77);
  return ROSTER.map((def, i) => {
    const pose = track.gridPose(i);
    const ai = def.ai;
    return {
      id: i,
      def,
      isPlayer: i === PLAYER_INDEX,
      skill: def.skill,
      x: pose.x, y: pose.y, ang: pose.ang,
      vx: 0, vy: 0,
      idx: track.nearest(pose.x, pose.y, -1).idx,
      sCont: pose.s - track.length,       // continuous progress; grid sits just before the line
      prevS: pose.s,
      lapsDone: 0,
      totalProg: pose.s - track.length,
      offroad: false,
      drifting: false,
      finished: false,
      finishTime: 0,
      finishOrder: 0,
      pos: i + 1,
      topSpeed: ai ? PLAYER_TOP * (0.845 + 0.165 * def.skill) : PLAYER_TOP,
      bandFactor: 1,
      lineOffset: ai ? range(rng, -15, 15) : 0,
      dustAcc: 0,
      smokeAcc: 0,
      skidPrev: [null, null],
      steerVis: 0,
    };
  });
}

export function playerCar(cars) {
  return cars[PLAYER_INDEX];
}

// One physics step for one car. ctrl = {steer, throttle, brake} in 0..1
// (steer -1..1). fx receives effect callbacks (dust, smoke, skid points).
export function stepCar(car, ctrl, dt, track, fx) {
  const fxv = Math.cos(car.ang), fyv = Math.sin(car.ang);
  let vF = car.vx * fxv + car.vy * fyv;
  let vL = car.vx * -fyv + car.vy * fxv;

  const sand = car.offroad;
  const top = car.topSpeed * (car.isPlayer ? 1 : car.bandFactor);
  const accel = PHYS.accel * (car.isPlayer ? 1 : 0.88 + 0.17 * car.skill) * (sand ? 0.55 : 1);

  if (ctrl.throttle > 0) vF += accel * ctrl.throttle * dt;
  if (ctrl.brake > 0) {
    if (vF > 12) vF -= PHYS.brake * ctrl.brake * dt;
    else vF = Math.max(-PHYS.reverseMax, vF - accel * 0.62 * ctrl.brake * dt);
  }
  const drag = PHYS.drag + (sand ? PHYS.sandDrag : 0);
  vF -= vF * drag * dt;
  vL -= vL * drag * 0.4 * dt;
  if (sand) {
    const cap = fx.sandCap;
    if (vF > cap) vF -= (vF - cap) * 3.2 * dt;
  }
  if (vF > top) vF -= (vF - top) * 2.4 * dt;

  // Steering authority grows with speed; the car turns around its heading.
  const authority = Math.min(Math.abs(vF) / PHYS.steerSpeedRef, 1);
  car.ang += ctrl.steer * PHYS.turnRate * authority * Math.sign(vF || 1) * dt;
  car.steerVis += (ctrl.steer - car.steerVis) * Math.min(1, dt * 10);

  const grip = sand ? PHYS.gripSand : PHYS.gripRoad;
  vL *= Math.exp(-grip * dt);

  const nfx = Math.cos(car.ang), nfy = Math.sin(car.ang);
  car.vx = nfx * vF + -nfy * vL;
  car.vy = nfy * vF + nfx * vL;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  if (car.x < 16) { car.x = 16; car.vx = Math.max(0, car.vx); }
  if (car.x > 1264) { car.x = 1264; car.vx = Math.min(0, car.vx); }
  if (car.y < 16) { car.y = 16; car.vy = Math.max(0, car.vy); }
  if (car.y > 704) { car.y = 704; car.vy = Math.min(0, car.vy); }

  // Progress: unwrap the nearest sample's arc length into a continuous
  // total so laps and positions never jump at the start line.
  const near = track.nearest(car.x, car.y, car.idx);
  car.idx = near.idx;
  let ds = near.s - car.prevS;
  if (ds < -track.length / 2) ds += track.length;
  if (ds > track.length / 2) ds -= track.length;
  car.sCont += ds;
  car.prevS = near.s;
  car.totalProg = car.sCont;
  // sCont starts a few dozen px behind the line (negative), so a lap only
  // counts when the continuous progress crosses a whole multiple of the
  // track length — the first crossing merely starts lap 1.
  car.lapsDone = Math.max(0, Math.floor(car.sCont / track.length));
  car.offroad = near.dist > 42;

  // Effects: dust on sand, smoke and skids when the tail steps out.
  const speed = Math.hypot(car.vx, car.vy);
  car.drifting = Math.abs(vL) > 46 && Math.abs(vF) > 105;
  if (sand && speed > 55) {
    car.dustAcc += dt * (4 + speed * 0.055);
    while (car.dustAcc > 1) {
      car.dustAcc -= 1;
      fx.dust(car.x - nfx * 12, car.y - nfy * 12, -car.vx * 0.12, -car.vy * 0.12, true);
    }
  }
  if (car.drifting) {
    car.smokeAcc += dt * 16;
    const rx = car.x - nfx * 11, ry = car.y - nfy * 11;
    const lx = -nfy, ly = nfx;
    fx.skid(car, 0, rx + lx * 7, ry + ly * 7);
    fx.skid(car, 1, rx - lx * 7, ry - ly * 7);
    while (car.smokeAcc > 1) {
      car.smokeAcc -= 1;
      fx.smoke(rx, ry);
    }
  } else {
    car.skidPrev[0] = null;
    car.skidPrev[1] = null;
  }
  car.speed = speed;
  car.vF = vF;
  car.vL = vL;
}

// The AI driver: aim at a lookahead point on the centreline, brake for the
// curvature coming up, lean on the rubber band, and shy away from cars
// directly ahead.
export function aiControl(car, track, cars, playerProg) {
  const speed = Math.hypot(car.vx, car.vy);
  const look = 44 + speed * 0.36;
  let target = track.pointAt(car.sCont + look);
  let tx = target.x + Math.cos(target.ang + Math.PI / 2) * car.lineOffset;
  let ty = target.y + Math.sin(target.ang + Math.PI / 2) * car.lineOffset;
  if (car.offroad) {
    target = track.pointAt(car.sCont + look * 0.7);
    tx = target.x; ty = target.y;
  }
  let steer = Math.max(-1, Math.min(1, wrapAngle(Math.atan2(ty - car.y, tx - car.x) - car.ang) * 2.3));

  const aheadIdx = (car.idx + Math.floor(look / 6)) % track.samples.length;
  const curv = track.curveAhead(aheadIdx, 30);
  let targetSpeed = car.topSpeed * Math.max(0.40, Math.min(1, 1.20 - curv * 7.2));
  car.bandFactor = Math.max(1 - BAND, Math.min(1 + BAND, 1 + (playerProg - car.totalProg) * BAND_PER_PX));
  targetSpeed *= car.bandFactor;

  // Traffic: a car close ahead pushes this one sideways and off the gas.
  let brake = 0;
  const fxv = Math.cos(car.ang), fyv = Math.sin(car.ang);
  for (const other of cars) {
    if (other === car) continue;
    const rx = other.x - car.x, ry = other.y - car.y;
    const ahead = rx * fxv + ry * fyv;
    const side = rx * -fyv + ry * fxv;
    if (ahead > 2 && ahead < 50 && Math.abs(side) < 21) {
      steer += side > 0 ? -0.55 : 0.55;
      if (ahead < 30) brake = Math.max(brake, 0.55);
      targetSpeed = Math.min(targetSpeed, Math.max(60, (other.speed ?? 0) - 4));
    }
  }
  steer = Math.max(-1, Math.min(1, steer));
  const vF = car.vF ?? 0;
  return {
    steer,
    throttle: vF < targetSpeed ? 1 : 0,
    brake: brake > 0 ? brake : (vF > targetSpeed + 30 ? 0.7 : 0),
  };
}

// Soft circle bumps between every pair of cars; hard hits spark.
export function collideCars(cars, fx) {
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i], b = cars[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      const min = CAR_R * 2;
      if (d2 >= min * min || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const nx = dx / d, ny = dy / d;
      const push = (min - d) / 2;
      a.x -= nx * push; a.y -= ny * push;
      b.x += nx * push; b.y += ny * push;
      const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (rel < 0) {
        const imp = -rel * 0.72;
        a.vx -= nx * imp; a.vy -= ny * imp;
        b.vx += nx * imp; b.vy += ny * imp;
        if (rel < -85) fx.sparks((a.x + b.x) / 2, (a.y + b.y) / 2, Math.min(8, Math.floor(-rel / 22)));
        fx.bump();
      }
    }
  }
}

// Rank the field: finishers by finish order, the rest by progress.
export function computePositions(cars) {
  const order = [...cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishOrder - b.finishOrder;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.totalProg - a.totalProg;
  });
  order.forEach((car, i) => { car.pos = i + 1; });
  return order;
}
