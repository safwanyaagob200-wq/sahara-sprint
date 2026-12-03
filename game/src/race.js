// Sahara Sprint — the game itself: state machine, race timing, effects and
// the championship. States: title → countdown → racing → raceover, and in
// championship mode raceover → standings → (second leg) → champion.

import { GRID_ORDER, LAPS, PHYS, POINTS, ROSTER } from './config.js';
import { RNG } from './random.js';
import { TRACKS } from './tracks.js';
import { aiControl, collide, makeCar, placeOnGrid, rubberFactor, stepCar } from './cars.js';
import { nearest, pointAt } from './tracks.js';

export function fmtTime(t) {
  if (!t || t <= 0) return '--:--.-';
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  const d = Math.floor((t * 10) % 10);
  return `${m}:${String(s).padStart(2, '0')}.${d}`;
}

export class Game {
  constructor(sound) {
    this.sound = sound;
    this.state = 'title';
    this.mode = 'quick';
    this.trackIdx = 0;
    this.track = TRACKS[0];
    this.cars = [];
    this.player = null;
    this.stateT = 0;
    this.raceTime = 0;
    this.countShown = 4;
    this.goFlash = 0;
    this.finalLapFlash = 0;
    this.paused = false;
    this.particles = [];
    this.skids = [];
    this.fx = new RNG(4242);
    this.points = ROSTER.map(() => 0);
    this.champRace = 0;
    this.results = [];
    this.champOrder = ROSTER.map((_, i) => i);
    this.playerLapShown = 1;
    this.bumpCool = 0;
    this.liveOrder = [];
    this.autopilot = false; // playtest handle: an AI drives the player's car
  }

  // ---- race setup -------------------------------------------------------

  startQuick(trackIdx) {
    this.mode = 'quick';
    this.points = ROSTER.map(() => 0);
    this.beginRace(trackIdx);
  }

  startChamp() {
    this.mode = 'champ';
    this.points = ROSTER.map(() => 0);
    this.champRace = 0;
    this.beginRace(0);
  }

  beginRace(trackIdx) {
    this.trackIdx = trackIdx;
    this.track = TRACKS[trackIdx];
    const rng = new RNG(9000 + trackIdx * 131 + this.champRace * 17);
    this.cars = ROSTER.map((r, i) => {
      const car = makeCar(r, rng);
      car.rosterIdx = i;
      car.dustAcc = 0;
      car.skidX = 0;
      car.skidY = 0;
      return car;
    });
    this.player = this.cars[0];
    placeOnGrid(this.cars, this.track, GRID_ORDER);
    this.particles.length = 0;
    this.skids.length = 0;
    this.raceTime = 0;
    this.stateT = 0;
    this.countShown = 4;
    this.goFlash = 0;
    this.finalLapFlash = 0;
    this.paused = false;
    this.playerLapShown = 1;
    this.liveOrder = [...this.cars].sort((a, b) => b.prog - a.prog);
    this.state = 'countdown';
    this.sound.engineStart();
  }

  // ---- effects ----------------------------------------------------------

  spawnDust(x, y, n, spread = 26) {
    for (let i = 0; i < n; i++) {
      if (this.particles.length > 520) return;
      this.particles.push({
        x: x + this.fx.range(-6, 6),
        y: y + this.fx.range(-6, 6),
        vx: this.fx.range(-spread, spread),
        vy: this.fx.range(-spread, spread),
        life: this.fx.range(0.45, 1.05),
        maxLife: 1.05,
        size: this.fx.range(3, 8),
      });
    }
  }

  updateFx(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.exp(-1.6 * dt);
      p.vy *= Math.exp(-1.6 * dt);
      p.size += 9 * dt;
    }
    for (let i = this.skids.length - 1; i >= 0; i--) {
      this.skids[i].a -= dt * 0.016;
      if (this.skids[i].a <= 0.03) this.skids.splice(i, 1);
    }
  }

  // ---- main update ------------------------------------------------------

  update(dt, input, presses) {
    for (const code of presses) this.onPress(code, input);
    this.stateT += dt;
    if (this.goFlash > 0) this.goFlash -= dt;
    if (this.finalLapFlash > 0) this.finalLapFlash -= dt;
    if (this.bumpCool > 0) this.bumpCool -= dt;

    if (this.state === 'countdown') {
      const shown = Math.ceil(3 - this.stateT);
      if (shown !== this.countShown && shown >= 1) {
        this.countShown = shown;
        this.sound.countBeep();
      }
      if (this.stateT >= 3) {
        this.state = 'racing';
        this.stateT = 0;
        this.goFlash = 1.1;
        this.sound.goBeep();
      }
      return;
    }
    if (this.state !== 'racing' || this.paused) return;

    this.raceTime += dt;
    const half = dt / 2;
    for (let sub = 0; sub < 2; sub++) {
      for (const car of this.cars) {
        if (car.player) {
          car.topSpeedNow = PHYS.maxSpeed;
          const ctrl = this.autopilot
            ? aiControl(car, this.track)
            : input.playerControl(half, car.vf / PHYS.maxSpeed, input.touchMode);
          stepCar(car, ctrl, half, this.track);
        } else {
          car.topSpeedNow = PHYS.maxSpeed * car.skill * rubberFactor(car, this.player.prog);
          stepCar(car, aiControl(car, this.track), half, this.track);
        }
      }
      collide(this.cars);
    }

    if (this.player.bumped && this.bumpCool <= 0) {
      this.sound.bump();
      this.bumpCool = 0.25;
    }
    for (const car of this.cars) car.bumped = false;

    this.updateRaceBookkeeping();
    this.updateCarFx(dt);
    this.updateFx(dt);
    this.sound.engineSet(Math.min(1, Math.abs(this.player.vf) / PHYS.maxSpeed));
  }

  updateRaceBookkeeping() {
    const L = this.track.length;
    for (const car of this.cars) {
      if (!car.finished && car.prog >= LAPS * L) {
        car.finished = true;
        car.finishTime = this.raceTime;
      }
    }
    const lap = Math.min(LAPS, Math.floor(this.player.prog / L) + 1);
    if (lap > this.playerLapShown) {
      const t = this.raceTime - this.player.lapStart;
      this.player.lastLap = t;
      if (!this.player.bestLap || t < this.player.bestLap) this.player.bestLap = t;
      this.player.lapStart = this.raceTime;
      this.playerLapShown = lap;
      if (lap === LAPS) {
        this.finalLapFlash = 2.0;
        this.sound.lapBeep();
      } else {
        this.sound.lapBeep();
      }
    }
    this.liveOrder = [...this.cars].sort((a, b) => b.prog - a.prog);
    if (this.player.finished) this.finishRace();
  }

  updateCarFx(dt) {
    for (const car of this.cars) {
      const speed = Math.abs(car.vf);
      if (car.offTrack && speed > 46) {
        car.dustAcc += dt * (speed / 8);
        while (car.dustAcc >= 1) {
          car.dustAcc -= 1;
          this.spawnDust(car.x - Math.cos(car.angle) * 14, car.y - Math.sin(car.angle) * 14, 1);
        }
      }
      if (car.sliding) {
        const rx = car.x - Math.cos(car.angle) * 10;
        const ry = car.y - Math.sin(car.angle) * 10;
        if (Math.hypot(rx - car.skidX, ry - car.skidY) > 7) {
          if (car.skidX !== 0 || car.skidY !== 0) {
            this.skids.push({ x1: car.skidX, y1: car.skidY, x2: rx, y2: ry, a: 0.42 });
            if (this.skids.length > 700) this.skids.shift();
          }
          car.skidX = rx;
          car.skidY = ry;
        }
        if (this.fx.chance(0.35)) this.spawnDust(rx, ry, 1, 14);
      } else {
        car.skidX = 0;
        car.skidY = 0;
      }
    }
  }

  finishRace() {
    const done = this.cars.filter((c) => c.finished).sort((a, b) => a.finishTime - b.finishTime);
    const rest = this.cars.filter((c) => !c.finished).sort((a, b) => b.prog - a.prog);
    this.results = [...done, ...rest];
    if (this.mode === 'champ') {
      this.results.forEach((car, i) => {
        this.points[car.rosterIdx] += POINTS[i];
      });
      this.champOrder = ROSTER.map((_, i) => i).sort((a, b) => this.points[b] - this.points[a]);
    }
    this.state = 'raceover';
    this.stateT = 0;
    this.sound.jingle();
    this.sound.engineStop();
  }

  // ---- input ------------------------------------------------------------

  onPress(code, input) {
    const confirm = code === 'Enter' || code === 'Space' || code === 'Tap';
    switch (this.state) {
      case 'title':
        if (code === 'Digit1') { this.sound.click(); this.startQuick(0); }
        else if (code === 'Digit2') { this.sound.click(); this.startQuick(1); }
        else if (code === 'KeyC' || confirm) { this.sound.click(); this.startChamp(); }
        break;
      case 'countdown':
      case 'racing':
        if (code === 'KeyP') this.paused = !this.paused;
        else if (code === 'KeyR' && !this.paused) this.beginRace(this.trackIdx);
        break;
      case 'raceover':
        if (confirm) {
          this.sound.click();
          if (this.mode === 'quick') this.state = 'title';
          else if (this.champRace === 0) { this.state = 'standings'; this.stateT = 0; }
          else { this.state = 'champion'; this.stateT = 0; }
        }
        break;
      case 'standings':
        if (confirm) {
          this.sound.click();
          this.champRace = 1;
          this.beginRace(1);
        }
        break;
      case 'champion':
        if (confirm) { this.sound.click(); this.state = 'title'; }
        break;
      default:
        break;
    }
    void input;
  }

  // ---- queries used by render and tests ----------------------------------

  playerPos() {
    return this.liveOrder.indexOf(this.player) + 1;
  }

  playerLap() {
    return this.playerLapShown;
  }
}

export { nearest, pointAt };
