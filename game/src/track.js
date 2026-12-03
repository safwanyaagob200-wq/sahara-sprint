// The Golden Dunes circuit. Twelve control points make a closed loop; Catmull-Rom
// splines smooth it into a few hundred samples, and everything downstream — car
// physics, the rival drivers, lap counting, the drawing — reads those samples.
// Each sample carries its position, its heading and its arc distance from the
// start line, so "where am I on the lap" is always one lookup away.
import { FIELD, ROAD } from './config.js';
import { createSeededRandom } from './random.js';

/** Control points in driving order. The start/finish line sits at the first one. */
const CONTROL_POINTS = [
  { x: 250, y: 555 },
  { x: 520, y: 600 },
  { x: 815, y: 590 },
  { x: 1025, y: 520 },
  { x: 1108, y: 385 },
  { x: 1035, y: 245 },
  { x: 905, y: 300 },
  { x: 775, y: 185 },
  { x: 565, y: 235 },
  { x: 430, y: 140 },
  { x: 255, y: 200 },
  { x: 180, y: 375 },
];

const SAMPLES_PER_SEGMENT = 46;

/** The oasis inside the loop. Pure scenery, painted under the road. */
export const OASIS = { x: 590, y: 405, rx: 100, ry: 60 };

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  };
}

function buildSamples() {
  const points = [];
  const count = CONTROL_POINTS.length;
  for (let i = 0; i < count; i += 1) {
    const p0 = CONTROL_POINTS[(i + count - 1) % count];
    const p1 = CONTROL_POINTS[i];
    const p2 = CONTROL_POINTS[(i + 1) % count];
    const p3 = CONTROL_POINTS[(i + 2) % count];
    for (let j = 0; j < SAMPLES_PER_SEGMENT; j += 1) {
      points.push(catmullRom(p0, p1, p2, p3, j / SAMPLES_PER_SEGMENT));
    }
  }
  const samples = [];
  let distance = 0;
  for (let i = 0; i < points.length; i += 1) {
    const point = points[i];
    const next = points[(i + 1) % points.length];
    if (i > 0) distance += Math.hypot(point.x - points[i - 1].x, point.y - points[i - 1].y);
    const dx = next.x - point.x;
    const dy = next.y - point.y;
    const len = Math.hypot(dx, dy) || 1;
    samples.push({ x: point.x, y: point.y, tx: dx / len, ty: dy / len, s: distance });
  }
  const last = samples[samples.length - 1];
  const first = samples[0];
  const length = distance + Math.hypot(first.x - last.x, first.y - last.y);
  return { samples, length };
}

/**
 * Deal out the palms, rocks and bushes that dress the desert. Nothing lands on
 * the road or in the oasis, and a fixed seed deals the same desert every visit.
 */
function buildDecorations(samples) {
  const rng = createSeededRandom(20261202);
  const decorations = [];
  const clearOfRoad = (x, y, gap) => {
    let best = Infinity;
    for (const sample of samples) {
      const d = Math.hypot(sample.x - x, sample.y - y);
      if (d < best) best = d;
    }
    return best > ROAD.halfWidth + gap;
  };
  const clearOfOasis = (x, y, gap) => {
    const dx = (x - OASIS.x) / (OASIS.rx + gap);
    const dy = (y - OASIS.y) / (OASIS.ry + gap);
    return dx * dx + dy * dy > 1;
  };
  const scatter = (kind, tries, placed, gap) => {
    let done = 0;
    for (let i = 0; i < tries && done < placed; i += 1) {
      const x = rng.range(36, FIELD.width - 36);
      const y = rng.range(36, FIELD.height - 36);
      if (!clearOfRoad(x, y, gap) || !clearOfOasis(x, y, 6)) continue;
      decorations.push({ kind, x, y, scale: rng.range(0.75, 1.3), flip: rng.chance(0.5) ? -1 : 1 });
      done += 1;
    }
  };
  scatter('palm', 260, 24, 14);
  scatter('rock', 200, 13, 10);
  scatter('bush', 220, 16, 8);
  // A ring of palms on the oasis shore, just outside the water's edge.
  for (let i = 0; i < 7; i += 1) {
    const angle = (i / 7) * Math.PI * 2 + 0.35;
    const x = OASIS.x + Math.cos(angle) * (OASIS.rx + 16);
    const y = OASIS.y + Math.sin(angle) * (OASIS.ry + 13);
    if (clearOfRoad(x, y, 2)) decorations.push({ kind: 'palm', x, y, scale: rng.range(0.9, 1.25), flip: rng.chance(0.5) ? -1 : 1 });
  }
  // Tyre stacks on the outside of the hairpin, at the samples nearest its apex.
  let apex = 0;
  let apexScore = -Infinity;
  for (let i = 0; i < samples.length; i += 1) {
    const score = samples[i].x - Math.abs(samples[i].y - 262);
    if (score > apexScore) {
      apexScore = score;
      apex = i;
    }
  }
  for (const stepBack of [-14, 0, 14]) {
    const sample = samples[(apex + stepBack + samples.length) % samples.length];
    const outX = sample.x - 640;
    const outY = sample.y - 360;
    const outLen = Math.hypot(outX, outY) || 1;
    decorations.push({
      kind: 'tyres',
      x: sample.x + (outX / outLen) * (ROAD.halfWidth + 15),
      y: sample.y + (outY / outLen) * (ROAD.halfWidth + 15),
      scale: 1,
      flip: 1,
    });
  }
  return decorations;
}

export function createTrack() {
  const { samples, length } = buildSamples();
  const decorations = buildDecorations(samples);

  /** The sample nearest (x, y). Pass the last known index as a hint to search around it. */
  function nearest(x, y, hint = -1) {
    let bestIndex = 0;
    let bestDistSq = Infinity;
    const test = (i) => {
      const sample = samples[i];
      const dx = sample.x - x;
      const dy = sample.y - y;
      const d = dx * dx + dy * dy;
      if (d < bestDistSq) {
        bestDistSq = d;
        bestIndex = i;
      }
    };
    if (hint < 0) {
      for (let i = 0; i < samples.length; i += 1) test(i);
    } else {
      for (let off = -70; off <= 70; off += 1) test((hint + off + samples.length) % samples.length);
    }
    const sample = samples[bestIndex];
    const relX = x - sample.x;
    const relY = y - sample.y;
    // Signed sideways offset from the centreline: positive to the left of travel.
    const lateral = relX * -sample.ty + relY * sample.tx;
    return { index: bestIndex, lateral, distance: Math.sqrt(bestDistSq), s: sample.s };
  }

  /** The pose at arc distance s (wrapped around the lap), offset sideways by lateral. */
  function pointAt(s, lateral = 0) {
    const wrapped = ((s % length) + length) % length;
    let lo = 0;
    let hi = samples.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (samples[mid].s <= wrapped) lo = mid;
      else hi = mid - 1;
    }
    const a = samples[lo];
    const b = samples[(lo + 1) % samples.length];
    const span = (lo + 1 < samples.length ? b.s : length) - a.s || 1;
    const t = Math.min(1, Math.max(0, (wrapped - a.s) / span));
    const x = a.x + (b.x - a.x) * t;
    const y = a.y + (b.y - a.y) * t;
    const tx = a.tx + (b.tx - a.tx) * t;
    const ty = a.ty + (b.ty - a.ty) * t;
    const tLen = Math.hypot(tx, ty) || 1;
    const ux = tx / tLen;
    const uy = ty / tLen;
    return { x: x + -uy * lateral, y: y + ux * lateral, angle: Math.atan2(uy, ux) };
  }

  return {
    samples,
    length,
    halfWidth: ROAD.halfWidth,
    decorations,
    oasis: OASIS,
    nearest,
    pointAt,
    /** The start line's pose: arc distance 0, nose along the track. */
    startPose() {
      return pointAt(0, 0);
    },
  };
}
