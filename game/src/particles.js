// particles.js — every transient visual effect in one system:
// dust kicked up in the sand, tyre smoke on hard drifts, spark flashes
// on car-to-car contact, the fading skid marks cars lay down, speed
// streaks behind fast cars, and the confetti that rains on the podium.
//
// Particles are plain objects in a flat list, updated with the fixed
// step and drawn by render.js through the draw helpers exported here.
// Skid marks live in their own capped list of short segments.

import { clamp, randRange } from './random.js';

export function createParticles() {
  return {
    list: [], // dust / smoke / sparks / streaks / confetti
    skids: [], // {x1,y1,x2,y2,life} segments, newest last
  };
}

const MAX_PARTICLES = 900;
const MAX_SKIDS = 420;

function push(sys, p) {
  if (sys.list.length >= MAX_PARTICLES) sys.list.shift();
  sys.list.push(p);
}

// Tan dust burst, used when a car runs wide into the sand.
export function emitDust(sys, rng, x, y, strength) {
  const n = Math.round(2 * strength) + (rng() < 0.5 ? 1 : 0);
  for (let i = 0; i < n; i++) {
    push(sys, {
      kind: 'dust',
      x: x + randRange(rng, -7, 7),
      y: y + randRange(rng, -7, 7),
      vx: randRange(rng, -26, 26),
      vy: randRange(rng, -34, -6),
      size: randRange(rng, 4, 9) * (0.7 + strength * 0.5),
      grow: randRange(rng, 9, 17),
      life: 0,
      ttl: randRange(rng, 0.45, 0.95),
      alpha: 0.34,
    });
  }
}

// Pale grey smoke from tyres at big drift angles.
export function emitSmoke(sys, rng, x, y, strength) {
  push(sys, {
    kind: 'smoke',
    x: x + randRange(rng, -5, 5),
    y: y + randRange(rng, -5, 5),
    vx: randRange(rng, -12, 12),
    vy: randRange(rng, -20, -8),
    size: randRange(rng, 3.5, 6.5),
    grow: randRange(rng, 10, 16),
    life: 0,
    ttl: randRange(rng, 0.4, 0.8),
    alpha: 0.3 * strength + 0.12,
  });
}

// Bright spark flash at a contact point.
export function emitSparks(sys, rng, x, y, strength) {
  const n = 5 + Math.round(strength * 6);
  for (let i = 0; i < n; i++) {
    const a = rng() * Math.PI * 2;
    const sp = randRange(rng, 40, 150) * (0.6 + strength * 0.6);
    push(sys, {
      kind: 'spark',
      x, y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      size: randRange(rng, 1.2, 2.4),
      grow: 0,
      life: 0,
      ttl: randRange(rng, 0.14, 0.3),
      alpha: 1,
    });
  }
}

// A short translucent streak trailing a fast car, so stills feel fast.
export function emitStreak(sys, rng, x, y, vx, vy) {
  push(sys, {
    kind: 'streak',
    x, y,
    vx: vx * 0.12,
    vy: vy * 0.12,
    size: randRange(rng, 12, 22),
    grow: 0,
    life: 0,
    ttl: 0.22,
    alpha: 0.16,
    angle: Math.atan2(vy, vx),
  });
}

// Colourful confetti for the podium celebration.
export function emitConfetti(sys, rng, x, y, colors) {
  for (let i = 0; i < 3; i++) {
    push(sys, {
      kind: 'confetti',
      x: x + randRange(rng, -30, 30),
      y,
      vx: randRange(rng, -24, 24),
      vy: randRange(rng, 12, 46),
      size: randRange(rng, 3, 6),
      grow: 0,
      life: 0,
      ttl: randRange(rng, 1.6, 3.1),
      alpha: 1,
      color: colors[Math.floor(rng() * colors.length)],
      spin: randRange(rng, -6, 6),
      rot: rng() * Math.PI,
    });
  }
}

// Record a skid segment between a tyre's last and current position.
export function addSkid(sys, x1, y1, x2, y2, strength) {
  sys.skids.push({ x1, y1, x2, y2, life: 0, ttl: 5.5, alpha: 0.28 * strength });
  if (sys.skids.length > MAX_SKIDS) sys.skids.splice(0, sys.skids.length - MAX_SKIDS);
}

// Advance every effect by dt seconds.
export function updateParticles(sys, dt) {
  const list = sys.list;
  for (let i = list.length - 1; i >= 0; i--) {
    const p = list[i];
    p.life += dt;
    if (p.life >= p.ttl) {
      list.splice(i, 1);
      continue;
    }
    if (p.kind === 'confetti') {
      p.vy += 26 * dt; // gentle gravity, fluttering fall
      p.vx *= 1 - 1.6 * dt;
      p.rot += p.spin * dt;
    } else if (p.kind === 'spark') {
      p.vx *= 1 - 3.2 * dt;
      p.vy *= 1 - 3.2 * dt;
    } else {
      p.vy -= 4 * dt; // dust and smoke drift up slightly
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.size += p.grow * dt;
  }
  const skids = sys.skids;
  for (let i = skids.length - 1; i >= 0; i--) {
    skids[i].life += dt;
    if (skids[i].life >= skids[i].ttl) skids.splice(i, 1);
  }
}

// Fade factor 0..1 for a particle's age (in fast, out slow).
export function fadeOf(p) {
  const t = p.life / p.ttl;
  return clamp(t < 0.18 ? t / 0.18 : 1 - (t - 0.18) / 0.82, 0, 1);
}
