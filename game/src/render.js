// render.js — everything that reaches the canvas. The still scenery (sand,
// road, kerbs, start line, grandstand, cacti) is painted once onto an
// offscreen backdrop because it never changes during a race; each frame
// then draws backdrop, skid marks, dust, cars, the HUD and whichever
// overlay the race state calls for.

import { VIEW_W, VIEW_H, ROAD_WIDTH, ROAD_HALF, RACE_LAPS, KMH_PER_PIXEL } from './config.js';
import { forwardSpeed } from './cars.js';
import { Rng } from './random.js';

export function formatTime(sec) {
  if (!sec || sec <= 0) return '--:--.-';
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(1)}`;
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.backdrop = null;
    this.backdropTrack = null;
  }

  draw(race, ui) {
    const { ctx } = this;
    if (this.backdropTrack !== race.track) {
      this.backdrop = this.paintBackdrop(race.track);
      this.backdropTrack = race.track;
    }
    ctx.drawImage(this.backdrop, 0, 0);
    this.drawSkids(race);
    this.drawDust(race);
    for (const car of race.cars) this.drawCar(car, car === race.player);
    this.drawHud(race, ui);
    if (race.state === 'title') this.drawTitle(race);
    if (race.state === 'finished') this.drawFinish(race);
    const label = race.countLabel();
    if (label) this.drawCount(label);
    if (race.finalLapFlash > 0 && race.state === 'racing') this.drawFinalLapBanner(race);
    if (race.paused) this.drawPaused();
  }

  // ---------- the still world ----------

  paintBackdrop(track) {
    const cv = document.createElement('canvas');
    cv.width = VIEW_W;
    cv.height = VIEW_H;
    const g = cv.getContext('2d');
    const rng = new Rng(77);

    // Sand base with a soft vertical falloff, then grain.
    const grad = g.createLinearGradient(0, 0, 0, VIEW_H);
    grad.addColorStop(0, '#ecc97e');
    grad.addColorStop(0.55, '#e3bd68');
    grad.addColorStop(1, '#d9ad55');
    g.fillStyle = grad;
    g.fillRect(0, 0, VIEW_W, VIEW_H);
    for (let i = 0; i < 1500; i++) {
      g.fillStyle = rng.chance(0.5) ? 'rgba(120,84,30,0.05)' : 'rgba(255,244,200,0.06)';
      g.fillRect(rng.range(0, VIEW_W), rng.range(0, VIEW_H), 2.2, 2.2);
    }
    // Dune shading: broad darker swells in the corners of the desert.
    g.fillStyle = 'rgba(176,128,52,0.20)';
    for (const [x, y, r] of [[90, 90, 190], [1190, 120, 210], [120, 640, 200], [1180, 660, 190], [640, 60, 170]]) {
      g.beginPath();
      g.ellipse(x, y, r, r * 0.42, 0.4, 0, Math.PI * 2);
      g.fill();
    }

    // The oasis pond in the infield, ringed with wet sand.
    const o = track.oasis;
    g.fillStyle = 'rgba(160,116,48,0.5)';
    g.beginPath(); g.ellipse(o.x, o.y, o.rx + 12, o.ry + 9, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#3d9dbd';
    g.beginPath(); g.ellipse(o.x, o.y, o.rx, o.ry, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.20)';
    g.beginPath(); g.ellipse(o.x - 18, o.y - 10, o.rx * 0.55, o.ry * 0.45, -0.2, 0, Math.PI * 2); g.fill();

    this.paintRoad(g, track);
    this.paintStartLine(g, track);
    this.paintStand(g, track, rng);
    for (const d of track.decorations) this.paintDecoration(g, d);
    return cv;
  }

  roadPath(g, track) {
    const s = track.samples;
    g.beginPath();
    g.moveTo(s[0].x, s[0].y);
    for (let i = 1; i < s.length; i++) g.lineTo(s[i].x, s[i].y);
    g.closePath();
  }

  paintRoad(g, track) {
    g.lineJoin = 'round';
    g.lineCap = 'round';
    // Kerbs: two dashed passes, offset by half a dash, leave an alternating
    // red and white ring once the asphalt covers their middle.
    g.setLineDash([34, 34]);
    g.lineWidth = ROAD_WIDTH + 14;
    g.strokeStyle = '#c8402a';
    this.roadPath(g, track); g.stroke();
    g.lineDashOffset = 34;
    g.strokeStyle = '#f3ede0';
    this.roadPath(g, track); g.stroke();
    g.setLineDash([]);
    g.lineDashOffset = 0;
    // Asphalt, then a slightly lighter heart to fake wear down the middle.
    g.lineWidth = ROAD_WIDTH;
    g.strokeStyle = '#5b5e63';
    this.roadPath(g, track); g.stroke();
    g.lineWidth = ROAD_WIDTH - 26;
    g.strokeStyle = 'rgba(255,255,255,0.05)';
    this.roadPath(g, track); g.stroke();
    // Centre dashes.
    g.setLineDash([24, 36]);
    g.lineWidth = 3;
    g.strokeStyle = 'rgba(255,255,255,0.33)';
    this.roadPath(g, track); g.stroke();
    g.setLineDash([]);
  }

  paintStartLine(g, track) {
    const s = track.samples[0];
    const nx = -s.ty;
    const ny = s.tx;
    const cols = 8;
    const rows = 2;
    const cw = ROAD_WIDTH / cols;
    const ch = 8;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        g.fillStyle = (r + c) % 2 === 0 ? '#151515' : '#f5f5f5';
        const bx = s.x + s.tx * (r * ch - 4) + nx * (-ROAD_HALF + c * cw);
        const by = s.y + s.ty * (r * ch - 4) + ny * (-ROAD_HALF + c * cw);
        g.save();
        g.translate(bx, by);
        g.rotate(Math.atan2(s.ty, s.tx));
        g.fillRect(0, 0, ch, cw);
        g.restore();
      }
    }
  }

  paintStand(g, track, rng) {
    const st = track.stand;
    g.fillStyle = 'rgba(90,60,20,0.25)';
    g.fillRect(st.x + 6, st.y + st.h + 4, st.w, 8);
    g.fillStyle = '#7c4a21';
    g.fillRect(st.x, st.y, st.w, st.h);
    g.fillStyle = '#a93226';
    g.fillRect(st.x - 8, st.y - 10, st.w + 16, 12); // the roof
    // Crowd: rows of heads in sun hats.
    const cols = ['#f5f0e1', '#d94f30', '#2e6da4', '#f0ad1d', '#17b3a6', '#8b5cf6'];
    for (let row = 0; row < 4; row++) {
      for (let i = 0; i < 34; i++) {
        g.fillStyle = cols[rng.int(0, cols.length - 1)];
        g.beginPath();
        g.arc(st.x + 12 + i * 8.4, st.y + 12 + row * 10, 2.6, 0, Math.PI * 2);
        g.fill();
      }
    }
    g.fillStyle = '#fdf6dd';
    g.font = 'bold 13px system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillText('SAHARA GRAND PRIX', st.x + st.w / 2, st.y + st.h - 5);
  }

  paintDecoration(g, d) {
    g.save();
    g.translate(d.x, d.y);
    if (d.flip) g.scale(-1, 1);
    const s = d.size;
    if (d.kind === 'cactus') {
      g.strokeStyle = '#2e7d46';
      g.fillStyle = '#2e7d46';
      g.lineCap = 'round';
      g.lineWidth = 7 * s;
      g.beginPath(); g.moveTo(0, 6 * s); g.lineTo(0, -14 * s); g.stroke();
      g.lineWidth = 5 * s;
      g.beginPath(); g.moveTo(0, -4 * s); g.lineTo(-8 * s, -4 * s); g.lineTo(-8 * s, -10 * s); g.stroke();
      g.beginPath(); g.moveTo(0, -8 * s); g.lineTo(8 * s, -8 * s); g.lineTo(8 * s, -15 * s); g.stroke();
      g.fillStyle = '#e75480';
      g.beginPath(); g.arc(0, -16 * s, 2.6 * s, 0, Math.PI * 2); g.fill();
    } else if (d.kind === 'rock') {
      const r = new Rng(Math.floor(d.x * 31 + d.y * 17));
      g.fillStyle = '#9a8d7a';
      g.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const rad = (6 + r.range(0, 5)) * s;
        const px = Math.cos(a) * rad;
        const py = Math.sin(a) * rad * 0.72;
        if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
      }
      g.closePath(); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.18)';
      g.beginPath(); g.ellipse(-2 * s, -3 * s, 4 * s, 2.4 * s, -0.5, 0, Math.PI * 2); g.fill();
    } else if (d.kind === 'palm') {
      g.strokeStyle = '#7a5230';
      g.lineWidth = 3.4 * s;
      g.lineCap = 'round';
      g.beginPath(); g.moveTo(0, 8 * s); g.quadraticCurveTo(3 * s, -2 * s, 6 * s, -10 * s); g.stroke();
      g.strokeStyle = '#2f9e57';
      g.lineWidth = 2.6 * s;
      for (let i = 0; i < 6; i++) {
        const a = -0.4 - i * 0.5;
        g.beginPath();
        g.moveTo(6 * s, -10 * s);
        g.quadraticCurveTo(6 * s + Math.cos(a) * 9 * s, -10 * s + Math.sin(a) * 7 * s - 3 * s, 6 * s + Math.cos(a) * 15 * s, -10 * s + Math.sin(a) * 12 * s + 2 * s);
        g.stroke();
      }
    } else { // bush: dry scrub, olive blobs
      g.fillStyle = '#7d8440';
      for (const [bx, by, br] of [[0, 0, 6], [-5, 2, 4.4], [5, 2, 4.8], [1, -3, 4]]) {
        g.beginPath(); g.arc(bx * s, by * s, br * s, 0, Math.PI * 2); g.fill();
      }
    }
    g.restore();
  }

  // ---------- per-frame pieces ----------

  drawSkids(race) {
    const { ctx } = this;
    ctx.lineCap = 'round';
    for (const s of race.skids) {
      ctx.strokeStyle = `rgba(28,24,20,${Math.min(0.5, (s.life / 5) * 0.55)})`;
      ctx.lineWidth = 3.6;
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
      ctx.stroke();
    }
  }

  drawDust(race) {
    const { ctx } = this;
    for (const p of race.particles) {
      const a = (1 - p.age / p.life) * 0.45;
      ctx.fillStyle = `rgba(216,178,106,${a})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawCar(car, isPlayer) {
    const { ctx } = this;
    ctx.save();
    ctx.translate(car.x, car.y);
    // Soft shadow first, unrotated with the body but offset down-sun.
    ctx.fillStyle = 'rgba(60,40,10,0.30)';
    ctx.beginPath();
    ctx.ellipse(2.5, 4, 20, 10.5, car.angle, 0, Math.PI * 2);
    ctx.fill();
    ctx.rotate(car.angle);
    // Wheels; the front pair turns with the steering.
    ctx.fillStyle = '#17181a';
    const wheel = (x, y, steer) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(steer);
      ctx.fillRect(-4.6, -2.6, 9.2, 5.2);
      ctx.restore();
    };
    wheel(11, -10.4, car.steerVis * 0.42);
    wheel(11, 10.4, car.steerVis * 0.42);
    wheel(-11.5, -10.4, 0);
    wheel(-11.5, 10.4, 0);
    // Body: a tapered nose over a rounded slab.
    ctx.fillStyle = car.body;
    roundRect(ctx, -18, -9.5, 36, 19, 6);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(18, -6.4);
    ctx.lineTo(23.5, -3.4);
    ctx.lineTo(23.5, 3.4);
    ctx.lineTo(18, 6.4);
    ctx.closePath();
    ctx.fill();
    // Racing stripe and cockpit in the trim colour.
    ctx.fillStyle = car.trim;
    ctx.fillRect(-18, -2.2, 38, 4.4);
    ctx.fillStyle = '#20242c';
    roundRect(ctx, -3.5, -6.6, 12.5, 13.2, 4);
    ctx.fill();
    ctx.fillStyle = 'rgba(160,220,255,0.75)';
    roundRect(ctx, 3.4, -5.4, 4.6, 10.8, 2);
    ctx.fill();
    // Rear wing on every car; the player's is gold-trimmed and wider.
    ctx.fillStyle = car.trim;
    ctx.fillRect(-20.5, isPlayer ? -11.5 : -10, 4.6, isPlayer ? 23 : 20);
    ctx.restore();

    if (isPlayer) {
      // A bobbing marker so the gold car is never lost in the pack.
      const bob = Math.sin(performance.now() / 280) * 3;
      ctx.fillStyle = '#fff7d6';
      ctx.strokeStyle = '#7a4d00';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(car.x, car.y - 26 + bob);
      ctx.lineTo(car.x - 7, car.y - 36 + bob);
      ctx.lineTo(car.x + 7, car.y - 36 + bob);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  // ---------- HUD and overlays ----------

  panel(x, y, w, h) {
    const { ctx } = this;
    ctx.fillStyle = 'rgba(24,18,8,0.62)';
    roundRect(ctx, x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,214,120,0.35)';
    ctx.lineWidth = 1;
    roundRect(ctx, x, y, w, h, 10);
    ctx.stroke();
  }

  drawHud(race, ui) {
    const { ctx } = this;
    const p = race.player;
    ctx.textBaseline = 'alphabetic';

    // Lap and position, top left, with the live order beneath.
    this.panel(14, 12, 178, 118);
    ctx.fillStyle = '#ffd873';
    ctx.font = 'bold 25px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`LAP ${Math.min(p.lap, RACE_LAPS)}/${RACE_LAPS}`, 26, 44);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 19px system-ui, sans-serif';
    ctx.fillText(`POS ${race.positionOf(p)}/4`, 26, 70);
    ctx.font = '12.5px system-ui, sans-serif';
    race.standings().forEach((car, i) => {
      const y = 90 + i * 11.5;
      ctx.fillStyle = car.body;
      ctx.fillRect(26, y - 8, 9, 9);
      ctx.fillStyle = car === p ? '#ffd873' : 'rgba(255,255,255,0.85)';
      ctx.fillText(`${i + 1}. ${car.name}`, 40, y);
    });

    // Times, top right — kept clear of the mute button in the corner.
    this.panel(1006, 12, 214, 82);
    ctx.fillStyle = '#ffd873';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`RACE ${formatTime(race.raceTime)}`, 1208, 36);
    ctx.fillStyle = '#ffffff';
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillText(`LAP ${formatTime(p.lapTime)}`, 1208, 58);
    ctx.fillText(`BEST ${formatTime(p.bestLap)}`, 1208, 80);

    // Speed, bottom right: a big number over a bar. On touch devices the
    // panel slides left, out from under the right steering button.
    const sx = ui.touchMode ? 856 : 1066;
    this.panel(sx, 620, 200, 86);
    const kmh = Math.round(Math.abs(forwardSpeed(p)) * KMH_PER_PIXEL);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 40px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(String(kmh), sx + 130, 664);
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillStyle = '#ffd873';
    ctx.fillText('km/h', sx + 188, 664);
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(sx + 12, 678, 176, 9);
    ctx.fillStyle = p.offroad ? '#d98f43' : '#ffd873';
    ctx.fillRect(sx + 12, 678, Math.min(176, (kmh / 225) * 176), 9);

    // Sound state and the keys that matter, kept small and off the road.
    ctx.textAlign = 'center';
    ctx.font = '12.5px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(60,40,8,0.75)';
    ctx.fillText(ui.muted ? 'SOUND OFF — M' : 'SOUND ON — M', 640, 24);
    if (!ui.touchMode) {
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(60,40,8,0.65)';
      ctx.fillText('Arrows / WASD drive · P pause · R restart', 16, 706);
    }
  }

  drawCount(label) {
    const { ctx } = this;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = 'bold 120px system-ui, sans-serif';
    ctx.lineWidth = 12;
    ctx.strokeStyle = 'rgba(40,24,0,0.55)';
    const go = label === 'GO!';
    ctx.fillStyle = go ? '#7ee787' : '#ffd873';
    ctx.strokeText(label, VIEW_W / 2, 300);
    ctx.fillText(label, VIEW_W / 2, 300);
    ctx.restore();
  }

  drawFinalLapBanner(race) {
    const { ctx } = this;
    const a = Math.min(1, race.finalLapFlash / 0.6);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.textAlign = 'center';
    ctx.font = 'bold 44px system-ui, sans-serif';
    ctx.lineWidth = 8;
    ctx.strokeStyle = 'rgba(40,24,0,0.6)';
    ctx.fillStyle = '#ffd873';
    ctx.strokeText('FINAL LAP', VIEW_W / 2, 120);
    ctx.fillText('FINAL LAP', VIEW_W / 2, 120);
    ctx.restore();
  }

  drawTitle(race) {
    const { ctx } = this;
    ctx.fillStyle = 'rgba(26,17,4,0.52)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd873';
    ctx.font = 'bold 74px system-ui, sans-serif';
    ctx.fillText('SAHARA SPRINT', VIEW_W / 2, 168);
    ctx.fillStyle = '#fff3d0';
    ctx.font = '24px system-ui, sans-serif';
    ctx.fillText('Grand Prix of the Golden Dunes — 3 laps, 4 cars, one oasis', VIEW_W / 2, 208);
    ctx.font = '21px system-ui, sans-serif';
    ctx.fillText('You drive the Golden Falcon  ·  الصقر الذهبي', VIEW_W / 2, 258);
    ctx.font = '17px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,243,208,0.9)';
    ctx.fillText('Rivals: Sirocco, Mirage and Nomad — quick, and they do not like losing', VIEW_W / 2, 292);
    ctx.fillText('Stay off the sand: it drags like treacle. Brake early, apex late.', VIEW_W / 2, 322);
    ctx.fillStyle = '#ffd873';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.fillText('Press ENTER or tap START to race', VIEW_W / 2, 392);
    ctx.fillStyle = 'rgba(255,243,208,0.85)';
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText('Arrows / WASD to drive · P pause · R restart · M mute', VIEW_W / 2, 428);
  }

  drawFinish(race) {
    const { ctx } = this;
    ctx.fillStyle = 'rgba(26,17,4,0.55)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    const pos = race.positionOf(race.player);
    const words = ['WINNER!', '2ND PLACE', '3RD PLACE', '4TH PLACE'];
    ctx.textAlign = 'center';
    ctx.fillStyle = pos === 1 ? '#ffd873' : '#fff3d0';
    ctx.font = 'bold 58px system-ui, sans-serif';
    ctx.fillText(pos === 1 ? '🏆 ' + words[0] : words[pos - 1], VIEW_W / 2, 196);
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillStyle = '#fff3d0';
    ctx.fillText(`The Golden Falcon finishes ${['first', 'second', 'third', 'fourth'][pos - 1]} — best lap ${formatTime(race.player.bestLap)}`, VIEW_W / 2, 234);

    // The standings table.
    const x = VIEW_W / 2 - 250;
    const y = 268;
    this.panel(x, y, 500, 176);
    ctx.textAlign = 'left';
    race.standings().forEach((car, i) => {
      const ry = y + 36 + i * 38;
      ctx.fillStyle = car.body;
      ctx.fillRect(x + 22, ry - 17, 14, 14);
      ctx.fillStyle = car === race.player ? '#ffd873' : '#ffffff';
      ctx.font = 'bold 20px system-ui, sans-serif';
      ctx.fillText(`${i + 1}.  ${car.name}`, x + 48, ry);
      ctx.textAlign = 'right';
      ctx.font = '18px system-ui, sans-serif';
      ctx.fillText(car.finished ? formatTime(car.finishTime) : 'on course', x + 478, ry);
      ctx.textAlign = 'left';
    });
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd873';
    ctx.font = 'bold 21px system-ui, sans-serif';
    ctx.fillText('Press R to race again', VIEW_W / 2, y + 216);
  }

  drawPaused() {
    const { ctx } = this;
    ctx.fillStyle = 'rgba(26,17,4,0.45)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd873';
    ctx.font = 'bold 54px system-ui, sans-serif';
    ctx.fillText('PAUSED', VIEW_W / 2, 330);
    ctx.fillStyle = '#fff3d0';
    ctx.font = '19px system-ui, sans-serif';
    ctx.fillText('P to resume', VIEW_W / 2, 368);
  }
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
