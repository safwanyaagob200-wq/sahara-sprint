// race.js — the race as a state machine: title, countdown, racing,
// finished, with pause laid over the middle two. It owns the cars, the
// clock, lap counting, live positions, dust and skid marks, and it advances
// the physics in fixed slices so a slow frame never changes how the cars
// behave. Rendering and sound live elsewhere; this file only decides what
// is true, and calls the sound hooks it is handed.

import { ENTRANTS, RACE_LAPS, STEP, KMH_PER_PIXEL } from './config.js';
import { buildTrack, gridPose } from './track.js';
import { makeCar, stepCar, aiControl, collideCars, forwardSpeed } from './cars.js';

export class Race {
  constructor(seed = 20261202) {
    this.track = buildTrack(seed);
    this.reset();
  }

  reset() {
    this.cars = ENTRANTS.map((e, i) => {
      const car = makeCar(e, gridPose(this.track, i), this.track);
      car.lineOffset = [0, -14, 13, -6][i] || 0;
      return car;
    });
    this.player = this.cars[0];
    this.state = 'title';       // title | countdown | racing | finished
    this.paused = false;
    this.countT = 0;
    this.countShown = 4;        // last countdown number announced
    this.goFlash = 0;
    this.raceTime = 0;
    this.finishDelay = 0;       // grace period after the player finishes
    this.finalLapFlash = 0;
    this.particles = [];
    this.skids = [];
    this.acc = 0;
  }

  startRace() {
    this.reset();
    this.state = 'countdown';
  }

  togglePause() {
    if (this.state === 'racing' || this.state === 'countdown') this.paused = !this.paused;
  }

  // Live running order: finishers by their time, everyone else by how far
  // around the course they have travelled.
  standings() {
    return [...this.cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
  }

  positionOf(car) {
    return this.standings().indexOf(car) + 1;
  }

  // One display frame. dt is real elapsed seconds; the physics inside runs
  // in fixed STEP slices drained from an accumulator.
  frame(dt, playerCtl, touchMode, fx) {
    if (this.paused) return;
    dt = Math.min(dt, 0.05);
    this.goFlash = Math.max(0, this.goFlash - dt);
    this.finalLapFlash = Math.max(0, this.finalLapFlash - dt);
    this.updateParticles(dt);
    this.fadeSkids(dt);

    if (this.state === 'countdown') {
      const before = Math.ceil(3 - this.countT);
      this.countT += dt;
      const now = Math.ceil(3 - this.countT);
      if (now !== before && now >= 1 && fx) fx.count(false);
      if (this.countT >= 3) {
        this.state = 'racing';
        this.goFlash = 0.7;
        if (fx) fx.count(true);
      }
      return;
    }
    if (this.state !== 'racing') return;

    this.acc += dt;
    while (this.acc >= STEP) {
      this.acc -= STEP;
      this.stepPhysics(STEP, playerCtl, touchMode, fx);
    }
  }

  stepPhysics(dt, playerCtl, touchMode, fx) {
    this.raceTime += dt;
    const playerProgress = this.player.progress;
    for (const car of this.cars) {
      const ctl = car.human ? playerCtl : aiControl(car, this.track, playerProgress);
      const lapsBefore = Math.floor(Math.max(car.progress, 0) / this.track.length);
      stepCar(car, ctl, dt, this.track, touchMode);
      car.lapTime += dt;
      const lapsNow = Math.floor(Math.max(car.progress, 0) / this.track.length);
      if (lapsNow > lapsBefore) this.crossLine(car, fx);
      if (car.dust) this.spawnDust(car);
      this.laySkids(car);
    }
    collideCars(this.cars, () => { if (fx) fx.bump(); });

    if (this.player.finished && this.state === 'racing') {
      this.finishDelay += dt;
      const everyone = this.cars.every((c) => c.finished);
      if (everyone || this.finishDelay > 3) this.state = 'finished';
    }
  }

  // A car crossed the start line: bank the lap, watch for the finish.
  crossLine(car, fx) {
    car.lastLap = car.lapTime;
    car.lapTime = 0;
    if (!car.bestLap || car.lastLap < car.bestLap) car.bestLap = car.lastLap;
    const done = Math.floor(Math.max(car.progress, 0) / this.track.length);
    car.lap = Math.min(RACE_LAPS, done + 1);
    if (done >= RACE_LAPS && !car.finished) {
      car.finished = true;
      car.finishTime = this.raceTime;
      if (car.human && fx) fx.finish();
    } else if (car.human && fx) {
      if (done === RACE_LAPS - 1) { this.finalLapFlash = 2.2; fx.finalLap(); }
      else if (done >= 1) fx.lap();
    }
  }

  spawnDust(car) {
    if (this.particles.length > 260) return;
    const back = 16;
    const bx = car.x - Math.cos(car.angle) * back;
    const by = car.y - Math.sin(car.angle) * back;
    this.particles.push({
      x: bx + (Math.random() - 0.5) * 10,
      y: by + (Math.random() - 0.5) * 10,
      vx: -car.vx * 0.12 + (Math.random() - 0.5) * 26,
      vy: -car.vy * 0.12 + (Math.random() - 0.5) * 26,
      life: 0.55,
      age: 0,
      size: 5 + Math.random() * 7,
    });
  }

  updateParticles(dt) {
    for (const p of this.particles) {
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.size += 16 * dt;
    }
    this.particles = this.particles.filter((p) => p.age < p.life);
  }

  // Skid marks: while a car slides, each rear wheel drags a short dark
  // segment onto the road. Segments fade over a few seconds.
  laySkids(car) {
    const fx = Math.cos(car.angle);
    const fy = Math.sin(car.angle);
    const lx = -fy;
    const ly = fx;
    const wheels = [-8.5, 8.5].map((off) => ({
      x: car.x - fx * 13 + lx * off,
      y: car.y - fy * 13 + ly * off,
    }));
    if (car.sliding && car.prevWheels) {
      for (let i = 0; i < 2; i++) {
        this.skids.push({ x1: car.prevWheels[i].x, y1: car.prevWheels[i].y, x2: wheels[i].x, y2: wheels[i].y, life: 5 });
      }
      if (this.skids.length > 1100) this.skids.splice(0, this.skids.length - 1100);
    }
    car.prevWheels = wheels;
  }

  fadeSkids(dt) {
    for (const s of this.skids) s.life -= dt;
    if (this.skids.length && this.skids[0].life <= 0) {
      this.skids = this.skids.filter((s) => s.life > 0);
    }
  }

  // What the countdown should show right now: 3, 2, 1, or GO just after.
  countLabel() {
    if (this.state === 'countdown') return String(Math.max(1, Math.ceil(3 - this.countT)));
    if (this.goFlash > 0) return 'GO!';
    return '';
  }

  playerSpeedKmh() {
    return Math.round(Math.abs(forwardSpeed(this.player)) * KMH_PER_PIXEL);
  }
}
