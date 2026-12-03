// Every hand on the wheel, merged into one input. The keyboard (arrows and
// WASD), the mouse (hold it down and the car steers toward the pointer) and a
// phone's touches — the on-screen buttons in index.html, and behind them a
// fallback: hold the left or right half of the canvas to steer that way. All of
// it lands in the same held-state and the same one-shot action flags, so
// nothing downstream ever asks which hand it was. The first genuine touch also
// raises touchActive, and main.js answers that with auto-gas and a smoothed
// steer for as long as touch is the hand that's driving.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_RESTART = 4;

const KEYMAP = {
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'gas', KeyW: 'gas',
  ArrowDown: 'brake', KeyS: 'brake',
};
const CONFIRM_KEYS = new Set(['Space', 'Enter']);
const PAUSE_KEYS = new Set(['KeyP', 'Escape']);
const RESTART_KEYS = new Set(['KeyR']);

export function createInput(canvas, toLogical) {
  const held = { left: false, right: false, gas: false, brake: false };
  const touchHeld = { left: false, right: false, gas: false, brake: false };
  // Fingers resting on the canvas itself, by pointer id: each one steers
  // toward whichever half of the screen it is holding.
  const canvasTouches = new Map();
  const pointer = { down: false, x: 0, y: 0, active: false };
  let actions = 0;
  let touchSeen = false;

  window.addEventListener('keydown', (event) => {
    const control = KEYMAP[event.code];
    if (control) held[control] = true;
    else if (CONFIRM_KEYS.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE_KEYS.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (RESTART_KEYS.has(event.code)) {
      if (!event.repeat) actions |= ACTION_RESTART;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    const control = KEYMAP[event.code];
    if (control) held[control] = false;
  });
  // If the tab loses focus mid-press, the keyup is never delivered: drop everything.
  window.addEventListener('blur', () => {
    for (const key of Object.keys(held)) held[key] = false;
    pointer.down = false;
    canvasTouches.clear();
  });

  // Which half of the canvas a client point is on, for hold-a-half steering.
  const canvasSide = (clientX) => {
    const rect = canvas.getBoundingClientRect();
    return clientX < rect.left + rect.width / 2 ? 'left' : 'right';
  };

  canvas.addEventListener('pointerdown', (event) => {
    actions |= ACTION_CONFIRM;
    if (event.pointerType === 'touch') {
      // A finger on the canvas steers by halves; it is never the mouse driver.
      touchSeen = true;
      canvasTouches.set(event.pointerId, canvasSide(event.clientX));
      return;
    }
    const point = toLogical(event.clientX, event.clientY);
    pointer.down = true;
    pointer.active = true;
    pointer.x = point.x;
    pointer.y = point.y;
  });
  canvas.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'touch') {
      if (canvasTouches.has(event.pointerId)) {
        canvasTouches.set(event.pointerId, canvasSide(event.clientX));
      }
      return;
    }
    if (!pointer.active) return;
    const point = toLogical(event.clientX, event.clientY);
    pointer.x = point.x;
    pointer.y = point.y;
  });
  const releasePointer = (event) => {
    if (event.pointerType === 'touch') {
      canvasTouches.delete(event.pointerId);
      return;
    }
    pointer.down = false;
  };
  canvas.addEventListener('pointerup', releasePointer);
  canvas.addEventListener('pointercancel', releasePointer);
  canvas.addEventListener('pointerleave', releasePointer);

  // The four touch buttons: a press holds its control, letting go releases it.
  for (const button of document.querySelectorAll('.touch')) {
    const control = button.getAttribute('data-control');
    if (!control) continue;
    const press = (event) => {
      event.preventDefault();
      if (event.pointerType === 'touch') touchSeen = true;
      touchHeld[control] = true;
      button.classList.add('on');
    };
    const release = () => {
      touchHeld[control] = false;
      button.classList.remove('on');
    };
    button.addEventListener('pointerdown', press);
    button.addEventListener('pointerup', release);
    button.addEventListener('pointercancel', release);
    button.addEventListener('pointerleave', release);
    button.addEventListener('contextmenu', (event) => event.preventDefault());
  }

  return {
    /** The driving controls as they stand: steer -1..1, throttle and brake 0..1. */
    controls() {
      let canvasLeft = false;
      let canvasRight = false;
      for (const side of canvasTouches.values()) {
        if (side === 'left') canvasLeft = true;
        else canvasRight = true;
      }
      return {
        steer: ((held.right || touchHeld.right || canvasRight) ? 1 : 0)
          - ((held.left || touchHeld.left || canvasLeft) ? 1 : 0),
        throttle: held.gas || touchHeld.gas ? 1 : 0,
        brake: held.brake || touchHeld.brake ? 1 : 0,
      };
    },
    /** The mouse, in logical coordinates, for steer-toward-the-pointer driving. */
    pointer,
    /** True while any touch input is driving (a button, or a held canvas half). */
    touchDriving() {
      return canvasTouches.size > 0
        || touchHeld.left || touchHeld.right || touchHeld.gas || touchHeld.brake;
    },
    /** True from the first real touch on: touch is the active hand. */
    touchActive() {
      return touchSeen;
    },
    /** The one-shot presses since the last call, as ACTION_* flags; clears them. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
