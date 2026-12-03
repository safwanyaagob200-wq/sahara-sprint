// main.js — the Sahara Sprint app shell: canvas boot, the screen flow
// (title -> car select -> race -> results -> standings / podium), the
// championship bookkeeping, time-trial ghost recording, particle emission,
// sound wiring and the staged-screenshot entry point.

import { VIEW_W, VIEW_H, FONT_STACK, POINTS_TABLE } from './config.js';
import { TRACKS, pointAt } from './tracks.js';
import { CARS } from './cars.js';
import { createRace, raceResults, aiInputFor, gridPlace } from './race.js';
import { createInput } from './input.js';
import { createParticles } from './particles.js';
import { createSound } from './sound.js';
import { drawWorld, drawHUD, drawCarShape } from './render.js';
import { createSelect, selectMove, selectDigit, drawSelect } from './select.js';
import {
  drawTitle, drawResults, drawChampStandings, drawPodium,
} from './screens.js';
import { readShotRequest, stageShot } from './shots.js';
import { makeRng } from './random.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const input = createInput();
const particles = createParticles();
const sound = createSound();
const fxRng = makeRng(20261203);

const DUST_TINT = {
  dunes: '#cbb27f', canyon: '#bd7f4e', touge: '#5a7086', neon: '#3a3f66',
};

const G = {
  screen: 'title',
  menuIndex: 0,
  mode: 'champ', // champ | quick | tt
  select: createSelect(),
  selTrack: 0,
  playerCarDef: CARS[0],
  race: null,
  results: null,
  champ: null,
  podium: null,
  paused: false,
  goFlashUntil: 0,
  finishTimer: -1,
  tt: null,
  demo: null,
  time: 0,
  shotLabel: null,
  lastMuted: false,
};

// ------------------------------------------------------------ demo race

function makeDemo() {
  const rng = makeRng(777);
  G.demo = createRace({ track: TRACKS[0], playerCarDef: CARS[0], rng });
  G.demo.countdown = 0;
  G.demo.state = 'running';
}

function updateDemo(dt) {
  if (!G.demo || G.demo.state === 'finished') makeDemo();
  G.demo.update(dt, aiInputFor(G.demo, G.demo.player));
  G.demo.events.length = 0;
}

// ------------------------------------------------------------ race flow

function startRace(track, carDef, rng) {
  G.race = createRace({
    track, playerCarDef: carDef,
    rng: rng || makeRng((Math.random() * 1e9) | 0),
  });
  G.screen = 'race';
  G.paused = false;
  G.finishTimer = -1;
  particles.clear();
  if (G.mode === 'tt') {
    const p = G.race.player;
    G.race.cars = [p];
    gridPlace(track, p, 1);
    p.lap = 1;
    p.lapStart = 0;
    p.raceDist = Math.min(p.raceDist, 0);
    G.tt = { rec: [], ghost: null, recStart: 0 };
  }
}

function newChampionship() {
  G.champ = {
    legs: TRACKS,
    legIndex: 0,
    table: [],
  };
}

function applyPoints(results) {
  const table = G.champ.table;
  const findRow = (car) => {
    let row = table.find((r) => r.key === (car.isPlayer ? 'YOU' : car.driver.name));
    if (!row) {
      row = {
        key: car.isPlayer ? 'YOU' : car.driver.name,
        name: car.driver.name,
        nick: car.driver.nick,
        carName: car.carDef.name,
        body: car.carDef.body,
        isPlayer: car.isPlayer,
        carDef: car.carDef,
        driver: car.driver,
        points: 0,
      };
      table.push(row);
    }
    return row;
  };
  for (const r of results) findRow(r.car).points += POINTS_TABLE[r.place - 1];
}

function podiumFromTable() {
  const rows = [...G.champ.table].sort((a, b) => b.points - a.points);
  return rows.slice(0, 3).map((row) => ({
    carDef: row.carDef,
    driver: row.driver,
    isPlayer: row.isPlayer,
  }));
}

function showResults() {
  G.results = raceResults(G.race);
  if (G.mode === 'champ') applyPoints(G.results);
  G.screen = 'results';
  sound.engineStop();
}

function advanceFromResults() {
  if (G.mode === 'champ') {
    if (G.champ.legIndex < G.champ.legs.length - 1) {
      G.screen = 'standings';
    } else {
      const rows = [...G.champ.table].sort((a, b) => b.points - a.points);
      const winner = rows[0];
      G.podium = {
        top3: podiumFromTable(),
        opts: {
          title: 'SAHARA CUP CHAMPION',
          subtitle: winner.isPlayer
            ? 'YOU take the Cup — champion of the Golden Dunes'
            : `${winner.name} “${winner.nick}” takes the Cup`,
          footer: 'Press ENTER for the title screen',
        },
      };
      G.screen = 'podium';
    }
  } else {
    const top3 = G.results.slice(0, 3).map((r) => r.car);
    G.podium = {
      top3,
      opts: {
        title: 'PODIUM',
        subtitle: `${G.race.track.name} — ${G.race.track.sub}`,
        footer: 'Press ENTER for the title screen',
      },
    };
    G.screen = 'podium';
  }
}

function advanceFromStandings() {
  G.champ.legIndex += 1;
  startRace(G.champ.legs[G.champ.legIndex], G.playerCarDef);
}

// ------------------------------------------------------------ particles

function emitParticles(dt) {
  const race = G.race || G.demo;
  if (!race) return;
  const theme = race.track.theme;
  for (const car of race.cars) {
    const rearX = car.x - Math.cos(car.ang) * 16;
    const rearY = car.y - Math.sin(car.ang) * 16;
    const speed = Math.abs(car.speed);
    if (car.offTrack && speed > 70 && fxRng() < dt * 22) {
      particles.dust(rearX, rearY, fxRng, DUST_TINT[theme]);
    }
    if (car.drifting && fxRng() < dt * 34) {
      particles.smoke(rearX, rearY, fxRng);
    }
    if ((theme === 'touge' || theme === 'neon') && speed > 150 &&
      fxRng() < dt * 26) {
      particles.spray(rearX, rearY, car.ang, fxRng);
    }
    if (car.boosting && fxRng() < dt * 18) {
      particles.spark(rearX, rearY, fxRng);
    }
  }
}

// ------------------------------------------------------------ input

const navQueue = [];
window.addEventListener('keydown', (e) => {
  navQueue.push(e.key.toLowerCase());
  sound.unlock();
});
window.addEventListener('pointerdown', () => sound.unlock());

function handleNav() {
  while (navQueue.length) {
    const k = navQueue.shift();
    if (G.screen === 'title') {
      if (k === 'arrowup' || k === 'w') G.menuIndex = (G.menuIndex + 2) % 3;
      if (k === 'arrowdown' || k === 's') G.menuIndex = (G.menuIndex + 1) % 3;
      if (k === 'enter') {
        G.mode = ['champ', 'quick', 'tt'][G.menuIndex];
        if (G.mode === 'champ') newChampionship();
        G.screen = 'select';
      }
    } else if (G.screen === 'select') {
      if (k === 'arrowleft' || k === 'a') selectMove(G.select, -1, 0);
      if (k === 'arrowright' || k === 'd') selectMove(G.select, 1, 0);
      if (k === 'arrowup' || k === 'w') selectMove(G.select, 0, -1);
      if (k === 'arrowdown' || k === 's') selectMove(G.select, 0, 1);
      if (k >= '1' && k <= '9') selectDigit(G.select, Number(k));
      if ((k === ',' || k === '.') && G.mode !== 'champ') {
        G.selTrack = (G.selTrack + (k === '.' ? 1 : 3)) % TRACKS.length;
      }
      if (k === 'enter') {
        G.playerCarDef = CARS[G.select.index];
        const track = G.mode === 'champ'
          ? G.champ.legs[G.champ.legIndex]
          : TRACKS[G.selTrack];
        startRace(track, G.playerCarDef);
      }
      if (k === 'escape') G.screen = 'title';
    } else if (G.screen === 'results' && k === 'enter') {
      advanceFromResults();
    } else if (G.screen === 'standings' && k === 'enter') {
      advanceFromStandings();
    } else if (G.screen === 'podium' && k === 'enter') {
      G.screen = 'title';
    }
  }
}

// ------------------------------------------------------------ race tick

function consumeEvents() {
  const race = G.race;
  for (const ev of race.events) {
    if (ev === 'count') sound.countBeep(false);
    else if (ev === 'go') {
      sound.countBeep(true);
      G.goFlashUntil = G.time + 0.7;
    } else if (ev === 'lap') sound.lapBeep();
    else if (ev === 'nearmiss') sound.nearMiss();
    else if (ev === 'draft') sound.draftOn();
    else if (ev === 'playerFinish') {
      sound.jingle();
      G.finishTimer = 1.8;
    }
  }
  race.events.length = 0;
}

function updateRace(dt) {
  const race = G.race;
  if (input.take('pause') && race.state === 'running') {
    G.paused = !G.paused;
  }
  if (input.take('restart')) {
    startRace(race.track, G.playerCarDef);
    return;
  }
  if (G.paused) return;

  const playerInput = input.poll();
  race.update(dt, playerInput);
  consumeEvents();
  emitParticles(dt);
  particles.update(dt);

  // Time-trial ghost recording.
  if (G.mode === 'tt' && G.tt && race.state === 'running') {
    const p = race.player;
    G.tt.rec.push({ t: race.time - G.tt.recStart, x: p.x, y: p.y, ang: p.ang });
    if (p.lapTimes.length > (G.tt.lapsSeen || 0)) {
      G.tt.lapsSeen = p.lapTimes.length;
      const lapTime = p.lapTimes[p.lapTimes.length - 1];
      if (!G.tt.ghost || lapTime < G.tt.ghost.time) {
        G.tt.ghost = { time: lapTime, samples: G.tt.rec };
      }
      G.tt.rec = [];
      G.tt.recStart = race.time;
    }
  }

  const ratio = Math.abs(race.player.speed) / race.player.perf.topSpeed;
  sound.engine(ratio, race.player.boosting);

  if (G.finishTimer > 0) {
    G.finishTimer -= dt;
    if (G.finishTimer <= 0) showResults();
  }
}

function drawGhost() {
  const tt = G.tt;
  if (!tt || !tt.ghost || G.mode !== 'tt') return;
  const race = G.race;
  const t = race.time - tt.recStart;
  const samples = tt.ghost.samples;
  let lo = 0;
  let hi = samples.length - 1;
  if (t < 0 || samples.length === 0) return;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (samples[mid].t < t) lo = mid + 1;
    else hi = mid;
  }
  const s = samples[Math.min(lo, samples.length - 1)];
  ctx.save();
  ctx.globalAlpha = 0.42;
  ctx.translate(s.x, s.y);
  ctx.rotate(s.ang);
  drawCarShape(ctx, race.player.carDef, 1, {});
  ctx.restore();
}

// ------------------------------------------------------------ drawing

function eventLabel() {
  if (G.shotLabel) return G.shotLabel;
  const race = G.race;
  if (!race) return '';
  const name = race.track.name.toUpperCase();
  if (G.mode === 'champ' && G.champ) {
    const leg = G.champ.legIndex + 1;
    return `LEG ${leg} · ${name}${leg === 4 ? ' — FINAL' : ''}`;
  }
  if (G.mode === 'tt') return `TIME TRIAL · ${name}`;
  return `QUICK RACE · ${name}`;
}

function drawFrame() {
  const tNow = G.time;
  if (G.screen === 'title' || G.screen === 'select') {
    if (G.demo && G.screen === 'title') {
      drawWorld(ctx, G.demo, particles, tNow);
      ctx.fillStyle = G.screen === 'title'
        ? 'rgba(8, 10, 24, 0.52)' : 'rgba(8, 10, 24, 0.6)';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    } else {
      ctx.fillStyle = '#131a33';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
    if (G.screen === 'title') drawTitle(ctx, G.menuIndex, tNow);
    else {
      drawSelect(ctx, G.select, tNow);
      if (G.mode !== 'champ') {
        ctx.textAlign = 'center';
        ctx.font = `bold 15px ${FONT_STACK}`;
        ctx.fillStyle = '#ffd94d';
        ctx.fillText(
          `TRACK: ${TRACKS[G.selTrack].name} — press , or . to change`,
          VIEW_W / 2, VIEW_H - 14);
      }
    }
    return;
  }
  if (G.screen === 'race') {
    drawWorld(ctx, G.race, particles, tNow);
    drawGhost();
    drawHUD(ctx, G.race, {
      eventLabel: eventLabel(),
      tNow,
      showGo: G.time < G.goFlashUntil,
    });
    if (G.paused) {
      ctx.fillStyle = 'rgba(6, 8, 18, 0.55)';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      ctx.textAlign = 'center';
      ctx.font = `bold 54px ${FONT_STACK}`;
      ctx.fillStyle = '#ffffff';
      ctx.fillText('PAUSED', VIEW_W / 2, VIEW_H / 2);
      ctx.font = `16px ${FONT_STACK}`;
      ctx.fillText('P to resume · R to restart', VIEW_W / 2, VIEW_H / 2 + 34);
    }
    if (input.state.touchMode) drawTouchButtons();
    return;
  }
  if (G.screen === 'results') {
    drawResults(ctx, G.race, G.results, {
      points: G.mode === 'champ',
      footer: G.mode === 'champ'
        ? 'Press ENTER for the standings'
        : 'Press ENTER for the podium',
    });
    return;
  }
  if (G.screen === 'standings') {
    drawChampStandings(ctx, G.champ, G.champ.legIndex + 1);
    return;
  }
  if (G.screen === 'podium') {
    drawPodium(ctx, G.podium.top3, G.podium.opts);
    particles.draw(ctx);
  }
}

function drawTouchButtons() {
  ctx.save();
  ctx.globalAlpha = 0.5;
  ctx.fillStyle = '#1b1e30';
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  for (const [x, y, label] of [
    [VIEW_W - 120, VIEW_H - 84, 'BOOST'],
    [36, VIEW_H - 84, 'BRAKE'],
    [VIEW_W - 250, VIEW_H - 84, 'GAS'],
  ]) {
    ctx.beginPath();
    ctx.roundRect(x, y, 96, 58, 12);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 14px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.fillText(label, x + 48, y + 35);
    ctx.fillStyle = '#1b1e30';
  }
  ctx.restore();
}

// Touch zones line up with the drawn buttons (in client pixels the canvas
// fills the window, and the stage is 1280x720, so scale from the window).
function bindTouchZones() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const sx = w / VIEW_W;
  const sy = h / VIEW_H;
  input.bindTouch(canvas, [
    { id: 'boost', x: (VIEW_W - 120) * sx, y: (VIEW_H - 84) * sy, w: 96 * sx, h: 58 * sy },
    { id: 'brake', x: 36 * sx, y: (VIEW_H - 84) * sy, w: 96 * sx, h: 58 * sy },
    { id: 'gas', x: (VIEW_W - 250) * sx, y: (VIEW_H - 84) * sy, w: 96 * sx, h: 58 * sy },
  ]);
}

// ------------------------------------------------------------ boot

const api = {
  particles,
  helpers: { pointAt },
  emitParticles,
  startRaceDirect({ track, carDef, rng, label }) {
    G.mode = 'champ';
    G.shotLabel = label || null;
    startRace(track, carDef, rng);
    return G.race;
  },
  showSelect(index) {
    G.select.index = index;
    G.screen = 'select';
  },
  showPodium(top3, opts) {
    G.podium = { top3, opts };
    G.screen = 'podium';
  },
  freeze() {
    G.time = 1.7;
    drawFrame();
    window.__shotReady = true;
  },
};

window.__SS = {
  getState() {
    const race = G.race;
    return {
      screen: G.screen,
      mode: G.mode,
      touchMode: input.state.touchMode,
      race: race ? {
        state: race.state,
        track: race.track.id,
        playerPlace: race.player.place || null,
        playerLap: race.player.lap,
        playerFinished: race.player.finished,
        playerDist: Math.round(race.player.raceDist),
        drafting: race.player.drafting,
        boost: Math.round(race.player.boost),
        cars: race.cars.length,
        playerX: Math.round(race.player.x),
        playerY: Math.round(race.player.y),
        playerAng: race.player.ang,
        playerSpeed: Math.round(race.player.speed),
        playerLat: Math.round(race.player.lat || 0),
        driftScore: Math.round(race.player.driftScore),
        standings: (race.standings || []).map((c) => ({
          name: c.isPlayer ? 'YOU' : c.driver.nick,
          gap: c.gapAhead == null ? null : Math.round(c.gapAhead * 10) / 10,
        })),
      } : null,
      champ: G.champ ? { legIndex: G.champ.legIndex } : null,
    };
  },
  api,
};

makeDemo();
bindTouchZones();
window.addEventListener('resize', bindTouchZones);

const shotReq = readShotRequest();
if (shotReq && stageShot(api, shotReq)) {
  // Frozen single frame; the capture script reads window.__shotReady.
} else {
  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(0.033, (now - last) / 1000);
    last = now;
    G.time += dt;
    if (input.state.muted !== G.lastMuted) {
      G.lastMuted = input.state.muted;
      sound.setMuted(G.lastMuted);
    }
    handleNav();
    if (G.screen === 'title' || G.screen === 'select') {
      updateDemo(dt);
      emitParticles(dt);
      particles.update(dt);
    } else if (G.screen === 'race') {
      updateRace(dt);
    } else if (G.screen === 'podium') {
      if (fxRng() < 0.5) {
        particles.confetti(fxRng() * VIEW_W, -12, fxRng);
      }
      particles.update(dt);
    }
    drawFrame();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
