// Sahara Sprint — shared constants: stage size, race format, physics
// tuning and the championship points table. Everything else reads from
// here so the game's feel can be retuned in one place.

export const VIEW_W = 1280;
export const VIEW_H = 720;

export const FIXED_DT = 1 / 60; // simulation step, seconds
export const RACE_LAPS = 3;
export const FIELD_SIZE = 8; // cars on track in a race
export const PLAYER_GRID_SLOT = 3; // 0-based grid slot for the player

export const CHAMPIONSHIP_ORDER = ['dunes', 'harbor', 'canyon', 'touge'];
export const POINTS_TABLE = [15, 12, 10, 8, 6, 5, 4, 3];

export const BOOST_MAX = 100;
export const BOOST_DRAIN = 42; // per second while boosting
export const BOOST_DRIFT_GAIN = 26; // per second of drift
export const BOOST_NEAR_MISS_GAIN = 18;
export const BOOST_TOP_MULT = 1.34;
export const BOOST_ACCEL_MULT = 1.8;

export const DRIFT_MIN_SLIP = 52; // lateral px/s before a drift counts
export const DRIFT_MIN_SPEED = 118; // forward px/s before a drift counts

export const STORAGE_BEST_LAP = 'sahara-sprint-best-lap';
export const STORAGE_MUTED = 'sahara-sprint-muted';

export const FONT = '"Segoe UI", system-ui, -apple-system, sans-serif';
