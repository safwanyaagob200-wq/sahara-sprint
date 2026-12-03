// A seeded random source (mulberry32). One seed always deals the same desert and
// the same race, which is what lets a screenshot scene be staged exactly and a
// playtest run be reproduced when something looks wrong.

export function createSeededRandom(seed) {
  let state = (seed | 0) || 1;
  function next() {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t = (t + Math.imul(t ^ (t >>> 7), t | 61)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  return {
    next,
    /** A float in [min, max). */
    range(min, max) {
      return min + next() * (max - min);
    },
    /** An integer in [min, max], both ends in. */
    int(min, max) {
      return min + Math.floor(next() * (max - min + 1));
    },
    /** True with probability `probability`. */
    chance(probability) {
      return next() < probability;
    },
  };
}
