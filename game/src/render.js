// Sahara Sprint — rendering: pre-painted track backdrops, cars, effects,
// HUD and every screen (title, countdown, results, standings, champion).
//
// Each track is painted once into an offscreen canvas (sand, road, kerbs,
// scenery, grandstand, gantry). A frame then costs one drawImage plus the
// dynamic layer: skid marks, dust, headlight cones, cars and panels.

import { CAR_LEN, CAR_WID, KMH, LAPS, POINTS, ROAD_HALF, VIEW_H, VIEW_W } from './config.js';
import { TRACKS, pointAt } from './tracks.js';
import { fmtTime } from './race.js';
import { clamp, wrapAngle } from './cars.js';

// Deterministic 0..1 hash for crowd dots and texture speckle.
function hash(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, font, color, align = 'left', alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
  ctx.restore();
}

function panel(ctx, x, y, w, h, alpha = 0.78) {
  ctx.save();
  ctx.fillStyle = `rgba(18, 12, 6, ${alpha})`;
  rr(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(245, 185, 33, 0.5)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}

// ---------------------------------------------------------------- backdrop

function paintBackdrop(track) {
  const cv = document.createElement('canvas');
  cv.width = VIEW_W;
  cv.height = VIEW_H;
  const g = cv.getContext('2d');
  const pal = track.palette;

  g.fillStyle = pal.sand;
  g.fillRect(0, 0, VIEW_W, VIEW_H);

  // Dune shading blobs (under everything).
  for (const d of track.decor) {
    if (d.kind !== 'dune') continue;
    g.save();
    g.translate(d.x, d.y);
    g.rotate(d.rot);
    g.fillStyle = d.v === 0 ? pal.sandDark : pal.sandLight;
    g.globalAlpha = 0.35;
    g.beginPath();
    g.ellipse(0, 0, d.s, d.s * 0.36, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }
  // Scrub speckle.
  g.fillStyle = pal.scrub;
  for (let i = 0; i < 260; i++) {
    const x = hash(i * 3 + track.seed) * VIEW_W;
    const y = hash(i * 7 + track.seed * 2) * VIEW_H;
    g.globalAlpha = 0.12 + hash(i) * 0.15;
    g.beginPath();
    g.ellipse(x, y, 5 + hash(i * 13) * 16, 3 + hash(i * 17) * 7, hash(i * 19) * 3, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;

  // Oasis pond, under the road.
  if (track.pond) {
    const p = track.pond;
    g.fillStyle = pal.water;
    g.beginPath();
    g.ellipse(p.x, p.y, p.rx, p.ry, 0.2, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = pal.waterGlint;
    g.globalAlpha = 0.75;
    g.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      g.beginPath();
      g.ellipse(p.x, p.y, p.rx * (0.45 + i * 0.18), p.ry * (0.45 + i * 0.18), 0.2, Math.PI * (0.15 + i * 0.2), Math.PI * (0.55 + i * 0.2));
      g.stroke();
    }
    g.globalAlpha = 1;
  }

  // Road: shoulder pass, then asphalt pass, both along the centreline.
  const path = new Path2D();
  track.samples.forEach((s, i) => {
    if (i === 0) path.moveTo(s.x, s.y);
    else path.lineTo(s.x, s.y);
  });
  path.closePath();
  g.lineJoin = 'round';
  g.strokeStyle = pal.roadEdge;
  g.lineWidth = ROAD_HALF * 2 + 13;
  g.stroke(path);
  g.strokeStyle = pal.road;
  g.lineWidth = ROAD_HALF * 2;
  g.stroke(path);

  // Kerbs: alternating segments on both edges.
  const segLen = 24;
  for (let s = 0; s < track.length; s += segLen) {
    const a = pointAt(track, s);
    const b = pointAt(track, s + segLen * 0.96);
    g.strokeStyle = Math.floor(s / segLen) % 2 === 0 ? pal.kerbA : pal.kerbB;
    g.lineWidth = 6;
    for (const side of [-1, 1]) {
      g.beginPath();
      g.moveTo(a.x + -a.dy * side * (ROAD_HALF - 2), a.y + a.dx * side * (ROAD_HALF - 2));
      g.lineTo(b.x + -b.dy * side * (ROAD_HALF - 2), b.y + b.dx * side * (ROAD_HALF - 2));
      g.stroke();
    }
  }
  // Faint centre dashes.
  g.strokeStyle = pal.dusk ? 'rgba(230,220,255,0.20)' : 'rgba(255,255,255,0.28)';
  g.lineWidth = 3;
  g.setLineDash([18, 30]);
  g.beginPath();
  track.samples.forEach((s, i) => {
    if (i === 0) g.moveTo(s.x, s.y);
    else g.lineTo(s.x, s.y);
  });
  g.closePath();
  g.stroke();
  g.setLineDash([]);

  // Checkered start line.
  const st = pointAt(track, 0);
  g.save();
  g.translate(st.x, st.y);
  g.rotate(Math.atan2(st.dy, st.dx));
  const sq = (ROAD_HALF * 2) / 8;
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 8; c++) {
      g.fillStyle = (r + c) % 2 === 0 ? '#151515' : '#f5f5f5';
      g.fillRect(-sq + r * sq, -ROAD_HALF + c * sq, sq, sq);
    }
  }
  g.restore();

  // Scenery.
  for (const d of track.decor) {
    if (d.kind === 'dune') continue;
    if (d.kind === 'cactus') drawCactus(g, d, pal);
    else if (d.kind === 'rock') drawRock(g, d);
    else if (d.kind === 'palm') drawPalm(g, d, pal);
    else if (d.kind === 'tyres') drawTyres(g, d, pal);
    else if (d.kind === 'banner') drawBanner(g, d);
  }

  drawGrandstand(g, track);
  drawGantry(g, track);

  if (pal.dusk) {
    const grad = g.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.36, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.95);
    grad.addColorStop(0, 'rgba(30, 10, 50, 0)');
    grad.addColorStop(1, 'rgba(30, 10, 50, 0.42)');
    g.fillStyle = grad;
    g.fillRect(0, 0, VIEW_W, VIEW_H);
    g.fillStyle = 'rgba(255, 120, 60, 0.05)';
    g.fillRect(0, 0, VIEW_W, VIEW_H);
  }
  return cv;
}

function drawCactus(g, d, pal) {
  g.save();
  g.translate(d.x, d.y);
  g.scale(d.s, d.s);
  g.fillStyle = pal.dusk ? '#2c5d3a' : '#3e7d44';
  g.beginPath();
  g.ellipse(0, 0, 5, 11, 0, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.ellipse(-8, -3, 3, 6, 0.5, 0, Math.PI * 2);
  g.ellipse(8, -5, 3, 7, -0.5, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = 'rgba(0,0,0,0.18)';
  g.beginPath();
  g.ellipse(2, 10, 8, 2.6, 0, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

function drawRock(g, d) {
  g.save();
  g.translate(d.x, d.y);
  g.rotate(d.rot);
  g.scale(d.s, d.s);
  g.fillStyle = '#8d8172';
  g.beginPath();
  const n = 6;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const r = 7 + hash(d.x + i * 31) * 6;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r * 0.72;
    if (i === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  g.closePath();
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.16)';
  g.beginPath();
  g.ellipse(-3, -3, 4.5, 2.6, -0.5, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

function drawPalm(g, d, pal) {
  g.save();
  g.translate(d.x, d.y);
  g.scale(d.s, d.s);
  g.fillStyle = 'rgba(0,0,0,0.20)';
  g.beginPath();
  g.ellipse(4, 5, 13, 4.5, 0.4, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#7a5a38';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(0, 6);
  g.quadraticCurveTo(2, -2, 4, -9);
  g.stroke();
  g.strokeStyle = pal.dusk ? '#2c5d3a' : '#3f8a4c';
  g.lineWidth = 2.4;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + d.rot;
    g.beginPath();
    g.moveTo(4, -9);
    g.quadraticCurveTo(4 + Math.cos(a) * 9, -13 + Math.sin(a) * 3, 4 + Math.cos(a) * 15, -8 + Math.sin(a) * 6);
    g.stroke();
  }
  g.restore();
}

function drawTyres(g, d, pal) {
  g.save();
  g.translate(d.x, d.y);
  g.rotate(d.rot);
  g.scale(d.s, d.s);
  // A top-down cluster of tyre rings, the top one painted kerb-red.
  const ring = (x, y, color) => {
    g.strokeStyle = color;
    g.lineWidth = 4.6;
    g.beginPath();
    g.arc(x, y, 5.4, 0, Math.PI * 2);
    g.stroke();
  };
  ring(-5.5, 2.5, '#2e2c30');
  ring(5.5, 2.5, '#2e2c30');
  ring(0, -3.5, pal.kerbA);
  g.restore();
}

const BANNER_COLORS = ['#f5b921', '#e33e2b', '#2b7fe3'];
function drawBanner(g, d) {
  g.save();
  g.translate(d.x, d.y);
  g.rotate(d.rot);
  g.strokeStyle = '#5a4632';
  g.lineWidth = 2.4;
  g.beginPath();
  g.moveTo(0, -10);
  g.lineTo(0, 10);
  g.stroke();
  g.fillStyle = BANNER_COLORS[d.v % BANNER_COLORS.length];
  g.beginPath();
  g.moveTo(0, -10);
  g.lineTo(17, -6.5);
  g.lineTo(0, -3);
  g.closePath();
  g.fill();
  g.restore();
}

function drawGrandstand(g, track) {
  const gs = track.grandstand;
  g.save();
  g.translate(gs.x, gs.y);
  g.rotate(gs.angle);
  // Shadow and base.
  g.fillStyle = 'rgba(0,0,0,0.22)';
  rr(g, -66, -26, 140, 62, 6);
  g.fill();
  g.fillStyle = '#6e5136';
  rr(g, -70, -30, 140, 58, 6);
  g.fill();
  // Crowd: rows of coloured dots.
  const crowd = ['#e33e2b', '#2b7fe3', '#f5b921', '#37b24d', '#f3efe4', '#9775fa'];
  for (let row = 0; row < 5; row++) {
    for (let i = 0; i < 26; i++) {
      const h = hash(gs.x * 3 + row * 57 + i * 131);
      g.fillStyle = crowd[Math.floor(h * crowd.length)];
      g.beginPath();
      g.arc(-60 + i * 4.7, -20 + row * 8.4, 1.9, 0, Math.PI * 2);
      g.fill();
    }
  }
  // Roof.
  g.fillStyle = '#a33327';
  rr(g, -76, -40, 152, 12, 4);
  g.fill();
  g.fillStyle = '#f5b921';
  g.fillRect(-76, -29.5, 152, 2.4);
  g.restore();
}

function drawGantry(g, track) {
  const gt = track.gantry;
  const nx = -gt.dy;
  const ny = gt.dx;
  const span = ROAD_HALF + 12;
  g.save();
  g.strokeStyle = '#3c3630';
  g.lineWidth = 6;
  for (const side of [-1, 1]) {
    g.beginPath();
    g.moveTo(gt.x + nx * side * span, gt.y + ny * side * span);
    g.lineTo(gt.x + nx * side * span, gt.y + ny * side * span - 0); // posts are points top-down; draw as pads
    g.stroke();
    g.fillStyle = '#3c3630';
    g.beginPath();
    g.arc(gt.x + nx * side * span, gt.y + ny * side * span, 6, 0, Math.PI * 2);
    g.fill();
  }
  // The banner beam across the road.
  g.translate(gt.x, gt.y);
  g.rotate(Math.atan2(gt.dy, gt.dx));
  g.fillStyle = '#241a10';
  g.fillRect(-4, -span, 9, span * 2);
  g.fillStyle = '#f5b921';
  g.fillRect(-4, -span, 9, 5);
  g.fillRect(-4, span - 5, 9, 5);
  g.save();
  g.rotate(Math.PI / 2);
  text(g, 'SAHARA SPRINT', 0, 0, 'bold 13px system-ui, sans-serif', '#ffe9b0', 'center');
  g.restore();
  g.restore();
}

// ------------------------------------------------------------------- cars

function drawCar(g, car, dusk) {
  // Soft shadow (fixed light direction, world space).
  g.fillStyle = 'rgba(30, 18, 6, 0.30)';
  g.beginPath();
  g.ellipse(car.x + 4, car.y + 6, CAR_LEN * 0.55, CAR_WID * 0.62, car.angle, 0, Math.PI * 2);
  g.fill();

  if (dusk) {
    // Headlight glow cone.
    const fx = Math.cos(car.angle);
    const fy = Math.sin(car.angle);
    const hx = car.x + fx * (CAR_LEN / 2);
    const hy = car.y + fy * (CAR_LEN / 2);
    const grad = g.createRadialGradient(hx, hy, 4, hx, hy, 100);
    grad.addColorStop(0, 'rgba(255, 244, 190, 0.34)');
    grad.addColorStop(1, 'rgba(255, 244, 190, 0)');
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(hx, hy);
    const spread = 0.34;
    const a1 = car.angle - spread;
    const a2 = car.angle + spread;
    g.lineTo(hx + Math.cos(a1) * 100, hy + Math.sin(a1) * 100);
    g.lineTo(hx + Math.cos(a2) * 100, hy + Math.sin(a2) * 100);
    g.closePath();
    g.fill();
    g.restore();
  }

  g.save();
  g.translate(car.x, car.y);
  g.rotate(car.angle);
  // Wheels.
  g.fillStyle = '#17161a';
  for (const [wx, wy] of [[10, -10], [10, 10], [-10, -10], [-10, 10]]) {
    g.fillRect(wx - 3.6, wy - 2, 7.2, 4);
  }
  // Body.
  g.fillStyle = car.color;
  rr(g, -CAR_LEN / 2, -CAR_WID / 2, CAR_LEN, CAR_WID, 5);
  g.fill();
  // Nose taper shade.
  g.fillStyle = 'rgba(255,255,255,0.20)';
  g.beginPath();
  g.moveTo(CAR_LEN / 2, 0);
  g.lineTo(CAR_LEN / 2 - 8, -CAR_WID / 2 + 2);
  g.lineTo(CAR_LEN / 2 - 8, CAR_WID / 2 - 2);
  g.closePath();
  g.fill();
  // Centre stripe and cockpit.
  g.fillStyle = car.trim;
  g.fillRect(-CAR_LEN / 2 + 2, -2.4, CAR_LEN - 4, 4.8);
  g.fillStyle = 'rgba(16, 18, 28, 0.88)';
  rr(g, -3, -5.6, 11, 11.2, 3);
  g.fill();
  g.fillStyle = 'rgba(190, 225, 255, 0.75)';
  g.fillRect(5.4, -5, 2.4, 10);
  if (dusk) {
    g.fillStyle = '#ff5a4a';
    g.beginPath();
    g.arc(-CAR_LEN / 2 + 1.5, -4.6, 1.7, 0, Math.PI * 2);
    g.arc(-CAR_LEN / 2 + 1.5, 4.6, 1.7, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#fff6cf';
    g.beginPath();
    g.arc(CAR_LEN / 2 - 1.5, -4.6, 1.7, 0, Math.PI * 2);
    g.arc(CAR_LEN / 2 - 1.5, 4.6, 1.7, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();

  if (car.player) {
    // A friendly gold marker over the player's car.
    const bob = Math.sin(performance.now() / 280) * 2.4;
    g.fillStyle = '#f5b921';
    g.strokeStyle = 'rgba(36, 23, 3, 0.8)';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(car.x, car.y - 26 + bob);
    g.lineTo(car.x - 6, car.y - 34 + bob);
    g.lineTo(car.x + 6, car.y - 34 + bob);
    g.closePath();
    g.fill();
    g.stroke();
  }
}

// -------------------------------------------------------------------- HUD

function drawHUD(g, game) {
  const player = game.player;
  const L = game.track.length;

  panel(g, 12, 12, 158, 66);
  text(g, `LAP ${game.playerLap()}/${LAPS}`, 26, 36, 'bold 25px system-ui, sans-serif', '#ffe9b0');
  text(g, `POS ${game.playerPos()}/6`, 26, 63, 'bold 19px system-ui, sans-serif', '#ffffff');

  panel(g, 1006, 12, 204, 66);
  text(g, `TIME ${fmtTime(game.raceTime)}`, 1020, 31, 'bold 15px system-ui, sans-serif', '#ffffff');
  text(g, `LAP  ${fmtTime(game.raceTime - player.lapStart)}`, 1020, 52, '15px system-ui, sans-serif', '#d8cfc0');
  text(g, `BEST ${fmtTime(player.bestLap)}`, 1020, 70, '15px system-ui, sans-serif', '#d8cfc0');

  text(g, game.track.name.toUpperCase(), VIEW_W / 2, 26, 'bold 17px system-ui, sans-serif', 'rgba(255,255,255,0.92)', 'center');
  text(g, game.mode === 'champ' ? `CHAMPIONSHIP · RACE ${game.champRace + 1} OF 2` : 'QUICK RACE', VIEW_W / 2, 47, '12px system-ui, sans-serif', 'rgba(255,233,176,0.9)', 'center');

  // Live position tower.
  panel(g, 12, 92, 158, 6 * 23 + 12, 0.66);
  game.liveOrder.forEach((car, i) => {
    const y = 92 + 17 + i * 23;
    if (car.player) {
      g.fillStyle = 'rgba(245, 185, 33, 0.25)';
      rr(g, 17, y - 10, 148, 20, 5);
      g.fill();
    }
    g.fillStyle = car.color;
    rr(g, 22, y - 6, 12, 12, 3);
    g.fill();
    text(g, `${i + 1} ${car.tag}`, 42, y + 1, 'bold 14px system-ui, sans-serif', '#ffffff');
    const gap = i === 0 ? '' : `${Math.max(0, Math.round((game.liveOrder[0].prog - car.prog) / 10))}m`;
    text(g, gap, 160, y + 1, '13px system-ui, sans-serif', '#d8cfc0', 'right');
  });

  // Speed readout.
  panel(g, 1052, 596, 158, 66);
  const kmh = Math.round(Math.abs(player.vf) * KMH);
  text(g, `${kmh}`, 1136, 624, 'bold 34px system-ui, sans-serif', '#ffe9b0', 'center');
  text(g, 'km/h', 1136, 650, '12px system-ui, sans-serif', '#d8cfc0', 'center');
  void L;
}

// ----------------------------------------------------------------- screens

function drawTitle(g, game) {
  g.fillStyle = 'rgba(16, 9, 3, 0.45)';
  g.fillRect(0, 0, VIEW_W, VIEW_H);
  text(g, 'SAHARA SPRINT', VIEW_W / 2, 150, 'bold 84px system-ui, sans-serif', '#f5b921', 'center');
  text(g, 'GRAND PRIX OF THE GOLDEN DUNES', VIEW_W / 2, 205, 'bold 24px system-ui, sans-serif', '#ffe9b0', 'center');
  text(g, 'Six cars · two circuits · one golden falcon', VIEW_W / 2, 242, '19px system-ui, sans-serif', '#ffffff', 'center');

  panel(g, VIEW_W / 2 - 330, 300, 660, 218, 0.88);
  text(g, 'CHAMPIONSHIP', VIEW_W / 2 - 290, 348, 'bold 30px system-ui, sans-serif', '#ffe9b0');
  text(g, 'press C', VIEW_W / 2 + 290, 348, 'bold 20px system-ui, sans-serif', '#f5b921', 'right');
  text(g, 'Golden Dunes, then Oasis Dusk — points 10/8/6/5/4/3 decide the trophy', VIEW_W / 2 - 290, 378, '17px system-ui, sans-serif', '#e8e0d0');
  text(g, 'QUICK RACE — GOLDEN DUNES', VIEW_W / 2 - 290, 428, 'bold 22px system-ui, sans-serif', '#ffffff');
  text(g, 'press 1', VIEW_W / 2 + 290, 428, 'bold 18px system-ui, sans-serif', '#f5b921', 'right');
  text(g, 'QUICK RACE — OASIS DUSK', VIEW_W / 2 - 290, 472, 'bold 22px system-ui, sans-serif', '#ffffff');
  text(g, 'press 2', VIEW_W / 2 + 290, 472, 'bold 18px system-ui, sans-serif', '#f5b921', 'right');

  text(g, 'Drive: arrows / WASD · touch: auto-gas + corner buttons · P pause · R restart · M mute', VIEW_W / 2, 560, '17px system-ui, sans-serif', 'rgba(255,255,255,0.85)', 'center');
  text(g, 'On touch screens, tap a menu key area to start the Championship', VIEW_W / 2, 588, '14px system-ui, sans-serif', 'rgba(255,255,255,0.6)', 'center');
  void game;
}

function drawResults(g, game) {
  panel(g, VIEW_W / 2 - 300, 128, 600, 430, 0.92);
  text(g, 'FINISH', VIEW_W / 2, 168, 'bold 38px system-ui, sans-serif', '#f5b921', 'center');
  text(g, `${game.track.name} · ${LAPS} laps`, VIEW_W / 2, 202, '17px system-ui, sans-serif', '#e8e0d0', 'center');
  const L = game.track.length;
  game.results.forEach((car, i) => {
    const y = 248 + i * 44;
    if (car.player) {
      g.fillStyle = 'rgba(245, 185, 33, 0.22)';
      rr(g, VIEW_W / 2 - 272, y - 17, 544, 35, 7);
      g.fill();
    }
    g.fillStyle = car.color;
    rr(g, VIEW_W / 2 - 258, y - 8, 16, 16, 4);
    g.fill();
    text(g, `${i + 1}.  ${car.name}`, VIEW_W / 2 - 232, y + 1, 'bold 21px system-ui, sans-serif', '#ffffff');
    let detail;
    if (car.finished) detail = i === 0 ? fmtTime(car.finishTime) : `+${(car.finishTime - game.results[0].finishTime).toFixed(1)}s`;
    else detail = `+${Math.max(0, Math.round((LAPS * L - car.prog) / 10))}m`;
    text(g, detail, VIEW_W / 2 + 150, y + 1, '19px system-ui, sans-serif', '#d8cfc0', 'right');
    if (game.mode === 'champ') {
      text(g, `+${POINTS[i]} pts`, VIEW_W / 2 + 258, y + 1, 'bold 18px system-ui, sans-serif', '#ffe9b0', 'right');
    }
  });
  text(g, game.mode === 'champ'
    ? (game.champRace === 0 ? 'ENTER — championship standings' : 'ENTER — champion')
    : 'ENTER — back to title', VIEW_W / 2, 528, 'bold 18px system-ui, sans-serif', '#f5b921', 'center');
}

function pointsTable(g, game, x, y, w) {
  game.champOrder.forEach((rosterIdx, i) => {
    const car = game.cars.find((c) => c.rosterIdx === rosterIdx) || { name: '', color: '#fff', player: false };
    const name = ['Golden Falcon', 'Sirocco', 'Mirage', 'Nomad', 'Dune Viper', 'Sandstorm'][rosterIdx];
    const yy = y + i * 42;
    if (rosterIdx === 0) {
      g.fillStyle = 'rgba(245, 185, 33, 0.22)';
      rr(g, x - 14, yy - 16, w + 28, 34, 7);
      g.fill();
    }
    g.fillStyle = car.color || '#fff';
    rr(g, x, yy - 8, 16, 16, 4);
    g.fill();
    text(g, `${i + 1}.  ${name}`, x + 26, yy + 1, 'bold 21px system-ui, sans-serif', '#ffffff');
    text(g, `${game.points[rosterIdx]} pts`, x + w, yy + 1, 'bold 20px system-ui, sans-serif', '#ffe9b0', 'right');
  });
}

function drawStandings(g, game) {
  g.fillStyle = 'rgba(16, 9, 3, 0.5)';
  g.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(g, VIEW_W / 2 - 300, 118, 600, 470, 0.93);
  text(g, 'CHAMPIONSHIP STANDINGS', VIEW_W / 2, 160, 'bold 32px system-ui, sans-serif', '#f5b921', 'center');
  text(g, 'after Golden Dunes · one race to go', VIEW_W / 2, 194, '17px system-ui, sans-serif', '#e8e0d0', 'center');
  pointsTable(g, game, VIEW_W / 2 - 240, 248, 480);
  text(g, 'ENTER — final race: Oasis Dusk', VIEW_W / 2, 548, 'bold 19px system-ui, sans-serif', '#f5b921', 'center');
}

function drawTrophy(g, cx, cy) {
  g.save();
  g.translate(cx, cy);
  g.fillStyle = '#f5b921';
  g.strokeStyle = '#a8741a';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(-42, -52);
  g.lineTo(42, -52);
  g.lineTo(38, -8);
  g.quadraticCurveTo(30, 22, 0, 24);
  g.quadraticCurveTo(-30, 22, -38, -8);
  g.closePath();
  g.fill();
  g.stroke();
  g.beginPath();
  g.arc(-50, -38, 15, Math.PI * 0.5, Math.PI * 1.6);
  g.stroke();
  g.beginPath();
  g.arc(50, -38, 15, Math.PI * 1.4, Math.PI * 0.5, true);
  g.stroke();
  g.fillRect(-7, 24, 14, 16);
  g.fillRect(-26, 40, 52, 9);
  g.fillStyle = '#ffe9b0';
  g.beginPath();
  g.moveTo(0, -38);
  g.lineTo(7, -22);
  g.lineTo(24, -22);
  g.lineTo(10, -11);
  g.lineTo(15, 4);
  g.lineTo(0, -5);
  g.lineTo(-15, 4);
  g.lineTo(-10, -11);
  g.lineTo(-24, -22);
  g.lineTo(-7, -22);
  g.closePath();
  g.fill();
  g.restore();
}

function drawChampion(g, game) {
  g.fillStyle = 'rgba(16, 9, 3, 0.55)';
  g.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(g, VIEW_W / 2 - 320, 84, 640, 560, 0.93);
  drawTrophy(g, VIEW_W / 2, 168);
  const champIdx = game.champOrder[0];
  const champName = ['Golden Falcon', 'Sirocco', 'Mirage', 'Nomad', 'Dune Viper', 'Sandstorm'][champIdx];
  text(g, 'CHAMPION', VIEW_W / 2, 268, 'bold 40px system-ui, sans-serif', '#f5b921', 'center');
  text(g, champIdx === 0 ? 'YOU — the Golden Falcon takes the dunes!' : `${champName} takes the Golden Dunes trophy`, VIEW_W / 2, 306, 'bold 21px system-ui, sans-serif', '#ffffff', 'center');
  pointsTable(g, game, VIEW_W / 2 - 240, 356, 480);
  text(g, 'ENTER — back to title', VIEW_W / 2, 614, 'bold 18px system-ui, sans-serif', '#f5b921', 'center');
}

// --------------------------------------------------------------------- main

export class Renderer {
  constructor() {
    this.backdrops = new Map();
  }

  backdrop(track) {
    if (!this.backdrops.has(track.id)) this.backdrops.set(track.id, paintBackdrop(track));
    return this.backdrops.get(track.id);
  }

  draw(g, game) {
    const track = game.state === 'title' ? TRACKS[0] : game.track;
    g.drawImage(this.backdrop(track), 0, 0);

    if (game.state === 'title') {
      drawTitle(g, game);
      return;
    }

    // Skid marks.
    g.lineCap = 'round';
    for (const s of game.skids) {
      g.strokeStyle = `rgba(28, 22, 18, ${s.a})`;
      g.lineWidth = 4.4;
      g.beginPath();
      g.moveTo(s.x1, s.y1);
      g.lineTo(s.x2, s.y2);
      g.stroke();
    }
    // Dust.
    for (const p of game.particles) {
      const a = clamp(p.life / p.maxLife, 0, 1) * 0.5;
      g.fillStyle = track.palette.dusk ? `rgba(196, 150, 116, ${a})` : `rgba(226, 198, 138, ${a})`;
      g.beginPath();
      g.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      g.fill();
    }
    // Cars, back of the field first so the leader draws on top.
    const sorted = [...game.cars].sort((a, b) => a.prog - b.prog);
    for (const car of sorted) drawCar(g, car, track.palette.dusk);

    drawHUD(g, game);

    if (game.state === 'countdown') {
      const shown = Math.max(1, Math.ceil(3 - game.stateT));
      g.fillStyle = 'rgba(16, 9, 3, 0.30)';
      g.beginPath();
      g.arc(VIEW_W / 2, VIEW_H / 2 - 30, 86, 0, Math.PI * 2);
      g.fill();
      text(g, `${shown}`, VIEW_W / 2, VIEW_H / 2 - 28, 'bold 110px system-ui, sans-serif', '#ffe9b0', 'center');
      text(g, game.track.name, VIEW_W / 2, VIEW_H / 2 + 84, 'bold 24px system-ui, sans-serif', '#ffffff', 'center');
    }
    if (game.goFlash > 0) {
      text(g, 'GO!', VIEW_W / 2, VIEW_H / 2 - 30, 'bold 100px system-ui, sans-serif', '#7ddb4a', 'center', clamp(game.goFlash, 0, 1));
    }
    if (game.finalLapFlash > 0) {
      const pulse = 0.72 + 0.28 * Math.sin(game.raceTime * 12);
      panel(g, VIEW_W / 2 - 170, 84, 340, 54, 0.85 * clamp(game.finalLapFlash, 0, 1));
      text(g, 'FINAL LAP', VIEW_W / 2, 112, 'bold 30px system-ui, sans-serif', '#f5b921', 'center', pulse * clamp(game.finalLapFlash, 0, 1));
    }
    if (game.paused) {
      g.fillStyle = 'rgba(16, 9, 3, 0.5)';
      g.fillRect(0, 0, VIEW_W, VIEW_H);
      text(g, 'PAUSED', VIEW_W / 2, VIEW_H / 2, 'bold 64px system-ui, sans-serif', '#ffe9b0', 'center');
      text(g, 'P — resume', VIEW_W / 2, VIEW_H / 2 + 52, '20px system-ui, sans-serif', '#ffffff', 'center');
    }
    if (game.state === 'raceover') drawResults(g, game);
    if (game.state === 'standings') drawStandings(g, game);
    if (game.state === 'champion') drawChampion(g, game);
    void wrapAngle;
  }
}
