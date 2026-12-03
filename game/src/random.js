// random.js — a small seeded RNG (mulberry32) and the helpers built on it.
// One job: every random choice in the game comes from here, so a staged
// screenshot scene with a fixed seed paints the same world every time.

export function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  return function rng() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Float in [lo, hi).
export function range(rng, lo, hi) {
  return lo + rng() * (hi - lo);
}

// Integer in [lo, hi] inclusive.
export function intRange(rng, lo, hi) {
  return lo + Math.floor(rng() * (hi - lo + 1));
}

// Pick one element.
export function pick(rng, arr) {
  return arr[Math.floor(rng() * arr.length)];
}

// A stable seed from a short string, so each track's scenery is its own.
export function seedFrom(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
