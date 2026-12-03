// race.js — the game's brain. One job: own the state machine (title,
// countdown, racing, podium, standings, champion, time trial), the
// championship bookkeeping, the particle effects, the skid-mark canvas and
// the time-trial ghost. Drawing lives in render.js; movement in cars.js.

import { W, H, LAPS, POINTS, PHYS, COUNTDOWN_S } from './config.js';
import { getTrack, trackCount } from './tracks.js';
import { createCars, playerCar, stepCar, aiControl, collideCars, computePositions } from './cars.js';
import { makeRng } from './random.js';

const DUST_COLORS = ['#dcbd7e', '#cfa95f', '#bd9250'];
const CONFETTI_COLORS = ['#d8402e', '#2e7fd8', '#f2b01e', '#3fae5a', '#e07fb0', '#e8e3d8'];

export class Race {
  constructor(input, sound) {
    this.input = input;
    this.sound = sound;
    this.rng = makeRng(20261203);
    this.screen = 'title';
    this.mode = null;               // 'quick' | 'champ' | 'tt'
    this.trackIndex = 0;
    this.track = getTrack(0);
    this.cars = [];
    this.particles = [];
    this.banner = null;             // {text, sub, color, t, max}
    this.menuRects = [];            // filled by render.js each frame
    this.paused = false;
    this.autopilot = false;         // test hook: the AI drives the player car
    this.champ = null;              // {leg, points: number[], legWinners: []}
    this.finishCounter = 0;
    this.endTimer = -1;
    this.tt = null;                 // time-trial state (ghost, splits)
    this.skid = document.createElement('canvas');
    this.skid.width = W; this.skid.height = H;
    this.skidCtx = this.skid.getContext('2d');
    this.fx = {
      sandCap: PHYS.sandMax,
      dust: (x, y, vx, vy) => this.spawnDust(x, y, vx, vy),
      smoke: (x, y) => this.spawnSmoke(x, y),
      skid: (car, side, x, y) => this.drawSkid(car, side, x, y),
      sparks: (x, y, n) => this.spawnSparks(x, y, n),
      bump: () => this.sound.bump(),
    };
  }

  // ---- effects -----------------------------------------------------------

  spawnDust(x, y, vx, vy, big = false) {
    if (this.particles.length > 850) return;
    const r = this.rng;
    this.particles.push({
      type: 'dust', x: x + (r() - 0.5) * 10, y: y + (r() - 0.5) * 10,
      vx: vx + (r() - 0.5) * 26, vy: vy + (r() - 0.5) * 26 - 6,
      life: 0, max: 0.55 + r() * 0.6, size: (big ? 7 : 4.5) + r() * 6, grow: 15 + r() * 12,
      color: DUST_COLORS[Math.floor(r() * DUST_COLORS.length)],
    });
  }

  spawnSmoke(x, y) {
    if (this.particles.length > 850) return;
    const r = this.rng;
    this.particles.push({
      type: 'smoke', x: x + (r() - 0.5) * 8, y: y + (r() - 0.5) * 8,
      vx: (r() - 0.5) * 16, vy: -8 - r() * 12,
      life: 0, max: 0.5 + r() * 0.45, size: 4 + r() * 4, grow: 13,
      color: '#a49e93',
    });
  }

  spawnSparks(x, y, n) {
    const r = this.rng;
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2, sp = 60 + r() * 150;
      this.particles.push({
        type: 'spark', x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: 0, max: 0.16 + r() * 0.16, size: 1.6 + r() * 1.4, grow: 0,
        color: r() > 0.4 ? '#ffd34d' : '#ff9435',
      });
    }
  }

  spawnConfetti() {
    const r = this.rng;
    this.particles.push({
      type: 'confetti', x: r() * W, y: -12,
      vx: (r() - 0.5) * 30, vy: 55 + r() * 60,
      life: 0, max: 3.4 + r() * 2, size: 4 + r() * 4, grow: 0,
      color: CONFETTI_COLORS[Math.floor(r() * CONFETTI_COLORS.length)],
      ang: r() * Math.PI, spin: (r() - 0.5) * 9, sway: r() * Math.PI * 2,
    });
  }

  updateParticles(dt) {
    const ps = this.particles;
    for (let i = ps.length - 1; i >= 0; i--) {
      const p = ps[i];
      p.life += dt;
      if (p.life >= p.max || p.y > H + 24) { ps.splice(i, 1); continue; }
      if (p.type === 'confetti') {
        p.sway += dt * 3;
        p.x += p.vx * dt + Math.sin(p.sway) * 22 * dt;
        p.y += p.vy * dt;
        p.ang += p.spin * dt;
      } else if (p.type === 'spark') {
        p.x += p.vx * dt; p.y += p.vy * dt;
        p.vx *= 0.92; p.vy *= 0.92;
      } else {
        p.x += p.vx * dt; p.y += p.vy * dt;
        p.vx *= 0.985; p.vy *= 0.985;
        p.size += p.grow * dt;
      }
    }
    // Fade the skid canvas very slowly so marks feel permanent but not eternal.
    const c = this.skidCtx;
    c.save();
    c.globalCompositeOperation = 'destination-out';
    c.fillStyle = 'rgba(0,0,0,0.012)';
    c.fillRect(0, 0, W, H);
    c.restore();
  }

  drawSkid(car, side, x, y) {
    const prev = car.skidPrev[side];
    car.skidPrev[side] = { x, y };
    if (!prev) return;
    const c = this.skidCtx;
    c.strokeStyle = 'rgba(28,22,18,0.5)';
    c.lineWidth = 4.6;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(prev.x, prev.y);
    c.lineTo(x, y);
    c.stroke();
  }

  // ---- race setup --------------------------------------------------------

  setupRace(trackIndex, mode) {
    this.trackIndex = trackIndex;
    this.track = getTrack(trackIndex);
    this.mode = mode;
    this.skidCtx.clearRect(0, 0, W, H);
    this.particles.length = 0;
    this.banner = null;
    this.paused = false;
    this.endTimer = -1;
    this.finishCounter = 0;
    this.raceTime = 0;
    this.lapStart = 0;
    this.playerBest = 0;
    this.playerLast = 0;
    this.prevLapsDone = 0;
    this.countSeen = Math.ceil(COUNTDOWN_S);
    if (mode === 'tt') {
      const solo = createCars(this.track)[2];
      const pose = this.track.startPose();
      solo.x = pose.x; solo.y = pose.y; solo.ang = pose.ang;
      solo.idx = this.track.nearest(pose.x, pose.y, -1).idx;
      solo.sCont = pose.s - this.track.length;
      solo.prevS = pose.s;
      solo.totalProg = solo.sCont;
      this.cars = [solo];
      this.tt = { ghost: null, rec: [], recT: 0, lapStart: 0, times: [], splitText: '', splitT: 0, splitGood: true };
    } else {
      this.cars = createCars(this.track);
      this.tt = null;
    }
    this.screen = 'countdown';
    this.countT = COUNTDOWN_S;
    this.sound.ensure();
    this.sound.engineStart();
  }

  startQuick(i) { this.champ = null; this.setupRace(i, 'quick'); }
  startTimeTrial(i) { this.champ = null; this.setupRace(i, 'tt'); }
  startChampionship() {
    this.champ = { leg: 0, points: [0, 0, 0, 0, 0, 0], legWinners: [] };
    this.setupRace(0, 'champ');
  }

  handleAction(action) {
    const [kind, arg] = action.split(':');
    if (kind === 'quick') this.startQuick(Number(arg));
    else if (kind === 'champ') this.startChampionship();
    else if (kind === 'tt') this.screen = 'ttselect';
    else if (kind === 'tttrack') this.startTimeTrial(Number(arg));
    else if (kind === 'title') { this.screen = 'title'; this.sound.engineStop(); }
    else if (kind === 'next') this.advance();
    this.sound.click();
  }

  // Enter on an end screen: podium/standings/champion move the flow on.
  advance() {
    if (this.screen === 'podium') {
      this.screen = 'title';
      this.sound.engineStop();
    } else if (this.screen === 'standings') {
      this.champ.leg += 1;
      this.setupRace(this.champ.leg, 'champ');
    } else if (this.screen === 'champion') {
      this.screen = 'title';
      this.sound.engineStop();
    } else if (this.screen === 'ttresults') {
      this.screen = 'title';
      this.sound.engineStop();
    }
  }

  finishRace() {
    const order = computePositions(this.cars);
    this.results = order;
    this.sound.engineSet(0, false, false);
    if (this.mode === 'champ') {
      for (const car of order) this.champ.points[car.id] += POINTS[car.pos - 1] ?? 0;
      this.champ.legWinners.push(order[0].def.name);
      this.screen = this.champ.leg >= trackCount() - 1 ? 'champion' : 'standings';
    } else if (this.mode === 'tt') {
      this.screen = 'ttresults';
    } else {
      this.screen = 'podium';
    }
    for (let i = 0; i < 26; i++) this.spawnConfetti();
  }

  // ---- per-step update -----------------------------------------------------

  update(dt) {
    // Global keys first.
    for (const code of this.input.consumePressed()) {
      if (code === 'KeyM') this.sound.setMuted(!this.sound.muted);
      else if (code === 'KeyP' && (this.screen === 'racing' || this.screen === 'countdown')) this.paused = !this.paused;
      else if (code === 'KeyR' && this.mode && this.screen !== 'title') this.setupRace(this.trackIndex, this.mode);
      else if (code === 'Enter' || code === 'Space') {
        if (['podium', 'standings', 'champion', 'ttresults'].includes(this.screen)) this.advance();
      } else if (this.screen === 'title') {
        if (code === 'Digit1') this.startQuick(0);
        else if (code === 'Digit2') this.startQuick(1);
        else if (code === 'Digit3') this.startQuick(2);
        else if (code === 'KeyC') this.startChampionship();
        else if (code === 'KeyT') this.screen = 'ttselect';
      } else if (this.screen === 'ttselect') {
        if (code === 'Digit1') this.startTimeTrial(0);
        else if (code === 'Digit2') this.startTimeTrial(1);
        else if (code === 'Digit3') this.startTimeTrial(2);
        else if (code === 'Escape' || code === 'Backspace') this.screen = 'title';
      }
    }
    for (const click of this.input.consumeClicks()) {
      this.sound.ensure();
      const hit = this.menuRects.find((r) => click.x >= r.x && click.x <= r.x + r.w && click.y >= r.y && click.y <= r.y + r.h);
      if (hit) this.handleAction(hit.action);
    }

    if (this.banner) {
      this.banner.t += dt;
      if (this.banner.t >= this.banner.max) this.banner = null;
    }
    this.updateParticles(dt);
    if (this.screen === 'podium' || this.screen === 'champion') {
      if (this.rng() > 0.55) this.spawnConfetti();
    }
    if (this.paused) return;

    if (this.screen === 'countdown') {
      this.countT -= dt;
      const seen = Math.ceil(this.countT);
      if (seen !== this.countSeen && seen >= 1) { this.countSeen = seen; this.sound.count(false); }
      if (this.countT <= 0) {
        this.screen = 'racing';
        this.banner = { text: 'GO!', sub: '', color: '#3fae5a', t: 0, max: 0.8 };
        this.sound.count(true);
      }
      return;
    }
    if (this.screen !== 'racing') return;

    this.raceTime += dt;
    const player = playerCar(this.cars) ?? this.cars[0];
    const touch = this.input.isTouchMode();
    this.fx.sandCap = touch ? PHYS.sandMaxTouch : PHYS.sandMax;

    for (const car of this.cars) {
      if (car.finished) continue;
      let ctrl;
      if (car.isPlayer && this.mode !== 'tt') {
        ctrl = this.autopilot
          ? aiControl(car, this.track, this.cars, car.totalProg)
          : {
              steer: this.input.playerSteer(dt, (car.vF ?? 0) / car.topSpeed),
              throttle: (this.input.keyGas() || this.input.touchGas() || touch) ? 1 : 0,
              brake: (this.input.keyBrake() || this.input.touchBrake()) ? 1 : 0,
            };
      } else if (car.isPlayer && this.mode === 'tt') {
        ctrl = this.autopilot
          ? aiControl(car, this.track, [car], car.totalProg)
          : {
              steer: this.input.playerSteer(dt, (car.vF ?? 0) / car.topSpeed),
              throttle: (this.input.keyGas() || this.input.touchGas() || touch) ? 1 : 0,
              brake: (this.input.keyBrake() || this.input.touchBrake()) ? 1 : 0,
            };
      } else {
        ctrl = aiControl(car, this.track, this.cars, player.totalProg);
      }
      stepCar(car, ctrl, dt, this.track, this.fx);
    }
    collideCars(this.cars, this.fx);
    const order = computePositions(this.cars);
    this.order = order;

    // Lap bookkeeping for the player (and the time-trial ghost/splits).
    const pc = this.mode === 'tt' ? this.cars[0] : player;
    if (pc.lapsDone > this.prevLapsDone) {
      const lapTime = this.raceTime - this.lapStart;
      this.playerLast = lapTime;
      if (!this.playerBest || lapTime < this.playerBest) this.playerBest = lapTime;
      this.lapStart = this.raceTime;
      this.prevLapsDone = pc.lapsDone;
      if (this.mode === 'tt' && this.tt) this.ttLapDone(lapTime);
      if (pc.lapsDone === LAPS - 1 && this.mode !== 'tt') {
        this.banner = { text: 'FINAL LAP', sub: '', color: '#f2b01e', t: 0, max: 1.6 };
        this.sound.lap();
      } else if (pc.lapsDone < LAPS) {
        this.sound.lap();
      }
    }
    if (this.mode === 'tt' && this.tt) {
      const tt = this.tt;
      tt.recT += dt;
      if (tt.recT >= 0.08) {
        tt.rec.push({ t: this.raceTime - tt.lapStart, x: pc.x, y: pc.y, ang: pc.ang });
        tt.recT = 0;
      }
      if (tt.splitT > 0) tt.splitT -= dt;
    }

    // Finishes.
    for (const car of this.cars) {
      if (!car.finished && car.lapsDone >= LAPS) {
        car.finished = true;
        car.finishTime = this.raceTime;
        car.finishOrder = ++this.finishCounter;
        if (car.isPlayer || this.mode === 'tt') this.sound.finish();
      }
    }
    const playerDone = this.mode === 'tt' ? this.cars[0].finished : player.finished;
    if (playerDone && this.endTimer < 0) this.endTimer = 1.3;
    if (this.endTimer > 0) {
      this.endTimer -= dt;
      if (this.endTimer <= 0) this.finishRace();
    }

    this.sound.engineSet(Math.min(1, Math.abs(pc.vF ?? 0) / pc.topSpeed), pc.offroad, true);
  }

  ttLapDone(lapTime) {
    const tt = this.tt;
    tt.times.push(lapTime);
    const prevBest = tt.ghost ? tt.ghost.lapTime : 0;
    if (!tt.ghost || lapTime < tt.ghost.lapTime) {
      tt.ghost = { lapTime, samples: tt.rec };
    }
    if (prevBest) {
      const delta = lapTime - prevBest;
      tt.splitText = `${delta <= 0 ? '−' : '+'}${Math.abs(delta).toFixed(2)} vs best lap`;
      tt.splitGood = delta <= 0;
      tt.splitT = 2.4;
      this.sound.split(delta <= 0);
    }
    tt.rec = [];
    tt.recT = 0;
    tt.lapStart = this.raceTime;
  }

  // Where the ghost car is at lap-time t (null when there is no ghost or
  // the ghost lap was quicker than t).
  ghostPose() {
    if (!this.tt || !this.tt.ghost) return null;
    const g = this.tt.ghost;
    const t = this.raceTime - this.tt.lapStart;
    if (t > g.lapTime || g.samples.length < 2) return null;
    const s = g.samples;
    let i = 0;
    while (i < s.length - 2 && s[i + 1].t < t) i++;
    const a = s[i], b = s[i + 1];
    const f = b.t > a.t ? (t - a.t) / (b.t - a.t) : 0;
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, ang: a.ang + (b.ang - a.ang) * f };
  }

  debugState() {
    const pc = this.cars[0] && (this.mode === 'tt' ? this.cars[0] : playerCar(this.cars));
    return {
      screen: this.screen,
      mode: this.mode,
      track: this.track ? this.track.name : '',
      paused: this.paused,
      raceTime: this.raceTime ?? 0,
      playerLap: pc ? Math.min(pc.lapsDone + 1, LAPS) : 0,
      playerLapsDone: pc ? pc.lapsDone : 0,
      playerPos: pc ? pc.pos : 0,
      playerProg: pc ? Math.round(pc.totalProg) : 0,
      trackLength: this.track ? Math.round(this.track.length) : 0,
      champLeg: this.champ ? this.champ.leg : -1,
      champPoints: this.champ ? [...this.champ.points] : [],
      ttTimes: this.tt ? [...this.tt.times] : [],
      carsFinished: this.cars.filter((c) => c.finished).length,
    };
  }
}
