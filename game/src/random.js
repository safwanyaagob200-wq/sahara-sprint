// random.js — a tiny seeded random number generator. The game never calls
// Math.random for anything that shows on screen: decorations, staged
// screenshot scenes and AI jitter all draw from one of these streams, so a
// given seed always paints the same desert and stages the same scene.

// mulberry32: a well-known 32-bit generator, fast and good enough for
// scattering cacti. Returns a function producing floats in [0, 1).
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Convenience wrapper bundling the draws the game actually makes.
export class Rng {
  constructor(seed) {
    this.next = mulberry32(seed);
  }

  // Float in [min, max).
  range(min, max) {
    return min + this.next() * (max - min);
  }

  // Integer in [min, max], both ends included.
  int(min, max) {
    return min + Math.floor(this.next() * (max - min + 1));
  }

  // True with probability p.
  chance(p) {
    return this.next() < p;
  }

  // One element of a non-empty array.
  pick(list) {
    return list[Math.floor(this.next() * list.length)];
  }

  // A point scattered in a ring around (cx, cy): handy for dunes and rocks.
  ringPoint(cx, cy, rMin, rMax) {
    const angle = this.next() * Math.PI * 2;
    const r = this.range(rMin, rMax);
    return { x: cx + Math.cos(angle) * r, y: cy + Math.sin(angle) * r };
  }
}
