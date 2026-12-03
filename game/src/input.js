// input.js — keyboard and touch, unified. One job: turn fingers and keys
// into a steering value, gas/brake booleans, menu clicks and one-shot key
// presses. Touch steering is smoothed here (fast engage, faster release,
// faded at speed) and touch players get auto-gas from the race module.

import { W, H, TOUCH } from './config.js';

const STEER_KEYS_L = ['ArrowLeft', 'KeyA'];
const STEER_KEYS_R = ['ArrowRight', 'KeyD'];
const GAS_KEYS = ['ArrowUp', 'KeyW'];
const BRAKE_KEYS = ['ArrowDown', 'KeyS'];

// Canvas-space rectangles for the touch controls: steering in the bottom
// corners, pedals stacked just above them.
export function touchZones() {
  const m = TOUCH.margin, b = TOUCH.btn;
  return [
    { id: 'left', x: m, y: H - m - b, w: b, h: b, label: '◀' },
    { id: 'right', x: W - m - b, y: H - m - b, w: b, h: b, label: '▶' },
    { id: 'brake', x: m, y: H - m - b - 14 - TOUCH.pedalH, w: TOUCH.pedalW, h: TOUCH.pedalH, label: 'BRK' },
    { id: 'gas', x: W - m - TOUCH.pedalW, y: H - m - b - 14 - TOUCH.pedalH, w: TOUCH.pedalW, h: TOUCH.pedalH, label: 'GAS' },
  ];
}

export function createInput(canvas) {
  const keys = new Set();
  const pressed = [];
  const clicks = [];
  const zonePointers = new Map(); // pointerId -> zone id
  let touchMode = false;
  let steerTouch = 0;              // smoothed touch steering, -1..1

  const toCanvas = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (W / r.width), y: (e.clientY - r.top) * (H / r.height) };
  };
  const zoneAt = (x, y) => touchZones().find((z) => x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h) ?? null;

  window.addEventListener('keydown', (e) => {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) e.preventDefault();
    if (!e.repeat) pressed.push(e.code);
    keys.add(e.code);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());

  canvas.addEventListener('pointerdown', (e) => {
    const p = toCanvas(e);
    clicks.push(p);
    if (e.pointerType === 'touch' || e.pointerType === 'pen') touchMode = true;
    const z = zoneAt(p.x, p.y);
    if (z && touchMode) {
      zonePointers.set(e.pointerId, z.id);
      canvas.setPointerCapture?.(e.pointerId);
    }
  });
  const release = (e) => zonePointers.delete(e.pointerId);
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  const held = (list) => list.some((c) => keys.has(c));
  const zoneHeld = (id) => [...zonePointers.values()].includes(id);

  return {
    isTouchMode: () => touchMode,
    keyGas: () => held(GAS_KEYS),
    keyBrake: () => held(BRAKE_KEYS),
    touchGas: () => zoneHeld('gas'),
    touchBrake: () => zoneHeld('brake'),
    zoneHeld,

    // One-shot key presses since the last call (menus, pause, mute).
    consumePressed() {
      const out = pressed.slice();
      pressed.length = 0;
      return out;
    },
    // Pointer taps since the last call, in canvas coordinates (menus).
    consumeClicks() {
      const out = clicks.slice();
      clicks.length = 0;
      return out;
    },

    // The player's steering for this frame. Keyboard is instant; touch is
    // wound on at steerEngage/s and released at steerRelease/s, then faded
    // a touch at top speed so thumbs don't spin the car.
    playerSteer(dt, speedFrac) {
      const kb = (held(STEER_KEYS_R) ? 1 : 0) - (held(STEER_KEYS_L) ? 1 : 0);
      if (kb !== 0) {
        steerTouch = kb;
        return kb;
      }
      const target = (zoneHeld('right') ? 1 : 0) - (zoneHeld('left') ? 1 : 0);
      if (target !== 0) {
        const step = TOUCH.steerEngage * dt;
        steerTouch += Math.max(-step, Math.min(step, target - steerTouch));
      } else {
        const step = TOUCH.steerRelease * dt;
        steerTouch -= Math.max(-step, Math.min(step, steerTouch));
      }
      return steerTouch * (1 - TOUCH.speedFade * Math.min(1, Math.abs(speedFrac)));
    },
  };
}
