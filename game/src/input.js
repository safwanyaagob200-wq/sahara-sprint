// input.js — keyboard and touch controls, read as one plain state object
// the physics step consumes. Keyboard: arrows / WASD, Space boost,
// Shift handbrake (drift), P pause, R restart, M mute, Enter confirm.

export function createInput() {
  const keys = new Set();
  const touch = { steer: 0, throttle: 0, brake: false, boost: false };
  const state = {
    steer: 0,
    throttle: 0,
    brake: false,
    handbrake: false,
    boost: false,
    confirm: false,
    pause: false,
    restart: false,
    muted: false,
    anyKey: false,
    touchMode: false,
  };

  const down = (e) => {
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) {
      e.preventDefault();
    }
    keys.add(k);
    state.anyKey = true;
    if (k === 'enter') state.confirm = true;
    if (k === 'p') state.pause = true;
    if (k === 'r') state.restart = true;
    if (k === 'm') state.muted = !state.muted;
  };
  const up = (e) => {
    keys.delete(e.key.toLowerCase());
  };
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
  window.addEventListener('blur', () => keys.clear());

  const has = (...names) => names.some((n) => keys.has(n));

  // Touch zones are registered by main.js once the canvas exists: left and
  // right thirds steer, and on-screen buttons cover boost and brake.
  function bindTouch(canvas, buttons) {
    const setFromEvent = (e) => {
      state.touchMode = true;
      touch.steer = 0;
      touch.throttle = 0;
      touch.brake = false;
      for (const t of e.touches) {
        const x = t.clientX;
        const y = t.clientY;
        let onButton = false;
        for (const b of buttons) {
          if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
            if (b.id === 'boost') touch.boost = true;
            if (b.id === 'brake') touch.brake = true;
            if (b.id === 'gas') touch.throttle = 1;
            onButton = true;
          }
        }
        if (!onButton) {
          const w = window.innerWidth;
          if (x < w * 0.38) touch.steer = -1;
          else if (x > w * 0.62) touch.steer = 1;
          touch.throttle = 1; // auto-gas while a steering thumb is down
        }
      }
      if (e.touches.length === 0) touch.boost = false;
    };
    canvas.addEventListener('touchstart', setFromEvent, { passive: false });
    canvas.addEventListener('touchmove', setFromEvent, { passive: false });
    canvas.addEventListener('touchend', setFromEvent, { passive: false });
    canvas.addEventListener('touchcancel', setFromEvent, { passive: false });
  }

  // Sample the live control state (call once per frame).
  function poll() {
    let steer = 0;
    if (has('arrowleft', 'a')) steer -= 1;
    if (has('arrowright', 'd')) steer += 1;
    if (touch.steer !== 0) steer = touch.steer;
    state.steer = steer;
    state.throttle = has('arrowup', 'w') ? 1 : touch.throttle;
    state.brake = has('arrowdown', 's') || touch.brake;
    state.handbrake = has('shift');
    state.boost = has(' ') || touch.boost;
    return state;
  }

  // One-shot flags are consumed by the caller each frame.
  function take(name) {
    const v = state[name];
    state[name] = false;
    return v;
  }

  return { state, poll, take, bindTouch };
}
