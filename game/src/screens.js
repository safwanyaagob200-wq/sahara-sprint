// Sahara Sprint — menu and ceremony screens: the title, the track
// picker, race results, championship standings and the podium. Each is
// drawn over a dimmed circuit backdrop so the game world is always
// present behind the words.

import { FONT, RACE_LAPS, VIEW_H, VIEW_W } from './config.js';
import { fmtTime, standings } from './race.js';
import { backdropFor, drawCar } from './render.js';
import { TRACKS, pointAt, trackById } from './tracks.js';

function dim(ctx, trackId, alpha = 0.62) {
  ctx.drawImage(backdropFor(trackById(trackId)), 0, 0);
  ctx.fillStyle = `rgba(5,8,14,${alpha})`;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

function panel(ctx, x, y, w, h) {
  ctx.save();
  ctx.fillStyle = 'rgba(9,12,20,0.86)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.15)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}

export const MENU_ITEMS = ['QUICK RACE', 'CHAMPIONSHIP', 'TIME TRIAL'];

export function drawTitle(ctx, menuIndex, time) {
  const track = trackById('touge');
  ctx.drawImage(backdropFor(track), 0, 0);
  // Two staged cars sweep the home straight behind the title.
  for (const [di, def] of [[0.52, { body: '#f2b52e', accent: '#23262e', num: 7 }], [0.545, { body: '#d8342c', accent: '#f5f0e6', num: 3 }]]) {
    const p = pointAt(track, track.length * di);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.ang);
    drawCar(ctx, { def, steeringVisual: 0.1 }, 1.15, { lit: true });
    ctx.restore();
  }
  const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  g.addColorStop(0, 'rgba(5,8,14,0.55)');
  g.addColorStop(0.5, 'rgba(5,8,14,0.25)');
  g.addColorStop(1, 'rgba(5,8,14,0.72)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd76a';
  ctx.font = `800 84px ${FONT}`;
  ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  ctx.lineWidth = 8;
  ctx.strokeText('SAHARA SPRINT', VIEW_W / 2, 168);
  ctx.fillText('SAHARA SPRINT', VIEW_W / 2, 168);
  ctx.fillStyle = '#f5f0e6';
  ctx.font = `700 19px ${FONT}`;
  ctx.fillText('G R A N D   P R I X   O F   T H E   G O L D E N   D U N E S', VIEW_W / 2, 204);
  ctx.fillStyle = 'rgba(240,244,250,0.75)';
  ctx.font = `600 14.5px ${FONT}`;
  ctx.fillText('Nine cars · Four lush circuits · Drift for boost · The Sahara Cup awaits', VIEW_W / 2, 232);

  MENU_ITEMS.forEach((item, i) => {
    const y = 320 + i * 74;
    const selected = i === menuIndex;
    if (selected) {
      ctx.fillStyle = 'rgba(255,215,106,0.16)';
      ctx.beginPath();
      ctx.roundRect(VIEW_W / 2 - 210, y - 34, 420, 54, 12);
      ctx.fill();
      ctx.strokeStyle = '#ffd76a';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.fillStyle = selected ? '#ffd76a' : 'rgba(240,244,250,0.85)';
    ctx.font = `800 27px ${FONT}`;
    ctx.fillText(item, VIEW_W / 2, y + 4);
  });

  ctx.fillStyle = 'rgba(240,244,250,0.55)';
  ctx.font = `600 13.5px ${FONT}`;
  ctx.fillText('ARROWS / WASD drive · SPACE boost · P pause · R restart · M mute', VIEW_W / 2, 596);
  ctx.fillText('Touch: on-screen pedals and steering, auto-gas on', VIEW_W / 2, 620);
  const pulse = 0.6 + Math.sin(time * 3.2) * 0.3;
  ctx.fillStyle = `rgba(255,215,106,${pulse})`;
  ctx.font = `700 15px ${FONT}`;
  ctx.fillText('PRESS ENTER', VIEW_W / 2, 664);
}

// ---- track picker --------------------------------------------------------

export const TRACK_CARD_W = 292;
export const TRACK_CARD_H = 316;
export const TRACK_GRID_X = (VIEW_W - (TRACK_CARD_W * 4 + 18 * 3)) / 2;
export const TRACK_GRID_Y = 196;

export function trackCardRect(i) {
  return { x: TRACK_GRID_X + i * (TRACK_CARD_W + 18), y: TRACK_GRID_Y, w: TRACK_CARD_W, h: TRACK_CARD_H };
}

export function trackCardAt(x, y) {
  for (let i = 0; i < TRACKS.length; i++) {
    const r = trackCardRect(i);
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return i;
  }
  return -1;
}

export function drawTrackSelect(ctx, sel, modeLabel) {
  dim(ctx, 'dunes', 0.66);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f5f0e6';
  ctx.font = `800 40px ${FONT}`;
  ctx.fillText(modeLabel, VIEW_W / 2, 92);
  ctx.fillStyle = '#ffd76a';
  ctx.font = `700 14px ${FONT}`;
  ctx.fillText('FOUR CIRCUITS · 3 LAPS EACH · PICK YOUR BATTLEGROUND', VIEW_W / 2, 122);

  TRACKS.forEach((track, i) => {
    const r = trackCardRect(i);
    const selected = i === sel;
    panel(ctx, r.x, r.y, r.w, r.h);
    if (selected) {
      ctx.strokeStyle = '#ffd76a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(r.x, r.y, r.w, r.h, 14);
      ctx.stroke();
    }
    // Miniature circuit
    let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
    for (const s of track.samples) {
      minX = Math.min(minX, s.x); maxX = Math.max(maxX, s.x);
      minY = Math.min(minY, s.y); maxY = Math.max(maxY, s.y);
    }
    const sc = Math.min((r.w - 44) / (maxX - minX), 168 / (maxY - minY));
    const ox = r.x + (r.w - (maxX - minX) * sc) / 2;
    const oy = r.y + 26 + (168 - (maxY - minY) * sc) / 2;
    ctx.fillStyle = track.palette.groundFar;
    ctx.beginPath();
    ctx.roundRect(r.x + 12, r.y + 14, r.w - 24, 190, 10);
    ctx.fill();
    ctx.beginPath();
    track.samples.forEach((s, k) => {
      const px = ox + (s.x - minX) * sc;
      const py = oy + (s.y - minY) * sc;
      if (k === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.strokeStyle = track.palette.roadEdge;
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.strokeStyle = track.palette.accent;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#f5f0e6';
    ctx.font = `800 20px ${FONT}`;
    ctx.fillText(track.name, r.x + r.w / 2, r.y + 238);
    ctx.fillStyle = 'rgba(240,244,250,0.65)';
    ctx.font = `600 12.5px ${FONT}`;
    ctx.fillText(track.sub, r.x + r.w / 2, r.y + 262);
    ctx.fillStyle = track.palette.accent;
    ctx.font = `700 12px ${FONT}`;
    ctx.fillText(`${(track.length / 100).toFixed(1)} km · ${track.dark ? 'NIGHT' : 'DAY'}${track.rain ? ' · RAIN' : ''}`, r.x + r.w / 2, r.y + 288);
  });
  ctx.fillStyle = 'rgba(240,244,250,0.6)';
  ctx.font = `600 13px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('← → choose · ENTER race · ESC back', VIEW_W / 2, 566);
}

// ---- results / standings / podium ---------------------------------------

function resultRows(ctx, rows, x, y, w, highlightId) {
  rows.forEach((row, i) => {
    const ry = y + i * 35;
    if (row.id === highlightId) {
      ctx.fillStyle = 'rgba(255,215,106,0.15)';
      ctx.beginPath();
      ctx.roundRect(x - 8, ry - 21, w + 16, 30, 7);
      ctx.fill();
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffd76a';
    ctx.font = `800 16px ${FONT}`;
    ctx.fillText(`${i + 1}`, x, ry);
    ctx.fillStyle = row.color;
    ctx.fillRect(x + 30, ry - 13, 16, 11);
    ctx.fillStyle = '#f0f4fa';
    ctx.font = `700 15px ${FONT}`;
    ctx.fillText(row.name, x + 56, ry);
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(240,244,250,0.85)';
    ctx.font = `600 14.5px ${FONT}`;
    ctx.fillText(row.value, x + w, ry);
  });
}

export function drawRaceResults(ctx, race, order, driftScore) {
  dim(ctx, race.track.id, 0.6);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd76a';
  ctx.font = `800 42px ${FONT}`;
  ctx.fillText(race.mode === 'timetrial' ? 'TIME TRIAL — RESULTS' : 'RACE COMPLETE', VIEW_W / 2, 108);
  ctx.fillStyle = 'rgba(240,244,250,0.8)';
  ctx.font = `600 15px ${FONT}`;
  ctx.fillText(`${race.track.name} · ${race.track.sub}`, VIEW_W / 2, 136);

  panel(ctx, VIEW_W / 2 - 320, 168, 640, 372);
  if (race.mode === 'timetrial') {
    const rows = race.lapTimes.map((t, i) => ({
      id: `lap${i}`, color: '#f2b52e', name: `LAP ${i + 1}`, value: fmtTime(t),
    }));
    rows.push({ id: 'best', color: '#39c2d7', name: 'BEST LAP', value: fmtTime(race.bestLap) });
    rows.push({ id: 'total', color: '#7ac74f', name: 'TOTAL', value: fmtTime(race.time) });
    resultRows(ctx, rows, VIEW_W / 2 - 270, 226, 540, 'best');
  } else {
    const rows = order.map((car) => ({
      id: car.def.id,
      color: car.def.body,
      name: car.def.name + (car.isPlayer ? ' (YOU)' : ''),
      value: car.finished ? fmtTime(car.finishTime) : 'DNF',
    }));
    resultRows(ctx, rows, VIEW_W / 2 - 270, 214, 540, race.player.def.id);
  }
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd76a';
  ctx.font = `700 15px ${FONT}`;
  ctx.fillText(`DRIFT SCORE ${Math.round(driftScore)} · BEST CHAIN ${race.driftBest.toFixed(1)}s`, VIEW_W / 2, 580);
  ctx.fillStyle = 'rgba(240,244,250,0.65)';
  ctx.font = `600 13.5px ${FONT}`;
  ctx.fillText('ENTER — CONTINUE', VIEW_W / 2, 616);
}

export function drawStandings(ctx, champ, lastOrder) {
  dim(ctx, champ.legs[Math.min(champ.legIndex, 3)], 0.62);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd76a';
  ctx.font = `800 40px ${FONT}`;
  ctx.fillText('SAHARA CUP — STANDINGS', VIEW_W / 2, 104);
  ctx.fillStyle = 'rgba(240,244,250,0.8)';
  ctx.font = `600 15px ${FONT}`;
  const doneLeg = trackById(champ.legs[champ.legIndex - 1]);
  ctx.fillText(`After leg ${champ.legIndex} of 4 · ${doneLeg.name}`, VIEW_W / 2, 132);

  panel(ctx, VIEW_W / 2 - 320, 162, 640, 330);
  const rows = standings(champ).map((row) => ({
    id: row.def.id,
    color: row.def.body,
    name: row.def.name + (row.def.id === champ.playerDef.id ? ' (YOU)' : ''),
    value: `${row.pts} PTS`,
  }));
  resultRows(ctx, rows, VIEW_W / 2 - 270, 218, 540, champ.playerDef.id);

  if (!champ.done) {
    const next = trackById(champ.legs[champ.legIndex]);
    ctx.fillStyle = '#f5f0e6';
    ctx.font = `700 17px ${FONT}`;
    ctx.fillText(`NEXT LEG — ${next.name} · ${next.sub}`, VIEW_W / 2, 548);
  }
  ctx.fillStyle = 'rgba(240,244,250,0.65)';
  ctx.font = `600 13.5px ${FONT}`;
  ctx.fillText('ENTER — CONTINUE', VIEW_W / 2, 592);
}

export function drawPodium(ctx, { title, subtitle, topDefs, rows, playerId }) {
  dim(ctx, 'dunes', 0.45);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd76a';
  ctx.font = `800 44px ${FONT}`;
  ctx.fillText(title, VIEW_W / 2, 92);
  ctx.fillStyle = 'rgba(240,244,250,0.85)';
  ctx.font = `600 15.5px ${FONT}`;
  ctx.fillText(subtitle, VIEW_W / 2, 120);

  drawTrophy(ctx, VIEW_W / 2 - 330, 128);

  // Podium blocks with the top three cars aboard.
  const baseY = 470;
  const blocks = [
    { place: 2, x: VIEW_W / 2 - 268, h: 74 },
    { place: 1, x: VIEW_W / 2 - 150, h: 108 },
    { place: 3, x: VIEW_W / 2 - 32, h: 52 },
  ];
  for (const b of blocks) {
    ctx.fillStyle = b.place === 1 ? '#8a6d2f' : '#4a4f5a';
    ctx.fillRect(b.x, baseY - b.h, 118, b.h);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(b.x, baseY - b.h, 118, 6);
    ctx.fillStyle = '#f5f0e6';
    ctx.font = `800 26px ${FONT}`;
    ctx.fillText(String(b.place), b.x + 59, baseY - 12);
    const def = topDefs[b.place - 1];
    if (def) {
      ctx.save();
      ctx.translate(b.x + 59, baseY - b.h - 22);
      ctx.rotate(-0.5);
      drawCar(ctx, { def, steeringVisual: 0 }, 2.1, { lit: true });
      ctx.restore();
      ctx.fillStyle = '#f5f0e6';
      ctx.font = `700 13px ${FONT}`;
      ctx.fillText(def.name, b.x + 59, baseY + 24);
    }
  }

  // Points table on the right.
  panel(ctx, VIEW_W / 2 + 130, 168, 470, 330);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd76a';
  ctx.font = `800 16px ${FONT}`;
  ctx.fillText('CHAMPIONSHIP POINTS', VIEW_W / 2 + 158, 200);
  resultRows(ctx, rows, VIEW_W / 2 + 158, 240, 414, playerId);
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(240,244,250,0.65)';
  ctx.font = `600 13.5px ${FONT}`;
  ctx.fillText('ENTER — TITLE SCREEN', VIEW_W / 2, 640);
}

function drawTrophy(ctx, x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = '#f2b52e';
  ctx.beginPath();
  ctx.moveTo(-20, 0);
  ctx.lineTo(20, 0);
  ctx.lineTo(16, 26);
  ctx.quadraticCurveTo(0, 38, -16, 26);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#f2b52e';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(-24, 8, 9, 0, 6.29);
  ctx.arc(24, 8, 9, 0, 6.29);
  ctx.stroke();
  ctx.fillStyle = '#d89a1e';
  ctx.fillRect(-4, 32, 8, 12);
  ctx.fillRect(-13, 44, 26, 6);
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.fillRect(-14, 3, 6, 20);
  ctx.restore();
}
