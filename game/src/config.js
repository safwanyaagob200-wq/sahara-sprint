// config.js — every shared constant for Sahara Sprint in one place:
// canvas size, race format, physics defaults, touch tuning and the
// championship points table. No logic lives here.

// The whole circuit is visible on one fixed-size stage.
export const VIEW_W = 1280;
export const VIEW_H = 720;

// Race format.
export const LAPS_PER_RACE = 3;
export const FIELD_SIZE = 8; // player + 7 rivals
// Championship / race points by finishing position (1st .. 8th).
export const POINTS_TABLE = [10, 8, 6, 5, 4, 3, 2, 1];

// Road geometry: full width of the asphalt band, in pixels.
export const ROAD_WIDTH = 92;
export const ROAD_HALF = ROAD_WIDTH / 2;
// A car counts as off-track when its centre is further than this from
// the centreline (i.e. all four wheels are in the sand).
export const OFFTRACK_DIST = ROAD_HALF - 6;

// Fixed-step simulation: physics always advances in 1/60 s slices so a
// race plays identically on every machine and in every screenshot.
export const FIXED_DT = 1 / 60;

// Display conversion: physics speeds are px/s; the HUD shows km/h.
export const KMH_PER_PXS = 0.62;

// Player physics defaults (per-car stats in cars.js modify these).
export const PHYS = {
  drag: 0.5, // proportional speed loss per second on asphalt
  rollDrag: 9, // constant rolling resistance, px/s^2
  brakeForce: 260,
  reverseTop: 84,
  sandDrag: 1.9, // extra proportional drag in the sand
  sandTopFactor: 0.46, // top speed multiplier off-track
  sandGripFactor: 0.45, // lateral grip multiplier off-track
};

// AI behaviour.
export const AI = {
  lookaheadBase: 46, // px of centreline lookahead at standstill
  lookaheadPerSpeed: 0.34, // extra lookahead per px/s of speed
  rubberBand: 0.06, // +/- 6% skill adjustment chasing the player
  rubberRange: 620, // px of progress gap for a full-strength band
  avoidRadius: 54, // start steering around a car this close ahead
};

// Touch controls (only shown once a touch is seen).
export const TOUCH = {
  buttonSize: 104, // steering buttons are 104 px squares in the corners
  steerEngage: 5.0, // steering ramps toward full lock at this rate /s
  steerRelease: 7.5, // and returns to centre at this rate /s
  highSpeedFade: 0.15, // steering loses up to 15% authority at top speed
  sandTopFactor: 0.62, // gentler sand penalty than the keyboard game
};

// Countdown and banner timing.
export const COUNTDOWN_STEP = 0.78; // seconds per count (3, 2, 1, GO)
export const BANNER_TIME = 1.6; // FINAL LAP / checkpoint flashes

// Shared text styles.
export const FONT = "'Trebuchet MS', 'Segoe UI', Verdana, sans-serif";
export const FONT_DISPLAY = "'Arial Black', 'Trebuchet MS', sans-serif";
