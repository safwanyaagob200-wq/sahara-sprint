// render.js — everything the canvas shows during a race: the painted
// circuit for each of the four themes, brake boards, lamps and signs, the
// cars, weather, and the HUD — position block, event and tip chips, the
// LIVE STANDINGS tower with time gaps, course-map minimap, the circular
// GEAR gauge, speed readout, BOOST bar and the DRIFT / DRAFT chips.

import { VIEW_W, VIEW_H, FONT_STACK } from './config.js';
import { clamp, formatTime, formatGap } from './random.js';
import { pointAt } from './tracks.js';

const trackCache = new WeakMap();

function themeOf(track) {
  return THEMES[track.theme];
}

const THEMES = {
  dunes: {
    bg: ['#e6c887', '#dcb26e'],
    ground: '#dfc07c',
    asphalt: '#5d5648',
    asphaltEdge: '#f3ead2',
    kerbA: '#c8433a', kerbB: '#f5f0e6',
    line: 'rgba(255,250,230,0.5)',
    night: false, rain: false,
    dust: '#cbb27f',
  },
  canyon: {
    bg: ['#d99a63', '#c47f4c'],
    ground: '#cf8a54',
    asphalt: '#5a4638',
    asphaltEdge: '#efdcbc',
    kerbA: '#a03a2a', kerbB: '#f2e3c8',
    line: 'rgba(255,244,220,0.45)',
    night: false, rain: false,
    dust: '#bd7f4e',
  },
  touge: {
    bg: ['#16283d', '#0d1a2a'],
    ground: '#14273c',
    asphalt: '#2c3542',
    asphaltEdge: '#9fb6c9',
    kerbA: '#b03a4a', kerbB: '#dfe9f2',
    line: 'rgba(210,230,245,0.4)',
    night: true, rain: true,
    dust: '#5a7086',
  },
  neon: {
    bg: ['#0a0d24', '#05060f'],
    ground: '#0b0e26',
    asphalt: '#232333',
    asphaltEdge: '#8f7fb8',
    kerbA: '#ff2e88', kerbB: '#22d3ee',
    line: 'rgba(160,220,255,0.4)',
    night: true, rain: false,
    dust: '#3a3f66',
  },
};

// Pre-build the Path2D set for a track once: road ribbon, offset edges,
// start line pose and the minimap transform.
function trackArt(track) {
  let art = trackCache.get(track);
  if (art) return art;
  const pts = track.points;
  const road = new Path2D();
  pts.forEach((p, i) => (i === 0 ? road.moveTo(p.x, p.y) : road.lineTo(p.x, p.y)));
  road.closePath();
  const edgeL = new Path2D();
  const edgeR = new Path2D();
  pts.forEach((p, i) => {
    const px = -Math.sin(p.ang);
    const py = Math.cos(p.ang);
    const lx = p.x + px * (track.halfWidth - 3);
    const ly = p.y + py * (track.halfWidth - 3);
    const rx = p.x - px * (track.halfWidth - 3);
    const ry = p.y - py * (track.halfWidth - 3);
    if (i === 0) { edgeL.moveTo(lx, ly); edgeR.moveTo(rx, ry); }
    else { edgeL.lineTo(lx, ly); edgeR.lineTo(rx, ry); }
  });
  edgeL.closePath();
  edgeR.closePath();
  let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
  for (const p of pts) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
  }
  art = { road, edgeL, edgeR, bounds: { minX, minY, maxX, maxY } };
  trackCache.set(track, art);
  return art;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, alpha = 0.72) {
  ctx.fillStyle = `rgba(8, 10, 20, ${alpha})`;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

// ------------------------------------------------------------------ world

export function drawWorld(ctx, race, particles, tNow) {
  const track = race.track;
  const th = themeOf(track);
  const art = trackArt(track);

  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, th.bg[0]);
  grad.addColorStop(1, th.bg[1]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  drawDecorBack(ctx, track, th, tNow);

  // Kerbs: two dashed strokes, offset dashes, peeking out under the asphalt.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.setLineDash([20, 20]);
  ctx.strokeStyle = th.kerbA;
  ctx.lineWidth = track.halfWidth * 2 + 12;
  ctx.stroke(art.road);
  ctx.lineDashOffset = 20;
  ctx.strokeStyle = th.kerbB;
  ctx.stroke(art.road);
  ctx.setLineDash([]);
  ctx.lineDashOffset = 0;

  // Asphalt.
  ctx.strokeStyle = th.asphalt;
  ctx.lineWidth = track.halfWidth * 2;
  ctx.stroke(art.road);

  if (track.theme === 'neon') drawWetSheen(ctx, track, tNow);
  if (track.theme === 'dunes') drawSandDrift(ctx, track);

  // Edge lines and a dashed centre line.
  ctx.strokeStyle = th.asphaltEdge;
  ctx.globalAlpha = 0.75;
  ctx.lineWidth = 3;
  ctx.stroke(art.edgeL);
  ctx.stroke(art.edgeR);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = th.line;
  ctx.lineWidth = 3;
  ctx.setLineDash([26, 30]);
  ctx.stroke(art.road);
  ctx.setLineDash([]);

  drawStartLine(ctx, track);
  drawBrakeBoards(ctx, track, th);
  drawDecorFront(ctx, track, th, tNow);
  drawLamps(ctx, track, th, tNow);

  if (th.night) {
    ctx.fillStyle = track.theme === 'touge'
      ? 'rgba(10, 18, 38, 0.16)' : 'rgba(4, 6, 20, 0.13)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    drawLampPools(ctx, track);
  }

  // Cars: headlight cones first on night tracks, then bodies.
  if (th.night) for (const car of race.cars) drawHeadlight(ctx, car);
  const sorted = [...race.cars].sort((a, b) => a.y - b.y);
  for (const car of sorted) drawCar(ctx, car, tNow);
  particles.draw(ctx);

  // Floating event text (near misses and friends).
  ctx.textAlign = 'center';
  for (const f of race.floaters) {
    ctx.globalAlpha = clamp(1.15 - f.t, 0, 1);
    ctx.font = `bold 17px ${FONT_STACK}`;
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y - f.t * 34);
  }
  ctx.globalAlpha = 1;

  if (th.rain) drawRain(ctx, tNow);
  if (track.theme === 'touge') drawMist(ctx, tNow);
}

function drawStartLine(ctx, track) {
  const at = pointAt(track, 0);
  const sq = track.halfWidth / 4;
  ctx.save();
  ctx.translate(at.x, at.y);
  ctx.rotate(at.ang);
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = (i + row) % 2 === 0 ? '#14141a' : '#f4f4f4';
      ctx.fillRect(-6 + row * 6, -track.halfWidth + i * sq, 6, sq);
    }
  }
  ctx.restore();
}

function drawBrakeBoards(ctx, track, th) {
  for (const b of track.boards) {
    ctx.save();
    ctx.translate(b.x, b.y);
    // post
    ctx.fillStyle = '#3a3a40';
    ctx.fillRect(-2, 2, 4, 12);
    // board
    ctx.fillStyle = '#f6f3ea';
    ctx.strokeStyle = '#c22f2f';
    ctx.lineWidth = 2.5;
    roundRect(ctx, -17, -13, 34, 22, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#191920';
    ctx.font = `bold 14px ${FONT_STACK}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(b.label, 0, -2);
    ctx.restore();
  }
  ctx.textBaseline = 'alphabetic';
  void th;
}

function drawWetSheen(ctx, track, tNow) {
  // Neon reflections smear down the wet asphalt under the signs.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const cols = ['255,46,136', '34,211,238', '255,209,102'];
  track.decor.forEach((d, i) => {
    if (d.kind !== 'signpost' && !(d.kind === 'tower' && d.sign)) return;
    const col = cols[i % cols.length];
    const grad = ctx.createRadialGradient(d.x, d.y, 4, d.x, d.y, 90);
    grad.addColorStop(0, `rgba(${col},0.20)`);
    grad.addColorStop(1, `rgba(${col},0)`);
    ctx.fillStyle = grad;
    ctx.fillRect(d.x - 90, d.y - 90, 180, 180);
  });
  ctx.restore();
  void tNow;
}

function drawSandDrift(ctx, track) {
  ctx.save();
  ctx.strokeStyle = 'rgba(120, 96, 52, 0.25)';
  ctx.lineWidth = 2;
  for (const d of track.decor) {
    if (d.kind !== 'ripple') continue;
    for (let k = 0; k < 3; k++) {
      ctx.beginPath();
      ctx.arc(d.x, d.y + k * 7, d.s * (10 + k * 6), 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    }
  }
  ctx.restore();
}

// ------------------------------------------------------------- scenery

function drawDecorBack(ctx, track, th, tNow) {
  for (const d of track.decor) {
    if (d.kind === 'tower') drawTower(ctx, d, th);
    else if (d.kind === 'mesa') drawMesa(ctx, d);
    else if (d.kind === 'grandstand') drawGrandstand(ctx, d, tNow);
  }
}

function drawDecorFront(ctx, track, th, tNow) {
  for (const d of track.decor) {
    switch (d.kind) {
      case 'cactus': drawCactus(ctx, d); break;
      case 'rock': case 'boulder': drawRock(ctx, d, track.theme); break;
      case 'tuft': drawTuft(ctx, d); break;
      case 'scrub': drawScrub(ctx, d); break;
      case 'pine': drawPine(ctx, d); break;
      case 'sakura': drawSakura(ctx, d, tNow); break;
      case 'signpost': drawSignpost(ctx, d); break;
      case 'torii': drawTorii(ctx, d, track); break;
      default: break;
    }
  }
}

function drawCactus(ctx, d) {
  ctx.save();
  ctx.translate(d.x, d.y);
  ctx.scale(d.s, d.s);
  ctx.fillStyle = '#3d7a44';
  roundRect(ctx, -3.5, -16, 7, 22, 3);
  ctx.fill();
  roundRect(ctx, -11, -10, 5, 12, 2.5);
  ctx.fill();
  roundRect(ctx, 6, -13, 5, 14, 2.5);
  ctx.fill();
  ctx.restore();
}

function drawRock(ctx, d, themeName) {
  ctx.save();
  ctx.translate(d.x, d.y);
  ctx.rotate(d.rot);
  ctx.scale(d.s, d.s);
  ctx.fillStyle = themeName === 'touge' ? '#33465c' : '#9a7a52';
  ctx.beginPath();
  ctx.moveTo(-11, 5);
  ctx.lineTo(-6, -7);
  ctx.lineTo(3, -10);
  ctx.lineTo(12, -2);
  ctx.lineTo(9, 6);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.beginPath();
  ctx.moveTo(-6, -7);
  ctx.lineTo(3, -10);
  ctx.lineTo(5, -2);
  ctx.lineTo(-3, 0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawTuft(ctx, d) {
  ctx.save();
  ctx.translate(d.x, d.y);
  ctx.strokeStyle = '#a8894e';
  ctx.lineWidth = 2;
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(i * 3, -7, i * 4.5, -11 - Math.abs(i));
    ctx.stroke();
  }
  ctx.restore();
}

function drawScrub(ctx, d) {
  ctx.save();
  ctx.translate(d.x, d.y);
  ctx.scale(d.s, d.s);
  ctx.fillStyle = '#8a6a3c';
  ctx.beginPath();
  ctx.arc(0, 0, 8, 0, Math.PI * 2);
  ctx.arc(-7, 3, 6, 0, Math.PI * 2);
  ctx.arc(7, 3, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawMesa(ctx, d) {
  ctx.save();
  ctx.translate(d.x, d.y);
  ctx.scale(d.s * 1.6, d.s * 1.6);
  ctx.fillStyle = 'rgba(146, 74, 44, 0.85)';
  ctx.beginPath();
  ctx.moveTo(-34, 12);
  ctx.lineTo(-24, -10);
  ctx.lineTo(20, -13);
  ctx.lineTo(34, 12);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 214, 170, 0.35)';
  ctx.fillRect(-24, -13, 44, 5);
  ctx.restore();
}

function drawPine(ctx, d) {
  ctx.save();
  ctx.translate(d.x, d.y);
  ctx.scale(d.s, d.s);
  ctx.fillStyle = '#4a3520';
  ctx.fillRect(-2, -2, 4, 8);
  ctx.fillStyle = '#173d2a';
  for (let i = 0; i < 3; i++) {
    const w = 15 - i * 3.5;
    const y = -4 - i * 8;
    ctx.beginPath();
    ctx.moveTo(-w, y);
    ctx.lineTo(0, y - 11);
    ctx.lineTo(w, y);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawSakura(ctx, d, tNow) {
  ctx.save();
  ctx.translate(d.x, d.y);
  ctx.scale(d.s, d.s);
  ctx.fillStyle = '#3a2a33';
  ctx.fillRect(-2, -2, 4, 10);
  ctx.fillStyle = '#e8a7c3';
  const sway = Math.sin(tNow * 0.7 + d.seed * 9) * 1.5;
  for (const [ox, oy, r] of [[-9, -12, 9], [7, -16, 11], [0, -7, 8], [12, -6, 6]]) {
    ctx.beginPath();
    ctx.arc(ox + sway, oy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255, 214, 232, 0.8)';
  ctx.beginPath();
  ctx.arc(4 + sway, -18, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawTower(ctx, d, th) {
  ctx.save();
  ctx.translate(d.x, d.y);
  ctx.fillStyle = '#11142c';
  ctx.fillRect(-d.w / 2, -d.h / 2, d.w, d.h);
  ctx.strokeStyle = 'rgba(120, 130, 200, 0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(-d.w / 2, -d.h / 2, d.w, d.h);
  // Lit windows on a seeded grid.
  ctx.fillStyle = 'rgba(255, 214, 130, 0.85)';
  const cols = Math.max(2, Math.floor(d.w / 13));
  const rows = Math.max(2, Math.floor(d.h / 13));
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      const h = Math.sin(d.seed * 91 + i * 37.7 + j * 17.3) * 43758.5;
      if (h - Math.floor(h) < 0.52) continue;
      ctx.fillRect(-d.w / 2 + 5 + i * 13, -d.h / 2 + 5 + j * 13, 6, 8);
    }
  }
  if (d.sign) drawNeonSign(ctx, 0, -d.h / 2 - 12, d.sign, d.seed);
  ctx.restore();
  void th;
}

const SIGN_COLORS = ['#ff2e88', '#22d3ee', '#ffd166', '#7Cfc9a', '#c792ff'];

export function drawNeonSign(ctx, x, y, text, seed = 0) {
  const col = SIGN_COLORS[Math.floor(seed * SIGN_COLORS.length) % SIGN_COLORS.length];
  ctx.save();
  ctx.translate(x, y);
  ctx.font = `bold 13px ${FONT_STACK}`;
  const w = ctx.measureText(text).width + 18;
  ctx.fillStyle = 'rgba(5, 6, 18, 0.88)';
  roundRect(ctx, -w / 2, -11, w, 22, 5);
  ctx.fill();
  ctx.strokeStyle = col;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.shadowColor = col;
  ctx.shadowBlur = 9;
  ctx.fillStyle = col;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 0, 1);
  ctx.restore();
  ctx.textBaseline = 'alphabetic';
}

function drawSignpost(ctx, d) {
  drawNeonSign(ctx, d.x, d.y, d.text, d.seed);
}

function drawGrandstand(ctx, d, tNow) {
  ctx.save();
  ctx.translate(d.x, d.y);
  ctx.rotate(d.rot);
  ctx.fillStyle = '#6b4a2e';
  ctx.fillRect(-64, -20, 128, 40);
  ctx.fillStyle = '#845c39';
  for (let r = 0; r < 4; r++) ctx.fillRect(-64, -20 + r * 10, 128, 5);
  // Crowd: seeded dots that bob gently.
  for (let i = 0; i < 90; i++) {
    const h = Math.sin(d.seed * 57 + i * 91.7) * 2332.3;
    const f = h - Math.floor(h);
    const cx = -60 + (i % 30) * 4.1;
    const cy = -17 + Math.floor(i / 30) * 11 + Math.sin(tNow * 2 + i) * 0.7;
    ctx.fillStyle = ['#d94f3d', '#3d7bd9', '#e8c33a', '#f0f0f0', '#3fae5a'][Math.floor(f * 5)];
    ctx.fillRect(cx, cy, 2.6, 2.6);
  }
  ctx.fillStyle = '#f5f0e6';
  ctx.font = `bold 11px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.fillText('SAHARA SPRINT', 0, 30);
  ctx.restore();
}

function drawTorii(ctx, d, track) {
  ctx.save();
  ctx.translate(d.x, d.y);
  ctx.rotate(d.rot);
  const w = track.halfWidth + 13;
  ctx.fillStyle = '#c22f3a';
  ctx.fillRect(-w, -4, 7, 30);
  ctx.fillRect(w - 7, -4, 7, 30);
  ctx.fillRect(-w - 7, -12, (w + 7) * 2, 8);
  ctx.fillRect(-w + 2, 0, (w - 2) * 2, 5);
  ctx.restore();
}

function drawLamps(ctx, track, th, tNow) {
  if (!th.night) return;
  for (const l of track.lamps) {
    ctx.fillStyle = '#22242e';
    ctx.fillRect(l.x - 1.5, l.y - 1.5, 3, 3);
    ctx.fillStyle = track.theme === 'neon' ? '#ffd9f2' : '#ffe9b0';
    ctx.beginPath();
    ctx.arc(l.x, l.y, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  void tNow;
}

function drawLampPools(ctx, track) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const l of track.lamps) {
    const g = ctx.createRadialGradient(l.x, l.y, 2, l.x, l.y, 44);
    g.addColorStop(0, 'rgba(255, 226, 160, 0.13)');
    g.addColorStop(1, 'rgba(255, 226, 160, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(l.x - 44, l.y - 44, 88, 88);
  }
  ctx.restore();
}

function drawRain(ctx, tNow) {
  ctx.save();
  ctx.strokeStyle = 'rgba(174, 205, 235, 0.42)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let i = 0; i < 150; i++) {
    const sx = ((i * 173.3) % 1320) - 20;
    const sy = ((i * 97.7 + tNow * 660) % 760) - 20;
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx - 5, sy + 15);
  }
  ctx.stroke();
  ctx.restore();
}

function drawMist(ctx, tNow) {
  ctx.save();
  ctx.fillStyle = 'rgba(190, 210, 230, 0.05)';
  for (let i = 0; i < 5; i++) {
    const y = 90 + i * 130 + Math.sin(tNow * 0.24 + i * 2.1) * 16;
    ctx.beginPath();
    ctx.ellipse(640 + Math.sin(tNow * 0.13 + i) * 60, y, 560, 30, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// ------------------------------------------------------------------ cars

export function drawCarShape(ctx, carDef, number, opts = {}) {
  const s = opts.scale || 1;
  ctx.save();
  ctx.scale(s, s);
  // soft shadow
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(1.5, 3, 19, 10.5, 0, 0, Math.PI * 2);
  ctx.fill();
  // wheels
  ctx.fillStyle = '#101014';
  const steer = opts.steerVis || 0;
  for (const [wx, wy, front] of [[11, -10, 1], [11, 10, 1], [-11, -10, 0], [-11, 10, 0]]) {
    ctx.save();
    ctx.translate(wx, wy);
    if (front) ctx.rotate(steer * 0.42);
    ctx.fillRect(-4.5, -2.4, 9, 4.8);
    ctx.restore();
  }
  // body
  ctx.fillStyle = carDef.body;
  ctx.beginPath();
  ctx.moveTo(19, 0);
  ctx.quadraticCurveTo(19, -8, 11, -9.5);
  ctx.lineTo(-9, -9.5);
  ctx.quadraticCurveTo(-17, -9, -17, -4);
  ctx.lineTo(-17, 4);
  ctx.quadraticCurveTo(-17, 9, -9, 9.5);
  ctx.lineTo(11, 9.5);
  ctx.quadraticCurveTo(19, 8, 19, 0);
  ctx.fill();
  // trim stripe and nose
  ctx.fillStyle = carDef.trim;
  ctx.fillRect(-16, -3, 27, 6);
  ctx.beginPath();
  ctx.moveTo(19, 0);
  ctx.quadraticCurveTo(19, -6, 13, -7.5);
  ctx.lineTo(9, 0);
  ctx.lineTo(13, 7.5);
  ctx.quadraticCurveTo(19, 6, 19, 0);
  ctx.fill();
  // cockpit
  ctx.fillStyle = 'rgba(16, 22, 34, 0.92)';
  roundRect(ctx, -6, -6.4, 11, 12.8, 4);
  ctx.fill();
  ctx.fillStyle = 'rgba(140, 200, 235, 0.5)';
  roundRect(ctx, 1.5, -5.4, 3.4, 10.8, 2);
  ctx.fill();
  // number roundel
  ctx.fillStyle = '#f6f3ea';
  ctx.beginPath();
  ctx.arc(-11, 0, 4.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#191920';
  ctx.font = `bold 7.5px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(number), -11, 0.4);
  ctx.textBaseline = 'alphabetic';
  // rear wing
  ctx.fillStyle = carDef.trim;
  ctx.fillRect(-18.5, -9.5, 3.4, 19);
  ctx.restore();
}

function drawCar(ctx, car, tNow) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.ang);
  if (car.boosting) {
    const flick = 12 + Math.sin(tNow * 41 + car.x) * 4;
    ctx.fillStyle = 'rgba(255, 150, 50, 0.85)';
    ctx.beginPath();
    ctx.moveTo(-19, -3.4);
    ctx.lineTo(-19 - flick, 0);
    ctx.lineTo(-19, 3.4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(120, 210, 255, 0.8)';
    ctx.beginPath();
    ctx.moveTo(-19, -1.8);
    ctx.lineTo(-19 - flick * 0.55, 0);
    ctx.lineTo(-19, 1.8);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.ang);
  const number = car.isPlayer ? 1 : (car.driver.car % 9) + 1;
  drawCarShape(ctx, car.carDef, number, { steerVis: car.steerVis });
  // brake lights
  if (car.braking) {
    ctx.fillStyle = 'rgba(255, 40, 40, 0.95)';
    ctx.fillRect(-18.6, -7.5, 2.4, 4);
    ctx.fillRect(-18.6, 3.5, 2.4, 4);
  }
  ctx.restore();

  // name tag over rivals when close to the player
  if (!car.isPlayer) {
    const p = car.raceRef;
    void p;
  }
}

function drawHeadlight(ctx, car) {
  const fx = Math.cos(car.ang);
  const fy = Math.sin(car.ang);
  const gx = car.x + fx * 16;
  const gy = car.y + fy * 16;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(gx, gy, 4, gx + fx * 40, gy + fy * 40, 95);
  g.addColorStop(0, 'rgba(255, 240, 190, 0.16)');
  g.addColorStop(1, 'rgba(255, 240, 190, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(gx, gy);
  ctx.arc(gx + fx * 40, gy + fy * 40, 95, car.ang - 0.42, car.ang + 0.42);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// ------------------------------------------------------------------ HUD

export function drawHUD(ctx, race, ui) {
  const track = race.track;
  const p = race.player;

  drawPositionBlock(ctx, race);
  drawEventChips(ctx, race, ui);
  drawStandingsTower(ctx, race);
  drawMinimap(ctx, race);
  drawGauges(ctx, race, ui.tNow);

  if (race.state === 'countdown') {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(8,10,20,0.45)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.font = `bold 120px ${FONT_STACK}`;
    ctx.fillStyle = '#ffd94d';
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.lineWidth = 8;
    const n = Math.ceil(race.countdown);
    ctx.strokeText(String(n), VIEW_W / 2, VIEW_H / 2 + 40);
    ctx.fillText(String(n), VIEW_W / 2, VIEW_H / 2 + 40);
    ctx.font = `bold 26px ${FONT_STACK}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(track.name.toUpperCase(), VIEW_W / 2, VIEW_H / 2 + 92);
    ctx.restore();
  } else if (ui.showGo) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = `bold 96px ${FONT_STACK}`;
    ctx.fillStyle = '#7ce787';
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.lineWidth = 8;
    ctx.strokeText('GO!', VIEW_W / 2, VIEW_H / 2 + 30);
    ctx.fillText('GO!', VIEW_W / 2, VIEW_H / 2 + 30);
    ctx.restore();
  }
  void p;
}

function drawPositionBlock(ctx, race) {
  const p = race.player;
  panel(ctx, 14, 14, 208, 140);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.font = `bold 44px ${FONT_STACK}`;
  ctx.fillText(`P${p.place || 6}`, 28, 62);
  ctx.font = `bold 20px ${FONT_STACK}`;
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.fillText(`/ ${race.cars.length}`, 108, 62);
  ctx.font = `bold 17px ${FONT_STACK}`;
  ctx.fillStyle = '#ffd94d';
  const lapShow = Math.min(p.lap, race.laps);
  ctx.fillText(p.finished ? 'FINISHED' : `LAP ${lapShow} / ${race.laps}`, 28, 90);
  ctx.font = `13px ${FONT_STACK}`;
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.fillText(`TIME ${formatTime(race.time)}`, 28, 112);
  ctx.font = `12px ${FONT_STACK}`;
  ctx.fillText(
    `LAST ${p.lastLap ? formatTime(p.lastLap) : '--:--.---'}`, 28, 132);
  ctx.textAlign = 'right';
  ctx.fillText(
    `BEST ${p.bestLap ? formatTime(p.bestLap) : '--:--.---'}`, 210, 132);
  ctx.textAlign = 'left';
}

function drawEventChips(ctx, race, ui) {
  const track = race.track;
  ctx.textAlign = 'center';
  // event label
  const label = ui.eventLabel || track.name.toUpperCase();
  ctx.font = `bold 17px ${FONT_STACK}`;
  const w = ctx.measureText(label).width + 36;
  panel(ctx, VIEW_W / 2 - w / 2, 14, w, 34, 0.78);
  ctx.fillStyle = '#ffd94d';
  ctx.fillText(label, VIEW_W / 2, 37);
  // tip chip
  let tip = ui.tip || 'SHIFT drifts · SPACE boosts · ride a rival’s tail for DRAFT';
  const p = race.player;
  if (p.drafting) tip = 'DRAFT! The slipstream is feeding your boost';
  else if (p.boost >= 99.5) tip = 'BOOST FULL — hold SPACE and send it';
  else if (p.drifting) tip = `Drifting… x${p.driftMult} — keep it sliding`;
  ctx.font = `13.5px ${FONT_STACK}`;
  const w2 = ctx.measureText(tip).width + 28;
  panel(ctx, VIEW_W / 2 - w2 / 2, 54, w2, 26, 0.6);
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fillText(tip, VIEW_W / 2, 71);
}

function drawStandingsTower(ctx, race) {
  const rows = race.standings || [...race.cars].sort((a, b) => (a.place || 9) - (b.place || 9));
  const x = 1058;
  const y = 14;
  const w = 208;
  const rowH = 23.5;
  const h = 30 + rows.length * rowH + 6;
  panel(ctx, x, y, w, h, 0.78);
  ctx.textAlign = 'left';
  ctx.font = `bold 12.5px ${FONT_STACK}`;
  ctx.fillStyle = '#ffd94d';
  ctx.fillText('LIVE STANDINGS', x + 12, y + 20);
  ctx.font = `10.5px ${FONT_STACK}`;
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.textAlign = 'right';
  ctx.fillText('GAP', x + w - 12, y + 20);
  ctx.textAlign = 'left';
  rows.forEach((car, i) => {
    const ry = y + 30 + i * rowH;
    if (car.isPlayer) {
      ctx.fillStyle = 'rgba(232, 177, 58, 0.28)';
      roundRect(ctx, x + 5, ry - 14, w - 10, rowH - 1, 5);
      ctx.fill();
    }
    ctx.fillStyle = car.carDef.body;
    ctx.fillRect(x + 12, ry - 10, 9, 9);
    ctx.font = `bold 13px ${FONT_STACK}`;
    ctx.fillStyle = car.isPlayer ? '#ffd94d' : 'rgba(255,255,255,0.92)';
    ctx.fillText(`${i + 1}`, x + 27, ry);
    ctx.font = `12.5px ${FONT_STACK}`;
    const label = car.isPlayer ? 'YOU' : car.driver.nick;
    ctx.fillText(label, x + 46, ry);
    ctx.textAlign = 'right';
    ctx.font = `12.5px ${FONT_STACK}`;
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    const gap = i === 0 ? formatTime(race.time) : formatGap(car.gapAhead);
    ctx.fillText(gap, x + w - 12, ry);
    ctx.textAlign = 'left';
  });
}

function drawMinimap(ctx, race) {
  const track = race.track;
  const art = trackArt(track);
  const x = 14;
  const y = VIEW_H - 152;
  const w = 208;
  const h = 138;
  panel(ctx, x, y, w, h, 0.66);
  ctx.font = `bold 11px ${FONT_STACK}`;
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.textAlign = 'left';
  ctx.fillText('COURSE MAP', x + 12, y + 18);
  const b = art.bounds;
  const sx = (w - 24) / (b.maxX - b.minX);
  const sy = (h - 34) / (b.maxY - b.minY);
  const s = Math.min(sx, sy);
  const ox = x + 12 + ((w - 24) - (b.maxX - b.minX) * s) / 2;
  const oy = y + 26 + ((h - 34) - (b.maxY - b.minY) * s) / 2;
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  track.points.forEach((pt, i) => {
    const mx = ox + (pt.x - b.minX) * s;
    const my = oy + (pt.y - b.minY) * s;
    if (i === 0) ctx.moveTo(mx, my);
    else ctx.lineTo(mx, my);
  });
  ctx.closePath();
  ctx.stroke();
  for (const car of race.cars) {
    const mx = ox + (car.x - b.minX) * s;
    const my = oy + (car.y - b.minY) * s;
    ctx.fillStyle = car.isPlayer ? '#ffd94d' : car.carDef.body;
    ctx.beginPath();
    ctx.arc(mx, my, car.isPlayer ? 4 : 3, 0, Math.PI * 2);
    ctx.fill();
    if (car.isPlayer) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
  }
}

function drawGauges(ctx, race, tNow) {
  const p = race.player;
  const kmh = Math.round(Math.abs(p.speed) * 0.62);
  const ratio = clamp(Math.abs(p.speed) / p.perf.topSpeed, 0, 1);
  const gear = Math.min(6, 1 + Math.floor(ratio * 5.4));

  // speed readout
  ctx.textAlign = 'right';
  ctx.font = `bold 46px ${FONT_STACK}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(String(kmh), 1258, 512);
  ctx.font = `bold 14px ${FONT_STACK}`;
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.fillText('km/h', 1258, 532);

  // boost bar
  const bx = 1022;
  const bw = 236;
  panel(ctx, bx, 548, bw, 30, 0.66);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  roundRect(ctx, bx + 8, 556, bw - 16, 8, 4);
  ctx.fill();
  const fillW = (bw - 16) * (p.boost / 100);
  const grad = ctx.createLinearGradient(bx, 0, bx + bw, 0);
  grad.addColorStop(0, '#ff9a3c');
  grad.addColorStop(1, '#ffd94d');
  ctx.fillStyle = grad;
  if (fillW > 2) {
    roundRect(ctx, bx + 8, 556, fillW, 8, 4);
    ctx.fill();
  }
  ctx.font = `bold 11px ${FONT_STACK}`;
  ctx.textAlign = 'left';
  const ready = p.boost >= 99.5;
  ctx.fillStyle = ready && Math.sin(tNow * 7) > 0 ? '#ffd94d' : 'rgba(255,255,255,0.8)';
  ctx.fillText(ready ? '⚡ SHIFT READY — SPACE' : 'BOOST', bx + 8, 546 + 30 - 22 + 14);

  // chips: DRAFT and DRIFT
  let chipX = bx;
  if (p.drafting) {
    const pulse = 0.75 + Math.sin(tNow * 9) * 0.25;
    ctx.fillStyle = `rgba(34, 190, 230, ${0.85 * pulse})`;
    roundRect(ctx, chipX, 588, 108, 26, 13);
    ctx.fill();
    ctx.fillStyle = '#04222e';
    ctx.font = `bold 14px ${FONT_STACK}`;
    ctx.fillText('≋ DRAFT!', chipX + 12, 606);
    chipX += 118;
  }
  if (p.drifting || p.driftScore > 0) {
    ctx.fillStyle = 'rgba(20, 22, 36, 0.75)';
    roundRect(ctx, chipX, 588, 168, 26, 13);
    ctx.fill();
    ctx.fillStyle = '#ffb35c';
    ctx.font = `bold 13.5px ${FONT_STACK}`;
    const score = Math.round(p.driftScore);
    ctx.fillText(p.drifting ? `DRIFT ×${p.driftMult}` : `DRIFT ${score}`, chipX + 12, 606);
  }

  // circular gear gauge
  const gx = 1214;
  const gy = 656;
  const r = 42;
  ctx.fillStyle = 'rgba(8, 10, 20, 0.78)';
  ctx.beginPath();
  ctx.arc(gx, gy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // rev arc
  const a0 = Math.PI * 0.75;
  const a1 = Math.PI * 2.25;
  ctx.strokeStyle = ratio > 0.86 ? '#ff5348' : '#ffd94d';
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.arc(gx, gy, r - 6, a0, a0 + (a1 - a0) * ratio);
  ctx.stroke();
  for (let g = 1; g <= 6; g++) {
    const a = a0 + (a1 - a0) * ((g - 0.5) / 6);
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.fillRect(gx + Math.cos(a) * (r - 13) - 1, gy + Math.sin(a) * (r - 13) - 1, 2, 2);
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = `bold 30px ${FONT_STACK}`;
  ctx.textAlign = 'center';
  ctx.fillText(String(gear), gx, gy + 6);
  ctx.font = `bold 9.5px ${FONT_STACK}`;
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.fillText('GEAR', gx, gy + 22);
  ctx.textAlign = 'left';
}
