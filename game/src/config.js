// config.js — shared constants for Sahara Sprint: canvas size, race format,
// points table and the tuning knobs every other module reads.

export const VIEW_W = 1280;
export const VIEW_H = 720;

export const RACE_LAPS = 3;
export const FIELD_SIZE = 8; // cars on the grid: the player plus seven rivals

// Championship points for places 1..8.
export const POINTS_TABLE = [10, 8, 6, 5, 4, 3, 2, 1];

// Boost meter: 0..100. Drifting, near misses and drafting charge it;
// Space spends it.
export const BOOST_MAX = 100;
export const BOOST_DRAIN_PER_SEC = 42;
export const BOOST_DRIFT_CHARGE = 15; // per second of held drift
export const BOOST_NEAR_MISS = 12;
export const BOOST_DRAFT_MULT = 2.5; // charge multiplier while slipstreaming

// Drift score multiplier climbs one step per 0.6 s of unbroken drift, to x5.
export const DRIFT_MULT_STEP_SEC = 0.6;
export const DRIFT_MULT_MAX = 5;

// Slipstream: run this close behind a rival for this long and DRAFT engages.
export const DRAFT_RANGE = 88; // px ahead of the player's nose
export const DRAFT_LANE = 30; // px of lateral slack inside the slipstream
export const DRAFT_ENGAGE_SEC = 0.35;
export const DRAFT_TOP_BONUS = 26; // px/s added to top speed while drafting
export const DRAFT_ACCEL_BONUS = 55; // px/s^2 added while drafting

export const COUNTDOWN_SEC = 3;

export const FONT_STACK = '"Trebuchet MS", "Segoe UI", Verdana, sans-serif';
