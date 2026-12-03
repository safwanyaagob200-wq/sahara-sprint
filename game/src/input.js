// Sahara Sprint — input: keyboard and touch, unified into one control
// object for the player car.
//
// Keyboard: arrows / WASD drive, P pauses, R restarts, M mutes, Enter
// confirms menus. Touch: the car auto-accelerates while racing, the big
// corner buttons steer (smoothed — quick to engage, quicker to release,
// with a gentle fade of lock at high speed) and GAS / BRK pedals work the
// longitudinal axis.

import { PHYS } from './config.js';

export class Input {
  constructor(canvas) {
    this.held = new Set();
    this.presses = [];
    this.touchMode = false;
    this.tLeft = false;
    this.tRight = false;
    this.tGas = false;
    this.tBrk = false;
    this.touchSteer = 0;

    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      if (!e.repeat) this.presses.push(e.code);
      this.held.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.held.delete(e.code));
    window.addEventListener('blur', () => this.held.clear());

    const enableTouch = () => {
      if (!this.touchMode) {
        this.touchMode = true;
        document.body.classList.add('touch');
      }
    };
    if (navigator.maxTouchPoints > 0 || 'ontouchstart' in window) enableTouch();
    window.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') enableTouch();
    }, { passive: true });

    canvas.addEventListener('pointerdown', () => this.presses.push('Tap'));

    this.bindButton('btn-left', (v) => { this.tLeft = v; });
    this.bindButton('btn-right', (v) => { this.tRight = v; });
    this.bindButton('btn-gas', (v) => { this.tGas = v; });
    this.bindButton('btn-brk', (v) => { this.tBrk = v; });
  }

  bindButton(id, set) {
    const el = document.getElementById(id);
    if (!el) return;
    const on = (e) => {
      e.preventDefault();
      this.touchMode = true;
      document.body.classList.add('touch');
      el.classList.add('held');
      try { el.setPointerCapture(e.pointerId); } catch { /* older engines */ }
      set(true);
    };
    const off = (e) => {
      e.preventDefault();
      el.classList.remove('held');
      set(false);
    };
    el.addEventListener('pointerdown', on);
    el.addEventListener('pointerup', off);
    el.addEventListener('pointercancel', off);
    el.addEventListener('lostpointercapture', () => { el.classList.remove('held'); set(false); });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  // Drain the queue of one-shot presses (menu keys, taps) for this frame.
  takePresses() {
    const p = this.presses;
    this.presses = [];
    return p;
  }

  // The player's driving control for this frame. speedFrac is |vf|/maxSpeed
  // of the player car, used for the touch high-speed steering fade.
  playerControl(dt, speedFrac, autoGas) {
    const keySteer = (this.held.has('ArrowRight') || this.held.has('KeyD') ? 1 : 0)
      - (this.held.has('ArrowLeft') || this.held.has('KeyA') ? 1 : 0);

    const target = (this.tRight ? 1 : 0) - (this.tLeft ? 1 : 0);
    const rate = target !== 0 ? 5.0 : 7.5; // engage / release, per second
    const step = rate * dt;
    if (this.touchSteer < target) this.touchSteer = Math.min(target, this.touchSteer + step);
    else if (this.touchSteer > target) this.touchSteer = Math.max(target, this.touchSteer - step);
    const touchSteer = this.touchSteer * (1 - 0.15 * Math.min(1, Math.abs(speedFrac)));

    const usingTouch = this.touchMode && (target !== 0 || Math.abs(this.touchSteer) > 0.01);
    const steer = usingTouch ? touchSteer : keySteer;

    let throttle = this.held.has('ArrowUp') || this.held.has('KeyW') ? 1 : 0;
    let brake = this.held.has('ArrowDown') || this.held.has('KeyS');
    if (this.touchMode) {
      if (autoGas || this.tGas) throttle = 1;
      if (this.tBrk) { brake = true; throttle = 0; }
    }
    return { steer, throttle, brake, touch: this.touchMode };
  }
}

export { PHYS as _PHYS_UNUSED }; // (tree-shaken away; keeps linters quiet)
