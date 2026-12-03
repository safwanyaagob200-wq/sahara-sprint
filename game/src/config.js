// Sahara Sprint — shared constants: view, race format, roster, physics.
// One place for every tuned number so the other modules stay declarative.

export const VIEW_W = 1280;
export const VIEW_H = 720;

export const LAPS = 3;               // laps in every race
export const ROAD_HALF = 46;         // half the road width in px (~92 px road)
export const CAR_LEN = 32;           // car sprite length in px
export const CAR_WID = 17;           // car sprite width in px
export const POINTS = [10, 8, 6, 5, 4, 3]; // championship points by finish

// The field. The player is the Golden Falcon; rivals carry an AI skill that
// scales their pace (1.00 would be a perfect driver). Colours are body / trim.
export const ROSTER = [
  { name: 'Golden Falcon', tag: 'YOU', color: '#f5b921', trim: '#3a2703', skill: 1.0, player: true },
  { name: 'Sirocco', tag: 'SIR', color: '#e33e2b', trim: '#4d0d04', skill: 0.97, player: false },
  { name: 'Mirage', tag: 'MIR', color: '#2b7fe3', trim: '#08264f', skill: 0.95, player: false },
  { name: 'Nomad', tag: 'NOM', color: '#37b24d', trim: '#0b3d1a', skill: 0.93, player: false },
  { name: 'Dune Viper', tag: 'VIP', color: '#9775fa', trim: '#2a1850', skill: 0.915, player: false },
  { name: 'Sandstorm', tag: 'SAN', color: '#e8e3d9', trim: '#4c463e', skill: 0.90, player: false },
];

// Grid slots in start order: the player lines up third, with rivals to chase
// and rivals in the mirrors. Values are indices into ROSTER.
export const GRID_ORDER = [1, 2, 0, 3, 4, 5];

// Arcade physics, in px and seconds.
export const PHYS = {
  maxSpeed: 308,        // px/s on the road, before skill / rubber-band scaling
  sandMaxTouch: 172,    // px/s cap in sand for touch drivers (gentler)
  sandMaxKeys: 118,     // px/s cap in sand for keyboard drivers
  engine: 265,          // px/s^2 of engine force at standstill
  brake: 340,           // px/s^2 of braking
  reverseMax: 88,       // px/s backwards
  rollDrag: 0.55,       // 1/s rolling resistance coefficient
  sandDrag: 2.6,        // extra 1/s drag while in the sand
  gripRoad: 9.5,        // 1/s lateral grip on asphalt (higher = less slide)
  gripSand: 4.2,        // 1/s lateral grip in sand (looser, driftier)
  steerRate: 2.75,      // rad/s of steering at full lock and moderate speed
  rubberBand: 0.06,     // ±6% AI pace swing against the player's progress
  rubberRange: 1500,    // px of progress gap that earns the full swing
};

export const KMH = 0.56; // px/s → km/h display factor (308 px/s ≈ 172 km/h)
