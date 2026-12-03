// Sahara Sprint — the two circuits: geometry, palettes and scenery.
//
// A track is a closed Catmull-Rom loop through control points, sampled into
// a dense polyline with cumulative lengths. Everything else (physics, AI,
// rendering) works in terms of `s`, the distance along that polyline.

import { ROAD_HALF, VIEW_W, VIEW_H } from './config.js';
import { RNG } from './random.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

// Sample a closed loop through `points` into a polyline with tangents and
// cumulative lengths. cum[i] is the distance from the start to sample i, and
// cum[samples.length] is the full lap length.
function buildPath(points, subdiv) {
  const n = points.length;
  const raw = [];
  for (let i = 0; i < n; i++) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    for (let j = 0; j < subdiv; j++) raw.push(catmullRom(p0, p1, p2, p3, j / subdiv));
  }
  const m = raw.length;
  const samples = new Array(m);
  const cum = new Float64Array(m + 1);
  for (let i = 0; i < m; i++) {
    const a = raw[i];
    const b = raw[(i + 1) % m];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    samples[i] = { x: a[0], y: a[1], dx: dx / len, dy: dy / len };
    cum[i + 1] = cum[i] + len;
  }
  return { samples, cum, length: cum[m] };
}

// Position and heading at distance s along the track (s wraps).
export function pointAt(track, s) {
  const L = track.length;
  let d = s % L;
  if (d < 0) d += L;
  const { samples, cum } = track;
  let lo = 0;
  let hi = samples.length;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (cum[mid] <= d) lo = mid;
    else hi = mid;
  }
  const a = samples[lo];
  const b = samples[(lo + 1) % samples.length];
  const seg = cum[lo + 1] - cum[lo] || 1;
  const t = (d - cum[lo]) / seg;
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    dx: a.dx + (b.dx - a.dx) * t,
    dy: a.dy + (b.dy - a.dy) * t,
  };
}

// The sample nearest to (x, y), searching a window around `guess` (a sample
// index from the previous frame). Returns the index, the distance to the
// centreline and the signed lateral offset (positive = left of travel).
export function nearest(track, x, y, guess) {
  const { samples } = track;
  const m = samples.length;
  let best = -1;
  let bestD2 = Infinity;
  const span = guess === undefined ? m : 56;
  const start = guess === undefined ? 0 : guess - span;
  const end = guess === undefined ? m : guess + span;
  for (let k = start; k < end; k++) {
    const i = ((k % m) + m) % m;
    const p = samples[i];
    const dx = x - p.x;
    const dy = y - p.y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD2) {
      bestD2 = d2;
      best = i;
    }
  }
  const p = samples[best];
  const lateral = (x - p.x) * -p.dy + (y - p.y) * p.dx;
  return { idx: best, dist: Math.sqrt(bestD2), lateral };
}

// Distance from a point to the centreline (coarse: every 3rd sample).
function clearance(track, x, y) {
  const { samples } = track;
  let best = Infinity;
  for (let i = 0; i < samples.length; i += 3) {
    const dx = x - samples[i].x;
    const dy = y - samples[i].y;
    const d2 = dx * dx + dy * dy;
    if (d2 < best) best = d2;
  }
  return Math.sqrt(best);
}

// Scatter `count` decorations of one kind, keeping `clear` px off the road.
function scatter(track, rng, decor, kind, count, clear, scaleMin, scaleMax) {
  let placed = 0;
  let guard = 0;
  while (placed < count && guard++ < count * 60) {
    const x = rng.range(28, VIEW_W - 28);
    const y = rng.range(28, VIEW_H - 28);
    if (clearance(track, x, y) < ROAD_HALF + clear) continue;
    decor.push({ kind, x, y, s: rng.range(scaleMin, scaleMax), rot: rng.range(0, Math.PI * 2), v: rng.int(0, 3) });
    placed++;
  }
}

// The grandstand sits just after the start line, on whichever side of the
// road has more room — but it must stay fully on screen and clear of the
// road, so a side that fails either test loses to the other side, and the
// final position is clamped into the view. The gantry straddles the start.
function placeStructures(track) {
  const at = pointAt(track, 150);
  const nx = -at.dy;
  const ny = at.dx;
  const off = ROAD_HALF + 88;
  const spot = (side) => ({ x: at.x + nx * side * off, y: at.y + ny * side * off });
  const fits = (p) => p.x > 95 && p.x < VIEW_W - 95 && p.y > 62 && p.y < VIEW_H - 62
    && clearance(track, p.x, p.y) > ROAD_HALF + 42;
  let side = clearance(track, at.x + nx * off, at.y + ny * off)
    >= clearance(track, at.x - nx * off, at.y - ny * off) ? 1 : -1;
  let pos = spot(side);
  if (!fits(pos)) {
    const alt = spot(-side);
    if (fits(alt)) {
      side = -side;
      pos = alt;
    }
  }
  pos = {
    x: Math.min(VIEW_W - 95, Math.max(95, pos.x)),
    y: Math.min(VIEW_H - 62, Math.max(62, pos.y)),
  };
  const grandstand = {
    x: pos.x,
    y: pos.y,
    angle: Math.atan2(at.dy, at.dx) + (side < 0 ? Math.PI : 0),
  };
  const start = pointAt(track, 0);
  const gantry = { x: start.x, y: start.y, dx: start.dx, dy: start.dy };
  return { grandstand, gantry };
}

// Find a pond spot well inside the oasis loop, away from the road.
function placePond(track, rng) {
  for (let tries = 0; tries < 400; tries++) {
    const x = rng.range(380, 900);
    const y = rng.range(240, 500);
    if (clearance(track, x, y) > ROAD_HALF + 78) return { x, y, rx: rng.range(58, 74), ry: rng.range(30, 38) };
  }
  return null;
}

function buildTrack(def) {
  const { samples, cum, length } = buildPath(def.points, 22);
  const track = { ...def, samples, cum, length, decor: [] };
  const rng = new RNG(def.seed);

  // Soft dune shading first (it goes under everything, so no clearance).
  for (let i = 0; i < 30; i++) {
    track.decor.push({
      kind: 'dune',
      x: rng.range(0, VIEW_W),
      y: rng.range(0, VIEW_H),
      s: rng.range(60, 190),
      rot: rng.range(0, Math.PI),
      v: rng.int(0, 2),
    });
  }
  scatter(track, rng, track.decor, 'cactus', def.cacti, 30, 0.7, 1.25);
  scatter(track, rng, track.decor, 'rock', def.rocks, 34, 0.6, 1.3);
  scatter(track, rng, track.decor, 'tyres', def.tyres, 40, 0.8, 1.05);

  track.pond = def.pond ? placePond(track, rng) : null;
  if (track.pond) {
    // A palm grove hugs the water.
    for (let i = 0; i < def.palms; i++) {
      const a = rng.range(0, Math.PI * 2);
      const x = track.pond.x + Math.cos(a) * (track.pond.rx + rng.range(8, 30));
      const y = track.pond.y + Math.sin(a) * (track.pond.ry + rng.range(6, 22));
      if (clearance(track, x, y) < ROAD_HALF + 16) continue;
      track.decor.push({ kind: 'palm', x, y, s: rng.range(0.85, 1.3), rot: rng.range(0, Math.PI * 2), v: rng.int(0, 3) });
    }
  } else {
    scatter(track, rng, track.decor, 'palm', def.palms, 30, 0.8, 1.25);
  }

  // Flag banners line the start straight, alternating sides.
  for (let i = 0; i < 6; i++) {
    const p = pointAt(track, 55 + i * 58);
    const side = i % 2 === 0 ? 1 : -1;
    track.decor.push({
      kind: 'banner',
      x: p.x + -p.dy * side * (ROAD_HALF + 15),
      y: p.y + p.dx * side * (ROAD_HALF + 15),
      s: 1,
      rot: Math.atan2(p.dy, p.dx),
      v: i % 3,
    });
  }

  const { grandstand, gantry } = placeStructures(track);
  track.grandstand = grandstand;
  track.gantry = gantry;
  return track;
}

const TRACK_DEFS = [
  {
    id: 'dunes',
    name: 'Golden Dunes',
    sub: 'Day · flowing desert circuit',
    seed: 1103,
    cacti: 22,
    rocks: 16,
    tyres: 10,
    palms: 7,
    pond: false,
    points: [
      [290, 545], [560, 590], [845, 560], [1060, 430], [985, 250],
      [1085, 130], [830, 95], [560, 150], [330, 110], [165, 260], [215, 420],
    ],
    palette: {
      dusk: false,
      sand: '#e9cc8d', sandDark: '#dbb671', sandLight: '#f6e2ac',
      road: '#5d5d63', roadEdge: '#efe9d8', kerbA: '#c8402f', kerbB: '#f3efe4',
      scrub: '#c9a25e', water: '#3a6ea8', waterGlint: '#bfe3ff',
    },
  },
  {
    id: 'oasis',
    name: 'Oasis Dusk',
    sub: 'Sunset · tight oasis course',
    seed: 2711,
    cacti: 10,
    rocks: 14,
    tyres: 12,
    palms: 16,
    pond: true,
    points: [
      [300, 180], [520, 120], [760, 170], [1010, 130], [1120, 300],
      [980, 430], [1090, 560], [820, 600], [600, 520], [380, 590],
      [190, 470], [250, 320],
    ],
    palette: {
      dusk: true,
      sand: '#96604a', sandDark: '#7a4936', sandLight: '#b07a58',
      road: '#403e4c', roadEdge: '#9a8fb0', kerbA: '#8e3542', kerbB: '#d8cfe0',
      scrub: '#6f4636', water: '#2e5d8f', waterGlint: '#cfe9ff',
    },
  },
];

export const TRACKS = TRACK_DEFS.map(buildTrack);
