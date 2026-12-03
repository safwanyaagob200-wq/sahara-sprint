// render.js — everything that touches the canvas. One job: draw the world
// the race module describes — track, skids, particles, cars, HUD, menus,
// podium — and register the menu button rectangles the race module clicks
// against. It holds no game state of its own.

import { W, H, LAPS, POINTS, KMH } from './config.js';
import { trackDef, trackCount } from './tracks.js';
import { touchZones } from './input.js';

export function fmtTime(s) {
  if (!s || s <= 0 || !Number.isFinite(s)) return '--:--.-';
  const m = Math.floor(s / 60);
  const ss = s - m * 60;
  return `${m}:${ss.toFixed(1).padStart(4, '0')}`;
}

function panel(ctx, x, y, w, h, alpha = 0.62) {
  ctx.fillStyle = `rgba(18,11,4,${alpha})`;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 9);
  ctx.fill();
}

function text(ctx, str, x, y, { size = 16, color = '#f7e8c8', align = 'left', bold = true, alpha = 1 } = {}) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.font = `${bold ? 'bold ' : ''}${size}px Verdana, Geneva, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
  ctx.restore();
}

// ---- cars ------------------------------------------------------------------

function carBody(ctx, x, y, ang, color, trim, number, steerVis, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath();
  ctx.ellipse(3, 5, 17, 9.5, ang, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(ang);
  // Wheels; the front pair turns with the steering.
  ctx.fillStyle = '#14100c';
  for (const [wx, wy, front] of [[8, -10, 1], [8, 7, 1], [-11, -10, 0], [-11, 7, 0]]) {
    ctx.save();
    ctx.translate(wx, wy + 1.5);
    if (front) ctx.rotate(steerVis * 0.42);
    ctx.fillRect(-4, -2, 8, 4.4);
    ctx.restore();
  }
  // Rear wing and body.
  ctx.fillStyle = trim;
  ctx.beginPath(); ctx.roundRect(-17, -9.5, 4.6, 19, 2); ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.roundRect(-15, -8, 30, 16, 5.5); ctx.fill();
  ctx.fillStyle = trim;
  ctx.globalAlpha = alpha * 0.85;
  ctx.beginPath(); ctx.roundRect(-15, -2.6, 30, 5.2, 2.4); ctx.fill();
  ctx.globalAlpha = alpha;
  // Nose taper and cockpit.
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(15, -5.4); ctx.lineTo(19.5, 0); ctx.lineTo(15, 5.4); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#1b2634';
  ctx.beginPath(); ctx.ellipse(-1, 0, 7.4, 4.8, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(160,210,255,0.5)';
  ctx.beginPath(); ctx.ellipse(-2.6, -1.4, 3.2, 1.8, -0.4, 0, Math.PI * 2); ctx.fill();
  if (number) {
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.font = 'bold 8.5px Verdana, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(number), 8.6, 0.4);
  }
  ctx.restore();
}

function headlight(ctx, car, strength) {
  const fx = Math.cos(car.ang), fy = Math.sin(car.ang);
  const lx = -fy, ly = fx;
  for (const side of [-5.4, 5.4]) {
    const ox = car.x + fx * 16 + lx * side, oy = car.y + fy * 16 + ly * side;
    const grad = ctx.createRadialGradient(ox, oy, 2, ox + fx * 40, oy + fy * 40, 74);
    grad.addColorStop(0, `rgba(255,236,170,${0.34 * strength})`);
    grad.addColorStop(1, 'rgba(255,236,170,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(ox, oy);
    ctx.lineTo(ox + fx * 78 + lx * 17, oy + fy * 78 + ly * 17);
    ctx.lineTo(ox + fx * 78 - lx * 17, oy + fy * 78 - ly * 17);
    ctx.closePath();
    ctx.fill();
  }
  // Tail lights.
  ctx.fillStyle = `rgba(255,60,40,${0.75 * strength})`;
  for (const side of [-5.4, 5.4]) {
    ctx.beginPath();
    ctx.arc(car.x - fx * 15.6 + lx * side, car.y - fy * 15.6 + ly * side, 1.9, 0, Math.PI * 2);
    ctx.fill();
  }
}

// ---- particles ---------------------------------------------------------------

function drawParticles(ctx, race, kinds) {
  for (const p of race.particles) {
    if (!kinds.includes(p.type)) continue;
    const lifeF = 1 - p.life / p.max;
    if (p.type === 'dust' || p.type === 'smoke') {
      ctx.globalAlpha = lifeF * (p.type === 'dust' ? 0.34 : 0.40);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.type === 'spark') {
      ctx.globalAlpha = lifeF;
      ctx.strokeStyle = p.color;
      ctx.lineWidth = p.size;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
      ctx.stroke();
    } else if (p.type === 'confetti') {
      ctx.save();
      ctx.globalAlpha = Math.min(1, lifeF * 2);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.ang);
      ctx.scale(1, Math.abs(Math.cos(p.sway)) * 0.8 + 0.2);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      ctx.restore();
    }
  }
  ctx.globalAlpha = 1;
}

// ---- HUD ---------------------------------------------------------------------

function drawHUD(ctx, race, pc) {
  const modeTag = race.mode === 'tt' ? 'TIME TRIAL' : race.mode === 'champ' ? `CHAMPIONSHIP · LEG ${race.champ.leg + 1}/3` : 'QUICK RACE';
  panel(ctx, 14, 12, 196, 64);
  text(ctx, `LAP ${Math.min(pc.lapsDone + 1, LAPS)}/${LAPS}`, 26, 34, { size: 21 });
  if (race.mode !== 'tt') text(ctx, `POS ${pc.pos}/6`, 26, 60, { size: 15, color: '#ffd34d' });
  else text(ctx, 'SOLO RUN', 26, 60, { size: 15, color: '#ffd34d' });

  panel(ctx, W / 2 - 118, 12, 236, 64);
  text(ctx, race.track.name.toUpperCase(), W / 2, 28, { size: 12.5, align: 'center', color: '#ffd34d' });
  text(ctx, fmtTime(race.raceTime), W / 2, 53, { size: 21, align: 'center' });
  text(ctx, modeTag, W / 2, 90, { size: 10.5, align: 'center', alpha: 0.75 });

  panel(ctx, W - 224, 12, 210, 64);
  text(ctx, `LAP  ${fmtTime(race.raceTime - race.lapStart)}`, W - 26, 34, { size: 14.5, align: 'right' });
  text(ctx, `BEST ${fmtTime(race.playerBest)}`, W - 26, 58, { size: 14.5, align: 'right', color: '#9fd89f' });

  if (race.mode !== 'tt') {
    // Live tower, bottom-left.
    const order = race.order ?? race.cars;
    panel(ctx, 14, H - 24 - order.length * 21, 168, order.length * 21 + 10);
    order.forEach((car, i) => {
      const y = H - 24 - order.length * 21 + 15 + i * 21;
      ctx.fillStyle = car.def.color;
      ctx.fillRect(24, y - 5, 10, 10);
      text(ctx, `${car.pos}  ${car.def.name}`, 42, y, {
        size: 12.5, color: car.isPlayer ? '#ffd34d' : '#f7e8c8',
      });
    });
  } else if (race.tt && race.tt.splitT > 0) {
    text(ctx, race.tt.splitText, W / 2, 122, {
      size: 17, align: 'center', color: race.tt.splitGood ? '#7de87d' : '#ff8a70',
    });
  }

  // Speedo, bottom-right.
  const kmh = Math.round(Math.abs(pc.vF ?? 0) * KMH);
  panel(ctx, W - 168, H - 76, 154, 62);
  text(ctx, `${kmh}`, W - 58, H - 44, { size: 30, align: 'right', color: '#ffd34d' });
  text(ctx, 'km/h', W - 24, H - 38, { size: 12.5, align: 'right' });
  if (race.sound.muted) text(ctx, 'MUTED · M', W - 24, 92, { size: 11, align: 'right', alpha: 0.8 });
}

function drawTouch(ctx, race, input) {
  for (const z of touchZones()) {
    const heldZ = input.zoneHeld(z.id);
    ctx.fillStyle = heldZ ? 'rgba(242,176,30,0.5)' : 'rgba(18,11,4,0.42)';
    ctx.beginPath();
    ctx.roundRect(z.x, z.y, z.w, z.h, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(247,232,200,0.5)';
    ctx.lineWidth = 2;
    ctx.stroke();
    text(ctx, z.label, z.x + z.w / 2, z.y + z.h / 2 + 1, { size: z.label.length > 1 ? 19 : 30, align: 'center' });
  }
}

// ---- screens -------------------------------------------------------------------

function button(ctx, race, x, y, w, h, label, action, sub = '') {
  ctx.fillStyle = 'rgba(18,11,4,0.78)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(242,176,30,0.65)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  text(ctx, label, x + w / 2, y + (sub ? h / 2 - 9 : h / 2 + 1), { size: 16.5, align: 'center' });
  if (sub) text(ctx, sub, x + w / 2, y + h / 2 + 13, { size: 11.5, align: 'center', color: '#d8c49a', bold: false });
  race.menuRects.push({ x, y, w, h, action });
}

function dim(ctx, alpha) {
  ctx.fillStyle = `rgba(12,7,3,${alpha})`;
  ctx.fillRect(0, 0, W, H);
}

function drawTitle(ctx, race) {
  dim(ctx, 0.45);
  text(ctx, 'SAHARA SPRINT', W / 2, 108, { size: 64, align: 'center', color: '#f2b01e' });
  text(ctx, 'GRAND PRIX OF THE GOLDEN DUNES', W / 2, 152, { size: 19, align: 'center' });
  text(ctx, 'Six cars · three laps · three circuits — top-down desert racing', W / 2, 184, { size: 14, align: 'center', color: '#d8c49a', bold: false });
  const bw = 470, bx = W / 2 - bw / 2;
  let y = 224;
  for (let i = 0; i < trackCount(); i++) {
    button(ctx, race, bx, y, bw, 52, `${i + 1} · QUICK RACE — ${trackDef(i).name.toUpperCase()}`, `quick:${i}`, trackDef(i).sub);
    y += 64;
  }
  button(ctx, race, bx, y, bw, 52, 'C · CHAMPIONSHIP', 'champ', 'Golden Dunes → Oasis Dusk → Canyon Run · points 10/8/6/5/4/3');
  y += 64;
  button(ctx, race, bx, y, bw, 52, 'T · TIME TRIAL', 'tt', 'Solo against the clock · ghost of your best lap · split deltas');
  text(ctx, 'Steer ←→/AD · Gas ↑/W · Brake ↓/S · P pause · R restart · M sound · or tap a button', W / 2, H - 40, { size: 13.5, align: 'center', color: '#d8c49a', bold: false });
  text(ctx, race.sound.muted ? 'Sound: OFF (M)' : 'Sound: ON (M)', W / 2, H - 16, { size: 11.5, align: 'center', alpha: 0.8 });
}

function drawTTSelect(ctx, race) {
  dim(ctx, 0.55);
  text(ctx, 'TIME TRIAL', W / 2, 150, { size: 44, align: 'center', color: '#f2b01e' });
  text(ctx, 'Pick a circuit — three laps, just you and the clock', W / 2, 196, { size: 15, align: 'center', color: '#d8c49a', bold: false });
  const bw = 470, bx = W / 2 - bw / 2;
  let y = 250;
  for (let i = 0; i < trackCount(); i++) {
    button(ctx, race, bx, y, bw, 52, `${i + 1} · ${trackDef(i).name.toUpperCase()}`, `tttrack:${i}`, trackDef(i).sub);
    y += 64;
  }
  text(ctx, 'ESC — back', W / 2, y + 22, { size: 13, align: 'center', color: '#d8c49a', bold: false });
}

function trophy(ctx, x, y, s) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.fillStyle = '#f2b01e';
  ctx.beginPath();
  ctx.moveTo(-16, -20); ctx.lineTo(16, -20); ctx.lineTo(13, 2); ctx.quadraticCurveTo(12, 14, 0, 15);
  ctx.quadraticCurveTo(-12, 14, -13, 2); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#f2b01e';
  ctx.lineWidth = 4.4;
  ctx.beginPath(); ctx.arc(-19, -12, 8, Math.PI * 0.4, Math.PI * 1.5); ctx.stroke();
  ctx.beginPath(); ctx.arc(19, -12, 8, Math.PI * 0.6, Math.PI * -0.5); ctx.stroke();
  ctx.fillRect(-3.4, 15, 6.8, 9);
  ctx.fillRect(-12, 24, 24, 5);
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.fillRect(-11, -17, 5, 15);
  ctx.restore();
}

function drawPodiumScene(ctx, race, standings, championMode) {
  dim(ctx, 0.52);
  const top3 = standings.slice(0, 3);
  const order = [top3[1], top3[0], top3[2]]; // 2nd, 1st, 3rd across the steps
  const heights = [76, 108, 52];
  const groundY = 512;
  text(ctx, championMode ? 'CHAMPION' : 'PODIUM FINISH', W / 2, 66, { size: 42, align: 'center', color: '#f2b01e' });
  if (championMode) trophy(ctx, W / 2, 108, 1.15);
  order.forEach((entry, i) => {
    if (!entry) return;
    const cx = W / 2 + (i - 1) * 118;
    const hgt = heights[i];
    ctx.fillStyle = i === 1 ? '#8a6a2a' : '#6b543a';
    ctx.fillRect(cx - 54, groundY - hgt, 108, hgt);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(cx - 54, groundY - hgt, 108, 6);
    text(ctx, String(entry.place), cx, groundY - hgt / 2 + 12, { size: 30, align: 'center', alpha: 0.85 });
    carBody(ctx, cx, groundY - hgt - 14, -Math.PI / 2 + Math.PI / 2, entry.car.def.color, entry.car.def.trim, 0, 0, 1);
    text(ctx, entry.car.def.name, cx, groundY + 22, { size: 13.5, align: 'center', color: entry.car.isPlayer ? '#ffd34d' : '#f7e8c8' });
  });

  // Table under the podium.
  const rows = standings.map((e) => championMode
    ? `${e.place}. ${e.car.def.name} — ${e.points} pts`
    : `${e.place}. ${e.car.def.name} — ${e.car.finished ? fmtTime(e.car.finishTime) : 'DNF'}`);
  panel(ctx, W / 2 - 210, 552, 420, rows.length * 21 + 16, 0.72);
  rows.forEach((row, i) => {
    text(ctx, row, W / 2, 570 + i * 21, { size: 13.5, align: 'center', color: standings[i].car.isPlayer ? '#ffd34d' : '#f7e8c8' });
  });
  text(ctx, 'ENTER — continue', W / 2, H - 14, { size: 12.5, align: 'center', alpha: 0.85 });
}

function drawStandings(ctx, race) {
  dim(ctx, 0.58);
  const leg = race.champ.leg;
  text(ctx, `CHAMPIONSHIP — AFTER LEG ${leg + 1} OF 3`, W / 2, 120, { size: 30, align: 'center', color: '#f2b01e' });
  text(ctx, `${race.track.name} winner: ${race.champ.legWinners[leg]}`, W / 2, 162, { size: 16, align: 'center', color: '#d8c49a', bold: false });
  const rows = race.cars.map((car) => ({ car, points: race.champ.points[car.id] }))
    .sort((a, b) => b.points - a.points);
  panel(ctx, W / 2 - 250, 196, 500, rows.length * 40 + 24, 0.75);
  rows.forEach((row, i) => {
    const y = 228 + i * 40;
    ctx.fillStyle = row.car.def.color;
    ctx.fillRect(W / 2 - 224, y - 8, 14, 14);
    text(ctx, `${i + 1}.  ${row.car.def.name}`, W / 2 - 198, y, { size: 18, color: row.car.isPlayer ? '#ffd34d' : '#f7e8c8' });
    text(ctx, `${row.points} pts`, W / 2 + 224, y, { size: 18, align: 'right', color: '#ffd34d' });
  });
  text(ctx, `Next leg: ${trackDef(leg + 1).name} — ENTER to race it`, W / 2, 196 + rows.length * 40 + 58, { size: 16, align: 'center' });
}

function drawTTResults(ctx, race) {
  dim(ctx, 0.58);
  const times = race.tt.times;
  const total = times.reduce((a, b) => a + b, 0);
  const best = Math.min(...times);
  text(ctx, 'TIME TRIAL — RESULTS', W / 2, 128, { size: 34, align: 'center', color: '#f2b01e' });
  text(ctx, race.track.name, W / 2, 170, { size: 17, align: 'center', color: '#d8c49a', bold: false });
  panel(ctx, W / 2 - 230, 210, 460, times.length * 42 + 108, 0.75);
  times.forEach((t, i) => {
    text(ctx, `LAP ${i + 1}`, W / 2 - 190, 244 + i * 42, { size: 18 });
    text(ctx, fmtTime(t), W / 2 + 190, 244 + i * 42, { size: 18, align: 'right', color: t === best ? '#7de87d' : '#f7e8c8' });
  });
  const y = 244 + times.length * 42 + 8;
  text(ctx, `TOTAL  ${fmtTime(total)}`, W / 2 - 190, y, { size: 19, color: '#ffd34d' });
  text(ctx, `BEST  ${fmtTime(best)}`, W / 2 + 190, y, { size: 19, align: 'right', color: '#7de87d' });
  text(ctx, 'ENTER — menu', W / 2, y + 44, { size: 13.5, align: 'center', alpha: 0.85 });
}

// ---- main entry ------------------------------------------------------------------

export function drawScene(ctx, race, input, now) {
  race.menuRects.length = 0;
  ctx.clearRect(0, 0, W, H);
  if (race.track) ctx.drawImage(race.track.bg, 0, 0);
  ctx.drawImage(race.skid, 0, 0);
  drawParticles(ctx, race, ['dust', 'smoke']);

  const theme = race.track ? race.track.def.theme : 'dunes';
  const glow = theme === 'dusk' ? 1 : theme === 'canyon' ? 0.45 : 0;

  const inRace = race.screen === 'racing' || race.screen === 'countdown';
  if (race.screen === 'title' || race.screen === 'ttselect') {
    // The menu floats over the gridded field.
    for (const car of race.cars) {
      carBody(ctx, car.x, car.y, car.ang, car.def.color, car.def.trim, car.id + 1, 0, 1);
    }
  }
  if (inRace) {
    if (race.mode === 'tt') {
      const ghost = race.ghostPose();
      if (ghost) carBody(ctx, ghost.x, ghost.y, ghost.ang, '#cfd8dc', '#7d8a91', 0, 0, 0.38);
    }
    if (glow > 0) for (const car of race.cars) headlight(ctx, car, glow);
    for (const car of race.cars) {
      carBody(ctx, car.x, car.y, car.ang, car.def.color, car.def.trim, car.id + 1, car.steerVis, 1);
    }
    const pc = race.mode === 'tt' ? race.cars[0] : race.cars[2];
    if (pc && race.mode !== 'tt') {
      const bob = Math.sin(now * 5) * 3;
      ctx.fillStyle = '#ffd34d';
      ctx.beginPath();
      ctx.moveTo(pc.x, pc.y - 26 + bob);
      ctx.lineTo(pc.x - 7, pc.y - 36 + bob);
      ctx.lineTo(pc.x + 7, pc.y - 36 + bob);
      ctx.closePath();
      ctx.fill();
    }
    drawParticles(ctx, race, ['spark']);
    drawHUD(ctx, race, pc);
    if (input.isTouchMode()) drawTouch(ctx, race, input);
  }

  if (race.screen === 'countdown') {
    const n = Math.ceil(race.countT);
    dim(ctx, 0.18);
    text(ctx, race.track.name.toUpperCase(), W / 2, 210, { size: 30, align: 'center', color: '#ffd34d' });
    text(ctx, n >= 1 ? String(n) : 'GO!', W / 2, 300, { size: 110, align: 'center', color: '#f7e8c8' });
  }
  if (race.banner) {
    const b = race.banner;
    const a = b.t < 0.15 ? b.t / 0.15 : b.t > b.max - 0.3 ? Math.max(0, (b.max - b.t) / 0.3) : 1;
    text(ctx, b.text, W / 2, 128, { size: 44, align: 'center', color: b.color, alpha: a });
  }
  if (race.screen === 'title') drawTitle(ctx, race);
  if (race.screen === 'ttselect') drawTTSelect(ctx, race);
  if (race.screen === 'podium') {
    const standings = race.results.map((car, i) => ({ car, place: i + 1, points: 0 }));
    drawParticles(ctx, race, ['confetti']);
    drawPodiumScene(ctx, race, standings, false);
  }
  if (race.screen === 'standings') drawStandings(ctx, race);
  if (race.screen === 'champion') {
    const standings = race.cars
      .map((car) => ({ car, points: race.champ.points[car.id] }))
      .sort((a, b) => b.points - a.points)
      .map((e, i) => ({ ...e, place: i + 1 }));
    drawParticles(ctx, race, ['confetti']);
    drawPodiumScene(ctx, race, standings, true);
    text(ctx, `Leg winners: ${race.champ.legWinners.join(' · ')}`, W / 2, 30, { size: 13, align: 'center', color: '#d8c49a', bold: false });
  }
  if (race.screen === 'ttresults') drawTTResults(ctx, race);
  if (race.paused) {
    dim(ctx, 0.45);
    text(ctx, 'PAUSED', W / 2, H / 2, { size: 52, align: 'center', color: '#ffd34d' });
    text(ctx, 'P — resume · R — restart', W / 2, H / 2 + 48, { size: 15, align: 'center' });
  }
}
