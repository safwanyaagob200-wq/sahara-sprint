// particles.js — one pooled particle system for dust, tyre smoke, rain
// spray, boost sparks and podium confetti. Particles are plain objects in
// a fixed pool so a busy frame never allocates.

const MAX = 900;

export function createParticles() {
  const pool = [];
  for (let i = 0; i < MAX; i++) {
    pool.push({
      alive: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1,
      size: 2, color: '#ffffff', gravity: 0, drag: 0, shape: 'dot',
      rot: 0, vr: 0, alpha: 1,
    });
  }
  let cursor = 0;

  function spawn(props) {
    const p = pool[cursor];
    cursor = (cursor + 1) % MAX;
    Object.assign(p, {
      alive: true, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1,
      size: 2, color: '#ffffff', gravity: 0, drag: 0, shape: 'dot',
      rot: 0, vr: 0, alpha: 1,
    }, props);
    p.maxLife = props.maxLife || p.maxLife;
    return p;
  }

  function dust(x, y, rng, tint) {
    spawn({
      x, y,
      vx: (rng() - 0.5) * 36, vy: (rng() - 0.5) * 36 - 8,
      maxLife: 0.55 + rng() * 0.5,
      size: 3 + rng() * 6,
      color: tint, alpha: 0.5, drag: 1.6,
    });
  }

  function smoke(x, y, rng) {
    spawn({
      x, y,
      vx: (rng() - 0.5) * 22, vy: (rng() - 0.5) * 22 - 12,
      maxLife: 0.5 + rng() * 0.45,
      size: 4 + rng() * 7,
      color: '#e8e8ec', alpha: 0.55, drag: 1.4,
    });
  }

  function spray(x, y, ang, rng) {
    const back = ang + Math.PI;
    spawn({
      x, y,
      vx: Math.cos(back) * (40 + rng() * 60) + (rng() - 0.5) * 30,
      vy: Math.sin(back) * (40 + rng() * 60) + (rng() - 0.5) * 30,
      maxLife: 0.3 + rng() * 0.3,
      size: 1.5 + rng() * 2.5,
      color: '#bcd8e8', alpha: 0.7, gravity: 130, drag: 0.6,
    });
  }

  function spark(x, y, rng) {
    const a = rng() * Math.PI * 2;
    const sp = 40 + rng() * 120;
    spawn({
      x, y,
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      maxLife: 0.16 + rng() * 0.2,
      size: 1.4 + rng() * 1.4,
      color: rng() < 0.5 ? '#ffd76a' : '#ff9a3c', alpha: 0.95, drag: 2.2,
    });
  }

  function confetti(x, y, rng) {
    const colors = ['#e8b13a', '#39c2d7', '#e58bb1', '#3fae5a', '#f2f2f2', '#b8452e'];
    spawn({
      x, y,
      vx: (rng() - 0.5) * 130, vy: -40 - rng() * 130,
      maxLife: 2.2 + rng() * 1.6,
      size: 4 + rng() * 5,
      color: colors[Math.floor(rng() * colors.length)],
      alpha: 1, gravity: 150, drag: 0.7,
      shape: 'rect', rot: rng() * Math.PI, vr: (rng() - 0.5) * 11,
    });
  }

  function update(dt) {
    for (const p of pool) {
      if (!p.alive) continue;
      p.life += dt;
      if (p.life >= p.maxLife) { p.alive = false; continue; }
      p.vy += p.gravity * dt;
      if (p.drag) {
        const d = Math.exp(-p.drag * dt);
        p.vx *= d;
        p.vy *= d;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
    }
  }

  function draw(ctx) {
    for (const p of pool) {
      if (!p.alive) continue;
      const fade = 1 - p.life / p.maxLife;
      ctx.globalAlpha = p.alpha * fade;
      ctx.fillStyle = p.color;
      if (p.shape === 'rect') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        ctx.restore();
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.5 + fade * 0.5), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  function clear() {
    for (const p of pool) p.alive = false;
  }

  return { spawn, dust, smoke, spray, spark, confetti, update, draw, clear };
}
