// config.js — every constant the game tunes by: canvas, physics, the car
// roster, the points table and the touch layout. One job: hold the numbers.

// The whole world is one screen: 1280×720, every track drawn inside it.
export const W = 1280;
export const H = 720;

export const LAPS = 3;               // laps in every race and time trial
export const ROAD_HALF = 46;         // half the road width in px (road ≈ 92)
export const CAR_R = 13;             // collision / body radius in px
export const COUNTDOWN_S = 3.2;      // 3 · 2 · 1 · GO

// Arcade physics (px, seconds, radians).
export const PHYS = {
  accel: 265,            // throttle acceleration
  brake: 360,            // braking deceleration
  reverseMax: 95,        // top reverse speed
  drag: 0.55,            // exponential velocity drag on tarmac
  gripRoad: 9.0,         // lateral grip on the road (higher = less slide)
  gripSand: 3.1,         // lateral grip on sand (slidey)
  sandDrag: 2.6,         // extra drag off-road
  sandMax: 148,          // off-road speed cap, keyboard play
  sandMaxTouch: 196,     // gentler off-road cap for touch play
  turnRate: 2.55,        // rad/s at full lock and full speed factor
  steerSpeedRef: 130,    // speed at which steering reaches full authority
};

// Display speed: px/s × this reads as a believable km/h on the speedo.
export const KMH = 0.56;

// The roster. skill scales an AI car's top speed and cornering judgement;
// the player is the gold car, third on the grid.
export const ROSTER = [
  { name: 'Sirocco',     color: '#d8402e', trim: '#7d1d10', skill: 0.970, ai: true },
  { name: 'Mirage',      color: '#2e7fd8', trim: '#123f73', skill: 0.950, ai: true },
  { name: 'Golden Falcon', color: '#f2b01e', trim: '#8a5d00', skill: 1.0, ai: false },
  { name: 'Nomad',       color: '#3fae5a', trim: '#1c5c2e', skill: 0.930, ai: true },
  { name: 'Dune Viper',  color: '#8a3fd1', trim: '#4a1f78', skill: 0.915, ai: true },
  { name: 'Sandstorm',   color: '#e8e3d8', trim: '#8f887a', skill: 0.900, ai: true },
];
export const PLAYER_INDEX = 2;       // Golden Falcon in the roster above
export const PLAYER_TOP = 308;       // player top speed px/s before rubber-band

// Rubber-banding: an AI car's pace is nudged by the progress gap to the
// player, clamped to ±6%, so the field stays close without feeling rigged.
export const BAND = 0.06;
export const BAND_PER_PX = 0.000045;

// Championship points by finishing position, per leg.
export const POINTS = [10, 8, 6, 5, 4, 3];

// Touch controls: big corner steering buttons and pedals, drawn on canvas.
export const TOUCH = {
  btn: 104,              // steering button size in px
  margin: 18,            // inset from the canvas corners
  pedalW: 96,
  pedalH: 64,
  steerEngage: 5.0,      // 1/s — how fast touch steering winds on
  steerRelease: 7.5,     // 1/s — how fast it unwinds to centre
  speedFade: 0.15,       // steering authority faded at top speed
};

// Fixed physics step; the render loop accumulates real time into these.
export const STEP = 1 / 120;
