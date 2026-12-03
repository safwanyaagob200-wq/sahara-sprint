// Sahara Sprint — particles and weather: dust, spray, tyre smoke,
// bump sparks, boost streaks, podium confetti, animated rain and the
// fading skid-mark layer. One pooled system, seeded where it matters.

import { VIEW_H, VIEW_W } from './config.js';
import { makeRng, range } from './random.js';

const MAX_PARTICLES = 900;

export class Particles {
  constructor() {
    this.list = [];
  }

  spawn(p) {
    if (this.list.length >= MAX_PARTICLES) this.list.shift();
    this.list.push(p);
  }

  dust(x, y, vx, vy, wet) {
    const n = wet ? 2 : 3;
    for (let i = 0; i < n; i++) {
      this.spawn({
        type: wet ? 'spray' : 'dust',
        x: x + range(Math.random, -5, 5), y: y + range(Math.random, -5, 5),
        vx: vx * 0.25 + range(Math.random, -16, 16), vy: vy * 0.25 + range(Math.random, -16, 16),
        life: 0, max: range(Math.random, 0.35, 0.8),
        size: range(Math.random, 3, wet ? 6 : 9),
      });
    }
  }

  smoke(x, y, vx, vy) {
    this.spawn({
      type: 'smoke',
      x, y,
      vx: vx * 0.2 + range(Math.random, -10, 10), vy: vy * 0.2 + range(Math.random, -14, 4),
      life: 0, max: range(Math.random, 0.4, 0.85),
      size: range(Math.random, 5, 10),
    });
  }

  sparks(x, y, hard) {
    const n = hard ? 14 : 7;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = range(Math.random, 60, hard ? 300 : 190);
      this.spawn({
        type: 'spark',
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: 0, max: range(Math.random, 0.12, 0.34),
        size: range(Math.random, 1.4, 2.6),
      });
    }
  }

  streak(x, y, ang) {
    this.spawn({
      type: 'streak',
      x: x - Math.cos(ang) * 20, y: y - Math.sin(ang) * 20,
      vx: -Math.cos(ang) * 60, vy: -Math.sin(ang) * 60,
      life: 0, max: 0.22, size: range(Math.random, 14, 30), ang,
    });
  }

  confetti(x, y, rng) {
    const colors = ['#f2b52e', '#d8404f', '#39c2d7', '#7ac74f', '#f5f0e6', '#e8762c'];
    for (let i = 0; i < 26; i++) {
      this.spawn({
        type: 'confetti',
        x: x + range(rng, -130, 130), y: y + range(rng, -30, 10),
        vx: range(rng, -26, 26), vy: range(rng, 24, 70),
        life: 0, max: range(rng, 1.6, 3.2),
        size: range(rng, 4, 8), rot: range(rng, 0, 6.28), vr: range(rng, -5, 5),
        color: colors[Math.floor(rng() * colors.length)],
      });
    }
  }

  update(dt) {
    const list = this.list;
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i];
      p.life += dt;
      if (p.life >= p.max) {
        list.splice(i, 1);
        continue;
      }
      if (p.type === 'spark') p.vy += 420 * dt;
      if (p.type === 'confetti') {
        p.vx += Math.sin((p.life + p.rot) * 5) * 22 * dt;
        p.rot += p.vr * dt;
      }
      if (p.type === 'spray') p.vy += 150 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  draw(ctx) {
    for (const p of this.list) {
      const t = p.life / p.max;
      const alpha = t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85;
      if (p.type === 'dust') {
        ctx.globalAlpha = alpha * 0.34;
        ctx.fillStyle = '#c8a468';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1 + t * 1.6), 0, 6.29);
        ctx.fill();
      } else if (p.type === 'spray') {
        ctx.globalAlpha = alpha * 0.55;
        ctx.fillStyle = '#bcd6f2';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1 - t * 0.4), 0, 6.29);
        ctx.fill();
      } else if (p.type === 'smoke') {
        ctx.globalAlpha = alpha * 0.4;
        ctx.fillStyle = '#c9ccd4';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1 + t * 2.1), 0, 6.29);
        ctx.fill();
      } else if (p.type === 'spark') {
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = '#ffd76a';
        ctx.lineWidth = p.size;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
        ctx.stroke();
      } else if (p.type === 'streak') {
        ctx.globalAlpha = alpha * 0.5;
        ctx.strokeStyle = '#ffe9a8';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - Math.cos(p.ang) * p.size, p.y - Math.sin(p.ang) * p.size);
        ctx.stroke();
      } else if (p.type === 'confetti') {
        ctx.globalAlpha = Math.min(1, alpha * 1.6);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
  }
}

// Animated rain: two layers of diagonal streaks wrapping the screen,
// plus occasional splash rings. Deterministic in structure, driven by
// elapsed time so live play and staged scenes both look alive.
export function makeRain(seed) {
  const rng = makeRng(seed);
  const drops = [];
  for (let i = 0; i < 150; i++) {
    drops.push({ x: rng() * VIEW_W, y: rng() * VIEW_H, s: 340 + rng() * 320, l: 11 + rng() * 13 });
  }
  let time = 0;
  return {
    update(dt) { time += dt; },
    draw(ctx) {
      ctx.save();
      ctx.strokeStyle = 'rgba(174, 200, 232, 0.5)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (const d of drops) {
        const y = (d.y + time * d.s) % (VIEW_H + 40) - 20;
        const x = d.x + (y - d.y) * 0.18;
        ctx.moveTo(x, y);
        ctx.lineTo(x - d.l * 0.18, y + d.l);
      }
      ctx.stroke();
      ctx.restore();
    },
  };
}

// Fading skid marks on their own transparent layer, composited over the
// backdrop: stamps accumulate, a slow destination-out fade clears them.
export function makeSkidLayer() {
  const canvas = document.createElement('canvas');
  canvas.width = VIEW_W;
  canvas.height = VIEW_H;
  const ctx = canvas.getContext('2d');
  return {
    canvas,
    stamp(x, y, ang, strength) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang);
      ctx.globalAlpha = 0.16 * strength;
      ctx.fillStyle = '#101216';
      ctx.beginPath();
      ctx.ellipse(0, 0, 7.5, 3.4, 0, 0, 6.29);
      ctx.fill();
      ctx.restore();
    },
    fade() {
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.globalAlpha = 0.012;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      ctx.restore();
    },
    clear() {
      ctx.clearRect(0, 0, VIEW_W, VIEW_H);
    },
  };
}
