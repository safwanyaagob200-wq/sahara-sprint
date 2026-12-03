// tracks.js — the three circuits of the Grand Prix of the Golden
// Dunes. Each track is a closed loop of control points; this module
// turns them into a smooth sampled centreline (Catmull-Rom spline)
// with tangents, normals and curvature, and answers the two questions
// the rest of the game asks every frame: "where is progress P?" and
// "how far is this car from the racing line?".
//
// Track flavour (palettes, scenery kind, light) also lives here so the
// renderer can paint each circuit with its own colour grade.

import { clamp } from './random.js';

// Distance between centreline samples, px. Small enough for smooth
// progress tracking, large enough to keep lookups cheap.
const SAMPLE_STEP = 6;

export const TRACK_DEFS = [
  {
    id: 'dunes',
    name: 'Golden Dunes',
    sub: 'Sahara Circuit — midday',
    scenery: 'desert',
    seed: 1101,
    // Warm midday grade: bright sand, sun-bleached asphalt.
    palette: {
      sand: '#e8c37a',
      sandDark: '#d9ab55',
      sandLight: '#f4d894',
      road: '#5d5a55',
      roadWear: '#6b675f',
      kerbA: '#d8402e',
      kerbB: '#f5efe2',
      line: '#f8f3e4',
      shade: 'rgba(120,72,10,0.16)',
    },
    // A flowing loop: fast sweepers, one tight hairpin at the west end.
    points: [
      [300, 560], [170, 430], [185, 225], [350, 118], [610, 148],
      [755, 88], [1010, 118], [1135, 295], [1065, 520], [825, 602],
      [560, 562],
    ],
  },
  {
    id: 'oasis',
    name: 'Oasis Dusk',
    sub: 'Palm Grove Circuit — sunset',
    scenery: 'oasis',
    seed: 2202,
    // Sunset grade: amber sand, blue-grey road, long shadows.
    palette: {
      sand: '#d99a58',
      sandDark: '#c07f3e',
      sandLight: '#ecb877',
      road: '#4c4a55',
      roadWear: '#5a5766',
      kerbA: '#c23a4a',
      kerbB: '#efe6da',
      line: '#f2e8d8',
      shade: 'rgba(70,20,60,0.20)',
    },
    // Tighter and twistier, with a kinked back section by the pond.
    points: [
      [300, 545], [198, 385], [298, 242], [218, 118], [468, 168],
      [560, 88], [762, 150], [905, 88], [1092, 178], [1022, 362],
      [1132, 522], [882, 602], [642, 522], [472, 612],
    ],
  },
  {
    id: 'canyon',
    name: 'Canyon Run',
    sub: 'Red Rock Pass — late light',
    scenery: 'canyon',
    seed: 3303,
    // Late-light grade: rusty ground, dark road, warm rim light.
    palette: {
      sand: '#cf8352',
      sandDark: '#b0663a',
      sandLight: '#e2a06c',
      road: '#51423c',
      roadWear: '#63524a',
      kerbA: '#e0e0e0',
      kerbB: '#a83226',
      line: '#f6ead6',
      shade: 'rgba(80,20,0,0.20)',
    },
    // A winding pass: S-bends strung between the mesa walls.
    points: [
      [262, 582], [158, 402], [322, 302], [238, 148], [478, 118],
      [562, 262], [758, 198], [832, 88], [1062, 138], [1122, 320],
      [962, 422], [1082, 582], [802, 622], [602, 502], [422, 602],
    ],
  },
];

// One point on the closed Catmull-Rom spline through pts at t in [0,1)
// for the segment starting at index i.
function splinePoint(pts, i, t) {
  const n = pts.length;
  const p0 = pts[(i - 1 + n) % n];
  const p1 = pts[i];
  const p2 = pts[(i + 1) % n];
  const p3 = pts[(i + 2) % n];
  const t2 = t * t;
  const t3 = t2 * t;
  const axis = (a, b, c, d) =>
    0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
  return [axis(p0[0], p1[0], p2[0], p3[0]), axis(p0[1], p1[1], p2[1], p3[1])];
}

// Build the sampled centreline for a track definition. Samples carry
// position, unit tangent, unit normal (pointing right of travel) and a
// curvature estimate the AI uses to brake for corners.
export function buildTrack(def) {
  const raw = [];
  const per = 26; // spline subdivisions per control segment
  for (let i = 0; i < def.points.length; i++) {
    for (let j = 0; j < per; j++) raw.push(splinePoint(def.points, i, j / per));
  }
  // Resample at a near-even spacing so progress == distance in px.
  const samples = [];
  let carry = 0;
  for (let i = 0; i < raw.length; i++) {
    const a = raw[i];
    const b = raw[(i + 1) % raw.length];
    const segLen = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let d = carry;
    while (d < segLen) {
      const t = segLen === 0 ? 0 : d / segLen;
      samples.push({ x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t });
      d += SAMPLE_STEP;
    }
    carry = d - segLen;
  }
  const count = samples.length;
  let length = 0;
  for (let i = 0; i < count; i++) {
    const a = samples[i];
    const b = samples[(i + 1) % count];
    a.seg = Math.hypot(b.x - a.x, b.y - a.y);
    length += a.seg;
    a.dist = length - a.seg; // distance from start line to this sample
  }
  for (let i = 0; i < count; i++) {
    const prev = samples[(i - 1 + count) % count];
    const next = samples[(i + 1) % count];
    const s = samples[i];
    let tx = next.x - prev.x;
    let ty = next.y - prev.y;
    const m = Math.hypot(tx, ty) || 1;
    tx /= m;
    ty /= m;
    s.tx = tx;
    s.ty = ty;
    s.nx = -ty; // right of travel in screen space
    s.ny = tx;
    const aPrev = Math.atan2(s.y - prev.y, s.x - prev.x);
    const aNext = Math.atan2(next.y - s.y, next.x - s.x);
    let da = aNext - aPrev;
    while (da > Math.PI) da -= Math.PI * 2;
    while (da < -Math.PI) da += Math.PI * 2;
    s.curv = da / Math.max(8, s.seg + prev.seg); // signed, per px
  }
  return { def, samples, count, length };
}

// All three built tracks, in menu order.
export const TRACKS = TRACK_DEFS.map(buildTrack);

// Position + heading at a progress value (px along the centreline,
// wraps around). Returns a fresh object; hot paths use pointAtInto.
export function pointAt(track, progress) {
  const out = { x: 0, y: 0, tx: 0, ty: 0, nx: 0, ny: 0, angle: 0 };
  return pointAtInto(track, progress, out);
}

export function pointAtInto(track, progress, out) {
  const len = track.length;
  let p = progress % len;
  if (p < 0) p += len;
  // Binary search for the sample whose dist <= p.
  const samples = track.samples;
  let lo = 0;
  let hi = track.count - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (samples[mid].dist <= p) lo = mid;
    else hi = mid - 1;
  }
  const a = samples[lo];
  const b = samples[(lo + 1) % track.count];
  const t = a.seg === 0 ? 0 : clamp((p - a.dist) / a.seg, 0, 1);
  out.x = a.x + (b.x - a.x) * t;
  out.y = a.y + (b.y - a.y) * t;
  out.tx = a.tx + (b.tx - a.tx) * t;
  out.ty = a.ty + (b.ty - a.ty) * t;
  out.nx = a.nx + (b.nx - a.nx) * t;
  out.ny = a.ny + (b.ny - a.ny) * t;
  out.angle = Math.atan2(out.ty, out.tx);
  return out;
}

// Find the centreline sample nearest to (x, y), searching a window
// around hintIndex (a car's last known sample). Returns the sample
// index, the signed lateral offset (positive = right of the line) and
// the straight-line distance to the centreline.
export function nearestSample(track, x, y, hintIndex) {
  const samples = track.samples;
  const count = track.count;
  const WINDOW = 60;
  let best = hintIndex;
  let bestD2 = Infinity;
  for (let k = -WINDOW; k <= WINDOW; k++) {
    const i = (hintIndex + k + count * 2) % count;
    const s = samples[i];
    const dx = x - s.x;
    const dy = y - s.y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = i;
    }
  }
  const s = samples[best];
  const lateral = (x - s.x) * s.nx + (y - s.y) * s.ny;
  return { index: best, lateral, dist: Math.sqrt(bestD2) };
}

// Progress in px for a sample index plus a fractional nudge toward the
// next sample, used to order cars smoothly between samples.
export function sampleProgress(track, index) {
  return track.samples[index].dist;
}
