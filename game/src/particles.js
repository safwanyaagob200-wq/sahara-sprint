// particles.js — one pool for every transient effect: sand dust, drift
// smoke, bump sparks, rain spray, podium confetti and the rain itself.
// Particles live in world space (drawn over the track) or screen space
// (confetti over the podium). Skid marks are kept in their own fading list.

import { H, W } from './config.js';
import { mulberry32, range } from './random.js';

const MAX = 1100;
const pool = [];
const skids = [];
const MAX_SKIDS = 700;

export function resetParticles() {
  pool.length = 0;
  skids.length = 0;
  rain.length = 0;
}

function push(p) {
  if (pool.length >= MAX) pool.shift();
  pool.push(p);
}

export function spawnDust(x, y, rng, big = 1) {
  push({
    type: 'dust', space: 'world', x, y,
    vx: range(rng, -16, 16), vy: range(rng, -22, -4),
    life: 0, max: range(rng, 0.5, 0.95), size: range(rng, 7, 13) * big, rot: range(rng, 0, 6.28), vr: range(rng, -1, 1),
  });
}

export function spawnSmoke(x, y, rng) {
  push({
    type: 'smoke', space: 'world', x, y,
    vx: range(rng, -10, 10), vy: range(rng, -16, -4),
    life: 0, max: range(rng, 0.4, 0.75), size: range(rng, 6, 11), rot: range(rng, 0, 6.28), vr: range(rng, -2, 2),
  });
}

export function spawnSparks(x, y, rng, n = 7) {
  for (let i = 0; i < n; i++) {
    const a = range(rng, 0, Math.PI * 2);
    const sp = range(rng, 60, 210);
    push({
      type: 'spark', space: 'world', x, y,
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      life: 0, max: range(rng, 0.18, 0.4), size: range(rng, 1.6, 3), rot: 0, vr: 0,
    });
  }
}

export function spawnSpray(x, y, backAngle, rng, big = 1) {
  // A fan of droplets thrown backwards from a tyre on the wet road.
  for (let i = 0; i < 2; i++) {
    const a = backAngle + range(rng, -0.5, 0.5);
    const sp = range(rng, 50, 130) * big;
    push({
      type: 'spray', space: 'world', x, y,
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      life: 0, max: range(rng, 0.3, 0.55), size: range(rng, 2.6, 5.6), rot: 0, vr: 0,
    });
  }
}

export function spawnConfetti(rng, n = 26) {
  const colors = ['#ffc21f', '#ff5a3c', '#12b5a5', '#f5f2e8', '#ff4d8d', '#57e389'];
  for (let i = 0; i < n; i++) {
    push({
      type: 'confetti', space: 'screen',
      x: range(rng, 0, W), y: range(rng, -H * 0.4, -10),
      vx: range(rng, -24, 24), vy: range(rng, 55, 130),
      life: 0, max: range(rng, 2.6, 4.4), size: range(rng, 5, 9),
      rot: range(rng, 0, 6.28), vr: range(rng, -5, 5),
      color: colors[i % colors.length], sway: range(rng, 1, 3),
    });
  }
}

export function addSkid(x, y, angle, strength) {
  skids.push({ x, y, angle, life: 0, max: 7, strength });
  if (skids.length > MAX_SKIDS) skids.shift();
}

// --- rain: a fixed set of streaks recycled forever -------------------------

const rain = [];
export function initRain(seed) {
  rain.length = 0;
  const rng = mulberry32(seed);
  for (let i = 0; i < 150; i++) {
    rain.push({ x: range(rng, -40, W + 40), y: range(rng, -40, H + 40), len: range(rng, 13, 24), sp: range(rng, 620, 900) });
  }
}

export function updateParticles(dt) {
  for (let i = pool.length - 1; i >= 0; i--) {
    const p = pool[i];
    p.life += dt;
    if (p.life >= p.max) {
      pool.splice(i, 1);
      continue;
    }
    if (p.type === 'confetti') {
      p.x += (p.vx + Math.sin(p.life * p.sway * 2.4) * 26) * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
    } else if (p.type === 'spark') {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.92;
      p.vy *= 0.92;
    } else if (p.type === 'spray') {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 260 * dt; // droplets fall back to the road
    } else {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.985;
      p.vy *= 0.985;
      p.rot += p.vr * dt;
    }
  }
  for (let i = skids.length - 1; i >= 0; i--) {
    skids[i].life += dt;
    if (skids[i].life >= skids[i].max) skids.splice(i, 1);
  }
  // Rain falls with a slant, wrapping around the frame.
  for (const d of rain) {
    d.y += d.sp * dt;
    d.x -= d.sp * 0.22 * dt;
    if (d.y > H + 30) {
      d.y = -30;
      d.x += Math.random() * 60;
    }
    if (d.x < -50) d.x += W + 80;
  }
}

function fade(p) {
  return 1 - p.life / p.max;
}

export function drawSkids(ctx) {
  ctx.save();
  ctx.fillStyle = '#14100c';
  for (const s of skids) {
    const a = 0.34 * s.strength * (1 - s.life / s.max);
    if (a <= 0.01) continue;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(s.x, s.y);
    ctx.rotate(s.angle);
    ctx.fillRect(-7, -2.6, 14, 5.2);
    ctx.restore();
  }
  ctx.restore();
}

export function drawWorldParticles(ctx) {
  for (const p of pool) {
    if (p.space !== 'world') continue;
    const f = fade(p);
    if (p.type === 'dust') {
      ctx.save();
      ctx.globalAlpha = 0.42 * f;
      ctx.fillStyle = '#e8cf9a';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (1 + p.life * 1.6), 0, 6.29);
      ctx.fill();
      ctx.restore();
    } else if (p.type === 'smoke') {
      ctx.save();
      ctx.globalAlpha = 0.4 * f;
      ctx.fillStyle = '#cfd4da';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (1 + p.life * 1.8), 0, 6.29);
      ctx.fill();
      ctx.restore();
    } else if (p.type === 'spark') {
      ctx.save();
      ctx.globalAlpha = f;
      ctx.strokeStyle = '#ffcf4d';
      ctx.lineWidth = p.size;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
      ctx.stroke();
      ctx.restore();
    } else if (p.type === 'spray') {
      ctx.save();
      ctx.globalAlpha = 0.88 * f;
      ctx.fillStyle = '#cfe8ff';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, 6.29);
      ctx.fill();
      ctx.restore();
    }
  }
}

export function drawScreenParticles(ctx) {
  for (const p of pool) {
    if (p.space !== 'screen') continue;
    const f = fade(p);
    ctx.save();
    ctx.globalAlpha = Math.min(1, f * 1.6);
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.fillStyle = p.color;
    ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
    ctx.restore();
  }
}

export function drawRain(ctx) {
  if (rain.length === 0) return;
  ctx.save();
  ctx.strokeStyle = 'rgba(190, 220, 255, 0.55)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (const d of rain) {
    ctx.moveTo(d.x, d.y);
    ctx.lineTo(d.x - d.len * 0.22, d.y + d.len);
  }
  ctx.stroke();
  ctx.restore();
}

export function particleCount() {
  return pool.length;
}
