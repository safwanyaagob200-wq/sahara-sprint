// input.js — one unified input object for the whole game, fed by the
// keyboard (arrows / WASD) and by on-screen touch buttons.
//
// Shape:
//   throttle, brake   0..1 analogue-ish values
//   steer             -1..1, smoothed (fast on keys, gentler on touch)
//   steerTarget       what the driver is asking for right now
//   confirm, back     edge-triggered menu keys (Enter/Space, Esc)
//   pauseKey, restartKey, muteKey   edge-triggered one-shot flags
//   anyKey            true on the step a key was pressed
//   touchMode         becomes true after the first touch, stays true
//   buttons           live touch button states by id
//
// Edge-triggered flags are consumed by the game each fixed step via
// takeFlags(). Menu navigation uses the same steer/throttle axes.

import { TOUCH, VIEW_H, VIEW_W } from './config.js';
import { clamp } from './random.js';

const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  Enter: 'confirm', Space: 'confirm',
  Escape: 'back',
  KeyP: 'pause', KeyR: 'restart', KeyM: 'mute',
};

// Touch button layout: steering in the bottom-left corner pair,
// pedals in the bottom-right. Rects are in stage coordinates.
export const TOUCH_BUTTONS = [
  { id: 'left', label: '◀', x: 18, y: VIEW_H - TOUCH.buttonSize - 18 },
  { id: 'right', label: '▶', x: 18 + TOUCH.buttonSize + 14, y: VIEW_H - TOUCH.buttonSize - 18 },
  { id: 'brake', label: 'BRK', x: VIEW_W - TOUCH.buttonSize * 2 - 32, y: VIEW_H - TOUCH.buttonSize - 18 },
  { id: 'gas', label: 'GAS', x: VIEW_W - TOUCH.buttonSize - 18, y: VIEW_H - TOUCH.buttonSize - 18 },
];

export function createInput(canvas) {
  const input = {
    throttle: 0,
    brake: 0,
    steer: 0,
    steerTarget: 0,
    touchMode: false,
    buttons: { left: false, right: false, gas: false, brake: false },
    _held: new Set(),
    _flags: { confirm: false, back: false, pause: false, restart: false, mute: false, any: false },
    _press: { left: false, right: false, up: false, down: false },
    _digit: 0,
  };

  window.addEventListener('keydown', (e) => {
    const name = KEYMAP[e.code];
    if (name) {
      input._held.add(name);
      // Directional presses are also latched as one-shot flags, so a
      // quick tap still moves a menu cursor on a slow frame rate.
      if (name in input._press) input._press[name] = true;
      if (name === 'confirm') input._flags.confirm = true;
      if (name === 'back') input._flags.back = true;
      if (name === 'pause') input._flags.pause = true;
      if (name === 'restart') input._flags.restart = true;
      if (name === 'mute') input._flags.mute = true;
      if (['up', 'down', 'left', 'right'].includes(name)) e.preventDefault();
    }
    if (/^Digit[1-9]$/.test(e.code)) input._digit = Number(e.code.slice(5));
    input._flags.any = true;
  });
  window.addEventListener('keyup', (e) => {
    const name = KEYMAP[e.code];
    if (name) input._held.delete(name);
  });
  window.addEventListener('blur', () => input._held.clear());

  // Pointer events drive the touch buttons. Coordinates are mapped
  // from client space into the 1280x720 stage space.
  const pointers = new Map();
  const toStage = (e) => {
    const r = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * VIEW_W,
      y: ((e.clientY - r.top) / r.height) * VIEW_H,
    };
  };
  const buttonAt = (x, y) => {
    for (const b of TOUCH_BUTTONS) {
      if (x >= b.x && x <= b.x + TOUCH.buttonSize && y >= b.y && y <= b.y + TOUCH.buttonSize) return b.id;
    }
    return null;
  };
  const refreshButtons = () => {
    for (const id of Object.keys(input.buttons)) input.buttons[id] = false;
    for (const id of pointers.values()) if (id) input.buttons[id] = true;
  };
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch' || e.pointerType === 'pen') input.touchMode = true;
    const p = toStage(e);
    pointers.set(e.pointerId, buttonAt(p.x, p.y));
    const hit = pointers.get(e.pointerId);
    if (!hit) input._flags.confirm = true; // tap = confirm
    if (hit === 'left') input._press.left = true;
    if (hit === 'right') input._press.right = true;
    input._flags.any = true;
    refreshButtons();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) return;
    const p = toStage(e);
    pointers.set(e.pointerId, buttonAt(p.x, p.y));
    refreshButtons();
  });
  const release = (e) => {
    pointers.delete(e.pointerId);
    refreshButtons();
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  return input;
}

// Advance the smoothed axes by one fixed step. playerSpeed is the
// player's current forward speed, used for the touch high-speed fade.
export function updateInput(input, dt, playerSpeed) {
  const held = input._held;
  let steerTarget = 0;
  let throttle = 0;
  let brake = 0;
  if (held.has('left')) steerTarget -= 1;
  if (held.has('right')) steerTarget += 1;
  if (held.has('up')) throttle = 1;
  if (held.has('down')) brake = 1;

  if (input.touchMode) {
    if (input.buttons.left) steerTarget -= 1;
    if (input.buttons.right) steerTarget += 1;
    if (input.buttons.gas) throttle = 1;
    if (input.buttons.brake) brake = 1;
    // Auto-gas: a touch driver is always on the throttle unless braking.
    if (brake === 0) throttle = 1;
  }
  input.steerTarget = clamp(steerTarget, -1, 1);
  input.throttle = throttle;
  input.brake = brake;

  // Steering smoothing: keyboard snaps quickly; touch ramps with the
  // tuned engage/release rates and a gentle high-speed fade.
  if (input.touchMode) {
    const target = input.steerTarget;
    const rate = target !== 0 && Math.sign(target) !== Math.sign(input.steer) ? TOUCH.steerEngage
      : target !== 0 ? TOUCH.steerEngage : TOUCH.steerRelease;
    const step = rate * dt;
    if (input.steer < target) input.steer = Math.min(target, input.steer + step);
    else if (input.steer > target) input.steer = Math.max(target, input.steer - step);
    const fade = 1 - TOUCH.highSpeedFade * clamp(Math.abs(playerSpeed) / 310, 0, 1);
    input.effectiveSteer = input.steer * fade;
  } else {
    const step = 11 * dt;
    if (input.steer < input.steerTarget) input.steer = Math.min(input.steerTarget, input.steer + step);
    else if (input.steer > input.steerTarget) input.steer = Math.max(input.steerTarget, input.steer - step);
    input.effectiveSteer = input.steer;
  }
}

// Consume the edge-triggered flags (and the digit key) for this step.
// The returned object also carries `press`, the latched directional
// presses since the last step, for reliable menu taps.
export function takeFlags(input) {
  const f = { ...input._flags, digit: input._digit, press: { ...input._press } };
  input._flags.confirm = false;
  input._flags.back = false;
  input._flags.pause = false;
  input._flags.restart = false;
  input._flags.mute = false;
  input._flags.any = false;
  input._press.left = false;
  input._press.right = false;
  input._press.up = false;
  input._press.down = false;
  input._digit = 0;
  return f;
}
