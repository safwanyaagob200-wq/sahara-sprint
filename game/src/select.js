// select.js — the car select screen's brain: the three playable cars
// (definitions live in cars.js), their stat-bar presentation, and the
// screen's input handling. Rendering of the screen itself is in
// render.js; this module only decides what is chosen and how the
// numbers compare.

import { PLAYER_CARS } from './cars.js';

// Stat rows for one car, as fractions of the best value in the field
// of three, ready to be drawn as bars.
export function statRows(def) {
  const best = {
    top: Math.max(...PLAYER_CARS.map((c) => c.stats.top)),
    accel: Math.max(...PLAYER_CARS.map((c) => c.stats.accel)),
    grip: Math.max(...PLAYER_CARS.map((c) => c.stats.grip)),
    turn: Math.max(...PLAYER_CARS.map((c) => c.stats.turn)),
  };
  return [
    { label: 'TOP SPEED', frac: def.stats.top / best.top, value: `${Math.round(def.stats.top * 0.62)} km/h` },
    { label: 'LAUNCH', frac: def.stats.accel / best.accel, value: def.stats.accel.toFixed(0) },
    { label: 'GRIP', frac: def.stats.grip / best.grip, value: def.stats.grip.toFixed(1) },
    { label: 'STEERING', frac: def.stats.turn / best.turn, value: def.stats.turn.toFixed(1) },
  ];
}

// Move the selection cursor; returns true if it changed.
export function moveSelection(game, dir) {
  const n = PLAYER_CARS.length;
  const next = (game.carChoice + dir + n) % n;
  if (next === game.carChoice) return false;
  game.carChoice = next;
  return true;
}

// The definition of the currently selected player car.
export function selectedCarDef(game) {
  return PLAYER_CARS[game.carChoice];
}
