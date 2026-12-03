// Sahara Sprint — a small seeded RNG (mulberry32) so scenery, screenshot
// scenes and effects are identical on every run with the same seed.

export class RNG {
  constructor(seed) {
    this.state = (seed >>> 0) || 1;
  }

  // Next float in [0, 1).
  next() {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  // Float in [min, max).
  range(min, max) {
    return min + this.next() * (max - min);
  }

  // Integer in [min, max] inclusive.
  int(min, max) {
    return min + Math.floor(this.next() * (max - min + 1));
  }

  // -1 or +1.
  sign() {
    return this.next() < 0.5 ? -1 : 1;
  }

  // A random element of arr.
  pick(arr) {
    return arr[Math.floor(this.next() * arr.length)];
  }

  // True with probability p.
  chance(p) {
    return this.next() < p;
  }
}
