// config.js — every shared constant for Sahara Sprint lives here: the view
// size, the shape of the race, the physics numbers and the entry list.
// Nothing in this file touches the DOM; it is pure data the other modules
// import, so tuning the game means editing this one place.

// The whole circuit is drawn on a single fixed-size stage. The canvas is
// exactly this big and CSS scales it to fit the window.
export const VIEW_W = 1280;
export const VIEW_H = 720;

// Race shape: three laps, four cars, one winner.
export const RACE_LAPS = 3;
export const CAR_COUNT = 4;

// Road geometry. The asphalt band is ROAD_WIDTH px across, centred on the
// racing line; a car's centre further than ROAD_HALF + a small grace from
// the line is on the sand.
export const ROAD_WIDTH = 92;
export const ROAD_HALF = ROAD_WIDTH / 2;
export const SAND_GRACE = 6;

// Car physics, in pixels and seconds. These are arcade numbers, chosen for
// feel rather than realism: brisk launch, a top speed the straights can
// show off, and brakes strong enough that braking early for a corner pays.
export const CAR_LENGTH = 36;
export const CAR_WIDTH = 19;
export const ACCEL = 305;            // throttle force, px/s^2
export const BRAKE_DECEL = 430;      // brake force, px/s^2
export const COAST_DECEL = 120;      // engine braking with no pedal, px/s^2
export const REVERSE_ACCEL = 210;
export const MAX_SPEED = 308;        // px/s on the asphalt
export const MAX_REVERSE = 92;       // px/s backwards
export const TURN_RATE = 3.05;       // rad/s of yaw at full lock, low speed
export const TURN_SPEED_FADE = 0.38; // fraction of yaw lost at top speed
export const GRIP = 9.5;             // lateral velocity killed per second
export const DRIFT_GRIP = 5.2;       // grip while sliding hard (skid marks)

// Sand is a heavy tax on speed, lighter for touch players (their steering
// is coarser, so they clip the edges more often through no fault of theirs).
export const SAND_MAX_SPEED = 126;
export const SAND_MAX_SPEED_TOUCH = 174;
export const SAND_ACCEL_MULT = 0.42;
export const SAND_TURN_MULT = 0.8;

// The speedometer pretends pixels are a scale model: 308 px/s reads as a
// healthy 222 km/h.
export const KMH_PER_PIXEL = 0.72;

// AI: each rival multiplies the shared top speed by its skill, then the
// rubber band bends that by up to RUBBER_BAND either way so the pack stays
// in sight of the player for the whole race.
export const RUBBER_BAND = 0.06;
export const RUBBER_RANGE = 620;     // px of gap that earns the full bend

// The entry list. Slot 0 is always the human. Colours are picked to read
// apart at a glance on the sand: gold, teal, violet, rust.
export const ENTRANTS = [
  { name: 'Golden Falcon', arabic: 'الصقر الذهبي', body: '#f0ad1d', trim: '#7a4d00', skill: 1.0, human: true },
  { name: 'Sirocco', arabic: '', body: '#17b3a6', trim: '#063f3a', skill: 0.96, human: false },
  { name: 'Mirage', arabic: '', body: '#8b5cf6', trim: '#3b1d78', skill: 0.93, human: false },
  { name: 'Nomad', arabic: '', body: '#d95f43', trim: '#5f1f12', skill: 0.90, human: false },
];

// Fixed simulation step: the race advances in slices of this size no matter
// what the display refresh is, so physics feel identical on every machine.
export const STEP = 1 / 120;
