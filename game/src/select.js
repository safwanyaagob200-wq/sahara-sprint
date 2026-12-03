// Sahara Sprint — the cinematic CHOOSE YOUR CAR screen: a 3×3 grid of
// nine detailed car cards, each with a large render, class, one-line
// description and five stat bars that genuinely drive the physics.

import { FONT, VIEW_W } from './config.js';
import { ROSTER } from './cars.js';
import { backdropFor, drawCar } from './render.js';
import { trackById } from './tracks.js';

export const CARD_W = 384;
export const CARD_H = 170;
export const GRID_X = (VIEW_W - (CARD_W * 3 + 16 * 2)) / 2;
export const GRID_Y = 118;
export const GRID_GAP = 16;

const STAT_ROWS = [
  ['SPEED', 'speed', '#ff5d4a'],
  ['ACCEL', 'accel', '#f2b52e'],
  ['BRAKES', 'brakes', '#39c2d7'],
  ['GRIP', 'grip', '#7ac74f'],
  ['DRIFT', 'drift', '#e876c8'],
];

export function cardRect(i) {
  const col = i % 3;
  const row = Math.floor(i / 3);
  return {
    x: GRID_X + col * (CARD_W + GRID_GAP),
    y: GRID_Y + row * (CARD_H + GRID_GAP),
    w: CARD_W,
    h: CARD_H,
  };
}

export function cardAt(x, y) {
  for (let i = 0; i < ROSTER.length; i++) {
    const r = cardRect(i);
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return i;
  }
  return -1;
}

export function moveSelection(sel, dx, dy) {
  let col = sel % 3;
  let row = Math.floor(sel / 3);
  col = (col + dx + 3) % 3;
  row = (row + dy + 3) % 3;
  return row * 3 + col;
}

export function drawSelect(ctx, sel, time) {
  ctx.drawImage(backdropFor(trackById('touge')), 0, 0);
  ctx.fillStyle = 'rgba(5,8,14,0.72)';
  ctx.fillRect(0, 0, VIEW_W, 720);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#f5f0e6';
  ctx.font = `800 44px ${FONT}`;
  ctx.fillText('CHOOSE YOUR CAR', VIEW_W / 2, 66);
  ctx.fillStyle = '#ffd76a';
  ctx.font = `700 14px ${FONT}`;
  ctx.fillText('NINE MACHINES · EVERY STAT IS REAL · ARROWS + ENTER OR TAP', VIEW_W / 2, 92);

  ROSTER.forEach((def, i) => drawCard(ctx, def, i, i === sel, time));
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(240,244,250,0.6)';
  ctx.font = `600 13px ${FONT}`;
  ctx.fillText('Your pick leads the grid — the other eight fill the field against you.', VIEW_W / 2, 700);
}

function drawCard(ctx, def, i, selected, time) {
  const r = cardRect(i);
  ctx.save();
  ctx.fillStyle = selected ? 'rgba(24,28,40,0.95)' : 'rgba(12,15,24,0.88)';
  ctx.beginPath();
  ctx.roundRect(r.x, r.y, r.w, r.h, 12);
  ctx.fill();
  ctx.strokeStyle = selected ? '#ffd76a' : 'rgba(255,255,255,0.16)';
  ctx.lineWidth = selected ? 3 : 1.2;
  ctx.stroke();
  if (selected) {
    ctx.fillStyle = '#ffd76a';
    ctx.beginPath();
    ctx.roundRect(r.x + r.w - 58, r.y + 10, 48, 19, 6);
    ctx.fill();
    ctx.fillStyle = '#171a20';
    ctx.font = `800 11px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('YOU', r.x + r.w - 34, r.y + 23.5);
  }

  // Name + class
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f5f0e6';
  ctx.font = `800 17.5px ${FONT}`;
  ctx.fillText(def.name, r.x + 14, r.y + 27);
  ctx.fillStyle = def.body;
  ctx.font = `700 10.5px ${FONT}`;
  ctx.fillText(`${def.cls} · No ${def.num}`, r.x + 14, r.y + 44);

  // The car, big and angled
  ctx.save();
  ctx.translate(r.x + 96, r.y + 96);
  ctx.rotate(-0.42 + Math.sin(time * 1.4 + i) * 0.02);
  drawCar(ctx, { def, steeringVisual: 0.2 }, 2.9, { lit: true });
  ctx.restore();

  // Stat bars
  const sx = r.x + 196;
  STAT_ROWS.forEach(([label, key, color], row) => {
    const y = r.y + 62 + row * 19;
    const val = def.stats[key];
    ctx.fillStyle = 'rgba(240,244,250,0.75)';
    ctx.font = `700 10px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(label, sx, y + 3);
    ctx.fillStyle = 'rgba(255,255,255,0.13)';
    ctx.beginPath();
    ctx.roundRect(sx + 48, y - 5, 104, 9, 4);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(sx + 48, y - 5, 104 * (val / 10), 9, 4);
    ctx.fill();
    ctx.fillStyle = '#f5f0e6';
    ctx.font = `800 11px ${FONT}`;
    ctx.fillText(String(val), sx + 160, y + 3.5);
  });

  // Description
  ctx.fillStyle = 'rgba(240,244,250,0.66)';
  ctx.font = `600 11px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText(def.desc, r.x + 14, r.y + r.h - 10);
  ctx.restore();
}
