// Sahara Sprint — input: keyboard, mouse and the touch control deck.
// Touch steering is smoothed (fast engage, faster release, a gentle
// high-speed fade) and touch races auto-gas unless the brake is held,
// per the game's long-standing mobile behaviour.

import { VIEW_H, VIEW_W } from './config.js';
import { clamp } from './random.js';

export const TOUCH_BUTTONS = {
  left: { x: 22, y: VIEW_H - 130, w: 104, h: 104, label: '◀' },
  right: { x: 142, y: VIEW_H - 130, w: 104, h: 104, label: '▶' },
  brake: { x: VIEW_W - 268, y: VIEW_H - 130, w: 104, h: 104, label: 'BRK' },
  gas: { x: VIEW_W - 148, y: VIEW_H - 170, w: 126, h: 144, label: 'GAS' },
  boost: { x: VIEW_W - 132, y: VIEW_H - 292, w: 92, h: 92, label: 'BOOST' },
};

const KEYMAP = {
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  Space: 'boost',
  Enter: 'confirm', KeyP: 'pause', KeyR: 'restart', KeyM: 'mute',
  Escape: 'back',
};

export function createInput(canvas) {
  const held = new Set();
  const pressedQueue = [];
  const clicks = [];
  const touches = new Map(); // pointerId -> button name
  let touchMode = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  let steerSmooth = 0;

  function canvasPos(ev) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((ev.clientX - rect.left) / rect.width) * VIEW_W,
      y: ((ev.clientY - rect.top) / rect.height) * VIEW_H,
    };
  }

  function buttonAt(x, y) {
    for (const [name, b] of Object.entries(TOUCH_BUTTONS)) {
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return name;
    }
    return null;
  }

  window.addEventListener('keydown', (ev) => {
    const name = KEYMAP[ev.code];
    if (name) {
      if (!held.has(name)) pressedQueue.push(name);
      held.add(name);
      if (['left', 'right', 'up', 'down', 'boost'].includes(name)) ev.preventDefault();
    }
  });
  window.addEventListener('keyup', (ev) => {
    const name = KEYMAP[ev.code];
    if (name) held.delete(name);
  });
  window.addEventListener('blur', () => held.clear());

  canvas.addEventListener('pointerdown', (ev) => {
    const p = canvasPos(ev);
    if (ev.pointerType === 'touch' || ev.pointerType === 'pen') {
      touchMode = true;
      const btn = buttonAt(p.x, p.y);
      if (btn) {
        touches.set(ev.pointerId, btn);
        canvas.setPointerCapture?.(ev.pointerId);
      } else {
        clicks.push(p); // taps elsewhere act as confirm
        pressedQueue.push('confirm');
      }
    } else {
      clicks.push(p);
      pressedQueue.push('confirm');
    }
  });
  canvas.addEventListener('pointermove', (ev) => {
    if (!touches.has(ev.pointerId)) return;
    const p = canvasPos(ev);
    const btn = buttonAt(p.x, p.y);
    if (btn) touches.set(ev.pointerId, btn);
    else touches.delete(ev.pointerId);
  });
  const release = (ev) => touches.delete(ev.pointerId);
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  function touchHeld(name) {
    for (const v of touches.values()) if (v === name) return true;
    return false;
  }

  return {
    get touchMode() { return touchMode; },
    get clicks() { return clicks; },
    // Consume one queued edge-press ('confirm', 'pause', ...), if any.
    take(name) {
      const i = pressedQueue.indexOf(name);
      if (i < 0) return false;
      pressedQueue.splice(i, 1);
      return true;
    },
    takeAny() { return pressedQueue.shift() ?? null; },
    clearPresses() { pressedQueue.length = 0; },
    buttonHeld: touchHeld,
    // Current control axes. In touch mode the throttle auto-gases.
    axes(dt, speedRatio, racing) {
      let steer = 0;
      if (held.has('left') || touchHeld('left')) steer -= 1;
      if (held.has('right') || touchHeld('right')) steer += 1;
      let throttle = held.has('up') || touchHeld('gas') ? 1 : 0;
      let brake = held.has('down') || touchHeld('brake') ? 1 : 0;
      if (touchMode && racing && !brake) throttle = 1; // auto-gas
      const boost = held.has('boost') || touchHeld('boost');

      // Touch steering smoothing: engage 5.0/s, release 7.5/s, and a
      // 0.15 authority fade at top speed. Keyboard steering is instant.
      if (touchMode && !held.has('left') && !held.has('right')) {
        const target = steer * (1 - 0.15 * clamp(speedRatio, 0, 1));
        const rate = steer !== 0 ? 5.0 : 7.5;
        const step = rate * dt;
        steerSmooth += clamp(target - steerSmooth, -step, step);
        steer = steerSmooth;
      } else {
        steerSmooth = steer;
      }
      return { steer, throttle, brake, boost };
    },
  };
}
