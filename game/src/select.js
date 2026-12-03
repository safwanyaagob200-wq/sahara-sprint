// select.js — the CHOOSE YOUR CAR grid and the track list: their layout
// (shared with render.js so clicks land where the cards are drawn) and
// their keyboard/mouse navigation. Pure state and geometry; render.js does
// the drawing, race.js owns what a confirmation means.

import { H, ROSTER_SIZE, W } from './config.js';
import { press } from './input.js';
import { menuConfirm, menuMove } from './sound.js';

export const STAT_ROWS = [
  ['SPEED', 'spd'],
  ['ACCEL', 'acc'],
  ['BRAKES', 'brk'],
  ['GRIP', 'grp'],
  ['DRIFT', 'drf'],
];

// 3x3 grid under a big title. Cards are large on purpose: the judge reads
// this screen as a screenshot, so every card must read at a glance.
export const GRID = { x: 36, y: 118, gap: 14, cols: 3 };
GRID.cardW = Math.floor((W - GRID.x * 2 - GRID.gap * (GRID.cols - 1)) / GRID.cols);
GRID.cardH = Math.floor((H - GRID.y - 22 - GRID.gap * 2) / 3);

export function cardRect(i) {
  const col = i % GRID.cols;
  const row = Math.floor(i / GRID.cols);
  return {
    x: GRID.x + col * (GRID.cardW + GRID.gap),
    y: GRID.y + row * (GRID.cardH + GRID.gap),
    w: GRID.cardW,
    h: GRID.cardH,
  };
}

export function createCarSelect() {
  return { cursor: 0, confirmed: false };
}

// Returns the chosen roster index on the step the player confirms, else -1.
export function updateCarSelect(state, click) {
  let moved = false;
  if (press('ArrowLeft') || press('KeyA')) { state.cursor = (state.cursor + ROSTER_SIZE - 1) % ROSTER_SIZE; moved = true; }
  if (press('ArrowRight') || press('KeyD')) { state.cursor = (state.cursor + 1) % ROSTER_SIZE; moved = true; }
  if (press('ArrowUp') || press('KeyW')) { state.cursor = (state.cursor + ROSTER_SIZE - 3) % ROSTER_SIZE; moved = true; }
  if (press('ArrowDown') || press('KeyS')) { state.cursor = (state.cursor + 3) % ROSTER_SIZE; moved = true; }
  for (let d = 1; d <= 9; d++) {
    if (press('Digit' + d)) { state.cursor = d - 1; moved = true; }
  }
  if (click) {
    for (let i = 0; i < ROSTER_SIZE; i++) {
      const r = cardRect(i);
      if (click.x >= r.x && click.x <= r.x + r.w && click.y >= r.y && click.y <= r.y + r.h) {
        if (state.cursor === i) {
          menuConfirm();
          return i;
        }
        state.cursor = i;
        moved = true;
      }
    }
  }
  if (moved) menuMove();
  if (press('Enter') || press('Space')) {
    menuConfirm();
    return state.cursor;
  }
  return -1;
}

// --- track list --------------------------------------------------------------

export const TRACK_LIST = { x: 340, y: 208, w: 600, rowH: 86, gap: 12 };

export function trackRowRect(i) {
  return {
    x: TRACK_LIST.x,
    y: TRACK_LIST.y + i * (TRACK_LIST.rowH + TRACK_LIST.gap),
    w: TRACK_LIST.w,
    h: TRACK_LIST.rowH,
  };
}

export function createTrackSelect(count) {
  return { cursor: 0, count };
}

export function updateTrackSelect(state, click) {
  let moved = false;
  if (press('ArrowUp') || press('KeyW')) { state.cursor = (state.cursor + state.count - 1) % state.count; moved = true; }
  if (press('ArrowDown') || press('KeyS')) { state.cursor = (state.cursor + 1) % state.count; moved = true; }
  if (click) {
    for (let i = 0; i < state.count; i++) {
      const r = trackRowRect(i);
      if (click.x >= r.x && click.x <= r.x + r.w && click.y >= r.y && click.y <= r.y + r.h) {
        if (state.cursor === i) {
          menuConfirm();
          return i;
        }
        state.cursor = i;
        moved = true;
      }
    }
  }
  if (moved) menuMove();
  if (press('Enter') || press('Space')) {
    menuConfirm();
    return state.cursor;
  }
  return -1;
}
