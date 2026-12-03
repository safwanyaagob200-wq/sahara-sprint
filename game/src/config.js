// All of Sahara Sprint's tuning in one file: sizes, physics, colours, the field.
// The world is a fixed 1280x720 circuit drawn in logical pixels; the renderer
// scales that field to whatever window it gets, so nothing here knows or cares
// about the real screen size.

export const FIELD = { width: 1280, height: 720 };

/** The fixed simulation step (seconds): the race always advances in 1/60 s slices. */
export const STEP = 1 / 60;

export const GAME = {
  title: 'SAHARA SPRINT',
  subtitle: 'Grand Prix of the Golden Dunes',
  laps: 3,
  racers: 4,
  countdownSeconds: 3,
};

/** Car physics in logical pixels and seconds. Flat out on asphalt is ~300 px/s. */
export const CAR = {
  length: 40,
  width: 21,
  accel: 235,
  brake: 330,
  reverseAccel: 120,
  maxReverse: 78,
  drag: 0.62,
  rollDrag: 2.1,
  maxTurn: 2.75,
  turnGripSpeed: 130,
  offroadMax: 108,
  offroadDrag: 3.4,
  offroadDecel: 260,
  // Sand, softened, for the touch player's car alone (cars.js uses these when
  // car.gentleSand is set): the cap still bites, it just forgives thumb slips.
  offroadMaxTouch: 150,
  offroadDragTouch: 2.2,
  offroadDecelTouch: 170,
  collisionRadius: 19,
};

/**
 * How touch steering should feel, applied to the player's controls in main.js
 * while a touch is the hand that's driving. A button press is all-or-nothing, so
 * the car's steer walks toward it: steerEngage per second on the way out,
 * steerRelease per second coming back to centre or flipping sides — a tap
 * nudges, a hold commits. highSpeedFade also trims the target by that fraction
 * at full speed, over and above the grip curve in cars.js, so the car is calm
 * flat out and lively at town speed.
 */
export const TOUCH = {
  steerEngage: 5.0,
  steerRelease: 7.5,
  highSpeedFade: 0.15,
};

/** Half the road's width: a car centre further than this from the line is in the sand. */
export const ROAD = { halfWidth: 35 };

/** The field: your golden car first, then the three rivals, each with its colours. */
export const RACERS = [
  { name: 'Golden Falcon', short: 'YOU', body: '#f6a91c', trim: '#7a4d00', stripe: '#fff3d6' },
  { name: 'Sirocco', short: 'SIR', body: '#17b6a6', trim: '#065a52', stripe: '#d9fffa' },
  { name: 'Mirage', short: 'MIR', body: '#e0447c', trim: '#6e1030', stripe: '#ffe3ee' },
  { name: 'Nomad', short: 'NOM', body: '#e8e6df', trim: '#274b8f', stripe: '#274b8f' },
];

export const PALETTE = {
  sandLight: '#e3ba72',
  sand: '#d9ab5e',
  sandDark: '#c1913f',
  duneShade: 'rgba(146, 102, 38, 0.35)',
  asphalt: '#3d4149',
  asphaltEdge: '#5a6068',
  kerbRed: '#d64541',
  kerbWhite: '#f4f1e8',
  centreLine: 'rgba(244, 241, 232, 0.5)',
  oasis: '#3d9dbd',
  oasisDeep: '#2b7d99',
  palmTrunk: '#7a5230',
  palmGreen: '#3e7d37',
  palmDark: '#2f6129',
  rock: '#9a6a4a',
  rockDark: '#7c5136',
  panel: 'rgba(23, 17, 10, 0.78)',
  panelEdge: 'rgba(255, 244, 214, 0.35)',
  text: '#fff6e0',
  muted: '#d8c49a',
  gold: '#f6a91c',
  border: '#17110a',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** localStorage key for the best race time (kept per browser, never sent anywhere). */
export const BEST_KEY = 'sahara-sprint.best';
