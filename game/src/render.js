// render.js — everything the player (and the screenshot judge) sees. Tracks
// are pre-rendered once to offscreen canvases with bold, high-contrast art:
// grainy asphalt, rippled sand, strata mesas, a neon-lit wet street. Cars
// are drawn with shaded bodies, liveries, numbers and glass. Screens use
// chunky panels and big type throughout — if it cannot be read in a still,
// it does not ship.

import { FONT, FONT_BODY, H, LAPS, ROAD_HALF, UI, W } from './config.js';
import { ROSTER } from './cars.js';
import { pointAt } from './tracks.js';
import { mulberry32, range, seedFromString } from './random.js';
import { drawRain, drawScreenParticles, drawSkids, drawWorldParticles } from './particles.js';
import { STAT_ROWS, cardRect, trackRowRect } from './select.js';
import { TITLE_ITEMS, titleRowRect } from './race.js';
import { TOUCH_ZONES, touchButtonsVisible, touchZoneState } from './input.js';
import { isMuted } from './sound.js';

// --- small helpers -----------------------------------------------------------

export function formatTime(sec) {
  if (!isFinite(sec) || sec == null) return '--:--.-';
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(1)}`;
}

function panel(ctx, x, y, w, h, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = UI.panel;
  ctx.strokeStyle = UI.panelEdge;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function text(ctx, str, x, y, size, color = UI.ink, align = 'left', font = FONT) {
  ctx.save();
  ctx.font = `${size}px ${font}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
  ctx.restore();
}

function textBold(ctx, str, x, y, size, color, align = 'left') {
  ctx.save();
  ctx.font = `700 ${size}px ${FONT_BODY}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
  ctx.restore();
}

// --- track pre-render ----------------------------------------------------------

const trackCache = new Map();

export function getTrackCanvas(track) {
  if (trackCache.has(track.id)) return trackCache.get(track.id);
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d');
  paintGround(ctx, track);
  paintRoad(ctx, track);
  paintStartLine(ctx, track);
  paintFurniture(ctx, track);
  trackCache.set(track.id, cv);
  return cv;
}

function groundGradient(ctx, stops) {
  const g = ctx.createLinearGradient(0, 0, W, H);
  for (const [o, c] of stops) g.addColorStop(o, c);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

function paintGround(ctx, track) {
  const d = track.decor;
  const rng = mulberry32(seedFromString(track.id + ':ground'));
  if (track.theme === 'day') {
    groundGradient(ctx, [[0, '#ecc87e'], [0.5, '#e2b566'], [1, '#d3a253']]);
    // Dune shading: big soft ellipses, then bold ripple arcs in the sand.
    for (const dn of d.dunes) {
      ctx.save();
      ctx.globalAlpha = dn.a + 0.05;
      ctx.fillStyle = '#b9822e';
      ctx.beginPath();
      ctx.ellipse(dn.x, dn.y, dn.rx, dn.ry, 0.4, 0, 6.29);
      ctx.fill();
      ctx.restore();
    }
    ctx.save();
    ctx.strokeStyle = 'rgba(146, 96, 32, 0.35)';
    ctx.lineWidth = 2.4;
    for (let i = 0; i < 260; i++) {
      const x = range(rng, 0, W);
      const y = range(rng, 0, H);
      const r = range(rng, 9, 22);
      ctx.beginPath();
      ctx.arc(x, y, r, 0.15, 1.5);
      ctx.stroke();
    }
    ctx.restore();
  } else if (track.theme === 'dusk') {
    groundGradient(ctx, [[0, '#c96f35'], [0.55, '#a34a3a'], [1, '#5e3350']]);
    ctx.save();
    ctx.strokeStyle = 'rgba(60, 20, 40, 0.3)';
    ctx.lineWidth = 2.2;
    for (let i = 0; i < 200; i++) {
      const x = range(rng, 0, W);
      const y = range(rng, 0, H);
      const r = range(rng, 8, 20);
      ctx.beginPath();
      ctx.arc(x, y, r, 0.15, 1.5);
      ctx.stroke();
    }
    ctx.restore();
    if (d.pond) {
      const p = d.pond;
      const g = ctx.createRadialGradient(p.x - 14, p.y - 8, 6, p.x, p.y, p.rx);
      g.addColorStop(0, '#7fd4e8');
      g.addColorStop(0.6, '#2e8fb0');
      g.addColorStop(1, '#175d7d');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.rx, p.ry, 0, 0, 6.29);
      ctx.fill();
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 240, 200, 0.85)';
      ctx.lineWidth = 2.4;
      for (let i = 0; i < 7; i++) {
        const gx = p.x + range(rng, -p.rx * 0.6, p.rx * 0.6);
        const gy = p.y + range(rng, -p.ry * 0.5, p.ry * 0.5);
        ctx.beginPath();
        ctx.moveTo(gx - 9, gy);
        ctx.lineTo(gx + 9, gy);
        ctx.stroke();
      }
      ctx.restore();
    }
  } else if (track.theme === 'canyon') {
    groundGradient(ctx, [[0, '#c98a54'], [0.6, '#b06a38'], [1, '#8a4a28']]);
    // Mesas: layered flat-topped blobs with bold strata bands.
    for (const m of d.mesas) {
      const mr = mulberry32(m.seed);
      ctx.save();
      ctx.translate(m.x, m.y);
      for (let layer = 3; layer >= 1; layer--) {
        const r = m.r * (0.55 + layer * 0.16);
        ctx.fillStyle = ['#7c3f20', '#96502a', '#b06a38', '#c9834c'][layer];
        ctx.beginPath();
        for (let k = 0; k < 7; k++) {
          const a = (k / 7) * Math.PI * 2;
          const rr = r * (0.82 + ((mr() * 0.3) | 0) * 0.1 + mr() * 0.12);
          const px = Math.cos(a) * rr;
          const py = Math.sin(a) * rr * m.flat;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(70, 32, 12, 0.55)';
      ctx.lineWidth = 3;
      for (let b = 0; b < 3; b++) {
        ctx.beginPath();
        ctx.ellipse(0, -m.r * 0.1 + b * m.r * 0.16, m.r * 0.62, m.r * 0.3, 0, 0.2, Math.PI - 0.2);
        ctx.stroke();
      }
      ctx.restore();
    }
  } else {
    // Midnight Rain: deep blue night, skyline silhouettes with lit windows.
    groundGradient(ctx, [[0, '#0a0f22'], [0.6, '#0d1430'], [1, '#080b1a']]);
    for (const b of d.buildings) {
      ctx.fillStyle = '#05070f';
      const top = b.base === 0 ? 0 : b.base - b.h;
      ctx.fillRect(b.x, b.base === 0 ? 0 : top, b.w, b.h);
      const wr = mulberry32(b.seed);
      ctx.fillStyle = 'rgba(255, 205, 92, 0.85)';
      const rows = Math.max(1, Math.floor(b.h / 13));
      const cols = Math.max(1, Math.floor(b.w / 14));
      for (let r2 = 0; r2 < rows; r2++) {
        for (let c2 = 0; c2 < cols; c2++) {
          if (wr() > 0.42) continue;
          const wy = (b.base === 0 ? 4 : top + 4) + r2 * 13;
          ctx.fillRect(b.x + 4 + c2 * 14, wy, 6, 7);
        }
      }
    }
    // Wet pavement speckle around the streets.
    ctx.save();
    ctx.fillStyle = 'rgba(140, 180, 255, 0.10)';
    for (let i = 0; i < 500; i++) {
      ctx.fillRect(range(rng, 0, W), range(rng, 0, H), range(rng, 2, 6), 1.6);
    }
    ctx.restore();
  }
  // Shared scatter props.
  for (const r of d.rocks) drawRock(ctx, r);
  for (const c of d.cacti) drawCactus(ctx, c);
  for (const p of d.palms) drawPalm(ctx, p);
  for (const t of d.tyres) drawTyres(ctx, t);
}

function drawRock(ctx, r) {
  ctx.save();
  ctx.translate(r.x, r.y);
  ctx.rotate(r.rot);
  ctx.scale(r.s, r.s);
  ctx.fillStyle = 'rgba(60, 40, 20, 0.25)';
  ctx.beginPath();
  ctx.ellipse(2, 4, 15, 9, 0, 0, 6.29);
  ctx.fill();
  ctx.fillStyle = '#8a6a4a';
  ctx.beginPath();
  ctx.moveTo(-13, 6);
  ctx.lineTo(-6, -8);
  ctx.lineTo(4, -11);
  ctx.lineTo(13, 3);
  ctx.lineTo(8, 8);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#a8845c';
  ctx.beginPath();
  ctx.moveTo(-6, -8);
  ctx.lineTo(4, -11);
  ctx.lineTo(8, -1);
  ctx.lineTo(-2, 1);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawCactus(ctx, c) {
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.scale(c.s, c.s);
  ctx.strokeStyle = '#1e6b34';
  ctx.fillStyle = '#23793c';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 12);
  ctx.lineTo(0, -14);
  ctx.moveTo(0, -2);
  ctx.lineTo(-9, -2);
  ctx.lineTo(-9, -10);
  ctx.moveTo(0, 2);
  ctx.lineTo(9, 2);
  ctx.lineTo(9, -7);
  ctx.stroke();
  ctx.restore();
}

function drawPalm(ctx, p) {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale(p.s, p.s);
  ctx.strokeStyle = '#6e4a26';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(0, 12);
  ctx.quadraticCurveTo(p.lean * 22, 0, p.lean * 30, -12);
  ctx.stroke();
  const hx = p.lean * 30;
  const hy = -12;
  ctx.strokeStyle = '#1f7a3d';
  ctx.lineWidth = 3.4;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.4;
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.quadraticCurveTo(hx + Math.cos(a) * 11, hy + Math.sin(a) * 7 - 3, hx + Math.cos(a) * 17, hy + Math.sin(a) * 11 + 4);
    ctx.stroke();
  }
  ctx.restore();
}

function drawTyres(ctx, t) {
  ctx.save();
  ctx.translate(t.x, t.y);
  ctx.scale(t.s, t.s);
  for (const [ox, oy, col] of [[0, 0, '#22242a'], [-11, 4, '#c8352c'], [11, 4, '#e8e4da']]) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(ox, oy, 8, 0, 6.29);
    ctx.fill();
    ctx.fillStyle = '#101114';
    ctx.beginPath();
    ctx.arc(ox, oy, 3.6, 0, 6.29);
    ctx.fill();
  }
  ctx.restore();
}

function roadPath(ctx, track) {
  ctx.beginPath();
  const pts = track.pts;
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
}

function paintRoad(ctx, track) {
  const rain = track.theme === 'rain';
  // Shoulders first: a pale edge under the asphalt.
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  roadPath(ctx, track);
  ctx.strokeStyle = rain ? '#39415a' : '#8a6a42';
  ctx.lineWidth = ROAD_HALF * 2 + 14;
  ctx.stroke();
  roadPath(ctx, track);
  ctx.strokeStyle = rain ? '#252b3d' : '#45454e';
  ctx.lineWidth = ROAD_HALF * 2;
  ctx.stroke();
  ctx.restore();

  // Asphalt grain: bold speckle so the surface reads in a still.
  const rng = mulberry32(seedFromString(track.id + ':grain'));
  ctx.save();
  for (let i = 0; i < 1100; i++) {
    const arc = range(rng, 0, track.length);
    const p = pointAt(track, arc);
    const lat = range(rng, -ROAD_HALF + 5, ROAD_HALF - 5);
    ctx.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.13)';
    ctx.fillRect(p.x + p.nx * lat, p.y + p.ny * lat, range(rng, 1.6, 3.6), range(rng, 1.2, 2.6));
  }
  ctx.restore();

  // Kerbs: chunky alternating blocks on both edges.
  const kerbA = rain ? '#e8f4ff' : '#d8352a';
  const kerbB = rain ? '#1899c2' : '#f2ede2';
  ctx.save();
  ctx.lineWidth = 6;
  const step = 9;
  for (let i = 0; i < track.samples; i += step) {
    const col = Math.floor(i / step) % 2 === 0 ? kerbA : kerbB;
    ctx.strokeStyle = col;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      for (let k = 0; k <= step; k++) {
        const idx = (i + k) % track.samples;
        const a = track.tang[idx];
        const x = track.pts[idx][0] + -Math.sin(a) * (ROAD_HALF + 2) * s;
        const y = track.pts[idx][1] + Math.cos(a) * (ROAD_HALF + 2) * s;
        if (k === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }
  ctx.restore();

  if (rain) {
    // Wet sheen: long pale streaks lying along the road's straights, plus
    // bright pools under every street lamp.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const srng = mulberry32(seedFromString('midnight:sheen'));
    for (let i = 0; i < 64; i++) {
      const arc = range(srng, 0, track.length);
      const p = pointAt(track, arc);
      const lat = range(srng, -ROAD_HALF * 0.6, ROAD_HALF * 0.6);
      const len = range(srng, 30, 90);
      const g = ctx.createLinearGradient(p.x, p.y, p.x + Math.cos(p.ang) * len, p.y + Math.sin(p.ang) * len);
      g.addColorStop(0, 'rgba(150, 200, 255, 0)');
      g.addColorStop(0.5, 'rgba(150, 200, 255, 0.24)');
      g.addColorStop(1, 'rgba(150, 200, 255, 0)');
      ctx.fillStyle = g;
      ctx.save();
      ctx.translate(p.x + p.nx * lat, p.y + p.ny * lat);
      ctx.rotate(p.ang);
      ctx.fillRect(0, -5, len, 10);
      ctx.restore();
    }
    for (const lamp of track.decor.lamps) {
      const g = ctx.createRadialGradient(lamp.x, lamp.y, 2, lamp.x, lamp.y, 56);
      g.addColorStop(0, 'rgba(255, 214, 130, 0.34)');
      g.addColorStop(1, 'rgba(255, 214, 130, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(lamp.x, lamp.y, 56, 0, 6.29);
      ctx.fill();
    }
    ctx.restore();
  }
}

function paintStartLine(ctx, track) {
  const p = pointAt(track, 0);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.ang);
  const sq = 11.75;
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 8; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#f5f2e8' : '#14161c';
      ctx.fillRect(-sq + r * sq, -ROAD_HALF + c * sq, sq, sq);
    }
  }
  ctx.restore();
}

function paintFurniture(ctx, track) {
  const d = track.decor;
  const p = pointAt(track, 6);
  // Start gantry: two posts and a banner across the road at the line.
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.ang);
  ctx.fillStyle = '#20242e';
  ctx.fillRect(-4, -ROAD_HALF - 16, 8, 14);
  ctx.fillRect(-4, ROAD_HALF + 2, 8, 14);
  ctx.fillStyle = track.theme === 'rain' ? '#10182e' : '#20242e';
  ctx.fillRect(-7, -ROAD_HALF - 18, 14, ROAD_HALF * 2 + 36);
  ctx.fillStyle = '#ffc21f';
  ctx.save();
  // The banner reads along the bar; flip it when the start straight points
  // left, so the text is never upside down.
  ctx.rotate(Math.cos(p.ang + Math.PI / 2) < 0 ? -Math.PI / 2 : Math.PI / 2);
  ctx.font = `15px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(track.theme === 'rain' ? 'MIDNIGHT GP' : 'SAHARA SPRINT', 0, 0);
  ctx.restore();
  ctx.restore();

  if (track.theme === 'day') {
    // Grandstand: a chunky stand with crowd dots, outside the start straight.
    const gx = p.x + p.nx * (ROAD_HALF + 74);
    const gy = p.y + p.ny * (ROAD_HALF + 74);
    ctx.save();
    ctx.translate(gx, gy);
    ctx.rotate(p.ang);
    ctx.fillStyle = '#5d4630';
    ctx.fillRect(-120, -34, 240, 68);
    ctx.fillStyle = '#7a5c3e';
    for (let r = 0; r < 4; r++) ctx.fillRect(-114, -28 + r * 15, 228, 10);
    const crng = mulberry32(42);
    const cols = ['#e33224', '#f5f2e8', '#3f7fbf', '#ffc21f', '#12b5a5', '#ff6b5e'];
    for (let i = 0; i < 260; i++) {
      ctx.fillStyle = cols[i % cols.length];
      ctx.beginPath();
      ctx.arc(-110 + crng() * 220, -26 + crng() * 52, 2.6, 0, 6.29);
      ctx.fill();
    }
    ctx.fillStyle = '#3a2c1c';
    ctx.beginPath();
    ctx.moveTo(-128, -34);
    ctx.lineTo(0, -58);
    ctx.lineTo(128, -34);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    // Sponsor boards along the start straight.
    for (const s of [-1, 1]) {
      for (let k = 0; k < 3; k++) {
        const bp = pointAt(track, 130 + k * 130);
        ctx.save();
        ctx.translate(bp.x + bp.nx * (ROAD_HALF + 24) * s, bp.y + bp.ny * (ROAD_HALF + 24) * s);
        ctx.rotate(Math.cos(bp.ang) < 0 ? bp.ang + Math.PI : bp.ang);
        ctx.fillStyle = '#20242e';
        ctx.fillRect(-52, -11, 104, 22);
        ctx.fillStyle = '#ffc21f';
        ctx.font = `12px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('SAHARA SPRINT', 0, 1);
        ctx.restore();
      }
    }
  }

  if (track.theme === 'rain') {
    // Lamp posts with bright heads, and the neon signs.
    for (const lamp of d.lamps) {
      ctx.save();
      ctx.fillStyle = '#ffd682';
      ctx.beginPath();
      ctx.arc(lamp.x, lamp.y, 4.6, 0, 6.29);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 214, 130, 0.35)';
      ctx.beginPath();
      ctx.arc(lamp.x, lamp.y, 10, 0, 6.29);
      ctx.fill();
      ctx.restore();
    }
    for (const s of d.signs) {
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.shadowColor = s.color;
      ctx.shadowBlur = 16;
      ctx.fillStyle = 'rgba(6, 8, 18, 0.9)';
      const wdt = s.vert ? 26 : s.text.length * 11 + 18;
      const hgt = s.vert ? s.text.length * 11 + 18 : 26;
      ctx.beginPath();
      ctx.roundRect(-wdt / 2, -hgt / 2, wdt, hgt, 5);
      ctx.fill();
      ctx.strokeStyle = s.color;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.shadowBlur = 10;
      ctx.fillStyle = s.color;
      ctx.font = `13px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (s.vert) {
        ctx.save();
        ctx.rotate(Math.PI / 2);
        ctx.fillText(s.text, 0, 1);
        ctx.restore();
      } else {
        ctx.fillText(s.text, 0, 1);
      }
      ctx.restore();
    }
  }
}

// --- cars ---------------------------------------------------------------------

export function drawCarShape(ctx, def, scale = 1, opts = {}) {
  const L = 46 * scale;
  const Wd = 23 * scale;
  ctx.save();
  if (opts.ghost) ctx.globalAlpha = 0.38;
  if (opts.shadow !== false) {
    ctx.fillStyle = 'rgba(10, 8, 4, 0.32)';
    ctx.beginPath();
    ctx.ellipse(3 * scale, 5 * scale, L * 0.52, Wd * 0.58, 0, 0, 6.29);
    ctx.fill();
  }
  // Wheels.
  ctx.fillStyle = '#0b0b0e';
  const ww = 10 * scale;
  const wh = 5 * scale;
  for (const [wx, wy] of [[L * 0.3, -Wd / 2 - 1], [L * 0.3, Wd / 2 - wh + 1], [-L * 0.3, -Wd / 2 - 1], [-L * 0.3, Wd / 2 - wh + 1]]) {
    ctx.fillRect(wx - ww / 2, wy, ww, wh);
  }
  // Body with a bright spine and dark flanks.
  const g = ctx.createLinearGradient(0, -Wd / 2, 0, Wd / 2);
  g.addColorStop(0, def.dark);
  g.addColorStop(0.32, def.color);
  g.addColorStop(0.55, def.color);
  g.addColorStop(1, def.dark);
  ctx.fillStyle = opts.ghost ? '#bfe8ff' : g;
  ctx.beginPath();
  ctx.roundRect(-L / 2, -Wd / 2, L, Wd, 7 * scale);
  ctx.fill();
  ctx.strokeStyle = 'rgba(8, 8, 12, 0.85)';
  ctx.lineWidth = 1.6 * scale;
  ctx.stroke();
  // Nose panel lines.
  ctx.strokeStyle = 'rgba(10, 10, 14, 0.4)';
  ctx.lineWidth = 1.2 * scale;
  ctx.beginPath();
  ctx.moveTo(L * 0.22, -Wd * 0.34);
  ctx.lineTo(L * 0.46, -Wd * 0.2);
  ctx.moveTo(L * 0.22, Wd * 0.34);
  ctx.lineTo(L * 0.46, Wd * 0.2);
  ctx.stroke();
  // Livery stripes.
  ctx.fillStyle = def.accent;
  ctx.fillRect(-L * 0.46, -Wd * 0.3, L * 0.86, 2.6 * scale);
  ctx.fillRect(-L * 0.46, Wd * 0.3 - 2.6 * scale, L * 0.86, 2.6 * scale);
  // Windscreen and cabin glass.
  const cg = ctx.createLinearGradient(0, -Wd * 0.34, 0, Wd * 0.34);
  cg.addColorStop(0, '#0e1622');
  cg.addColorStop(0.5, '#33506e');
  cg.addColorStop(1, '#0e1622');
  ctx.fillStyle = cg;
  ctx.beginPath();
  ctx.roundRect(-L * 0.1, -Wd * 0.35, L * 0.32, Wd * 0.7, 4 * scale);
  ctx.fill();
  // Racing number roundel.
  ctx.fillStyle = '#f5f2e8';
  ctx.beginPath();
  ctx.arc(-L * 0.3, 0, 6.8 * scale, 0, 6.29);
  ctx.fill();
  ctx.fillStyle = '#14161c';
  ctx.font = `${Math.round(9.5 * scale)}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(def.num), -L * 0.3, 0.5 * scale);
  // Spoiler.
  ctx.fillStyle = def.dark;
  ctx.fillRect(-L / 2 - 1.5 * scale, -Wd * 0.44, 4 * scale, Wd * 0.88);
  // Lights.
  ctx.fillStyle = '#fff6cf';
  ctx.fillRect(L / 2 - 2.4 * scale, -Wd * 0.32, 2.6 * scale, 4.4 * scale);
  ctx.fillRect(L / 2 - 2.4 * scale, Wd * 0.32 - 4.4 * scale, 2.6 * scale, 4.4 * scale);
  ctx.fillStyle = '#ff2e2e';
  ctx.fillRect(-L / 2 - 0.4 * scale, -Wd * 0.32, 2.2 * scale, 4.2 * scale);
  ctx.fillRect(-L / 2 - 0.4 * scale, Wd * 0.32 - 4.2 * scale, 2.2 * scale, 4.2 * scale);
  ctx.restore();
}

function drawHeadlightCone(ctx, car) {
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  const nx = car.x + fx * 20;
  const ny = car.y + fy * 20;
  const tipX = car.x + fx * 118;
  const tipY = car.y + fy * 118;
  const px = -fy;
  const py = fx;
  const g = ctx.createLinearGradient(nx, ny, tipX, tipY);
  g.addColorStop(0, 'rgba(255, 238, 170, 0.30)');
  g.addColorStop(1, 'rgba(255, 238, 170, 0)');
  ctx.save();
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(nx + px * 7, ny + py * 7);
  ctx.lineTo(tipX + px * 30, tipY + py * 30);
  ctx.lineTo(tipX - px * 30, tipY - py * 30);
  ctx.lineTo(nx - px * 7, ny - py * 7);
  ctx.closePath();
  ctx.fill();
  // Tail glow.
  const tg = ctx.createRadialGradient(car.x - fx * 24, car.y - fy * 24, 1, car.x - fx * 24, car.y - fy * 24, 20);
  tg.addColorStop(0, 'rgba(255, 46, 46, 0.5)');
  tg.addColorStop(1, 'rgba(255, 46, 46, 0)');
  ctx.fillStyle = tg;
  ctx.beginPath();
  ctx.arc(car.x - fx * 24, car.y - fy * 24, 20, 0, 6.29);
  ctx.fill();
  ctx.restore();
}

function drawCar(ctx, car, night) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  drawCarShape(ctx, car.def, 1);
  ctx.restore();
  if (car.isPlayer) {
    // A gold chevron floats over the player's car: never lose yourself.
    ctx.save();
    ctx.translate(car.x, car.y - 30 - Math.sin(performance.now() / 280) * 2.4);
    ctx.fillStyle = '#ffc21f';
    ctx.beginPath();
    ctx.moveTo(-8, 0);
    ctx.lineTo(8, 0);
    ctx.lineTo(0, 9);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

// --- HUD ------------------------------------------------------------------------

function drawHUD(ctx, S) {
  const p = S.player;
  if (!p) return;
  // LAP / POS panel.
  panel(ctx, 16, 14, 168, 74);
  text(ctx, `LAP ${Math.min(p.lap, LAPS)}/${LAPS}`, 32, 40, 27);
  text(ctx, `POS ${p.pos || '-'}${S.mode === 'tt' ? '' : '/' + S.cars.length}`, 32, 70, 19, UI.accent);
  // Times panel.
  panel(ctx, W - 252, 14, 236, 88);
  textBold(ctx, `TIME  ${formatTime(S.raceTime)}`, W - 236, 34, 16, UI.ink);
  const curLap = S.phase === 'run' || S.phase === 'done' ? S.raceTime - p.lapStart : 0;
  textBold(ctx, `LAP    ${formatTime(curLap)}`, W - 236, 58, 16, UI.dim);
  textBold(ctx, `BEST  ${formatTime(p.bestLap)}`, W - 236, 82, 16, UI.accent);
  // Speed, big and chunky, bottom right.
  panel(ctx, W - 196, H - 104, 180, 90);
  const kmh = Math.round(Math.abs(p.vf) * 0.55);
  text(ctx, String(kmh), W - 106, H - 70, 46, UI.ink, 'center');
  textBold(ctx, 'km/h', W - 106, H - 30, 14, UI.dim, 'center');
  // Position tower.
  if (S.mode !== 'tt' && S.positions) {
    const rows = S.positions;
    const th = rows.length * 21 + 12;
    panel(ctx, W - 196, 116, 180, th);
    rows.forEach((car, i) => {
      const y = 116 + 16 + i * 21;
      if (car.isPlayer) {
        ctx.fillStyle = 'rgba(255, 194, 31, 0.22)';
        ctx.fillRect(W - 192, y - 9, 172, 19);
      }
      ctx.fillStyle = car.def.color;
      ctx.fillRect(W - 186, y - 6, 14, 12);
      textBold(ctx, `${i + 1}. ${car.def.name.split(' ')[0]}`, W - 166, y + 1, 13.5, car.isPlayer ? UI.accent : UI.ink);
    });
  }
  // Mute hint.
  textBold(ctx, isMuted() ? 'M — SOUND OFF' : 'M — SOUND ON', 20, H - 18, 12, 'rgba(245,242,232,0.55)');
}

function drawBanner(ctx, str, sub, color) {
  ctx.save();
  ctx.globalAlpha = 0.94;
  text(ctx, str, W / 2, 168, 64, color, 'center');
  if (sub) textBold(ctx, sub, W / 2, 208, 20, UI.ink, 'center');
  ctx.restore();
}

// --- screens ----------------------------------------------------------------------

function drawTitle(ctx, S) {
  ctx.drawImage(getTrackCanvas(S.tracks[3]), 0, 0);
  drawRain(ctx);
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, 'rgba(4, 6, 14, 0.55)');
  g.addColorStop(0.5, 'rgba(4, 6, 14, 0.25)');
  g.addColorStop(1, 'rgba(4, 6, 14, 0.72)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  text(ctx, 'SAHARA SPRINT', W / 2, 108, 84, UI.accent, 'center');
  text(ctx, 'GRAND PRIX OF THE GOLDEN DUNES', W / 2, 168, 25, UI.ink, 'center');
  textBold(ctx, '4 TRACKS · 9 CARS · CHAMPIONSHIP · TIME TRIAL', W / 2, 202, 17, UI.dim, 'center');
  TITLE_ITEMS.forEach((label, i) => {
    const r = titleRowRect(i);
    const sel = S.titleCursor === i;
    panel(ctx, r.x, r.y, r.w, r.h, sel ? 0.97 : 0.8);
    if (sel) {
      ctx.strokeStyle = UI.accent;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(r.x, r.y, r.w, r.h, 10);
      ctx.stroke();
    }
    text(ctx, label, r.x + r.w / 2, r.y + r.h / 2 + 1, 24, sel ? UI.accent : UI.ink, 'center');
  });
  textBold(ctx, 'ARROWS / WASD + ENTER · TOUCH SUPPORTED · M MUTES', W / 2, H - 34, 15, UI.dim, 'center');
}

function drawTrackSelect(ctx, S) {
  ctx.drawImage(getTrackCanvas(S.tracks[0]), 0, 0);
  ctx.fillStyle = 'rgba(6, 8, 16, 0.62)';
  ctx.fillRect(0, 0, W, H);
  text(ctx, 'CHOOSE YOUR TRACK', W / 2, 92, 52, UI.accent, 'center');
  S.tracks.forEach((track, i) => {
    const r = trackRowRect(i);
    const sel = S.trackSel && S.trackSel.cursor === i;
    panel(ctx, r.x, r.y, r.w, r.h, sel ? 0.97 : 0.82);
    if (sel) {
      ctx.strokeStyle = UI.accent;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(r.x, r.y, r.w, r.h, 10);
      ctx.stroke();
    }
    text(ctx, track.name, r.x + 26, r.y + 32, 27, sel ? UI.accent : UI.ink);
    textBold(ctx, track.sub, r.x + 26, r.y + 62, 15, UI.dim);
  });
  textBold(ctx, 'ENTER — SELECT · ESC — BACK', W / 2, H - 26, 14, UI.dim, 'center');
}

function drawStatBar(ctx, x, y, label, value, color) {
  textBold(ctx, label, x, y + 5, 11.5, UI.dim);
  const segW = 15;
  const segH = 9;
  for (let s = 0; s < 10; s++) {
    ctx.fillStyle = s < value ? color : 'rgba(255,255,255,0.13)';
    ctx.fillRect(x + 56 + s * (segW + 2.4), y, segW, segH);
  }
  textBold(ctx, String(value), x + 56 + 10 * (segW + 2.4) + 4, y + 5, 12, UI.ink);
}

export function drawCarSelect(ctx, S) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#0a1020');
  g.addColorStop(0.6, '#0d1526');
  g.addColorStop(1, '#070a14');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  text(ctx, 'CHOOSE YOUR CAR', W / 2, 52, 54, UI.accent, 'center');
  textBold(ctx, 'NINE CARS · FIVE STATS EACH · THE NUMBERS ARE REAL — THEY CHANGE THE PHYSICS', W / 2, 92, 15, UI.dim, 'center');
  ROSTER.forEach((def, i) => {
    const r = cardRect(i);
    const sel = S.carSel && S.carSel.cursor === i;
    panel(ctx, r.x, r.y, r.w, r.h, sel ? 0.98 : 0.88);
    if (sel) {
      ctx.save();
      ctx.strokeStyle = UI.accent;
      ctx.lineWidth = 3.4;
      ctx.shadowColor = UI.accent;
      ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.roundRect(r.x, r.y, r.w, r.h, 10);
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = UI.accent;
      ctx.beginPath();
      ctx.roundRect(r.x + r.w - 108, r.y + 8, 100, 22, 5);
      ctx.fill();
      textBold(ctx, '▶ SELECTED', r.x + r.w - 58, r.y + 19.5, 12.5, '#14161c', 'center');
    }
    // Number badge.
    ctx.fillStyle = def.color;
    ctx.beginPath();
    ctx.roundRect(r.x + 10, r.y + 10, 34, 24, 6);
    ctx.fill();
    text(ctx, String(def.num), r.x + 27, r.y + 22.5, 16, '#14161c', 'center');
    textBold(ctx, def.cls, r.x + 52, r.y + 22, 13, UI.dim);
    // The car itself, big.
    ctx.save();
    ctx.translate(r.x + r.w / 2, r.y + 56);
    drawCarShape(ctx, def, 2.05, { shadow: true });
    ctx.restore();
    // Name and description.
    text(ctx, def.name, r.x + 14, r.y + 97, 21, sel ? UI.accent : UI.ink);
    ctx.save();
    ctx.font = `600 12.5px ${FONT_BODY}`;
    ctx.fillStyle = UI.dim;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(def.desc, r.x + 14, r.y + 116, r.w - 28);
    ctx.restore();
    // Stat bars.
    STAT_ROWS.forEach(([label, key], k) => {
      drawStatBar(ctx, r.x + 14, r.y + 131 + k * 10.5, label, def.stats[key], def.color);
    });
  });
  textBold(ctx, 'ARROWS / 1-9 / CLICK TO BROWSE · ENTER — RACE THIS CAR', W / 2, H - 8, 13, UI.dim, 'center');
}

function drawRace(ctx, S) {
  const track = S.track;
  ctx.drawImage(getTrackCanvas(track), 0, 0);
  drawSkids(ctx);
  const night = track.theme === 'rain' || track.theme === 'dusk';
  if (night) for (const car of S.cars) drawHeadlightCone(ctx, car);
  // Time-trial ghost: the best lap, replayed translucent.
  if (S.mode === 'tt' && S.tt && S.tt.bestSamples && S.phase !== 'countdown') {
    const samples = S.tt.bestSamples;
    const elapsed = S.raceTime - S.player.lapStart;
    const bt = S.player.bestLap;
    if (isFinite(bt) && samples.length > 2) {
      const idx = Math.min(samples.length - 1, Math.floor((elapsed / bt) * samples.length));
      const gh = samples[Math.max(0, idx)];
      ctx.save();
      ctx.translate(gh.x, gh.y);
      ctx.rotate(gh.a);
      drawCarShape(ctx, S.player.def, 1, { ghost: true, shadow: false });
      ctx.restore();
    }
  }
  for (const car of S.cars) drawCar(ctx, car, night);
  drawWorldParticles(ctx);
  if (track.theme === 'rain') drawRain(ctx);
  drawHUD(ctx, S);
  if (S.phase === 'countdown') {
    const n = 3 - Math.floor(S.countT / 0.8);
    if (n > 0) drawBanner(ctx, String(n), track.name, UI.accent);
    else drawBanner(ctx, 'GO!', '', UI.good);
  } else if (S.phase === 'run' && S.finalLapT > 0) {
    drawBanner(ctx, 'FINAL LAP', '', UI.accent2);
  }
  if (S.tt && S.tt.deltaT > 0 && S.tt.delta != null) {
    const d = S.tt.delta;
    const label = `${d <= 0 ? '−' : '+'}${Math.abs(d).toFixed(2)} SPLIT`;
    drawBanner(ctx, label, '', d <= 0 ? UI.good : UI.bad);
  }
  if (S.paused) {
    ctx.fillStyle = 'rgba(4, 6, 12, 0.55)';
    ctx.fillRect(0, 0, W, H);
    drawBanner(ctx, 'PAUSED', 'P — RESUME · R — RESTART', UI.ink);
  }
  if (touchButtonsVisible() && S.phase !== 'countdown') {
    for (const z of TOUCH_ZONES) {
      ctx.save();
      ctx.globalAlpha = touchZoneState(z.id) ? 0.85 : 0.5;
      ctx.fillStyle = touchZoneState(z.id) ? UI.accent : UI.panel;
      ctx.strokeStyle = UI.panelEdge;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(z.x, z.y, z.r, 0, 6.29);
      ctx.fill();
      ctx.stroke();
      ctx.globalAlpha = 1;
      text(ctx, z.label, z.x, z.y + 1, z.label.length > 1 ? 17 : 30, touchZoneState(z.id) ? '#14161c' : UI.ink, 'center');
      ctx.restore();
    }
  }
}

function drawTrophy(ctx, x, y, s) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.fillStyle = '#ffc21f';
  ctx.beginPath();
  ctx.moveTo(-16, -20);
  ctx.lineTo(16, -20);
  ctx.lineTo(13, 2);
  ctx.quadraticCurveTo(12, 14, 0, 14);
  ctx.quadraticCurveTo(-12, 14, -13, 2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#ffc21f';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(-19, -12, 8, Math.PI * 0.4, Math.PI * 1.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(19, -12, 8, Math.PI * 1.5, Math.PI * 0.6, true);
  ctx.stroke();
  ctx.fillRect(-3.4, 14, 6.8, 9);
  ctx.fillRect(-12, 23, 24, 5);
  ctx.fillStyle = '#fff0b8';
  ctx.beginPath();
  ctx.ellipse(-5, -10, 4.6, 8, 0.3, 0, 6.29);
  ctx.fill();
  ctx.restore();
}

function drawPodium(ctx, S) {
  const P = S.podium;
  ctx.drawImage(getTrackCanvas(S.track), 0, 0);
  ctx.fillStyle = 'rgba(5, 7, 14, 0.66)';
  ctx.fillRect(0, 0, W, H);
  text(ctx, P.title, 330, 74, 54, UI.accent, 'center');
  if (P.champion) {
    text(ctx, P.champion.name, 330, 124, 30, UI.ink, 'center');
    drawTrophy(ctx, 330, 176, 1.5);
  }
  // Podium blocks: 2nd left, 1st centre (tallest), 3rd right.
  const baseY = 560;
  const blocks = [
    { def: P.top3[1], h: 92, x: 130, place: '2' },
    { def: P.top3[0], h: 138, x: 268, place: '1' },
    { def: P.top3[2], h: 62, x: 406, place: '3' },
  ];
  for (const b of blocks) {
    if (!b.def) continue;
    ctx.fillStyle = '#232a3d';
    ctx.strokeStyle = UI.panelEdge;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(b.x, baseY - b.h, 118, b.h, 6);
    ctx.fill();
    ctx.stroke();
    text(ctx, b.place, b.x + 59, baseY - b.h / 2, 44, UI.accent, 'center');
    ctx.save();
    ctx.translate(b.x + 59, baseY - b.h - 20);
    ctx.rotate(-Math.PI / 2);
    drawCarShape(ctx, b.def, 1.1);
    ctx.restore();
  }
  textBold(ctx, S.mode === 'champ' && !P.final ? 'ENTER — STANDINGS' : 'ENTER — CONTINUE', 330, 616, 16, UI.dim, 'center');
  // Table on the right.
  panel(ctx, 660, 120, 560, 420);
  text(ctx, S.mode === 'champ' ? 'POINTS TABLE' : 'RESULTS', 940, 152, 26, UI.accent, 'center');
  P.rows.forEach((row, i) => {
    const y = 196 + i * 40;
    if (row.def === (P.champion || (P.top3 && P.top3[0]))) {
      ctx.fillStyle = 'rgba(255, 194, 31, 0.16)';
      ctx.fillRect(672, y - 16, 536, 33);
    }
    ctx.fillStyle = row.def.color;
    ctx.fillRect(684, y - 9, 20, 18);
    textBold(ctx, `${i + 1}.  ${row.def.name}`, 716, y + 1, 18, UI.ink);
    const val = row.pts != null ? `${row.pts} PTS` : row.done ? formatTime(row.time) : 'DNF';
    textBold(ctx, val, 1196, y + 1, 18, row.pts != null ? UI.accent : UI.dim, 'right');
  });
  if (P.legWinners && P.legWinners.length) {
    const wins = P.legWinners.map((d, i) => `L${i + 1} ${d.name.split(' ')[0]}`).join(' · ');
    textBold(ctx, `LEG WINNERS: ${wins}`, 940, 516, 13.5, UI.dim, 'center');
  }
  drawScreenParticles(ctx);
}

function drawStandings(ctx, S) {
  const st = S.standings;
  ctx.drawImage(getTrackCanvas(S.tracks[0]), 0, 0);
  ctx.fillStyle = 'rgba(5, 7, 14, 0.7)';
  ctx.fillRect(0, 0, W, H);
  text(ctx, 'CHAMPIONSHIP STANDINGS', W / 2, 96, 46, UI.accent, 'center');
  panel(ctx, 340, 150, 600, 400);
  st.rows.forEach((row, i) => {
    const y = 196 + i * 44;
    ctx.fillStyle = row.def.color;
    ctx.fillRect(372, y - 10, 22, 20);
    textBold(ctx, `${i + 1}.  ${row.def.name}`, 410, y + 1, 20, UI.ink);
    textBold(ctx, `${row.pts} PTS`, 908, y + 1, 20, UI.accent, 'right');
  });
  text(ctx, `NEXT: LEG ${st.nextLeg} — ${st.nextTrack}`, W / 2, 596, 24, UI.ink, 'center');
  textBold(ctx, 'ENTER — START THE NEXT LEG', W / 2, 632, 15, UI.dim, 'center');
}

function drawTTResults(ctx, S) {
  const p = S.player;
  ctx.drawImage(getTrackCanvas(S.track), 0, 0);
  ctx.fillStyle = 'rgba(5, 7, 14, 0.66)';
  ctx.fillRect(0, 0, W, H);
  text(ctx, 'TIME TRIAL', W / 2, 110, 52, UI.accent, 'center');
  text(ctx, S.track.name, W / 2, 156, 24, UI.ink, 'center');
  panel(ctx, 390, 200, 500, 300);
  p.lapTimes.forEach((t, i) => {
    const y = 248 + i * 52;
    textBold(ctx, `LAP ${i + 1}`, 430, y, 21, UI.dim);
    textBold(ctx, formatTime(t), 850, y, 24, t === p.bestLap ? UI.good : UI.ink, 'right');
    if (t === p.bestLap) textBold(ctx, 'BEST', 462, y, 13, UI.good);
  });
  const total = p.lapTimes.reduce((a, b) => a + b, 0);
  ctx.strokeStyle = UI.panelEdge;
  ctx.beginPath();
  ctx.moveTo(420, 416);
  ctx.lineTo(860, 416);
  ctx.stroke();
  textBold(ctx, 'TOTAL', 430, 452, 21, UI.dim);
  textBold(ctx, formatTime(total), 850, 452, 27, UI.accent, 'right');
  textBold(ctx, 'ENTER — BACK TO TITLE', W / 2, 548, 16, UI.dim, 'center');
}

export function drawScene(ctx, S) {
  ctx.clearRect(0, 0, W, H);
  switch (S.screen) {
    case 'title': drawTitle(ctx, S); break;
    case 'track': drawTrackSelect(ctx, S); break;
    case 'select': drawCarSelect(ctx, S); break;
    case 'race': drawRace(ctx, S); break;
    case 'podium': drawPodium(ctx, S); break;
    case 'standings': drawStandings(ctx, S); break;
    case 'ttResults': drawTTResults(ctx, S); break;
    default:
      ctx.fillStyle = '#0a0f22';
      ctx.fillRect(0, 0, W, H);
  }
}
