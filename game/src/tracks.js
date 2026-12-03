// Sahara Sprint — the four circuits. Each track is a closed Catmull-Rom
// loop through hand-placed control points, sampled into a dense polyline
// with arc lengths, tangents and curvature. This module owns geometry
// only: how a track is shaped, how far a point sits from its centreline,
// and the theme palette the renderer paints from.

import { clamp } from './random.js';

const SAMPLES = 900;

const TRACK_DEFS = [
  {
    id: 'touge',
    name: 'SAKURA TOUGE',
    sub: 'Kiri-Kiri Pass · Night Rain',
    roadHalf: 40,
    dark: true,
    wet: true,
    rain: true,
    points: [
      [228, 556], [338, 468], [252, 388], [386, 330], [302, 238],
      [472, 208], [566, 302], [702, 248], [762, 342], [922, 298],
      [1014, 382], [928, 470], [1032, 560], [828, 604], [658, 540],
      [520, 602], [362, 622],
    ],
    palette: {
      ground: '#101a26', groundFar: '#0a1119', road: '#232a35', roadEdge: '#cfd8e6',
      kerbA: '#d8404f', kerbB: '#e8ecf2', line: '#f5d76a',
      tree: ['#14351f', '#1a4429', '#0f2c1a', '#20502f'], sakura: ['#e8a0bf', '#f2b8d0', '#dd8fb4'],
      rock: '#3a4552', accent: '#ff5d73',
    },
  },
  {
    id: 'dunes',
    name: 'GOLDEN DUNES',
    sub: 'Sahara Circuit · Home GP',
    roadHalf: 47,
    dark: false,
    wet: false,
    rain: false,
    points: [
      [240, 520], [180, 360], [230, 210], [420, 140], [640, 170],
      [760, 108], [980, 150], [1120, 260], [1080, 430], [1140, 560],
      [900, 622], [640, 580], [430, 632],
    ],
    palette: {
      ground: '#dcb26a', groundFar: '#c99e52', road: '#4c4a4c', roadEdge: '#f3e9d2',
      kerbA: '#c8402f', kerbB: '#f5efe0', line: '#f7e8b0',
      tree: ['#4d7c3a', '#5d8a42', '#3f6d31'], sakura: [],
      rock: '#a9803e', accent: '#ffb52e',
    },
  },
  {
    id: 'neon',
    name: 'NEON CITY',
    sub: 'Neon Bay · Wet Streets',
    roadHalf: 46,
    dark: true,
    wet: true,
    rain: false,
    points: [
      [168, 158], [452, 116], [772, 142], [1068, 112], [1172, 232],
      [1108, 408], [1178, 552], [972, 636], [688, 596], [452, 648],
      [228, 606], [138, 452], [186, 302],
    ],
    palette: {
      ground: '#0d1020', groundFar: '#070912', road: '#262b38', roadEdge: '#454f66',
      kerbA: '#ff4fd8', kerbB: '#37e0e6', line: 'rgba(170,240,255,0.85)',
      tree: ['#12283a', '#0e3444', '#173a2e'], sakura: ['#f79ec4', '#f27fb1', '#e86a9d'],
      rock: '#232a3a', accent: '#ff4fd8',
    },
  },
  {
    id: 'canyon',
    name: 'CANYON RUN',
    sub: 'Red Mesa · Late Light',
    roadHalf: 44,
    dark: false,
    wet: false,
    rain: false,
    points: [
      [200, 300], [330, 180], [560, 212], [700, 130], [900, 192],
      [1080, 160], [1150, 322], [1010, 402], [1100, 542], [880, 602],
      [700, 520], [520, 602], [330, 560], [190, 460],
    ],
    palette: {
      ground: '#b06a42', groundFar: '#96552f', road: '#51423a', roadEdge: '#eed9bd',
      kerbA: '#a83226', kerbB: '#f2e3c8', line: '#ffe9a8',
      tree: ['#5c7038', '#6b8040'], sakura: [],
      rock: '#7e3f22', accent: '#ff8c42',
    },
  },
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function buildTrack(def) {
  const pts = def.points;
  const n = pts.length;
  const samples = [];
  const perSeg = Math.floor(SAMPLES / n);
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i + n - 1) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let j = 0; j < perSeg; j++) {
      const [x, y] = catmullRom(p0, p1, p2, p3, j / perSeg);
      samples.push({ x, y, ang: 0, d: 0, curve: 0 });
    }
  }
  const count = samples.length;
  let length = 0;
  for (let i = 0; i < count; i++) {
    const a = samples[i];
    const b = samples[(i + 1) % count];
    a.d = length;
    a.ang = Math.atan2(b.y - a.y, b.x - a.x);
    length += Math.hypot(b.x - a.x, b.y - a.y);
  }
  for (let i = 0; i < count; i++) {
    const a = samples[(i - 8 + count) % count];
    const b = samples[(i + 8) % count];
    let diff = b.ang - a.ang;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    samples[i].curve = Math.abs(diff);
  }
  return { ...def, samples, count, length, step: length / count };
}

export const TRACKS = TRACK_DEFS.map(buildTrack);

export function trackById(id) {
  return TRACKS.find((t) => t.id === id) ?? TRACKS[0];
}

// Position and heading at arc distance d along the centreline.
export function pointAt(track, d) {
  const L = track.length;
  const wrapped = ((d % L) + L) % L;
  const f = (wrapped / L) * track.count;
  const i = Math.floor(f) % track.count;
  const j = (i + 1) % track.count;
  const t = f - Math.floor(f);
  const a = track.samples[i];
  const b = track.samples[j];
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    ang: a.ang,
    curve: a.curve,
  };
}

// Curvature (0 = straight, higher = tighter) at arc distance d.
export function curvatureAt(track, d) {
  const p = pointAt(track, d);
  return p.curve;
}

// Nearest centreline sample to a world point, searching a window around
// the hint index. Returns the float sample index and the distance.
export function nearestIndex(track, x, y, hint) {
  const n = track.count;
  let best = hint;
  let bestDist = Infinity;
  for (let k = -60; k <= 60; k++) {
    const i = (((hint + k) % n) + n) % n;
    const s = track.samples[i];
    const dist = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
    if (dist < bestDist) {
      bestDist = dist;
      best = i;
    }
  }
  const a = track.samples[best];
  const b = track.samples[(best + 1) % n];
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const len2 = abx * abx + aby * aby || 1;
  const t = clamp(((x - a.x) * abx + (y - a.y) * aby) / len2, 0, 1);
  return { index: best + t, dist: Math.sqrt(bestDist) };
}

// Coarse distance from a point to the centreline (for decor placement).
export function centrelineDistance(track, x, y) {
  let best = Infinity;
  for (let i = 0; i < track.count; i += 5) {
    const s = track.samples[i];
    const dist = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
    if (dist < best) best = dist;
  }
  return Math.sqrt(best);
}
