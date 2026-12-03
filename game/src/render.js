// Sahara Sprint — rendering: the four hand-painted worlds (pre-rendered
// backdrops dense with trees, water, rock and lamplight), the detailed
// top-down cars, headlight beams on the dark circuits, and the rich
// race HUD with course map, gear gauge, boost and drift readouts.

import { BOOST_MAX, FONT, RACE_LAPS, VIEW_H, VIEW_W } from './config.js';
import { TOUCH_BUTTONS } from './input.js';
import { fmtTime, gearOf, kmhOf, playerPosition } from './race.js';
import { clamp, makeRng, range } from './random.js';
import { centrelineDistance, pointAt } from './tracks.js';

const backdropCache = new Map();

export function backdropFor(track) {
  if (!backdropCache.has(track.id)) {
    const canvas = document.createElement('canvas');
    canvas.width = VIEW_W;
    canvas.height = VIEW_H;
    paintBackdrop(canvas.getContext('2d'), track);
    backdropCache.set(track.id, canvas);
  }
  return backdropCache.get(track.id);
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

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp(((n >> 16) & 255) * f, 0, 255);
  const g = clamp(((n >> 8) & 255) * f, 0, 255);
  const b = clamp((n & 255) * f, 0, 255);
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}

// ---- backdrop painting -------------------------------------------------

function paintBackdrop(ctx, track) {
  const rng = makeRng(9000 + track.id.length * 771 + track.length | 0);
  const pal = track.palette;

  // Ground: layered gradient, then thousands of texture speckles so no
  // patch of the world is ever flat.
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, pal.groundFar);
  grad.addColorStop(0.5, pal.ground);
  grad.addColorStop(1, pal.groundFar);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  for (let i = 0; i < 2400; i++) {
    const x = rng() * VIEW_W;
    const y = rng() * VIEW_H;
    ctx.globalAlpha = 0.04 + rng() * 0.09;
    ctx.fillStyle = rng() > 0.5 ? '#ffffff' : '#000000';
    ctx.fillRect(x, y, 1 + rng() * 2.6, 1 + rng() * 2.2);
  }
  ctx.globalAlpha = 1;

  if (track.id === 'touge') paintMountains(ctx, rng);
  if (track.id === 'neon') paintSkyline(ctx, rng);
  if (track.id === 'canyon') paintStrataGround(ctx, rng);

  paintRoad(ctx, track, rng);
  paintDecor(ctx, track, rng);
  if (track.dark) paintVignette(ctx);
}

function paintMountains(ctx, rng) {
  // Layered ridges with fog bands across the top of the frame.
  const layers = [
    { y: 96, color: '#26374a', a: 0.85 },
    { y: 66, color: '#1d2c3e', a: 0.9 },
    { y: 40, color: '#152232', a: 0.95 },
  ];
  for (const layer of layers) {
    ctx.globalAlpha = layer.a;
    ctx.fillStyle = layer.color;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    let y = layer.y;
    for (let x = 0; x <= VIEW_W; x += 90) {
      y = layer.y + Math.sin(x * 0.011 + layer.y) * 16 + (rng() - 0.5) * 12;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(VIEW_W, 0);
    ctx.closePath();
    ctx.fill();
    const fog = ctx.createLinearGradient(0, layer.y - 6, 0, layer.y + 30);
    fog.addColorStop(0, 'rgba(190,205,225,0)');
    fog.addColorStop(0.5, 'rgba(190,205,225,0.20)');
    fog.addColorStop(1, 'rgba(190,205,225,0)');
    ctx.globalAlpha = 1;
    ctx.fillStyle = fog;
    ctx.fillRect(0, layer.y - 6, VIEW_W, 36);
  }
  ctx.globalAlpha = 1;
}

function paintStrataGround(ctx, rng) {
  ctx.save();
  for (let i = 0; i < 26; i++) {
    ctx.globalAlpha = 0.05 + rng() * 0.06;
    ctx.fillStyle = rng() > 0.5 ? '#e8a06a' : '#6e3a1e';
    const y = rng() * VIEW_H;
    ctx.fillRect(0, y, VIEW_W, 6 + rng() * 22);
  }
  ctx.restore();
}

function paintSkyline(ctx, rng) {
  // Neon City's backdrop layer: a ring of towers around the circuit,
  // slabs of dark glass pricked with lit windows in pink, cyan and
  // warm white, and two big district glows on the horizon.
  ctx.save();
  for (const [gx, gy, color] of [[240, 60, 'rgba(255,79,216,0.10)'], [1020, 640, 'rgba(55,224,230,0.10)'], [1080, 70, 'rgba(140,90,255,0.10)']]) {
    const g = ctx.createRadialGradient(gx, gy, 4, gx, gy, 260);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(gx - 260, gy - 260, 520, 520);
  }
  const winColors = ['#ffd76a', '#ff9ae2', '#9ae8ff', '#f5f0e6', '#b49aff'];
  const tower = (x, y, w, h) => {
    ctx.fillStyle = '#0a0d18';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = 'rgba(120,150,200,0.20)';
    ctx.fillRect(x, y, w, 2);
    for (let wy = y + 7; wy < y + h - 5; wy += 9) {
      for (let wx = x + 5; wx < x + w - 5; wx += 8) {
        if (rng() < 0.42) continue;
        ctx.fillStyle = winColors[Math.floor(rng() * winColors.length)];
        ctx.globalAlpha = 0.35 + rng() * 0.6;
        ctx.fillRect(wx, wy, 3.6, 4.6);
      }
    }
    ctx.globalAlpha = 1;
  };
  // Top and bottom tower rows.
  let x = -10;
  while (x < VIEW_W) {
    const w = 44 + rng() * 62;
    tower(x, -6, w, 52 + rng() * 58);
    x += w + 6 + rng() * 22;
  }
  x = -10;
  while (x < VIEW_W) {
    const w = 44 + rng() * 62;
    const h = 52 + rng() * 58;
    tower(x, VIEW_H - h + 6, w, h);
    x += w + 6 + rng() * 22;
  }
  // Side clusters in the corners.
  for (let i = 0; i < 5; i++) {
    tower(-6, 120 + i * 108, 40 + rng() * 30, 84 + rng() * 30);
    tower(VIEW_W - 34 - rng() * 30, 110 + i * 112, 40 + rng() * 30, 84 + rng() * 30);
  }
  ctx.restore();
}

function tracePath(ctx, track) {
  ctx.beginPath();
  track.samples.forEach((s, i) => {
    if (i === 0) ctx.moveTo(s.x, s.y);
    else ctx.lineTo(s.x, s.y);
  });
  ctx.closePath();
}

function paintRoad(ctx, track, rng) {
  const pal = track.palette;
  const half = track.roadHalf;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Soft shadow under the road ribbon.
  ctx.save();
  ctx.translate(0, 5);
  tracePath(ctx, track);
  ctx.strokeStyle = 'rgba(0,0,0,0.32)';
  ctx.lineWidth = half * 2 + 18;
  ctx.stroke();
  ctx.restore();

  // Kerbs: alternating bands via two dashed strokes.
  tracePath(ctx, track);
  ctx.strokeStyle = pal.kerbA;
  ctx.lineWidth = half * 2 + 10;
  ctx.setLineDash([26, 26]);
  ctx.stroke();
  tracePath(ctx, track);
  ctx.strokeStyle = pal.kerbB;
  ctx.lineDashOffset = 26;
  ctx.stroke();
  ctx.setLineDash([]);

  // Asphalt with a lighter worn centre.
  tracePath(ctx, track);
  ctx.strokeStyle = pal.road;
  ctx.lineWidth = half * 2;
  ctx.stroke();
  tracePath(ctx, track);
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = half * 2 - 16;
  ctx.stroke();

  // Asphalt grain.
  for (let i = 0; i < 700; i++) {
    const p = pointAt(track, rng() * track.length);
    const lat = (rng() * 2 - 1) * (half - 6);
    const x = p.x + Math.cos(p.ang + Math.PI / 2) * lat;
    const y = p.y + Math.sin(p.ang + Math.PI / 2) * lat;
    ctx.globalAlpha = 0.05 + rng() * 0.07;
    ctx.fillStyle = rng() > 0.5 ? '#fff' : '#000';
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.globalAlpha = 1;

  // Wet sheen: broad gloss plus bright streaks along the straights.
  if (track.wet) {
    tracePath(ctx, track);
    ctx.strokeStyle = 'rgba(190,215,245,0.10)';
    ctx.lineWidth = half * 1.5;
    ctx.stroke();
    for (let i = 0; i < 46; i++) {
      const p = pointAt(track, rng() * track.length);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.ang);
      const g = ctx.createLinearGradient(-30, 0, 30, 0);
      g.addColorStop(0, 'rgba(200,225,255,0)');
      g.addColorStop(0.5, 'rgba(200,225,255,0.13)');
      g.addColorStop(1, 'rgba(200,225,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(-30, -half * 0.5, 60, half);
      ctx.restore();
    }
    // Neon City: long pink/cyan reflection streaks smeared down the
    // wet asphalt by the signs and towers.
    if (track.id === 'neon') {
      const streakColors = ['255,79,216', '55,224,230', '180,154,255', '255,215,106'];
      for (let i = 0; i < 64; i++) {
        const p = pointAt(track, rng() * track.length);
        const lat = (rng() * 2 - 1) * (half - 8);
        const x = p.x + Math.cos(p.ang + Math.PI / 2) * lat;
        const y = p.y + Math.sin(p.ang + Math.PI / 2) * lat;
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(p.ang);
        const c = streakColors[Math.floor(rng() * streakColors.length)];
        const g2 = ctx.createLinearGradient(-34, 0, 34, 0);
        g2.addColorStop(0, `rgba(${c},0)`);
        g2.addColorStop(0.5, `rgba(${c},0.20)`);
        g2.addColorStop(1, `rgba(${c},0)`);
        ctx.fillStyle = g2;
        ctx.fillRect(-34, -3.2, 68, 6.4);
        ctx.restore();
      }
    }
  }

  // Centre dashes.
  tracePath(ctx, track);
  ctx.strokeStyle = pal.line;
  ctx.globalAlpha = track.dark ? 0.55 : 0.4;
  ctx.lineWidth = 3;
  ctx.setLineDash([20, 26]);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;

  // Start / finish checker strip.
  const s = pointAt(track, 0);
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(s.ang + Math.PI / 2);
  const cols = 10;
  const cw = (half * 2) / cols;
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 ? '#14161c' : '#f2f3f5';
      ctx.fillRect(-half + c * cw, -7 + r * 7, cw, 7);
    }
  }
  ctx.restore();
  ctx.restore();
}

function freeSpot(track, rng, margin) {
  for (let tries = 0; tries < 24; tries++) {
    const x = 26 + rng() * (VIEW_W - 52);
    const y = 26 + rng() * (VIEW_H - 52);
    if (centrelineDistance(track, x, y) > track.roadHalf + margin) return { x, y };
  }
  return null;
}

function drawTree(ctx, x, y, r, colors, rng, conifer) {
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(x + 3, y + 5, r * 0.95, r * 0.5, 0, 0, 6.29);
  ctx.fill();
  ctx.fillStyle = '#4a3626';
  ctx.fillRect(x - 1.6, y - 2, 3.2, r * 0.5);
  if (conifer) {
    for (let i = 0; i < 3; i++) {
      const w = r * (1.05 - i * 0.24);
      const top = y - r * (0.4 + i * 0.5);
      ctx.fillStyle = colors[i % colors.length];
      ctx.beginPath();
      ctx.moveTo(x - w / 2, top + r * 0.62);
      ctx.lineTo(x, top - r * 0.35);
      ctx.lineTo(x + w / 2, top + r * 0.62);
      ctx.closePath();
      ctx.fill();
    }
    return;
  }
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = colors[i % colors.length];
    ctx.beginPath();
    ctx.arc(x + (rng() - 0.5) * r * 0.7, y + (rng() - 0.5) * r * 0.5 - i * 1.6, r * (0.62 - i * 0.09), 0, 6.29);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  ctx.beginPath();
  ctx.arc(x - r * 0.25, y - r * 0.3, r * 0.3, 0, 6.29);
  ctx.fill();
}

function drawSakura(ctx, x, y, r, colors, rng) {
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.ellipse(x + 3, y + 5, r, r * 0.5, 0, 0, 6.29);
  ctx.fill();
  ctx.strokeStyle = '#3a2a30';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x, y + r * 0.5);
  ctx.quadraticCurveTo(x + 3, y, x - 2, y - r * 0.4);
  ctx.stroke();
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = colors[i % colors.length];
    ctx.beginPath();
    ctx.arc(x + (rng() - 0.5) * r * 1.1, y - r * 0.3 + (rng() - 0.5) * r * 0.6, r * (0.5 - i * 0.05), 0, 6.29);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,240,248,0.5)';
  for (let i = 0; i < 7; i++) {
    ctx.beginPath();
    ctx.arc(x + (rng() - 0.5) * r * 1.5, y + (rng() - 0.5) * r, 1.6, 0, 6.29);
    ctx.fill();
  }
}

function drawRock(ctx, x, y, r, color, rng) {
  ctx.fillStyle = color;
  ctx.beginPath();
  const n = 6;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const rad = r * (0.7 + rng() * 0.45);
    const px = x + Math.cos(a) * rad;
    const py = y + Math.sin(a) * rad * 0.72;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.13)';
  ctx.beginPath();
  ctx.ellipse(x - r * 0.2, y - r * 0.25, r * 0.34, r * 0.18, -0.5, 0, 6.29);
  ctx.fill();
}

function paintDecor(ctx, track, rng) {
  const pal = track.palette;
  const id = track.id;

  // Dense tree cover everywhere the road is not.
  const treeCount = id === 'touge' ? 300 : id === 'canyon' ? 60 : id === 'neon' ? 52 : 120;
  for (let i = 0; i < treeCount; i++) {
    const spot = freeSpot(track, rng, 14 + rng() * 30);
    if (!spot) continue;
    const r = 13 + rng() * 17;
    if (id === 'touge') {
      if (rng() < 0.3) drawSakura(ctx, spot.x, spot.y, r, pal.sakura, rng);
      else drawTree(ctx, spot.x, spot.y, r * 1.25, pal.tree, rng, rng() < 0.62);
    } else if (id === 'dunes') {
      if (rng() < 0.24) drawPalm(ctx, spot.x, spot.y, r, rng);
      else if (rng() < 0.4) drawCactus(ctx, spot.x, spot.y, r, rng);
      else drawTree(ctx, spot.x, spot.y, r * 0.8, pal.tree, rng, false);
    } else if (id === 'canyon') {
      drawRock(ctx, spot.x, spot.y, r * (0.8 + rng() * 0.8), pal.rock, rng);
    } else if (id === 'neon') {
      // Sakura for contrast against the neon, dark street trees between.
      if (rng() < 0.42) drawSakura(ctx, spot.x, spot.y, r, pal.sakura, rng);
      else drawTree(ctx, spot.x, spot.y, r * 0.9, pal.tree, rng, rng() < 0.35);
    } else {
      drawTree(ctx, spot.x, spot.y, r, pal.tree, rng, rng() < 0.3);
    }
  }

  if (id === 'touge') paintTougeDressing(ctx, track, rng);
  if (id === 'dunes') paintDunesDressing(ctx, track, rng);
  if (id === 'neon') paintNeonDressing(ctx, track, rng);
  if (id === 'canyon') paintCanyonDressing(ctx, track, rng);
}

function drawPalm(ctx, x, y, r, rng) {
  ctx.strokeStyle = '#7a5a34';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x, y + r * 0.6);
  ctx.quadraticCurveTo(x + 4, y, x + 9, y - r * 0.7);
  ctx.stroke();
  ctx.strokeStyle = '#4d7c3a';
  ctx.lineWidth = 3;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + rng() * 0.4;
    ctx.beginPath();
    ctx.moveTo(x + 9, y - r * 0.7);
    ctx.quadraticCurveTo(
      x + 9 + Math.cos(a) * r * 0.7, y - r * 0.7 + Math.sin(a) * r * 0.4 - 4,
      x + 9 + Math.cos(a) * r * 1.05, y - r * 0.7 + Math.sin(a) * r * 0.62 + 6,
    );
    ctx.stroke();
  }
}

function drawCactus(ctx, x, y, r, rng) {
  ctx.fillStyle = '#3f7031';
  rr(ctx, x - 3.4, y - r * 0.8, 6.8, r * 1.3, 3.4);
  ctx.fill();
  rr(ctx, x - r * 0.62, y - r * 0.34, 5.4, r * 0.55, 2.7);
  ctx.fill();
  rr(ctx, x + r * 0.3, y - r * 0.5, 5.4, r * 0.66, 2.7);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fillRect(x - 1.4, y - r * 0.7, 1.6, r * 1.1);
  if (rng() < 0.4) {
    ctx.fillStyle = '#e86a8a';
    ctx.beginPath();
    ctx.arc(x, y - r * 0.86, 3, 0, 6.29);
    ctx.fill();
  }
}

function paintTougeDressing(ctx, track, rng) {
  // Red torii gate beside an upper bend (about a third of the lap in).
  const gate = pointAt(track, track.length * 0.34);
  const side = 1;
  const gx = gate.x + Math.cos(gate.ang + Math.PI / 2) * (track.roadHalf + 34) * side;
  const gy = gate.y + Math.sin(gate.ang + Math.PI / 2) * (track.roadHalf + 34) * side;
  drawTorii(ctx, gx, gy, gate.ang);

  // Street lamps with warm pools, alternating sides.
  for (let d = 60; d < track.length; d += 150) {
    const p = pointAt(track, d);
    const s = (Math.floor(d / 150) % 2 === 0) ? 1 : -1;
    const x = p.x + Math.cos(p.ang + Math.PI / 2) * (track.roadHalf + 13) * s;
    const y = p.y + Math.sin(p.ang + Math.PI / 2) * (track.roadHalf + 13) * s;
    drawLamp(ctx, x, y, '#ffb45e');
  }

  // Guardrails hugging the outside of the tightest bends.
  ctx.save();
  ctx.strokeStyle = 'rgba(200,210,222,0.65)';
  ctx.lineWidth = 3;
  for (let i = 0; i < track.count; i += 2) {
    const s = track.samples[i];
    if (s.curve < 0.16) continue;
    const s2 = track.samples[(i + 2) % track.count];
    for (const sideSign of [-1, 1]) {
      const off = track.roadHalf + 6;
      ctx.beginPath();
      ctx.moveTo(s.x + Math.cos(s.ang + Math.PI / 2) * off * sideSign, s.y + Math.sin(s.ang + Math.PI / 2) * off * sideSign);
      ctx.lineTo(s2.x + Math.cos(s2.ang + Math.PI / 2) * off * sideSign, s2.y + Math.sin(s2.ang + Math.PI / 2) * off * sideSign);
      ctx.stroke();
    }
  }
  ctx.restore();

  // Puddles beside the road, catching the light.
  for (let i = 0; i < 26; i++) {
    const spot = freeSpot(track, rng, 2);
    if (!spot) continue;
    if (centrelineDistance(track, spot.x, spot.y) > track.roadHalf + 42) continue;
    const rx = 12 + rng() * 22;
    const g = ctx.createRadialGradient(spot.x, spot.y, 1, spot.x, spot.y, rx);
    g.addColorStop(0, 'rgba(190,220,250,0.34)');
    g.addColorStop(1, 'rgba(190,220,250,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(spot.x, spot.y, rx, rx * 0.42, rng() * 3, 0, 6.29);
    ctx.fill();
  }
}

function drawTorii(ctx, x, y, ang) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(0, 16, 30, 7, 0, 0, 6.29);
  ctx.fill();
  ctx.fillStyle = '#c23327';
  ctx.fillRect(-20, -14, 5.4, 30);
  ctx.fillRect(15, -14, 5.4, 30);
  ctx.fillRect(-27, -19, 54, 6);
  ctx.fillRect(-22, -9, 44, 4.6);
  ctx.fillStyle = '#e0483a';
  ctx.fillRect(-27, -19, 54, 2.4);
  ctx.fillStyle = '#ffd76a';
  ctx.fillRect(-2.4, -17, 4.8, 9);
  ctx.restore();
}

function drawLamp(ctx, x, y, color) {
  const g = ctx.createRadialGradient(x, y, 1, x, y, 30);
  g.addColorStop(0, 'rgba(255,190,100,0.5)');
  g.addColorStop(1, 'rgba(255,190,100,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, 30, 0, 6.29);
  ctx.fill();
  ctx.fillStyle = '#20242c';
  ctx.fillRect(x - 1.6, y - 7, 3.2, 9);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y - 8, 3.4, 0, 6.29);
  ctx.fill();
}

function paintDunesDressing(ctx, track, rng) {
  // Grandstand + gantry at the start, billboards and tyre stacks.
  const s = pointAt(track, 0);
  const nx = Math.cos(s.ang + Math.PI / 2);
  const ny = Math.sin(s.ang + Math.PI / 2);
  const gx = s.x - nx * (track.roadHalf + 52);
  const gy = s.y - ny * (track.roadHalf + 52);
  drawGrandstand(ctx, gx, gy, s.ang, rng);
  drawGantry(ctx, s.x, s.y, s.ang, track.roadHalf, 'SAHARA SPRINT');

  for (let i = 0; i < 3; i++) {
    const p = pointAt(track, track.length * (0.22 + i * 0.27));
    const bx = p.x - Math.cos(p.ang + Math.PI / 2) * (track.roadHalf + 40);
    const by = p.y - Math.sin(p.ang + Math.PI / 2) * (track.roadHalf + 40);
    drawBillboard(ctx, bx, by, p.ang, ['GOLDEN DUNES', 'SAHARA CUP', 'FALCON OIL'][i]);
  }
  // Tyre stacks on the fast corners.
  for (let i = 0; i < track.count; i += 6) {
    const smp = track.samples[i];
    if (smp.curve < 0.13 || rng() < 0.45) continue;
    const off = track.roadHalf + 13;
    for (const sgn of [-1, 1]) {
      if (rng() < 0.5) continue;
      const x = smp.x + Math.cos(smp.ang + Math.PI / 2) * off * sgn;
      const y = smp.y + Math.sin(smp.ang + Math.PI / 2) * off * sgn;
      drawTyres(ctx, x, y);
    }
  }
  // A small oasis pond in the infield.
  ctx.fillStyle = '#3f8ea6';
  ctx.beginPath();
  ctx.ellipse(660, 380, 66, 30, 0.3, 0, 6.29);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath();
  ctx.ellipse(640, 372, 26, 9, 0.3, 0, 6.29);
  ctx.fill();
}

function drawGrandstand(ctx, x, y, ang, rng) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.fillRect(-96, -22, 192, 62);
  ctx.fillStyle = '#5a4632';
  ctx.fillRect(-92, -30, 184, 58);
  const dotColors = ['#f2f3f5', '#d8404f', '#39c2d7', '#f2b52e', '#7ac74f', '#e8762c'];
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 34; col++) {
      ctx.fillStyle = dotColors[Math.floor(rng() * dotColors.length)];
      ctx.fillRect(-86 + col * 5.2, -24 + row * 8.6, 3.2, 4.6);
    }
  }
  ctx.fillStyle = '#2e2a26';
  ctx.fillRect(-100, -40, 200, 12);
  ctx.fillStyle = '#f2b52e';
  ctx.font = '700 10px ' + '"Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('SAHARA SPRINT · GRAND PRIX', 0, -31);
  ctx.restore();
}

function drawGantry(ctx, x, y, ang, roadHalf, text) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang + Math.PI / 2);
  ctx.fillStyle = '#22262e';
  ctx.fillRect(-roadHalf - 8, -4, 6, 8);
  ctx.fillRect(roadHalf + 2, -4, 6, 8);
  ctx.fillStyle = '#2c313a';
  ctx.fillRect(-roadHalf - 10, -13, roadHalf * 2 + 20, 10);
  ctx.fillStyle = '#ffd76a';
  ctx.font = '700 9px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(text, 0, -5.4);
  ctx.restore();
}

function drawBillboard(ctx, x, y, ang, text) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.fillRect(-36, -12, 76, 30);
  ctx.fillStyle = '#20303e';
  ctx.fillRect(-38, -15, 76, 28);
  ctx.strokeStyle = '#f2b52e';
  ctx.lineWidth = 2;
  ctx.strokeRect(-38, -15, 76, 28);
  ctx.fillStyle = '#f5f0e6';
  ctx.font = '700 10px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(text, 0, 2);
  ctx.restore();
}

function drawTyres(ctx, x, y) {
  for (const [ox, oy] of [[0, 0], [9, 3], [4, -7]]) {
    ctx.fillStyle = '#191b1f';
    ctx.beginPath();
    ctx.arc(x + ox, y + oy, 6.4, 0, 6.29);
    ctx.fill();
    ctx.fillStyle = '#3a3e46';
    ctx.beginPath();
    ctx.arc(x + ox, y + oy, 2.8, 0, 6.29);
    ctx.fill();
  }
}

function paintNeonDressing(ctx, track, rng) {
  // City blocks fill the infield and the outer blocks: dark slabs
  // pricked with lit windows and the odd neon roofline.
  const winColors = ['#ffd76a', '#ff9ae2', '#9ae8ff', '#f5f0e6'];
  for (let i = 0; i < 12; i++) {
    const spot = freeSpot(track, rng, 34);
    if (!spot) continue;
    const w = 62 + rng() * 58;
    const h = 40 + rng() * 44;
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.fillRect(spot.x - w / 2 + 3, spot.y - h / 2 + 4, w, h);
    ctx.fillStyle = '#0a0e1c';
    ctx.fillRect(spot.x - w / 2, spot.y - h / 2, w, h);
    ctx.strokeStyle = rng() < 0.4 ? 'rgba(255,79,216,0.5)' : 'rgba(120,150,200,0.28)';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(spot.x - w / 2, spot.y - h / 2, w, h);
    for (let wy = spot.y - h / 2 + 6; wy < spot.y + h / 2 - 5; wy += 9) {
      for (let wx = spot.x - w / 2 + 5; wx < spot.x + w / 2 - 5; wx += 8) {
        if (rng() < 0.55) continue;
        ctx.fillStyle = winColors[Math.floor(rng() * winColors.length)];
        ctx.globalAlpha = 0.3 + rng() * 0.55;
        ctx.fillRect(wx, wy, 3.4, 4.4);
      }
    }
    ctx.globalAlpha = 1;
  }

  // Glowing billboards with the district's own signs, alternating pink
  // and cyan street lamps, guardrails along the fast edges, and a
  // start gantry in full neon.
  const signs = [
    ['NEON BAY', '#ff4fd8'],
    ['ARCADE', '#37e0e6'],
    ['RAMEN 24H', '#ffd76a'],
    ['TURBO', '#b49aff'],
    ['NEON BAY', '#37e0e6'],
    ['ARCADE', '#ff4fd8'],
  ];
  signs.forEach(([text, color], i) => {
    const p = pointAt(track, track.length * (0.1 + i * 0.155));
    const s = i % 2 === 0 ? -1 : 1;
    const x = p.x + Math.cos(p.ang + Math.PI / 2) * (track.roadHalf + 44) * s;
    const y = p.y + Math.sin(p.ang + Math.PI / 2) * (track.roadHalf + 44) * s;
    drawNeonSign(ctx, x, y, p.ang, text, color);
  });

  // Guardrails on both edges wherever the road runs fast and straight.
  ctx.save();
  ctx.strokeStyle = 'rgba(190,205,230,0.55)';
  ctx.lineWidth = 3;
  for (let i = 0; i < track.count; i += 2) {
    const s = track.samples[i];
    if (s.curve > 0.1) continue;
    const s2 = track.samples[(i + 2) % track.count];
    for (const sideSign of [-1, 1]) {
      const off = track.roadHalf + 6;
      ctx.beginPath();
      ctx.moveTo(s.x + Math.cos(s.ang + Math.PI / 2) * off * sideSign, s.y + Math.sin(s.ang + Math.PI / 2) * off * sideSign);
      ctx.lineTo(s2.x + Math.cos(s2.ang + Math.PI / 2) * off * sideSign, s2.y + Math.sin(s2.ang + Math.PI / 2) * off * sideSign);
      ctx.stroke();
    }
  }
  ctx.restore();

  // Street lamps alternating neon pink and cyan.
  for (let d = 90; d < track.length; d += 175) {
    const p = pointAt(track, d);
    const k = Math.floor(d / 175);
    const s = k % 2 === 0 ? 1 : -1;
    drawLamp(ctx,
      p.x + Math.cos(p.ang + Math.PI / 2) * (track.roadHalf + 13) * s,
      p.y + Math.sin(p.ang + Math.PI / 2) * (track.roadHalf + 13) * s,
      k % 2 === 0 ? '#ff9ae2' : '#9ae8ff');
  }
  const s0 = pointAt(track, 0);
  drawGantry(ctx, s0.x, s0.y, s0.ang, track.roadHalf, 'NEON CITY');
}

function drawNeonSign(ctx, x, y, ang, text, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  // Glow pool spilling toward the street.
  const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 52);
  g.addColorStop(0, color + '55');
  g.addColorStop(1, color + '00');
  ctx.fillStyle = g;
  ctx.fillRect(-52, -52, 104, 104);
  ctx.fillStyle = '#0a0d18';
  ctx.fillRect(-46, -16, 92, 32);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.4;
  ctx.strokeRect(-46, -16, 92, 32);
  ctx.fillStyle = color;
  ctx.font = '800 14px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(text, 0, 5);
  ctx.restore();
}

function paintCanyonDressing(ctx, track, rng) {
  // Strata mesas ringing the course.
  for (let i = 0; i < 7; i++) {
    const spot = freeSpot(track, rng, 66);
    if (!spot) continue;
    drawMesa(ctx, spot.x, spot.y, 44 + rng() * 60, rng);
  }
  for (let i = 0; i < 12; i++) {
    const spot = freeSpot(track, rng, 10);
    if (spot) drawCactus(ctx, spot.x, spot.y, 12 + rng() * 8, rng);
  }
}

function drawMesa(ctx, x, y, r, rng) {
  const bands = ['#8a4a28', '#a05a30', '#b96f3e', '#c97f4a'];
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.beginPath();
  ctx.ellipse(x + 6, y + 10, r * 1.1, r * 0.5, 0, 0, 6.29);
  ctx.fill();
  for (let i = 0; i < bands.length; i++) {
    const rr2 = r * (1 - i * 0.16);
    ctx.fillStyle = bands[i];
    ctx.beginPath();
    const n = 8;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + i * 0.3;
      const rad = rr2 * (0.82 + rng() * 0.2);
      const px = x + Math.cos(a) * rad;
      const py = y + Math.sin(a) * rad * 0.62 - i * 3;
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }
}

function paintVignette(ctx) {
  const g = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.42, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.95);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,0.42)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

// ---- cars ---------------------------------------------------------------

// Detailed top-down car, 36×18 at scale 1, drawn along +x. Used on the
// track and, scaled up, on the select cards.
export function drawCar(ctx, car, scale = 1, opts = {}) {
  const def = car.def ?? car;
  const steering = car.steeringVisual ?? 0;
  ctx.save();
  ctx.scale(scale, scale);
  // Shadow
  ctx.fillStyle = 'rgba(0,0,0,0.34)';
  ctx.beginPath();
  ctx.ellipse(1.5, 3, 19, 9.4, 0, 0, 6.29);
  ctx.fill();
  // Wheels
  ctx.fillStyle = '#0c0d10';
  const wy = 8.6;
  for (const [wx, front] of [[-11.5, 0], [11, 1]]) {
    for (const s of [-1, 1]) {
      ctx.save();
      ctx.translate(wx, s * wy);
      if (front) ctx.rotate(steering * 0.42);
      rr(ctx, -4.6, -2.2, 9.2, 4.4, 1.8);
      ctx.fill();
      ctx.restore();
    }
  }
  // Body
  const bodyGrad = ctx.createLinearGradient(0, -9, 0, 9);
  bodyGrad.addColorStop(0, shade(def.body, 1.22));
  bodyGrad.addColorStop(0.5, def.body);
  bodyGrad.addColorStop(1, shade(def.body, 0.72));
  ctx.fillStyle = bodyGrad;
  rr(ctx, -18, -8.6, 36, 17.2, 6.5);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.4)';
  ctx.lineWidth = 1;
  ctx.stroke();
  // Nose taper highlight
  ctx.fillStyle = 'rgba(255,255,255,0.20)';
  ctx.beginPath();
  ctx.ellipse(10, 0, 9, 5.4, 0, 0, 6.29);
  ctx.fill();
  // Racing stripe
  ctx.fillStyle = def.accent;
  ctx.fillRect(-17, -2.1, 34, 4.2);
  // Windscreen + cabin
  ctx.fillStyle = '#141a22';
  rr(ctx, -4.5, -6.4, 10.5, 12.8, 3.4);
  ctx.fill();
  ctx.fillStyle = 'rgba(160,210,245,0.5)';
  rr(ctx, 2.4, -5.6, 3.4, 11.2, 1.6);
  ctx.fill();
  ctx.fillStyle = shade(def.body, 0.9);
  rr(ctx, -9.5, -5.6, 5.4, 11.2, 2.4);
  ctx.fill();
  // Spoiler
  ctx.fillStyle = def.accent;
  ctx.fillRect(-19.4, -8.8, 3.6, 17.6);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(-16.6, -7.6, 1.6, 15.2);
  // Number roundel
  ctx.fillStyle = '#f5f0e6';
  ctx.beginPath();
  ctx.arc(-1.5, 0, 4.6, 0, 6.29);
  ctx.fill();
  ctx.fillStyle = '#171a20';
  ctx.font = '700 7px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(def.num), -1.5, 0.4);
  // Headlights + tail lights
  ctx.fillStyle = '#ffeeb8';
  ctx.fillRect(16.6, -6.4, 2.2, 3.4);
  ctx.fillRect(16.6, 3, 2.2, 3.4);
  ctx.fillStyle = opts.lit ? '#ff4a3c' : '#a32318';
  ctx.fillRect(-18.6, -6.6, 1.9, 3.6);
  ctx.fillRect(-18.6, 3, 1.9, 3.6);
  ctx.restore();
  ctx.textBaseline = 'alphabetic';
}

// Headlight beams for the dark circuits, drawn additively under the cars.
function drawBeams(ctx, cars) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const car of cars) {
    for (const s of [-1, 1]) {
      const lx = car.x + Math.cos(car.ang) * 17 - Math.sin(car.ang) * 4.9 * s;
      const ly = car.y + Math.sin(car.ang) * 17 + Math.cos(car.ang) * 4.9 * s;
      const g = ctx.createRadialGradient(lx, ly, 2, lx + Math.cos(car.ang) * 52, ly + Math.sin(car.ang) * 52, 74);
      g.addColorStop(0, 'rgba(255,238,180,0.20)');
      g.addColorStop(1, 'rgba(255,238,180,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.arc(lx, ly, 76, car.ang - 0.21, car.ang + 0.21);
      ctx.closePath();
      ctx.fill();
    }
    // Tail glow
    const tx = car.x - Math.cos(car.ang) * 18;
    const ty = car.y - Math.sin(car.ang) * 18;
    const g2 = ctx.createRadialGradient(tx, ty, 1, tx, ty, 15);
    g2.addColorStop(0, 'rgba(255,60,40,0.35)');
    g2.addColorStop(1, 'rgba(255,60,40,0)');
    ctx.fillStyle = g2;
    ctx.beginPath();
    ctx.arc(tx, ty, 15, 0, 6.29);
    ctx.fill();
  }
  ctx.restore();
}

// ---- world ---------------------------------------------------------------

export function drawWorld(ctx, race, fx) {
  const { track } = race;
  ctx.drawImage(backdropFor(track), 0, 0);
  if (fx.skids) ctx.drawImage(fx.skids.canvas, 0, 0);

  // Wet reflections: a soft sheen smeared under each car.
  if (track.wet) {
    ctx.save();
    for (const car of race.cars) {
      const g = ctx.createRadialGradient(car.x, car.y + 8, 2, car.x, car.y + 8, 30);
      g.addColorStop(0, 'rgba(200,225,255,0.13)');
      g.addColorStop(1, 'rgba(200,225,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(car.x, car.y + 8, 30, 12, 0, 0, 6.29);
      ctx.fill();
    }
    ctx.restore();
  }

  if (track.dark) drawBeams(ctx, race.cars);

  if (fx.ghost) {
    ctx.save();
    ctx.globalAlpha = 0.38;
    ctx.translate(fx.ghost.x, fx.ghost.y);
    ctx.rotate(fx.ghost.ang);
    drawCar(ctx, { def: race.player.def, steeringVisual: 0 }, 1, {});
    ctx.restore();
  }

  const sorted = race.cars.slice().sort((a, b) => a.y - b.y);
  for (const car of sorted) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.ang);
    car.steeringVisual = clamp(car.steering * 0.3, -0.5, 0.5);
    drawCar(ctx, car, 1, { lit: track.dark });
    ctx.restore();
    if (car.isPlayer && race.state !== 'done') drawPlayerMarker(ctx, car, fx.time);
  }

  fx.particles.draw(ctx);
  if (fx.rain) fx.rain.draw(ctx);
}

function drawPlayerMarker(ctx, car, time) {
  const bob = Math.sin(time * 5) * 2.4;
  ctx.save();
  ctx.translate(car.x, car.y - 30 + bob);
  ctx.fillStyle = '#ffd76a';
  ctx.strokeStyle = 'rgba(0,0,0,0.5)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(0, 7);
  ctx.lineTo(-6.4, -3);
  ctx.lineTo(6.4, -3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

// ---- HUD -----------------------------------------------------------------

function ordinal(n) {
  return n === 1 ? '1ST' : n === 2 ? '2ND' : n === 3 ? '3RD' : `${n}TH`;
}

function panel(ctx, x, y, w, h, accent) {
  ctx.save();
  ctx.fillStyle = 'rgba(8,11,18,0.78)';
  rr(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 1;
  ctx.stroke();
  if (accent) {
    ctx.fillStyle = accent;
    ctx.fillRect(x, y + 8, 4, h - 16);
  }
  ctx.restore();
}

export function drawHUD(ctx, race, opts) {
  const track = race.track;
  const p = race.player;
  const pos = playerPosition(race);
  ctx.save();
  ctx.font = `600 13px ${FONT}`;

  // Top-left: position, lap, timer, event label.
  panel(ctx, 14, 12, 264, 96, '#f2b52e');
  ctx.fillStyle = '#ffd76a';
  ctx.font = `800 37px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText(ordinal(pos), 30, 56);
  const posW = ctx.measureText(ordinal(pos)).width;
  ctx.fillStyle = 'rgba(240,244,250,0.75)';
  ctx.font = `700 17px ${FONT}`;
  ctx.fillText(`/ ${race.cars.length}`, 38 + posW, 56);
  ctx.fillStyle = '#f0f4fa';
  ctx.font = `700 19px ${FONT}`;
  ctx.textAlign = 'right';
  const lapShow = clamp(p.lap, 1, RACE_LAPS);
  ctx.fillText(`LAP ${lapShow}/${RACE_LAPS}`, 264, 42);
  ctx.font = `600 15px ${FONT}`;
  ctx.fillStyle = 'rgba(240,244,250,0.8)';
  ctx.fillText(fmtTime(race.time), 264, 66);
  ctx.font = `600 10.5px ${FONT}`;
  ctx.fillStyle = track.palette.accent;
  ctx.textAlign = 'left';
  const label = race.mode === 'championship'
    ? `SAHARA CUP · LEG ${race.legIndex + 1}/4`
    : race.mode === 'timetrial' ? 'TIME TRIAL' : 'QUICK RACE';
  ctx.fillText(`${label} — ${track.name}`, 30, 88);
  ctx.fillStyle = 'rgba(240,244,250,0.55)';
  ctx.fillText(track.sub.toUpperCase(), 30, 101);

  // Tip chip under the panel.
  const tip = race.tips[Math.floor(race.time / 6 + race.tipIndex) % race.tips.length];
  ctx.font = `700 11px ${FONT}`;
  const tw = ctx.measureText(tip).width + 22;
  panel(ctx, 14, 116, tw, 24, null);
  ctx.fillStyle = '#ffd76a';
  ctx.fillText('TIP', 24, 132);
  ctx.fillStyle = 'rgba(240,244,250,0.9)';
  ctx.fillText(tip, 52, 132);

  drawMinimap(ctx, race);

  // Bottom-right cluster: gear gauge, drift chip, speed, boost.
  panel(ctx, VIEW_W - 252, VIEW_H - 128, 238, 114, '#39c2d7');
  // Gear gauge (circle)
  const gx = VIEW_W - 216;
  const gy = VIEW_H - 70;
  ctx.beginPath();
  ctx.arc(gx, gy, 27, 0, 6.29);
  ctx.fillStyle = 'rgba(255,255,255,0.07)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 2;
  ctx.stroke();
  const ratio = Math.abs(p.f) / Math.max(1, p.phys.topSpeed);
  ctx.beginPath();
  ctx.arc(gx, gy, 27, -Math.PI * 0.75, -Math.PI * 0.75 + ratio * Math.PI * 1.5);
  ctx.strokeStyle = ratio > 0.86 ? '#ff5d4a' : '#ffd76a';
  ctx.lineWidth = 3.4;
  ctx.stroke();
  ctx.fillStyle = '#f0f4fa';
  ctx.font = `800 21px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(String(gearOf(p)), gx, gy + 3);
  ctx.font = `600 8.5px ${FONT}`;
  ctx.fillStyle = 'rgba(240,244,250,0.6)';
  ctx.fillText('GEAR', gx, gy + 16);
  // Drift chip
  const mult = race.driftMult ?? 1;
  ctx.fillStyle = race.driftChain > 0.1 ? '#d8404f' : 'rgba(255,255,255,0.10)';
  rr(ctx, gx + 42, gy - 40, 74, 21, 6);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = `800 12.5px ${FONT}`;
  ctx.fillText(`DRIFT ×${mult}`, gx + 79, gy - 25.5);
  // Speed
  ctx.fillStyle = '#f0f4fa';
  ctx.font = `800 37px ${FONT}`;
  ctx.textAlign = 'right';
  ctx.fillText(String(kmhOf(p)), VIEW_W - 52, gy + 4);
  ctx.font = `700 11px ${FONT}`;
  ctx.fillStyle = 'rgba(240,244,250,0.65)';
  ctx.fillText('KM/H', VIEW_W - 24, gy + 4);
  // Boost bar
  const bx = gx + 42;
  const bw = 150;
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  rr(ctx, bx, gy + 16, bw, 11, 5);
  ctx.fill();
  const boostGrad = ctx.createLinearGradient(bx, 0, bx + bw, 0);
  boostGrad.addColorStop(0, '#39c2d7');
  boostGrad.addColorStop(1, '#ffd76a');
  ctx.fillStyle = boostGrad;
  if (race.boost > 0.5) {
    rr(ctx, bx, gy + 16, Math.max(9, (bw * race.boost) / BOOST_MAX), 11, 5);
    ctx.fill();
  }
  ctx.font = `700 9.5px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(240,244,250,0.65)';
  ctx.fillText('BOOST', bx, gy + 38);
  if (race.boost >= BOOST_MAX - 0.5) {
    ctx.fillStyle = Math.floor(race.time * 4) % 2 ? '#ffd76a' : 'rgba(255,215,106,0.35)';
    ctx.textAlign = 'right';
    ctx.fillText('SHIFT READY', bx + bw, gy + 38);
  } else if (p.boosting) {
    ctx.fillStyle = '#39c2d7';
    ctx.textAlign = 'right';
    ctx.fillText('BOOSTING', bx + bw, gy + 38);
  }

  // Best lap, bottom-left (desktop hint line sits under it).
  ctx.textAlign = 'left';
  ctx.font = `600 12.5px ${FONT}`;
  ctx.fillStyle = 'rgba(240,244,250,0.75)';
  if (race.bestLap) ctx.fillText(`BEST ${fmtTime(race.bestLap)}`, 16, VIEW_H - 42);
  if (!opts.touchMode) {
    ctx.fillStyle = 'rgba(240,244,250,0.45)';
    ctx.font = `600 11.5px ${FONT}`;
    ctx.fillText(`SPACE boost · P pause · R restart · M ${opts.muted ? 'unmute' : 'mute'}`, 16, VIEW_H - 18);
  }

  drawPopups(ctx, race);
  if (race.state === 'count') drawCountdown(ctx, race);
  ctx.restore();
}

function drawMinimap(ctx, race) {
  const track = race.track;
  const w = 200;
  const h = 118;
  const x = VIEW_W - w - 14;
  const y = 12;
  panel(ctx, x, y, w, h, null);
  ctx.fillStyle = 'rgba(240,244,250,0.55)';
  ctx.font = `700 9.5px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText('COURSE MAP', x + 12, y + 16);

  let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
  for (const s of track.samples) {
    minX = Math.min(minX, s.x); maxX = Math.max(maxX, s.x);
    minY = Math.min(minY, s.y); maxY = Math.max(maxY, s.y);
  }
  const sc = Math.min((w - 24) / (maxX - minX), (h - 34) / (maxY - minY));
  const ox = x + (w - (maxX - minX) * sc) / 2;
  const oy = y + 22 + (h - 30 - (maxY - minY) * sc) / 2;
  ctx.beginPath();
  track.samples.forEach((s, i) => {
    const px = ox + (s.x - minX) * sc;
    const py = oy + (s.y - minY) * sc;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.strokeStyle = 'rgba(240,244,250,0.6)';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  for (const car of race.cars) {
    const px = ox + (car.x - minX) * sc;
    const py = oy + (car.y - minY) * sc;
    ctx.fillStyle = car.def.body;
    ctx.beginPath();
    ctx.arc(px, py, car.isPlayer ? 4 : 3, 0, 6.29);
    ctx.fill();
    if (car.isPlayer) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
  }
}

function drawPopups(ctx, race) {
  let y = 148;
  for (const pop of race.popups) {
    const t = pop.t / pop.max;
    const alpha = t < 0.12 ? t / 0.12 : t > 0.75 ? 1 - (t - 0.75) / 0.25 : 1;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.textAlign = 'center';
    if (pop.big) {
      ctx.font = `800 54px ${FONT}`;
      ctx.fillStyle = '#ffd76a';
      ctx.strokeStyle = 'rgba(0,0,0,0.65)';
      ctx.lineWidth = 7;
      const yy = 190 + Math.sin(Math.min(1, t * 3) * Math.PI * 0.5) * 6;
      ctx.strokeText(pop.text, VIEW_W / 2, yy);
      ctx.fillText(pop.text, VIEW_W / 2, yy);
    } else {
      ctx.font = `800 25px ${FONT}`;
      ctx.fillStyle = '#f0f4fa';
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.lineWidth = 5;
      ctx.strokeText(pop.text, VIEW_W / 2, y);
      ctx.fillText(pop.text, VIEW_W / 2, y);
      if (pop.sub) {
        ctx.font = `700 15px ${FONT}`;
        ctx.fillStyle = '#ffd76a';
        ctx.fillText(pop.sub, VIEW_W / 2, y + 22);
      }
      y += 56;
    }
    ctx.restore();
  }
}

function drawCountdown(ctx, race) {
  const c = Math.ceil(race.countT);
  ctx.save();
  ctx.textAlign = 'center';
  if (race.countT > 0.15) {
    const scale = 1 + (race.countT % 1) * 0.24;
    ctx.translate(VIEW_W / 2, 240);
    ctx.scale(scale, scale);
    ctx.font = `800 92px ${FONT}`;
    ctx.fillStyle = '#ffd76a';
    ctx.strokeStyle = 'rgba(0,0,0,0.7)';
    ctx.lineWidth = 10;
    const label = c >= 1 ? String(Math.min(3, c)) : 'GO';
    ctx.strokeText(label, 0, 0);
    ctx.fillText(label, 0, 0);
  }
  ctx.restore();
}

// The touch control deck, drawn over the world while racing on touch.
export function drawTouchDeck(ctx, input) {
  ctx.save();
  for (const [name, b] of Object.entries(TOUCH_BUTTONS)) {
    const held = input.buttonHeld(name);
    ctx.fillStyle = held ? 'rgba(255,215,106,0.4)' : 'rgba(10,13,20,0.45)';
    rr(ctx, b.x, b.y, b.w, b.h, 18);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#f0f4fa';
    ctx.font = `800 ${b.label.length > 1 ? 17 : 26}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 + (b.label.length > 1 ? 6 : 9));
  }
  ctx.restore();
}
