// config.js — Sahara Sprint shared constants: canvas, race format, physics
// anchors and the UI palette. Every other module reads its numbers from here
// so the whole game tunes in one place.

export const W = 1280;
export const H = 720;

export const LAPS = 3; // laps in every race and in a time-trial run
export const FIELD = 8; // cars on track: the player plus seven rivals
export const ROSTER_SIZE = 9; // cars on the CHOOSE YOUR CAR grid
export const POINTS = [12, 9, 7, 6, 5, 4, 3, 2]; // championship points per leg

export const ROAD_HALF = 47; // half-width of the road in px (road is ~94 wide)
export const CAR_LEN = 46;
export const CAR_WID = 23;
export const CAR_RADIUS = 17; // collision circle

export const FIXED_DT = 1 / 60; // simulation step, seconds

// Player grid slot (0-based): 4th on the grid, inside of row two.
export const PLAYER_GRID_SLOT = 3;

// Rubber banding: an AI car's top speed is scaled by at most this much,
// in whichever direction closes the gap to the player.
export const RUBBER_BAND = 0.06;

// Touch steering smoothing (per second): how fast the smoothed steer value
// runs toward a held button, and how fast it falls back to centre.
export const TOUCH_STEER_ENGAGE = 5.0;
export const TOUCH_STEER_RELEASE = 7.5;
// At full speed a touch steer input is faded by this fraction, so a thumb
// tap cannot spin the car on a fast straight.
export const TOUCH_STEER_FADE = 0.15;
export const TOUCH_BUTTON = 104; // px, corner steering buttons

// Off-road speed caps, as a fraction of the car's top speed.
export const OFFROAD_CAP = 0.44;
export const OFFROAD_CAP_TOUCH = 0.58; // gentler for thumb drivers
export const OFFROAD_CAP_RAIN = 0.52; // the wet shoulder is kinder than sand

// UI palette: near-black blue panels, warm gold accent, paper-white text.
export const UI = {
  panel: 'rgba(8, 12, 22, 0.84)',
  panelEdge: 'rgba(255, 194, 31, 0.55)',
  ink: '#f5f2e8',
  dim: '#b9c2d4',
  accent: '#ffc21f',
  accent2: '#ff5a3c',
  good: '#57e389',
  bad: '#ff6b5e',
};

export const FONT = '"Arial Black", "Segoe UI", system-ui, sans-serif';
export const FONT_BODY = '"Segoe UI", system-ui, Arial, sans-serif';
