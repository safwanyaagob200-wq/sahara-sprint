// input.js — keyboard, mouse and touch, unified. Menus read one-shot
// "presses" (a key that went down since the last check); racing reads the
// held state. Touch gets big corner steering buttons and GAS/BRK pedals,
// auto-acceleration while racing, and a smoothed steer value so a thumb
// cannot snap the car sideways.

import { H, TOUCH_BUTTON, TOUCH_STEER_ENGAGE, TOUCH_STEER_RELEASE, W } from './config.js';
import { ensureAudio } from './sound.js';

const held = new Set();
const presses = new Set();
const clicks = [];

export let touchMode = false;
const touchHeld = { left: false, right: false, gas: false, brake: false };
const activeTouches = new Map(); // identifier -> zone id
let touchSteer = 0;

// Steering buttons sit in the bottom corners; pedals just above them.
export const TOUCH_ZONES = [
  { id: 'left', label: '◀', x: 86, y: H - 86, r: TOUCH_BUTTON / 2 },
  { id: 'right', label: '▶', x: W - 86, y: H - 86, r: TOUCH_BUTTON / 2 },
  { id: 'brake', label: 'BRK', x: 86, y: H - 224, r: 48 },
  { id: 'gas', label: 'GAS', x: W - 86, y: H - 224, r: 48 },
];

function canvasPos(canvas, clientX, clientY) {
  const r = canvas.getBoundingClientRect();
  return {
    x: ((clientX - r.left) / r.width) * W,
    y: ((clientY - r.top) / r.height) * H,
  };
}

function zoneAt(x, y) {
  for (const z of TOUCH_ZONES) {
    const dx = x - z.x;
    const dy = y - z.y;
    if (dx * dx + dy * dy <= (z.r + 16) * (z.r + 16)) return z.id;
  }
  // Fallback: holding a screen half steers that way.
  if (y > H * 0.45) return x < W / 2 ? 'left' : 'right';
  return null;
}

function refreshTouchHeld() {
  touchHeld.left = false;
  touchHeld.right = false;
  touchHeld.gas = false;
  touchHeld.brake = false;
  for (const z of activeTouches.values()) {
    if (z && touchHeld[z] !== undefined) touchHeld[z] = true;
  }
}

export function initInput(canvas) {
  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    ensureAudio();
    if (!e.repeat) presses.add(e.code);
    held.add(e.code);
  });
  window.addEventListener('keyup', (e) => held.delete(e.code));
  window.addEventListener('blur', () => held.clear());

  canvas.addEventListener('mousedown', (e) => {
    ensureAudio();
    const p = canvasPos(canvas, e.clientX, e.clientY);
    clicks.push(p);
  });

  canvas.addEventListener('touchstart', (e) => {
    e.preventDefault();
    ensureAudio();
    touchMode = true;
    for (const t of e.changedTouches) {
      const p = canvasPos(canvas, t.clientX, t.clientY);
      activeTouches.set(t.identifier, zoneAt(p.x, p.y));
    }
    refreshTouchHeld();
  }, { passive: false });
  canvas.addEventListener('touchmove', (e) => {
    e.preventDefault();
    for (const t of e.changedTouches) {
      const p = canvasPos(canvas, t.clientX, t.clientY);
      activeTouches.set(t.identifier, zoneAt(p.x, p.y));
    }
    refreshTouchHeld();
  }, { passive: false });
  const endTouch = (e) => {
    for (const t of e.changedTouches) activeTouches.delete(t.identifier);
    refreshTouchHeld();
  };
  canvas.addEventListener('touchend', endTouch);
  canvas.addEventListener('touchcancel', endTouch);
}

export function updateInput(dt) {
  const target = (touchHeld.right ? 1 : 0) - (touchHeld.left ? 1 : 0);
  const rate = target !== 0 ? TOUCH_STEER_ENGAGE : TOUCH_STEER_RELEASE;
  const step = rate * dt;
  if (touchSteer < target) touchSteer = Math.min(target, touchSteer + step);
  else if (touchSteer > target) touchSteer = Math.max(target, touchSteer - step);
}

// One-shot press: true exactly once per physical key press.
export function press(code) {
  if (presses.has(code)) {
    presses.delete(code);
    return true;
  }
  return false;
}

export function pressAny(codes) {
  for (const c of codes) if (press(c)) return true;
  return false;
}

export function consumeClick() {
  return clicks.length > 0 ? clicks.shift() : null;
}

export function isDown(...codes) {
  return codes.some((c) => held.has(c));
}

// The unified driving control. Touch drivers get auto-gas while racing:
// with no pedal touched the car still accelerates (thumbs are busy
// steering), BRK brakes, and the smoothed steer value drives.
export function gameControl(racing) {
  const keySteer = (isDown('ArrowRight', 'KeyD') ? 1 : 0) - (isDown('ArrowLeft', 'KeyA') ? 1 : 0);
  if (touchMode) {
    return {
      throttle: racing ? !touchHeld.brake : touchHeld.gas,
      brake: touchHeld.brake,
      steer: touchSteer,
      handbrake: false,
      touch: true,
    };
  }
  return {
    throttle: isDown('ArrowUp', 'KeyW'),
    brake: isDown('ArrowDown', 'KeyS'),
    steer: keySteer,
    handbrake: isDown('Space', 'ShiftLeft', 'ShiftRight'),
    touch: false,
  };
}

export function touchButtonsVisible() {
  return touchMode;
}

export function touchZoneState(id) {
  return !!touchHeld[id];
}

// Test hooks: let the headless driver pretend to be a thumb.
export function debugSetTouch(on) {
  touchMode = !!on;
}
export function debugTouchHold(id, on) {
  touchHeld[id] = !!on;
  if (on) touchMode = true;
}
