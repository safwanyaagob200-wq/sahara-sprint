// screens.js — the non-race screens: title menu, race results table,
// championship standings between legs, and the podium celebration with
// the top three cars, their drivers' names and nicknames, and a trophy.

import { VIEW_W, VIEW_H, FONT_STACK, POINTS_TABLE } from './config.js';
import { formatTime } from './random.js';
import { drawCarShape } from './render.js';

function backdrop(ctx, top = '#131a33', bottom = '#33222e') {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, top);
  grad.addColorStop(1, bottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

function panelBox(ctx, x, y, w, h, alpha = 0.82) {
  ctx.fillStyle = `rgba(10, 12, 24, ${alpha})`;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

// ------------------------------------------------------------------ title

export const MENU_ITEMS = ['CHAMPIONSHIP — THE SAHARA CUP', 'QUICK RACE', 'TIME TRIAL'];

export function drawTitle(ctx, menuIndex, tNow) {
  ctx.textAlign = 'center';
  ctx.font = `bold 74px ${FONT_STACK}`;
  ctx.fillStyle = '#ffd94d';
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 14;
  ctx.fillText('SAHARA SPRINT', VIEW_W / 2, 128);
  ctx.shadowBlur = 0;
  ctx.font = `bold 21px ${FONT_STACK}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText('GRAND PRIX OF THE GOLDEN DUNES', VIEW_W / 2, 162);
  ctx.font = `15px ${FONT_STACK}`;
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.fillText(
    'Four circuits · eight cars · drift for boost · ride the slipstream',
    VIEW_W / 2, 188);

  MENU_ITEMS.forEach((item, i) => {
    const y = 268 + i * 62;
    const selected = i === menuIndex;
    if (selected) {
      ctx.fillStyle = 'rgba(232, 177, 58, 0.92)';
      ctx.beginPath();
      ctx.roundRect(VIEW_W / 2 - 265, y - 34, 530, 48, 10);
      ctx.fill();
    }
    ctx.font = `bold 21px ${FONT_STACK}`;
    ctx.fillStyle = selected ? '#191920' : 'rgba(255,255,255,0.88)';
    ctx.fillText(item, VIEW_W / 2, y);
  });

  ctx.font = `14.5px ${FONT_STACK}`;
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillText('↑ ↓ choose · ENTER start', VIEW_W / 2, 486);
  ctx.fillText(
    'Drive: WASD / arrows · SHIFT drift · SPACE boost · P pause · M mute',
    VIEW_W / 2, 660);
  ctx.fillText(
    'New in this edition: a LIVE STANDINGS tower with gaps, DRAFT slipstreaming, brake boards and named rivals.',
    VIEW_W / 2, 686);
  void tNow;
}

// ---------------------------------------------------------------- results

export function drawResults(ctx, race, results, opts = {}) {
  backdrop(ctx);
  ctx.textAlign = 'center';
  ctx.font = `bold 36px ${FONT_STACK}`;
  ctx.fillStyle = '#ffd94d';
  ctx.fillText('RACE RESULT', VIEW_W / 2, 66);
  ctx.font = `17px ${FONT_STACK}`;
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.fillText(
    `${race.track.name} — ${race.track.sub}`, VIEW_W / 2, 94);

  const x = 240;
  const w = 800;
  panelBox(ctx, x, 118, w, 8 * 52 + 26);
  ctx.textAlign = 'left';
  results.forEach((r, i) => {
    const y = 118 + 40 + i * 52;
    const car = r.car;
    if (car.isPlayer) {
      ctx.fillStyle = 'rgba(232, 177, 58, 0.25)';
      ctx.beginPath();
      ctx.roundRect(x + 8, y - 28, w - 16, 44, 8);
      ctx.fill();
    }
    ctx.font = `bold 22px ${FONT_STACK}`;
    ctx.fillStyle = i === 0 ? '#ffd94d' : '#ffffff';
    ctx.fillText(`${r.place}`, x + 26, y);
    ctx.fillStyle = car.carDef.body;
    ctx.fillRect(x + 62, y - 15, 13, 13);
    ctx.font = `bold 19px ${FONT_STACK}`;
    ctx.fillStyle = car.isPlayer ? '#ffd94d' : '#ffffff';
    const name = car.isPlayer ? 'YOU' : car.driver.name;
    ctx.fillText(name, x + 88, y);
    ctx.font = `14px ${FONT_STACK}`;
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.fillText(`“${car.driver.nick}” · ${car.carDef.name}`, x + 88, y + 20);
    ctx.textAlign = 'right';
    ctx.font = `16px ${FONT_STACK}`;
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    const detail = car.finished
      ? formatTime(car.finishTime)
      : `best ${car.bestLap ? formatTime(car.bestLap) : '—'}`;
    ctx.fillText(detail, x + w - 130, y);
    if (opts.points) {
      ctx.font = `bold 17px ${FONT_STACK}`;
      ctx.fillStyle = '#7ce787';
      ctx.fillText(`+${POINTS_TABLE[r.place - 1]} pts`, x + w - 26, y);
    }
    ctx.textAlign = 'left';
  });

  ctx.textAlign = 'center';
  ctx.font = `15px ${FONT_STACK}`;
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.fillText(opts.footer || 'Press ENTER to continue', VIEW_W / 2, 612);
}

// ------------------------------------------------------------- standings

export function drawChampStandings(ctx, champ, legDone) {
  backdrop(ctx, '#101a2e', '#2e2133');
  ctx.textAlign = 'center';
  ctx.font = `bold 36px ${FONT_STACK}`;
  ctx.fillStyle = '#ffd94d';
  ctx.fillText('SAHARA CUP STANDINGS', VIEW_W / 2, 66);
  ctx.font = `17px ${FONT_STACK}`;
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.fillText(`After leg ${legDone} of ${champ.legs.length}`, VIEW_W / 2, 94);

  const rows = [...champ.table].sort((a, b) => b.points - a.points);
  const x = 300;
  const w = 680;
  panelBox(ctx, x, 118, w, rows.length * 52 + 26);
  ctx.textAlign = 'left';
  rows.forEach((row, i) => {
    const y = 118 + 40 + i * 52;
    if (row.isPlayer) {
      ctx.fillStyle = 'rgba(232, 177, 58, 0.25)';
      ctx.beginPath();
      ctx.roundRect(x + 8, y - 28, w - 16, 44, 8);
      ctx.fill();
    }
    ctx.font = `bold 22px ${FONT_STACK}`;
    ctx.fillStyle = i === 0 ? '#ffd94d' : '#ffffff';
    ctx.fillText(`${i + 1}`, x + 26, y);
    ctx.fillStyle = row.body;
    ctx.fillRect(x + 62, y - 15, 13, 13);
    ctx.font = `bold 19px ${FONT_STACK}`;
    ctx.fillStyle = row.isPlayer ? '#ffd94d' : '#ffffff';
    ctx.fillText(row.isPlayer ? 'YOU' : row.name, x + 88, y);
    ctx.font = `14px ${FONT_STACK}`;
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.fillText(`“${row.nick}” · ${row.carName}`, x + 88, y + 20);
    ctx.textAlign = 'right';
    ctx.font = `bold 20px ${FONT_STACK}`;
    ctx.fillStyle = '#7ce787';
    ctx.fillText(`${row.points} pts`, x + w - 26, y);
    ctx.textAlign = 'left';
  });

  ctx.textAlign = 'center';
  ctx.font = `15px ${FONT_STACK}`;
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.fillText('Press ENTER for the next leg', VIEW_W / 2, 612);
}

// ---------------------------------------------------------------- podium

export function drawPodium(ctx, top3, opts = {}) {
  backdrop(ctx, '#0d1430', '#3a2436');
  // spotlight beams
  ctx.save();
  ctx.globalAlpha = 0.1;
  ctx.fillStyle = '#ffe9a8';
  for (const cx of [400, 640, 880]) {
    ctx.beginPath();
    ctx.moveTo(cx, 0);
    ctx.lineTo(cx - 130, 560);
    ctx.lineTo(cx + 130, 560);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  ctx.textAlign = 'center';
  ctx.font = `bold 40px ${FONT_STACK}`;
  ctx.fillStyle = '#ffd94d';
  ctx.fillText(opts.title || 'PODIUM', VIEW_W / 2, 74);
  ctx.font = `17px ${FONT_STACK}`;
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillText(opts.subtitle || '', VIEW_W / 2, 102);

  drawTrophy(ctx, VIEW_W / 2, 150);

  const blocks = [
    { car: top3[1], x: 400, h: 92, label: '2ND' },
    { car: top3[0], x: 640, h: 132, label: '1ST' },
    { car: top3[2], x: 880, h: 64, label: '3RD' },
  ];
  const baseY = 560;
  for (const b of blocks) {
    if (!b.car) continue;
    // car on the block
    ctx.save();
    ctx.translate(b.x, baseY - b.h - 26);
    ctx.rotate(-0.06);
    drawCarShape(ctx, b.car.carDef, b.car.isPlayer ? 1 : (b.car.driver.car % 9) + 1, { scale: 2.3 });
    ctx.restore();
    // block
    const grad = ctx.createLinearGradient(0, baseY - b.h, 0, baseY);
    grad.addColorStop(0, '#3d4266');
    grad.addColorStop(1, '#23263f');
    ctx.fillStyle = grad;
    ctx.fillRect(b.x - 95, baseY - b.h, 190, b.h);
    ctx.strokeStyle = 'rgba(255,217,77,0.5)';
    ctx.strokeRect(b.x - 95, baseY - b.h, 190, b.h);
    ctx.font = `bold 30px ${FONT_STACK}`;
    ctx.fillStyle = '#ffd94d';
    ctx.fillText(b.label, b.x, baseY - b.h + 42);
    // driver name + nickname under the block
    ctx.font = `bold 19px ${FONT_STACK}`;
    ctx.fillStyle = b.car.isPlayer ? '#ffd94d' : '#ffffff';
    const name = b.car.isPlayer ? 'YOU' : b.car.driver.name;
    ctx.fillText(name, b.x, baseY + 30);
    ctx.font = `14px ${FONT_STACK}`;
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.fillText(`“${b.car.driver.nick}” · ${b.car.carDef.name}`, b.x, baseY + 52);
  }

  ctx.font = `15px ${FONT_STACK}`;
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.fillText(opts.footer || 'Press ENTER to continue', VIEW_W / 2, 668);
}

function drawTrophy(ctx, x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#ffd94d';
  ctx.beginPath();
  ctx.moveTo(-17, -20);
  ctx.lineTo(17, -20);
  ctx.lineTo(14, 2);
  ctx.quadraticCurveTo(12, 14, 0, 14);
  ctx.quadraticCurveTo(-12, 14, -14, 2);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.arc(-21, -12, 8, Math.PI * 0.4, Math.PI * 1.5);
  ctx.strokeStyle = '#ffd94d';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(21, -12, 8, Math.PI * 1.5, Math.PI * 0.6);
  ctx.stroke();
  ctx.fillRect(-3.5, 14, 7, 9);
  ctx.fillRect(-12, 23, 24, 5);
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.fillRect(-11, -17, 6, 14);
  ctx.restore();
}
