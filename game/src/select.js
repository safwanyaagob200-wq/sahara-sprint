// select.js — the cinematic CHOOSE YOUR CAR screen: nine cars on a 3x3
// grid of cards, each with a big render and five stat bars (SPEED /
// ACCEL / BRAKES / GRIP / DRIFT) whose numbers genuinely drive the
// physics in cars.js.

import { CARS } from './cars.js';
import { drawCarShape } from './render.js';
import { VIEW_W, VIEW_H, FONT_STACK } from './config.js';

const STAT_NAMES = ['SPEED', 'ACCEL', 'BRAKES', 'GRIP', 'DRIFT'];
const CARD_W = 372;
const CARD_H = 156;
const GAP = 18;
const GRID_X = (VIEW_W - (CARD_W * 3 + GAP * 2)) / 2;
const GRID_Y = 118;

export function createSelect() {
  return { index: 0, t: 0 };
}

export function selectMove(sel, dx, dy) {
  let col = sel.index % 3;
  let row = Math.floor(sel.index / 3);
  col = (col + dx + 3) % 3;
  row = (row + dy + 3) % 3;
  sel.index = row * 3 + col;
}

// Keys 1..9 jump straight to a card.
export function selectDigit(sel, digit) {
  if (digit >= 1 && digit <= 9) sel.index = digit - 1;
}

export function drawSelect(ctx, sel, tNow) {
  // Backdrop: deep dusk gradient with a low sun band.
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, '#131a33');
  grad.addColorStop(0.62, '#2c2140');
  grad.addColorStop(1, '#4a2c33');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = 'rgba(255, 190, 90, 0.16)';
  ctx.fillRect(0, VIEW_H - 150, VIEW_W, 3);

  ctx.textAlign = 'center';
  ctx.font = `bold 40px ${FONT_STACK}`;
  ctx.fillStyle = '#ffd94d';
  ctx.fillText('CHOOSE YOUR CAR', VIEW_W / 2, 62);
  ctx.font = `16px ${FONT_STACK}`;
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillText(
    'Nine machines, one Sahara Cup — the stats are real: they set the physics.',
    VIEW_W / 2, 90);

  CARS.forEach((car, i) => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const x = GRID_X + col * (CARD_W + GAP);
    const y = GRID_Y + row * (CARD_H + GAP);
    drawCard(ctx, car, i, x, y, i === sel.index, tNow);
  });

  ctx.font = `15px ${FONT_STACK}`;
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillText(
    '← → ↑ ↓ or 1–9 to choose · ENTER to race · the field runs 8 cars, 3 laps a leg',
    VIEW_W / 2, GRID_Y + 3 * (CARD_H + GAP) + 26);
}

function drawCard(ctx, car, i, x, y, selected, tNow) {
  ctx.save();
  if (selected) {
    ctx.shadowColor = '#ffd94d';
    ctx.shadowBlur = 22 + Math.sin(tNow * 5) * 5;
  }
  ctx.fillStyle = selected ? 'rgba(30, 32, 52, 0.97)' : 'rgba(16, 18, 34, 0.88)';
  roundRectPath(ctx, x, y, CARD_W, CARD_H, 12);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = selected ? '#ffd94d' : 'rgba(255,255,255,0.18)';
  ctx.lineWidth = selected ? 2.6 : 1.2;
  roundRectPath(ctx, x, y, CARD_W, CARD_H, 12);
  ctx.stroke();
  ctx.restore();

  // The car itself, big, angled like a showroom shot.
  ctx.save();
  ctx.translate(x + 92, y + 88);
  ctx.rotate(-0.5);
  drawCarShape(ctx, car, i + 1, { scale: 2.7 });
  ctx.restore();

  // Name and number.
  ctx.textAlign = 'left';
  ctx.font = `bold 21px ${FONT_STACK}`;
  ctx.fillStyle = selected ? '#ffd94d' : '#ffffff';
  ctx.fillText(car.name, x + 18, y + 34);
  ctx.font = `12px ${FONT_STACK}`;
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.fillText(`CAR ${i + 1} · press ${i + 1}`, x + 18, y + 53);

  // Stat bars with numbers.
  const bx = x + 178;
  const bw = 128;
  car.stats.forEach((v, si) => {
    const by = y + 26 + si * 25;
    ctx.font = `bold 10.5px ${FONT_STACK}`;
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.fillText(STAT_NAMES[si], bx, by + 4);
    ctx.fillStyle = 'rgba(255,255,255,0.13)';
    roundRectPath(ctx, bx + 52, by - 4, bw, 9, 4);
    ctx.fill();
    const grad = ctx.createLinearGradient(bx, 0, bx + 52 + bw, 0);
    grad.addColorStop(0, '#ff9a3c');
    grad.addColorStop(1, '#ffd94d');
    ctx.fillStyle = grad;
    roundRectPath(ctx, bx + 52, by - 4, bw * (v / 10), 9, 4);
    ctx.fill();
    ctx.font = `bold 12px ${FONT_STACK}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(String(v), bx + 52 + bw + 9, by + 5);
  });
}

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
