// tracks.js — the three circuits. One job: turn each track's control points
// into a smooth closed spline with arc-length samples, paint the whole
// static world (ground, road, kerbs, start line, scenery) onto an offscreen
// canvas once, and answer geometry questions (nearest point, curvature,
// grid slots) for the physics and the AI.

import { W, H, ROAD_HALF } from './config.js';
import { makeRng, range, seedFrom } from './random.js';

// Control points are listed in the direction of travel. The start/finish
// line sits at the first point of each loop.
const DEFS = [
  {
    name: 'Golden Dunes', sub: 'Flowing desert · day',
    theme: 'dunes',
    points: [[250, 480], [195, 310], [285, 175], [500, 135], [745, 165], [965, 130], [1115, 250], [1085, 430], [890, 545], [630, 505], [440, 565]],
  },
  {
    name: 'Oasis Dusk', sub: 'Tight and technical · sunset',
    theme: 'dusk',
    points: [[310, 525], [185, 385], [255, 215], [425, 295], [515, 150], [695, 235], [825, 125], [1005, 215], [950, 375], [1105, 465], [905, 560], [645, 480], [475, 595]],
  },
  {
    name: 'Canyon Run', sub: 'Red-rock pass · late light',
    theme: 'canyon',
    points: [[225, 560], [385, 425], [245, 295], [425, 185], [640, 295], [815, 165], [905, 330], [1080, 295], [1065, 505], [835, 565], [625, 450], [435, 585]],
  },
];

const THEMES = {
  dunes: {
    ground: '#c9a15f', patch: '#bd9250', patch2: '#d4ac68', speckle: '#a87f42',
    road: '#5d564d', roadEdge: '#3e382f', kerbA: '#c33d2a', kerbB: '#e8e0d0',
    vignette: 0.10, cacti: 26, rocks: 20, palms: 7, tyres: 8, shrubs: 0, mesas: 0,
  },
  dusk: {
    ground: '#96604a', patch: '#7d4c52', patch2: '#a96f52', speckle: '#774636',
    road: '#4a4048', roadEdge: '#2c2630', kerbA: '#b83a2c', kerbB: '#ddd3c2',
    vignette: 0.30, cacti: 8, rocks: 12, palms: 16, tyres: 6, shrubs: 0, mesas: 0,
    pond: '#3d7d9c',
  },
  canyon: {
    ground: '#b4713e', patch: '#9c5a2e', patch2: '#c07f47', speckle: '#8a4f26',
    road: '#6e5138', roadEdge: '#48331f', kerbA: '#b8402a', kerbB: '#e6dbc4',
    vignette: 0.16, cacti: 10, rocks: 26, palms: 0, tyres: 6, shrubs: 18, mesas: 9,
  },
};

const cache = new Array(DEFS.length).fill(null);

export function trackCount() { return DEFS.length; }
export function trackDef(i) { return DEFS[i]; }
export function getTrack(i) {
  if (!cache[i]) cache[i] = buildTrack(i);
  return cache[i];
}

// ---- spline geometry -----------------------------------------------------

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

function buildGeometry(points) {
  const n = points.length;
  const raw = [];
  const STEPS = 26; // spline subdivisions per control segment
  for (let i = 0; i < n; i++) {
    const p0 = points[(i + n - 1) % n], p1 = points[i], p2 = points[(i + 1) % n], p3 = points[(i + 2) % n];
    for (let j = 0; j < STEPS; j++) {
      const t = j / STEPS;
      raw.push({ x: catmull(p0[0], p1[0], p2[0], p3[0], t), y: catmull(p0[1], p1[1], p2[1], p3[1], t) });
    }
  }
  // Resample to near-even ~6 px spacing with cumulative arc length.
  const samples = [];
  let acc = 0;
  let prev = raw[raw.length - 1];
  for (const p of raw) {
    acc += Math.hypot(p.x - prev.x, p.y - prev.y);
    samples.push({ x: p.x, y: p.y, cum: acc, ang: 0, curv: 0 });
    prev = p;
  }
  const length = acc;
  for (let i = 0; i < samples.length; i++) {
    const a = samples[i], b = samples[(i + 1) % samples.length];
    a.ang = Math.atan2(b.y - a.y, b.x - a.x);
  }
  // Curvature: smoothed heading change per sample.
  for (let i = 0; i < samples.length; i++) {
    let sum = 0;
    for (let k = -3; k <= 3; k++) {
      const a = samples[(i + k + samples.length) % samples.length].ang;
      const b = samples[(i + k + 1) % samples.length].ang;
      let d = b - a;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      sum += Math.abs(d);
    }
    samples[i].curv = sum / 7;
  }
  return { samples, length };
}

// ---- scenery -------------------------------------------------------------

function scatter(track, rng, count, margin) {
  const out = [];
  let guard = 0;
  while (out.length < count && guard++ < count * 60) {
    const x = range(rng, 36, W - 36), y = range(rng, 36, H - 36);
    const near = track.nearest(x, y, -1);
    if (near.dist < ROAD_HALF + margin) continue;
    out.push({ x, y, s: range(rng, 0.7, 1.35), rot: range(rng, 0, Math.PI * 2) });
  }
  return out;
}

function drawCactus(ctx, d) {
  ctx.save();
  ctx.translate(d.x, d.y);
  ctx.scale(d.s, d.s);
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath(); ctx.ellipse(3, 4, 13, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#3e7d3a';
  ctx.beginPath(); ctx.ellipse(0, 0, 6, 11, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(-9, -3, 4, 7, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(9, -5, 4, 8, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#4c9146';
  ctx.beginPath(); ctx.ellipse(-2, -3, 2.4, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawRock(ctx, d, tint) {
  ctx.save();
  ctx.translate(d.x, d.y);
  ctx.rotate(d.rot);
  ctx.scale(d.s, d.s);
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.beginPath(); ctx.ellipse(2, 4, 13, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = tint;
  ctx.beginPath();
  ctx.moveTo(-12, 5); ctx.lineTo(-7, -7); ctx.lineTo(2, -10); ctx.lineTo(11, -3); ctx.lineTo(12, 6); ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.beginPath();
  ctx.moveTo(-7, -7); ctx.lineTo(2, -10); ctx.lineTo(5, -2); ctx.lineTo(-3, 0); ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawPalm(ctx, d) {
  ctx.save();
  ctx.translate(d.x, d.y);
  ctx.scale(d.s, d.s);
  ctx.strokeStyle = 'rgba(0,0,0,0.20)';
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.ellipse(4, 5, 14, 6, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = '#2e6e2e';
  ctx.lineWidth = 3.4;
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + d.rot;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(Math.cos(a) * 10, Math.sin(a) * 10 - 3, Math.cos(a) * 17, Math.sin(a) * 17 + 3);
    ctx.stroke();
  }
  ctx.fillStyle = '#7a5a30';
  ctx.beginPath(); ctx.arc(0, 0, 3.4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawTyres(ctx, d) {
  ctx.save();
  ctx.translate(d.x, d.y);
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = i % 2 ? '#ddd6c6' : '#b8402a';
    ctx.beginPath(); ctx.arc(0, 0, 10 - i * 2.6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#2c2620';
  ctx.beginPath(); ctx.arc(0, 0, 3.4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawShrub(ctx, d) {
  ctx.save();
  ctx.translate(d.x, d.y);
  ctx.scale(d.s, d.s);
  ctx.fillStyle = '#5d4a22';
  for (let i = 0; i < 5; i++) {
    const a = i * 1.7 + d.rot;
    ctx.beginPath(); ctx.ellipse(Math.cos(a) * 5, Math.sin(a) * 4, 5.5, 3.6, a, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

function drawMesa(ctx, m) {
  ctx.save();
  ctx.translate(m.x, m.y);
  ctx.rotate(m.rot);
  ctx.scale(m.s, m.s * 0.78);
  ctx.fillStyle = 'rgba(60,25,5,0.35)';
  ctx.beginPath(); ctx.ellipse(10, 12, 64, 40, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#a05226';
  ctx.beginPath();
  const pts = [[-58, 18], [-46, -22], [-18, -36], [22, -34], [48, -14], [58, 20], [30, 34], [-28, 34]];
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (const p of pts.slice(1)) ctx.lineTo(p[0], p[1]);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(126,60,26,0.85)';
  ctx.lineWidth = 5;
  for (const yy of [-16, -2, 12]) {
    ctx.beginPath(); ctx.moveTo(-48, yy); ctx.lineTo(48, yy - 3); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,214,160,0.20)';
  ctx.beginPath(); ctx.ellipse(-12, -24, 34, 9, -0.1, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function strokePath(ctx, pts, close) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  if (close) ctx.closePath();
}

function paintBackground(track) {
  const { def, samples, length } = track;
  const th = THEMES[def.theme];
  const rng = makeRng(seedFrom(def.name));
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');

  // Ground and its shading.
  ctx.fillStyle = th.ground;
  ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 26; i++) {
    ctx.fillStyle = rng() > 0.5 ? th.patch : th.patch2;
    ctx.globalAlpha = 0.16;
    ctx.beginPath();
    ctx.ellipse(range(rng, 0, W), range(rng, 0, H), range(rng, 90, 260), range(rng, 30, 80), range(rng, 0, 3), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = th.speckle;
  for (let i = 0; i < 700; i++) {
    ctx.globalAlpha = range(rng, 0.05, 0.16);
    ctx.fillRect(range(rng, 0, W), range(rng, 0, H), range(rng, 1, 3), range(rng, 1, 3));
  }
  ctx.globalAlpha = 1;
  if (def.theme === 'canyon') {
    ctx.globalAlpha = 0.10;
    for (let y = 30; y < H; y += 64) {
      ctx.fillStyle = y % 128 ? '#7e3c1a' : '#e8a05c';
      ctx.fillRect(0, y, W, 20);
    }
    ctx.globalAlpha = 1;
  }

  // Mesas sit far behind everything else.
  if (th.mesas) {
    const mesas = [];
    let guard = 0;
    while (mesas.length < th.mesas && guard++ < 300) {
      const x = range(rng, 60, W - 60), y = range(rng, 50, H - 50);
      if (track.nearest(x, y, -1).dist < ROAD_HALF + 95) continue;
      mesas.push({ x, y, s: range(rng, 0.8, 1.5), rot: range(rng, 0, Math.PI) });
    }
    for (const m of mesas) drawMesa(ctx, m);
  }

  // The oasis pond (dusk track): an infield pool with a sun glint.
  if (th.pond) {
    const c = { x: W / 2, y: H / 2 };
    const px = c.x + 60, py = c.y + 30;
    ctx.fillStyle = 'rgba(0,0,0,0.15)';
    ctx.beginPath(); ctx.ellipse(px + 5, py + 7, 118, 62, 0.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = th.pond;
    ctx.beginPath(); ctx.ellipse(px, py, 112, 58, 0.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,235,190,0.5)';
    for (let i = 0; i < 7; i++) {
      ctx.beginPath();
      ctx.ellipse(px + range(rng, -70, 70), py + range(rng, -30, 30), range(rng, 6, 16), 2.2, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
    track.pond = { x: px, y: py };
  }

  // Road: dark edge, red/white kerbs, surface, centre dashes.
  strokePath(ctx, samples, true);
  ctx.strokeStyle = th.roadEdge;
  ctx.lineWidth = ROAD_HALF * 2 + 16;
  ctx.lineJoin = 'round';
  ctx.stroke();
  for (const side of [-1, 1]) {
    const edge = samples.filter((_, i) => i % 2 === 0).map((s) => ({
      x: s.x + Math.cos(s.ang + Math.PI / 2) * side * (ROAD_HALF + 4),
      y: s.y + Math.sin(s.ang + Math.PI / 2) * side * (ROAD_HALF + 4),
    }));
    for (const [color, off] of [[THEMES.dunes.kerbA, 0], [THEMES.dunes.kerbB, 18]]) {
      ctx.strokeStyle = color === THEMES.dunes.kerbA ? th.kerbA : th.kerbB;
      ctx.lineWidth = 8;
      ctx.setLineDash([18, 18]);
      ctx.lineDashOffset = off;
      strokePath(ctx, edge, true);
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }
  strokePath(ctx, samples, true);
  ctx.strokeStyle = th.road;
  ctx.lineWidth = ROAD_HALF * 2;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.05)';
  ctx.lineWidth = ROAD_HALF * 2 - 14;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 3;
  ctx.setLineDash([22, 30]);
  strokePath(ctx, samples, true);
  ctx.stroke();
  ctx.setLineDash([]);

  // Start/finish: checkered strip across the road at sample 0, plus the
  // gantry banner over it and faint grid slots behind it.
  const s0 = samples[0];
  ctx.save();
  ctx.translate(s0.x, s0.y);
  ctx.rotate(s0.ang);
  const sq = (ROAD_HALF * 2) / 8;
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 8; c++) {
      ctx.fillStyle = (r + c) % 2 ? '#181410' : '#f2ede2';
      ctx.fillRect(-7 + r * 7, -ROAD_HALF + c * sq, 7, sq);
    }
  }
  ctx.restore();
  for (let slot = 0; slot < 6; slot++) {
    const pose = track.gridPose(slot);
    ctx.save();
    ctx.translate(pose.x, pose.y);
    ctx.rotate(pose.ang);
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 2;
    ctx.strokeRect(-16, -11, 32, 22);
    ctx.restore();
  }
  // Gantry: posts on both kerbs and a banner naming the race.
  const nx = Math.cos(s0.ang + Math.PI / 2), ny = Math.sin(s0.ang + Math.PI / 2);
  ctx.save();
  ctx.translate(s0.x, s0.y);
  ctx.rotate(s0.ang);
  ctx.fillStyle = '#33291d';
  ctx.fillRect(-4, -ROAD_HALF - 16, 8, 12);
  ctx.fillRect(-4, ROAD_HALF + 4, 8, 12);
  ctx.fillStyle = '#7d1d10';
  ctx.fillRect(-13, -ROAD_HALF - 14, 26, ROAD_HALF * 2 + 28);
  ctx.fillStyle = '#f7e8c8';
  ctx.font = 'bold 15px Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.save();
  ctx.rotate(Math.PI / 2);
  ctx.fillText('S A H A R A   S P R I N T', 0, 1);
  ctx.restore();
  ctx.restore();
  void nx; void ny;

  // Grandstand on the outside of the start straight: frame, crowd, roof.
  const g = track.grandstand;
  ctx.save();
  ctx.translate(g.x, g.y);
  ctx.rotate(g.ang);
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.fillRect(-72, -14, 156, 52);
  ctx.fillStyle = '#8a6a44';
  ctx.fillRect(-78, -20, 156, 46);
  const crng = makeRng(seedFrom(def.name + 'crowd'));
  const shirt = ['#d8402e', '#2e7fd8', '#f2b01e', '#3fae5a', '#e8e3d8', '#e07fb0'];
  for (let row = 0; row < 4; row++) {
    for (let i = 0; i < 26; i++) {
      ctx.fillStyle = shirt[Math.floor(crng() * shirt.length)];
      ctx.fillRect(-72 + i * 5.8, -15 + row * 10, 3.6, 5);
    }
  }
  ctx.fillStyle = '#5d3a1e';
  ctx.fillRect(-82, -27, 164, 9);
  ctx.fillStyle = '#f7e8c8';
  ctx.font = 'bold 9px Verdana, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('GRAND PRIX OF THE GOLDEN DUNES', 0, -22.5);
  ctx.restore();

  // Scattered scenery, kept off the road by scatter().
  for (const d of scatter(track, rng, th.cacti, 14)) drawCactus(ctx, d);
  for (const d of scatter(track, rng, th.rocks, 12)) drawRock(ctx, d, def.theme === 'canyon' ? '#9c5a2e' : '#8d8578');
  for (const d of scatter(track, rng, th.palms, 16)) drawPalm(ctx, d);
  for (const d of scatter(track, rng, th.tyres, 10)) drawTyres(ctx, d);
  for (const d of scatter(track, rng, th.shrubs, 8)) drawShrub(ctx, d);

  // Mood: a soft vignette, strongest at dusk.
  const grad = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
  grad.addColorStop(0, 'rgba(20,8,0,0)');
  grad.addColorStop(1, `rgba(20,8,0,${th.vignette})`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  if (def.theme === 'dusk') {
    ctx.fillStyle = 'rgba(64,32,86,0.10)';
    ctx.fillRect(0, 0, W, H);
  }
  if (def.theme === 'canyon') {
    ctx.fillStyle = 'rgba(255,150,60,0.06)';
    ctx.fillRect(0, 0, W, H);
  }
  void length;
  return cv;
}

// ---- track object --------------------------------------------------------

function buildTrack(index) {
  const def = DEFS[index];
  const geo = buildGeometry(def.points);
  const track = {
    index,
    def,
    name: def.name,
    samples: geo.samples,
    length: geo.length,
    pond: null,
    bg: null,

    // Nearest centreline sample to (x, y). With a hint index the search is
    // a window around it (cheap, and immune to the far side of the loop);
    // without one it scans coarsely then refines.
    nearest(x, y, hint) {
      const S = this.samples, N = S.length;
      let best = -1, bestD = Infinity;
      const test = (i) => {
        const dx = x - S[i].x, dy = y - S[i].y;
        const d = dx * dx + dy * dy;
        if (d < bestD) { bestD = d; best = i; }
      };
      if (hint >= 0) {
        for (let k = -56; k <= 56; k++) test((hint + k + N * 2) % N);
      } else {
        for (let i = 0; i < N; i += 6) test(i);
        const c = best;
        for (let k = -7; k <= 7; k++) test((c + k + N) % N);
      }
      const s = S[best];
      const tx = Math.cos(s.ang), ty = Math.sin(s.ang);
      const along = (x - s.x) * tx + (y - s.y) * ty;
      const lateral = (x - s.x) * -ty + (y - s.y) * tx;
      const segLen = (S[(best + 1) % N].cum - s.cum + this.length) % this.length || 6;
      const frac = Math.max(0, Math.min(1, along / segLen));
      return { idx: best, dist: Math.sqrt(bestD), s: (s.cum + frac * segLen) % this.length, lateral };
    },

    // Position and heading at arc length s, interpolated between samples.
    pointAt(s) {
      const S = this.samples, N = S.length;
      s = ((s % this.length) + this.length) % this.length;
      let lo = 0, hi = N - 1;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (S[mid].cum <= s) lo = mid + 1; else hi = mid;
      }
      const i = (lo + N - 1) % N;
      const a = S[i], b = S[(i + 1) % N];
      const segLen = (b.cum - a.cum + this.length) % this.length || 6;
      const f = Math.max(0, Math.min(1, (s - a.cum) / segLen));
      return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, ang: a.ang, idx: i };
    },

    // Worst curvature in the samples just ahead — the AI's braking brain.
    curveAhead(idx, count) {
      const S = this.samples, N = S.length;
      let worst = 0;
      for (let k = 0; k < count; k += 2) worst = Math.max(worst, S[(idx + k) % N].curv);
      return worst;
    },

    // Grid slot pose: two columns behind the start line, slot 0 at the front.
    gridPose(slot) {
      const row = Math.floor(slot / 2), col = slot % 2;
      const s = this.length - 30 - row * 38;
      const p = this.pointAt(s);
      const lat = col === 0 ? -23 : 23;
      return {
        x: p.x + Math.cos(p.ang + Math.PI / 2) * lat,
        y: p.y + Math.sin(p.ang + Math.PI / 2) * lat,
        ang: p.ang, s,
      };
    },

    startPose() {
      const p = this.pointAt(this.length - 24);
      return { x: p.x, y: p.y, ang: p.ang, s: this.length - 24 };
    },
  };

  // Grandstand placement: beside the start line, on the side away from the
  // loop's centroid so it never sits on the road.
  const s0 = geo.samples[0];
  const cx = def.points.reduce((a, p) => a + p[0], 0) / def.points.length;
  const cy = def.points.reduce((a, p) => a + p[1], 0) / def.points.length;
  let gx = Math.cos(s0.ang + Math.PI / 2), gy = Math.sin(s0.ang + Math.PI / 2);
  if ((s0.x + gx * 90 - cx) ** 2 + (s0.y + gy * 90 - cy) ** 2 < (s0.x - gx * 90 - cx) ** 2 + (s0.y - gy * 90 - cy) ** 2) { gx = -gx; gy = -gy; }
  track.grandstand = {
    x: Math.max(95, Math.min(W - 95, s0.x + gx * (ROAD_HALF + 62))),
    y: Math.max(60, Math.min(H - 60, s0.y + gy * (ROAD_HALF + 62))),
    ang: s0.ang,
  };

  track.bg = paintBackground(track);
  return track;
}
