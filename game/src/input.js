// input.js — everything the player can press. Keyboard (arrows and WASD)
// and on-screen touch buttons feed one control shape, { gas, brake,
// steer }, so the physics never asks where a command came from. Touch gets
// two extras the spec calls for: the car accelerates on its own while a
// race is running, and its steering is smoothed — a fingertip is a blunt
// instrument next to a key, so the wheel eases in and out instead of
// snapping, and fades a little at speed to keep the car calm.

const TOUCH_ENGAGE = 5.0;  // steering units per second toward a held button
const TOUCH_RELEASE = 7.5; // and back to centre when it is let go
const TOUCH_SPEED_FADE = 0.15;

export class Input {
  constructor(doc) {
    this.keys = new Set();
    this.pressed = new Set(); // codes that went down since the last consume
    this.touchMode = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    this.touch = { left: false, right: false, gas: false, brake: false };
    this.touchSteer = 0;
    this.listeners = [];

    doc.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      if (!e.repeat) this.pressed.add(e.code);
      this.keys.add(e.code);
    });
    doc.addEventListener('keyup', (e) => this.keys.delete(e.code));
    doc.addEventListener('touchstart', () => { this.touchMode = true; }, { passive: true });
  }

  // Wire one on-screen button to a touch flag. Pointer events cover both
  // fingers and test tooling; the flag follows the press exactly.
  bindButton(el, flag) {
    if (!el) return;
    const on = (e) => { e.preventDefault(); this.touchMode = true; this.touch[flag] = true; el.classList.add('held'); };
    const off = (e) => { e.preventDefault(); this.touch[flag] = false; el.classList.remove('held'); };
    el.addEventListener('pointerdown', on);
    el.addEventListener('pointerup', off);
    el.addEventListener('pointerleave', off);
    el.addEventListener('pointercancel', off);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  // Did this code go down since the last frame that asked? Consumes it.
  wasPressed(code) {
    const hit = this.pressed.has(code);
    if (hit) this.pressed.delete(code);
    return hit;
  }

  anyPressed() {
    const hit = this.pressed.size > 0;
    this.pressed.clear();
    return hit;
  }

  // The player's control for this step. autoGas is the touch mode's gift:
  // while a race runs, a touch player rolls without holding a pedal.
  control(dt, speedRatio, autoGas) {
    const k = this.keys;
    let steer = 0;
    if (k.has('ArrowLeft') || k.has('KeyA')) steer -= 1;
    if (k.has('ArrowRight') || k.has('KeyD')) steer += 1;

    if (this.touch.left || this.touch.right) {
      const target = (this.touch.right ? 1 : 0) - (this.touch.left ? 1 : 0);
      const rate = target !== 0 ? TOUCH_ENGAGE : TOUCH_RELEASE;
      const step = rate * dt;
      this.touchSteer += Math.max(-step, Math.min(step, target - this.touchSteer));
    } else if (this.touchSteer !== 0) {
      const step = TOUCH_RELEASE * dt;
      this.touchSteer = Math.abs(this.touchSteer) <= step ? 0 : this.touchSteer - Math.sign(this.touchSteer) * step;
    }
    if (this.touchSteer !== 0) {
      steer = this.touchSteer * (1 - TOUCH_SPEED_FADE * speedRatio);
    }

    const gas = k.has('ArrowUp') || k.has('KeyW') || this.touch.gas || (autoGas && this.touchMode);
    const brake = k.has('ArrowDown') || k.has('KeyS') || this.touch.brake;
    return { gas, brake, steer };
  }
}
