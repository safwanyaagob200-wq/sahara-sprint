// track.js — the Golden Dunes circuit itself. The course is a closed loop
// through a dozen control points, smoothed with a Catmull-Rom spline and
// baked into evenly spaced samples. Everything else in the game talks to
// those samples: the renderer strokes them as the road, the physics asks
// how far a car sits from them, and the race counts laps by them.

import { ROAD_HALF } from './config.js';
import { Rng } from './random.js';

// Control points of the loop, in the order the cars travel: east along the
// start straight at the bottom, up the right side, an S-bend across the
// top, a hairpin on the left, and home. Chosen so the whole course, road
// and a margin of desert, fits the 1280x720 stage.
const CONTROL = [
  { x: 300, y: 572 },
  { x: 560, y: 604 },
  { x: 828, y: 584 },
  { x: 1032, y: 502 },
  { x: 1104, y: 358 },
  { x: 1008, y: 232 },
  { x: 842, y: 286 },
  { x: 716, y: 148 },
  { x: 488, y: 114 },
  { x: 284, y: 142 },
  { x: 176, y: 268 },
  { x: 216, y: 428 },
];

const SAMPLES_PER_SEGMENT = 44;

// One point on a Catmull-Rom curve through p1..p2, tension handled by the
// classic 0.5 weights. p0 and p3 are the neighbouring control points.
function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  };
}

// Bake the spline into samples with position, unit tangent and the arc
// length at each sample. Sample 0 is re-based onto the start/finish line.
export function buildTrack(seed = 20261202) {
  const raw = [];
  const n = CONTROL.length;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i + n - 1) % n];
    const p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n];
    const p3 = CONTROL[(i + 2) % n];
    for (let j = 0; j < SAMPLES_PER_SEGMENT; j++) {
      raw.push(catmull(p0, p1, p2, p3, j / SAMPLES_PER_SEGMENT));
    }
  }

  // The start line sits on the bottom straight, a little past the first
  // control point, where the tangent runs due east. Find the sample
  // nearest that spot and rotate the array so it becomes sample 0.
  const target = { x: 428, y: 590 };
  let startAt = 0;
  let best = Infinity;
  for (let i = 0; i < raw.length; i++) {
    const d = (raw[i].x - target.x) ** 2 + (raw[i].y - target.y) ** 2;
    if (d < best) { best = d; startAt = i; }
  }
  const pts = raw.slice(startAt).concat(raw.slice(0, startAt));

  // Tangents from neighbours, then cumulative arc length.
  let total = 0;
  const samples = pts.map((p, i) => {
    const prev = pts[(i + pts.length - 1) % pts.length];
    const next = pts[(i + 1) % pts.length];
    let tx = next.x - prev.x;
    let ty = next.y - prev.y;
    const m = Math.hypot(tx, ty) || 1;
    tx /= m; ty /= m;
    const seg = Math.hypot(p.x - prev.x, p.y - prev.y);
    total += seg;
    return { x: p.x, y: p.y, tx, ty, dist: total };
  });

  const track = {
    samples,
    count: samples.length,
    length: total,
    decorations: scatterDecorations(samples, seed),
    oasis: { x: 612, y: 356, rx: 92, ry: 46 },
    stand: { x: 392, y: 650, w: 300, h: 52 },
  };
  return track;
}

// Distance from a point to the nearest sample, searching a window around a
// hint index (the car's last known sample) and falling back to a full scan
// when there is no hint. Returns the sample index, the distance, and the
// signed lateral offset (positive = left of the direction of travel).
export function nearestSample(track, x, y, hint = -1) {
  const { samples, count } = track;
  let lo = 0;
  let hi = count - 1;
  if (hint >= 0) { lo = hint - 40; hi = hint + 40; }
  let bestI = 0;
  let bestD = Infinity;
  for (let k = lo; k <= hi; k++) {
    const i = ((k % count) + count) % count;
    const s = samples[i];
    const d = (s.x - x) ** 2 + (s.y - y) ** 2;
    if (d < bestD) { bestD = d; bestI = i; }
  }
  const s = samples[bestI];
  // Lateral sign from the cross product of tangent and offset.
  const cross = s.tx * (y - s.y) - s.ty * (x - s.x);
  return { index: bestI, dist: Math.sqrt(bestD), lateral: cross };
}

// True when a point is on the asphalt band (with the small sand grace).
export function onRoad(track, x, y, hint = -1) {
  return nearestSample(track, x, y, hint).dist <= ROAD_HALF + 6;
}

// Position and heading for a grid slot: slot 0 is pole, on the line; the
// rest stagger back behind it, alternating sides of the road.
export function gridPose(track, slot) {
  const back = 14 + Math.floor(slot / 2) * 30;
  const side = slot === 0 ? 0 : (slot % 2 === 0 ? -23 : 23);
  const idx = ((track.count - back) % track.count + track.count) % track.count;
  const s = track.samples[idx];
  return {
    x: s.x - s.ty * side,
    y: s.y + s.tx * side,
    angle: Math.atan2(s.ty, s.tx),
    index: idx,
  };
}

// Scatter the desert dressing: cacti, rocks and palms. A candidate is kept
// only if it clears the road by a margin and dodges the grandstand, so the
// set looks hand-placed while staying fully seeded and reproducible.
function scatterDecorations(samples, seed) {
  const rng = new Rng(seed);
  const clearOf = (x, y, margin) => {
    for (let i = 0; i < samples.length; i += 3) {
      const s = samples[i];
      if ((s.x - x) ** 2 + (s.y - y) ** 2 < (ROAD_HALF + margin) ** 2) return false;
    }
    return true;
  };
  const out = [];
  const kinds = [
    { kind: 'cactus', tries: 260, want: 26 },
    { kind: 'rock', tries: 260, want: 22 },
    { kind: 'palm', tries: 200, want: 12 },
    { kind: 'bush', tries: 200, want: 18 },
  ];
  for (const { kind, tries, want } of kinds) {
    let placed = 0;
    for (let t = 0; t < tries && placed < want; t++) {
      const x = rng.range(24, 1256);
      const y = rng.range(24, 696);
      if (!clearOf(x, y, 20)) continue;
      if (x > 372 && x < 712 && y > 636 && y < 716) continue; // the grandstand
      out.push({ kind, x, y, size: rng.range(0.75, 1.3), flip: rng.chance(0.5) });
      placed++;
    }
  }
  return out;
}
