// tracks.js — the four Sahara Sprint circuits. Each layout starts as a ring
// of control points, is resampled into an arc-length-uniform centreline with
// tangents and curvature, then gains brake boards on its hardest corners and
// a seeded scatter of scenery that never touches the road.

import { makeRng, randRange, clamp } from './random.js';

const SAMPLES = 720;
const FIELD_X = 108;
const FIELD_Y = 102;

// ---------------------------------------------------------------- layouts

const LAYOUTS = [
  {
    id: 'dunes',
    name: 'Golden Dunes',
    sub: 'Home of the Sahara Cup',
    theme: 'dunes',
    halfWidth: 46,
    seed: 1101,
    points: [
      [90, 300], [150, 150], [300, 80], [500, 60], [700, 75], [860, 130],
      [905, 260], [840, 330], [720, 300], [660, 420], [490, 470],
      [310, 455], [170, 410],
    ],
  },
  {
    id: 'canyon',
    name: 'Canyon Run',
    sub: 'Red-rock switchbacks',
    theme: 'canyon',
    halfWidth: 44,
    seed: 2202,
    points: [
      [80, 140], [260, 70], [470, 95], [640, 60], [860, 110], [905, 240],
      [790, 300], [830, 440], [640, 480], [470, 400], [290, 470],
      [130, 370], [70, 250],
    ],
  },
  {
    id: 'touge',
    name: 'Sakura Touge',
    sub: 'Night rain over the pass',
    theme: 'touge',
    halfWidth: 38,
    seed: 3303,
    points: [
      [140, 440], [330, 425], [440, 340], [360, 250], [480, 165],
      [650, 180], [740, 105], [880, 140], [905, 270], [830, 410],
      [650, 455], [460, 440], [290, 465], [170, 468],
    ],
  },
  {
    id: 'neon',
    name: 'Neon City',
    sub: 'Wet streets, bright signs',
    theme: 'neon',
    halfWidth: 42,
    seed: 4404,
    points: [
      [150, 110], [430, 85], [700, 90], [880, 120], [915, 280],
      [860, 430], [640, 465], [480, 385], [320, 455], [160, 420],
      [115, 260],
    ],
  },
];

const NEON_SIGNS = [
  'NEON BAY', 'ARCADE', 'RAMEN 24H', 'TURBO', 'SAHARA GP',
  'HOTEL LUMEN', 'PIT STOP 24H', 'DRIFT KING', 'NOODLE BAR', 'KTV STAR',
];

const DECOR_KINDS = {
  dunes: ['cactus', 'rock', 'tuft', 'ripple', 'rock', 'tuft'],
  canyon: ['mesa', 'boulder', 'rock', 'scrub', 'boulder', 'rock'],
  touge: ['pine', 'pine', 'sakura', 'pine', 'sakura', 'rock'],
  neon: ['tower', 'tower', 'tower', 'signpost'],
};

// ---------------------------------------------------------------- building

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (
    2 * p1 +
    (-p0 + p2) * t +
    (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
    (-p0 + 3 * p1 - 3 * p2 + p3) * t3
  );
}

// Dense-sample the closed spline, then walk it to SAMPLES arc-uniform points.
function resample(ctrl) {
  const n = ctrl.length;
  const dense = [];
  const per = 60;
  for (let i = 0; i < n; i++) {
    const p0 = ctrl[(i + n - 1) % n];
    const p1 = ctrl[i];
    const p2 = ctrl[(i + 1) % n];
    const p3 = ctrl[(i + 2) % n];
    for (let j = 0; j < per; j++) {
      const t = j / per;
      dense.push({
        x: catmull(p0[0], p1[0], p2[0], p3[0], t) + FIELD_X,
        y: catmull(p0[1], p1[1], p2[1], p3[1], t) + FIELD_Y,
      });
    }
  }
  const cum = [0];
  for (let i = 1; i <= dense.length; i++) {
    const a = dense[i - 1];
    const b = dense[i % dense.length];
    cum.push(cum[i - 1] + Math.hypot(b.x - a.x, b.y - a.y));
  }
  const total = cum[cum.length - 1];
  const pts = [];
  let seg = 0;
  for (let i = 0; i < SAMPLES; i++) {
    const target = (i / SAMPLES) * total;
    while (seg < cum.length - 2 && cum[seg + 1] < target) seg++;
    const span = cum[seg + 1] - cum[seg] || 1;
    const f = (target - cum[seg]) / span;
    const a = dense[seg % dense.length];
    const b = dense[(seg + 1) % dense.length];
    pts.push({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, arc: target });
  }
  return { pts, total };
}

function buildTrack(def) {
  const { pts, total } = resample(def.points);
  const step = total / SAMPLES;
  // Tangents and smoothed curvature.
  for (let i = 0; i < SAMPLES; i++) {
    const prev = pts[(i + SAMPLES - 1) % SAMPLES];
    const next = pts[(i + 1) % SAMPLES];
    pts[i].ang = Math.atan2(next.y - prev.y, next.x - prev.x);
  }
  const rawCurv = new Float32Array(SAMPLES);
  for (let i = 0; i < SAMPLES; i++) {
    const a = pts[(i + SAMPLES - 3) % SAMPLES].ang;
    const b = pts[(i + 3) % SAMPLES].ang;
    let d = b - a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    rawCurv[i] = d / (6 * step); // radians per px
  }
  for (let i = 0; i < SAMPLES; i++) {
    let sum = 0;
    for (let k = -8; k <= 8; k++) sum += rawCurv[(i + k + SAMPLES) % SAMPLES];
    const curv = sum / 17;
    pts[i].curv = curv;
    // AI target speed factor: gentle bends flat out, hairpins near 0.45.
    pts[i].speedFactor = clamp(1.12 - Math.abs(curv) * 240, 0.44, 1);
  }

  const track = {
    ...def,
    points: pts,
    length: total,
    step,
    boards: [],
    decor: [],
    lamps: [],
  };
  placeBrakeBoards(track);
  scatterDecor(track);
  placeLamps(track);
  return track;
}

// Brake boards (150 / 100 / 50) on the outside of the three hardest corners.
function placeBrakeBoards(track) {
  const { points: pts, length, halfWidth } = track;
  const peaks = [];
  for (let i = 0; i < SAMPLES; i++) {
    const c = Math.abs(pts[i].curv);
    const prev = Math.abs(pts[(i + SAMPLES - 4) % SAMPLES].curv);
    const next = Math.abs(pts[(i + 4) % SAMPLES].curv);
    if (c > 0.0021 && c >= prev && c >= next) peaks.push({ i, c });
  }
  peaks.sort((a, b) => b.c - a.c);
  const chosen = [];
  for (const p of peaks) {
    if (chosen.every((q) => Math.abs(q.i - p.i) > 90)) chosen.push(p);
    if (chosen.length === 3) break;
  }
  for (const peak of chosen) {
    const apexArc = pts[peak.i].arc;
    const outside = pts[peak.i].curv > 0 ? -1 : 1; // boards sit off the outside kerb
    for (const [back, label] of [[185, '150'], [128, '100'], [72, '50']]) {
      const at = pointAt(track, apexArc - back);
      track.boards.push({
        x: at.x + at.px * outside * (halfWidth + 24),
        y: at.y + at.py * outside * (halfWidth + 24),
        ang: at.ang,
        label,
      });
    }
  }
  void length;
}

// Seeded scenery: rejection-sample the field, keeping a clear margin from
// the asphalt so the road always reads clean.
function scatterDecor(track) {
  const rng = makeRng(track.seed);
  const kinds = DECOR_KINDS[track.theme];
  const want = track.theme === 'neon' ? 46 : 64;
  let placed = 0;
  let guard = 0;
  while (placed < want && guard++ < 900) {
    const x = randRange(rng, 26, 1254);
    const y = randRange(rng, 26, 694);
    const near = nearestOnTrack(track, x, y, -1);
    const clear = track.theme === 'neon' ? track.halfWidth + 30 : track.halfWidth + 22;
    if (near.dist < clear) continue;
    const kind = kinds[Math.floor(rng() * kinds.length)];
    const item = {
      kind,
      x,
      y,
      s: randRange(rng, 0.7, 1.5),
      rot: randRange(rng, 0, Math.PI * 2),
      seed: rng(),
    };
    if (kind === 'signpost') item.text = NEON_SIGNS[placed % NEON_SIGNS.length];
    if (kind === 'tower') {
      item.w = randRange(rng, 44, 86);
      item.h = randRange(rng, 40, 76);
      item.sign = rng() < 0.55 ? NEON_SIGNS[Math.floor(rng() * NEON_SIGNS.length)] : null;
    }
    track.decor.push(item);
    placed++;
  }
  // One grandstand outside the start straight on the day tracks.
  if (track.theme === 'dunes' || track.theme === 'canyon') {
    const at = pointAt(track, 150);
    track.decor.push({
      kind: 'grandstand',
      x: at.x + at.px * (track.halfWidth + 86),
      y: at.y + at.py * (track.halfWidth + 86),
      s: 1, rot: at.ang, seed: 0.5,
    });
  }
  // A torii gate straddles the touge start line.
  if (track.theme === 'touge') {
    const at = pointAt(track, 0);
    track.decor.push({ kind: 'torii', x: at.x, y: at.y, s: 1, rot: at.ang, seed: 0.25 });
  }
}

// Lamp posts hug the road on the night tracks.
function placeLamps(track) {
  if (track.theme !== 'touge' && track.theme !== 'neon') return;
  const spacing = track.theme === 'touge' ? 215 : 250;
  let side = 1;
  for (let arc = 60; arc < track.length; arc += spacing) {
    const at = pointAt(track, arc);
    track.lamps.push({
      x: at.x + at.px * side * (track.halfWidth + 15),
      y: at.y + at.py * side * (track.halfWidth + 15),
    });
    side = -side;
  }
}

// ---------------------------------------------------------------- queries

// Interpolated centreline pose at an arc distance (wraps around the loop).
// px/py is the left-hand perpendicular of travel.
export function pointAt(track, dist) {
  const L = track.length;
  let d = dist % L;
  if (d < 0) d += L;
  const f = d / track.step;
  const i0 = Math.floor(f) % SAMPLES;
  const i1 = (i0 + 1) % SAMPLES;
  const fr = f - Math.floor(f);
  const a = track.points[i0];
  const b = track.points[i1];
  const x = a.x + (b.x - a.x) * fr;
  const y = a.y + (b.y - a.y) * fr;
  let ang = a.ang;
  let da = b.ang - a.ang;
  while (da > Math.PI) da -= Math.PI * 2;
  while (da < -Math.PI) da += Math.PI * 2;
  ang += da * fr;
  return {
    x, y, ang,
    px: -Math.sin(ang),
    py: Math.cos(ang),
    speedFactor: a.speedFactor + (b.speedFactor - a.speedFactor) * fr,
  };
}

// Closest centreline sample to (x, y). hint >= 0 searches a window around
// that sample (fast, for per-frame progress); hint < 0 searches everywhere.
export function nearestOnTrack(track, x, y, hint) {
  const pts = track.points;
  let best = -1;
  let bestD = Infinity;
  const scan = (i) => {
    const dx = x - pts[i].x;
    const dy = y - pts[i].y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  };
  if (hint < 0) {
    for (let i = 0; i < SAMPLES; i += 2) scan(i);
    // refine around the coarse winner
    const c = best;
    for (let k = -3; k <= 3; k++) scan((c + k + SAMPLES) % SAMPLES);
  } else {
    for (let k = -46; k <= 46; k++) scan((hint + k + SAMPLES) % SAMPLES);
  }
  const p = pts[best];
  const dx = x - p.x;
  const dy = y - p.y;
  const px = -Math.sin(p.ang);
  const py = Math.cos(p.ang);
  const lateral = dx * px + dy * py;
  const forward = dx * Math.cos(p.ang) + dy * Math.sin(p.ang);
  return {
    seg: best,
    dist: Math.sqrt(bestD),
    lateral,
    along: p.arc + forward,
  };
}

export const TRACKS = LAYOUTS.map(buildTrack);
