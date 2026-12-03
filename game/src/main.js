// Sahara Sprint — boot and game flow. Owns the screen state machine
// (title → track pick → car select → race → results / standings /
// podium), the fixed-step loop, race side-effects (skid stamps, dust,
// smoke, sparks, engine note) and the staged ?shot= scenes.

import { FIXED_DT, VIEW_H, VIEW_W } from './config.js';
import { aiControl, carById } from './cars.js';
import { createInput } from './input.js';
import { Particles, makeRain, makeSkidLayer } from './particles.js';
import { clamp } from './random.js';
import {
  createChampionship, createRace, fmtTime, ghostPose, positions, recordLeg, standings, updateRace,
} from './race.js';
import { drawHUD, drawTouchDeck, drawWorld } from './render.js';
import {
  drawPodium, drawRaceResults, drawStandings, drawTitle, drawTrackSelect,
  MENU_ITEMS, trackCardAt,
} from './screens.js';
import { cardAt, drawSelect, moveSelection } from './select.js';
import { Sound } from './sound.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const input = createInput(canvas);
const sound = new Sound();
const particles = new Particles();
const skids = makeSkidLayer();

const game = {
  screen: 'title',
  time: 0,
  menuIndex: 0,
  mode: 'quick',
  trackSel: 0,
  carSel: 0,
  race: null,
  champ: null,
  resultsOrder: null,
  podiumData: null,
  paused: false,
  particles,
  rain: null,
  rainTrackId: null,
  podiumT: 0,
  lastClickCard: -1,
  bot: false,
};
window.__game = game;

window.addEventListener('keydown', () => sound.unlock());
window.addEventListener('pointerdown', () => sound.unlock());

function currentTrackId() {
  if (game.mode === 'championship') return game.champ.legs[game.champ.legIndex];
  return ['touge', 'dunes', 'neon', 'canyon'][game.trackSel] ?? 'dunes';
}

function startRace() {
  const playerDef = carById(['falcon', 'viper', 'runner', 'sirocco', 'mirage', 'nomad', 'sandstorm', 'barong', 'komodo'][game.carSel]);
  if (game.mode === 'championship' && !game.champ) {
    game.champ = createChampionship(playerDef);
  }
  const legIndex = game.mode === 'championship' ? game.champ.legIndex : 0;
  game.race = createRace({
    mode: game.mode,
    trackId: currentTrackId(),
    playerDef,
    seed: 7,
    legIndex,
  });
  skids.clear();
  particles.list.length = 0;
  game.paused = false;
  game.screen = 'race';
}

function finishRace() {
  const race = game.race;
  const order = positions(race);
  game.resultsOrder = order;
  if (game.mode === 'championship') {
    recordLeg(game.champ, race);
    sound.finishJingle();
    if (game.champ.done) {
      const table = standings(game.champ);
      game.podiumData = {
        title: 'SAHARA CUP CHAMPION',
        subtitle: `${table[0].def.name} takes the crown`,
        topDefs: table.slice(0, 3).map((r) => r.def),
        rows: table.map((r) => ({
          id: r.def.id, color: r.def.body,
          name: r.def.name + (r.def.id === game.champ.playerDef.id ? ' (YOU)' : ''),
          value: `${r.pts} PTS`,
        })),
        playerId: game.champ.playerDef.id,
      };
      game.screen = 'podium';
      game.podiumT = 0;
    } else {
      game.screen = 'standings';
    }
  } else if (game.mode === 'quick') {
    sound.finishJingle();
    game.podiumData = {
      title: order[0].isPlayer ? 'VICTORY PODIUM' : 'RACE PODIUM',
      subtitle: `${race.track.name} · ${race.track.sub}`,
      topDefs: order.slice(0, 3).map((c) => c.def),
      rows: order.map((car) => ({
        id: car.def.id, color: car.def.body,
        name: car.def.name + (car.isPlayer ? ' (YOU)' : ''),
        value: car.finished ? fmtTime(car.finishTime) : 'DNF',
      })),
      playerId: race.player.def.id,
    };
    game.screen = 'podium';
    game.podiumT = 0;
  } else {
    game.screen = 'results';
  }
}

function handlePresses() {
  const scr = game.screen;
  if (input.take('mute')) sound.toggleMute();

  if (scr === 'title') {
    if (input.take('up')) game.menuIndex = (game.menuIndex + MENU_ITEMS.length - 1) % MENU_ITEMS.length;
    if (input.take('down')) game.menuIndex = (game.menuIndex + 1) % MENU_ITEMS.length;
    if (input.take('confirm')) {
      game.mode = ['quick', 'championship', 'timetrial'][game.menuIndex];
      game.champ = null;
      game.screen = game.mode === 'championship' ? 'select' : 'tracks';
    }
  } else if (scr === 'tracks') {
    if (input.take('left')) game.trackSel = (game.trackSel + 3) % 4;
    if (input.take('right')) game.trackSel = (game.trackSel + 1) % 4;
    if (input.take('back')) game.screen = 'title';
    if (input.take('confirm')) game.screen = 'select';
  } else if (scr === 'select') {
    if (input.take('left')) game.carSel = moveSelection(game.carSel, -1, 0);
    if (input.take('right')) game.carSel = moveSelection(game.carSel, 1, 0);
    if (input.take('up')) game.carSel = moveSelection(game.carSel, 0, -1);
    if (input.take('down')) game.carSel = moveSelection(game.carSel, 0, 1);
    if (input.take('back')) game.screen = game.mode === 'championship' ? 'title' : 'tracks';
    if (input.take('confirm')) startRace();
  } else if (scr === 'race') {
    if (input.take('pause')) game.paused = !game.paused;
    if (input.take('restart') && game.race) {
      const { mode, track, legIndex } = game.race;
      game.race = createRace({ mode, trackId: track.id, playerDef: game.race.player.def, seed: 7, legIndex });
      skids.clear();
      game.paused = false;
    }
  } else if (scr === 'results' || scr === 'podium') {
    if (input.take('confirm')) {
      game.screen = 'title';
      game.champ = null;
    }
  } else if (scr === 'standings') {
    if (input.take('confirm')) startRace();
  }
  input.clearPresses();
}

function handleClicks() {
  while (input.clicks.length) {
    const click = input.clicks.shift();
    if (game.screen === 'tracks') {
      const i = trackCardAt(click.x, click.y);
      if (i >= 0) {
        if (i === game.trackSel) game.screen = 'select';
        game.trackSel = i;
      }
    } else if (game.screen === 'select') {
      const i = cardAt(click.x, click.y);
      if (i >= 0) {
        if (i === game.carSel) startRace();
        else game.carSel = i;
      }
    } else if (game.screen === 'title') {
      MENU_ITEMS.forEach((_, i) => {
        const y = 320 + i * 74;
        if (click.y > y - 40 && click.y < y + 26 && Math.abs(click.x - VIEW_W / 2) < 230) {
          game.menuIndex = i;
          game.mode = ['quick', 'championship', 'timetrial'][i];
          game.champ = null;
          game.screen = game.mode === 'championship' ? 'select' : 'tracks';
        }
      });
    }
  }
}

function raceSideEffects(race, ev, dt) {
  for (const car of race.cars) {
    const rearX = car.x - Math.cos(car.ang) * 12;
    const rearY = car.y - Math.sin(car.ang) * 12;
    if ((car.drifting || (car.offroad && Math.abs(car.f) > 90)) && Math.abs(car.f) > 55) {
      for (const s of [-1, 1]) {
        skids.stamp(
          rearX + Math.cos(car.ang + Math.PI / 2) * 7.5 * s,
          rearY + Math.sin(car.ang + Math.PI / 2) * 7.5 * s,
          car.ang, clamp(Math.abs(car.slip) / 130, 0.3, 1),
        );
      }
      if (car.drifting && Math.random() < 0.75) particles.smoke(rearX, rearY, car.vx, car.vy);
      if (Math.random() < 0.8) particles.dust(rearX, rearY, car.vx, car.vy, race.track.wet);
    }
    if (car.boosting && Math.random() < 0.7) particles.streak(car.x, car.y, car.ang);
  }
  for (const b of ev.bumps) {
    particles.sparks(b.x, b.y, b.hard);
    sound.bump(b.hard);
  }
  if (ev.nearMiss) sound.whoosh();
  if (ev.lap) sound.lapJingle();
  if (ev.finished) sound.finishJingle();
  skids.fade();
}

let accumulator = 0;
let lastTs = 0;

function frame(ts) {
  requestAnimationFrame(frame);
  const dtReal = Math.min(0.1, (ts - lastTs) / 1000 || 0.016);
  lastTs = ts;
  game.time += dtReal;

  handlePresses();
  handleClicks();

  const shotMode = game.shotMode;
  if (game.screen === 'race' && game.race && !game.paused && !shotMode) {
    accumulator += dtReal;
    let steps = 0;
    while (accumulator >= FIXED_DT && steps < 5) {
      const race = game.race;
      const p = race.player;
      const axes = input.axes(FIXED_DT, Math.abs(p.f) / p.phys.topSpeed, race.state === 'run');
      let ctrl = axes;
      if (game.bot) ctrl = aiControl(p, race.track, race.cars, p.prog, race.time);
      const ev = updateRace(race, ctrl, FIXED_DT, sound);
      raceSideEffects(race, ev, FIXED_DT);
      if (race.state === 'done' && race.doneT > 1.5) {
        finishRace();
        break;
      }
      accumulator -= FIXED_DT;
      steps++;
    }
    if (steps === 5) accumulator = 0;
  }

  particles.update(shotMode ? 0 : dtReal);
  if (game.screen === 'podium') {
    game.podiumT += dtReal;
    if (Math.random() < dtReal * 1.6) particles.confetti(640, 120, Math.random);
  }

  draw();
  sound.engine(game.screen === 'race' && game.race && !game.paused,
    game.race ? Math.abs(game.race.player.f) / game.race.player.phys.topSpeed : 0);
}

function draw() {
  const scr = game.screen;
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  if (scr === 'title') {
    drawTitle(ctx, game.menuIndex, game.time);
  } else if (scr === 'tracks') {
    drawTrackSelect(ctx, game.trackSel, game.mode === 'timetrial' ? 'TIME TRIAL — CHOOSE TRACK' : 'QUICK RACE — CHOOSE TRACK');
  } else if (scr === 'select') {
    drawSelect(ctx, game.carSel, game.time);
  } else if (scr === 'race' && game.race) {
    const race = game.race;
    if (game.rainTrackId !== race.track.id) {
      game.rainTrackId = race.track.id;
      game.rain = race.track.rain ? makeRain(race.track.length | 0) : null;
    }
    if (game.rain && !game.shotMode) game.rain.update(1 / 60);
    drawWorld(ctx, race, {
      skids, particles,
      rain: game.rain,
      ghost: race.mode === 'timetrial' ? ghostPose(race) : null,
      time: game.time,
    });
    drawHUD(ctx, race, { muted: sound.muted, touchMode: input.touchMode });
    if (input.touchMode && race.state === 'run') drawTouchDeck(ctx, input);
    if (game.paused) {
      ctx.fillStyle = 'rgba(5,8,14,0.6)';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      ctx.fillStyle = '#f5f0e6';
      ctx.font = '800 44px "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('PAUSED', VIEW_W / 2, VIEW_H / 2);
    }
  } else if (scr === 'results' && game.race) {
    drawRaceResults(ctx, game.race, game.resultsOrder, game.race.driftScore);
  } else if (scr === 'standings' && game.champ) {
    drawStandings(ctx, game.champ, game.resultsOrder);
  } else if (scr === 'podium' && game.podiumData) {
    drawPodium(ctx, game.podiumData);
    particles.draw(ctx);
  }
}

// ---- boot -----------------------------------------------------------------

const params = new URLSearchParams(location.search);
if (params.get('bot') === '1') game.bot = true;
const shotName = params.get('shot');
if (shotName) {
  game.shotMode = true;
  applyShot(game, shotName, Number(params.get('seed') ?? 7));
  // Advance weather/particles a beat so the still feels alive, then draw.
  if (game.race && game.race.track.rain) {
    game.rain = makeRain(game.race.track.length | 0);
    game.rainTrackId = game.race.track.id;
    game.rain.update(0.9);
  }
  requestAnimationFrame(() => {
    draw();
    window.__shotReady = true;
  });
}
requestAnimationFrame(frame);
