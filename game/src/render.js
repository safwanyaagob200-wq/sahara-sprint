// Everything that reaches the eye. The desert and the circuit never change, so
// they are painted once onto an offscreen canvas; each frame then layers the
// skid marks, the dust, the cars and the panels over that picture. The HUD is
// placed to keep the asphalt clear — lap and position top-left, times
// top-right, the speed big at bottom-right — because the race is the picture
// and the numbers are only its frame.
import { CAR, FIELD, FONT, GAME, PALETTE } from './config.js';
import { createSeededRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_RACE = 'race';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_FINISH = 'finish';

export function formatTime(seconds) {
  if (!seconds || seconds <= 0) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(1)}`;
}

function ordinal(n) {
  return n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const background = paintBackground();
  const skids = [];
  const dust = [];

  function paintBackground() {
    const off = document.createElement('canvas');
    off.width = FIELD.width;
    off.height = FIELD.height;
    const g = off.getContext('2d');
    const rng = createSeededRandom(987123);

    // Sand first: a warm gradient, soft tonal blotches, a breath of speckle.
    const grad = g.createLinearGradient(0, 0, FIELD.width, FIELD.height);
    grad.addColorStop(0, PALETTE.sandLight);
    grad.addColorStop(0.55, PALETTE.sand);
    grad.addColorStop(1, PALETTE.sandDark);
    g.fillStyle = grad;
    g.fillRect(0, 0, FIELD.width, FIELD.height);
    for (let i = 0; i < 110; i += 1) {
      const x = rng.range(0, FIELD.width);
      const y = rng.range(0, FIELD.height);
      const r = rng.range(40, 130);
      const blob = g.createRadialGradient(x, y, 0, x, y, r);
      const tone = rng.chance(0.5) ? '255, 230, 170' : '160, 116, 52';
      blob.addColorStop(0, `rgba(${tone}, ${rng.range(0.04, 0.1)})`);
      blob.addColorStop(1, `rgba(${tone}, 0)`);
      g.fillStyle = blob;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    // Dune ridges: long soft arcs wherever the desert is empty.
    g.strokeStyle = PALETTE.duneShade;
    g.lineCap = 'round';
    for (let i = 0; i < 9; i += 1) {
      const x = rng.range(-60, FIELD.width);
      const y = rng.range(-40, FIELD.height);
      const r = rng.range(90, 260);
      const a0 = rng.range(0, Math.PI * 2);
      g.lineWidth = rng.range(9, 20);
      g.beginPath();
      g.arc(x, y, r, a0, a0 + rng.range(0.5, 1.3));
      g.stroke();
    }
    for (let i = 0; i < 1000; i += 1) {
      g.fillStyle = `rgba(120, 84, 34, ${rng.range(0.03, 0.09)})`;
      g.fillRect(rng.range(0, FIELD.width), rng.range(0, FIELD.height), 2.2, 2.2);
    }
    return off;
  }

  function paintTrack(g, track) {
    const samples = track.samples;
    const path = () => {
      g.beginPath();
      samples.forEach((sample, i) => {
        if (i === 0) g.moveTo(sample.x, sample.y);
        else g.lineTo(sample.x, sample.y);
      });
      g.closePath();
    };
    // The oasis goes down before the road, so the asphalt crosses its shore cleanly.
    const oasis = track.oasis;
    g.fillStyle = '#ecd29a';
    g.beginPath();
    g.ellipse(oasis.x, oasis.y, oasis.rx + 13, oasis.ry + 11, 0, 0, Math.PI * 2);
    g.fill();
    const water = g.createRadialGradient(oasis.x - 24, oasis.y - 14, 8, oasis.x, oasis.y, oasis.rx);
    water.addColorStop(0, PALETTE.oasis);
    water.addColorStop(1, PALETTE.oasisDeep);
    g.fillStyle = water;
    g.beginPath();
    g.ellipse(oasis.x, oasis.y, oasis.rx, oasis.ry, 0, 0, Math.PI * 2);
    g.fill();

    // Kerbs: a red-and-white band wider than the road, in alternating chunks.
    const chunk = 7;
    g.lineJoin = 'round';
    g.lineCap = 'round';
    for (let i = 0; i < samples.length; i += chunk) {
      g.strokeStyle = Math.floor(i / chunk) % 2 === 0 ? PALETTE.kerbRed : PALETTE.kerbWhite;
      g.lineWidth = track.halfWidth * 2 + 13;
      g.beginPath();
      const from = samples[(i + samples.length - 1) % samples.length];
      g.moveTo(from.x, from.y);
      for (let j = 0; j <= chunk; j += 1) {
        const sample = samples[(i + j) % samples.length];
        g.lineTo(sample.x, sample.y);
      }
      g.stroke();
    }
    // Asphalt, then its two edge lines.
    g.strokeStyle = PALETTE.asphalt;
    g.lineWidth = track.halfWidth * 2;
    path();
    g.stroke();
    for (const side of [-1, 1]) {
      g.strokeStyle = PALETTE.asphaltEdge;
      g.lineWidth = 2.5;
      g.beginPath();
      samples.forEach((sample, i) => {
        const x = sample.x + -sample.ty * side * (track.halfWidth - 3);
        const y = sample.y + sample.tx * side * (track.halfWidth - 3);
        if (i === 0) g.moveTo(x, y);
        else g.lineTo(x, y);
      });
      g.closePath();
      g.stroke();
    }
    // The dashed centre line.
    g.strokeStyle = PALETTE.centreLine;
    g.lineWidth = 3;
    g.setLineDash([26, 32]);
    path();
    g.stroke();
    g.setLineDash([]);

    // Start/finish: two rows of chequers across the road at arc distance 0.
    const pose = track.startPose();
    g.save();
    g.translate(pose.x, pose.y);
    g.rotate(pose.angle);
    const cols = 8;
    const cellW = (track.halfWidth * 2) / cols;
    for (let row = 0; row < 2; row += 1) {
      for (let col = 0; col < cols; col += 1) {
        g.fillStyle = (row + col) % 2 === 0 ? '#f4f1e8' : '#1d1d20';
        g.fillRect(-6 + row * 6, -track.halfWidth + col * cellW, 6, cellW);
      }
    }
    g.restore();
    // The circuit's name painted on the start straight, as real circuits wear theirs.
    const namePose = track.pointAt(150, 0);
    g.save();
    g.translate(namePose.x, namePose.y);
    g.rotate(namePose.angle);
    g.fillStyle = 'rgba(244, 241, 232, 0.17)';
    g.font = `800 40px ${FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('S A H A R A   S P R I N T', 0, 0);
    g.restore();
  }

  function paintDecorations(g, track) {
    for (const deco of track.decorations) {
      g.save();
      g.translate(deco.x, deco.y);
      g.scale(deco.flip * deco.scale, deco.scale);
      if (deco.kind === 'palm') {
        for (let i = 0; i < 8; i += 1) {
          const angle = (i / 8) * Math.PI * 2 + 0.4;
          g.save();
          g.rotate(angle);
          g.fillStyle = i % 2 === 0 ? PALETTE.palmGreen : PALETTE.palmDark;
          g.beginPath();
          g.ellipse(11, 0, 12, 3.6, 0, 0, Math.PI * 2);
          g.fill();
          g.restore();
        }
        g.fillStyle = PALETTE.palmTrunk;
        g.beginPath();
        g.arc(0, 0, 3.4, 0, Math.PI * 2);
        g.fill();
      } else if (deco.kind === 'rock') {
        g.fillStyle = PALETTE.rock;
        g.beginPath();
        g.arc(0, 0, 9, 0, Math.PI * 2);
        g.arc(7, 3, 6.5, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = PALETTE.rockDark;
        g.beginPath();
        g.arc(-3, 4, 5, 0, Math.PI * 2);
        g.fill();
      } else if (deco.kind === 'bush') {
        g.fillStyle = PALETTE.palmDark;
        g.beginPath();
        g.arc(0, 0, 7, 0, Math.PI * 2);
        g.arc(6, 2, 5, 0, Math.PI * 2);
        g.arc(-5, 3, 5, 0, Math.PI * 2);
        g.fill();
      } else if (deco.kind === 'tyres') {
        for (const [tx, ty] of [[0, 0], [13, 4], [6, -9]]) {
          g.fillStyle = '#26262a';
          g.beginPath();
          g.arc(tx, ty, 7.5, 0, Math.PI * 2);
          g.fill();
          g.fillStyle = '#45454c';
          g.beginPath();
          g.arc(tx, ty, 3.4, 0, Math.PI * 2);
          g.fill();
        }
      }
      g.restore();
    }
    // The grandstand on the start straight: seat rows, a roof, a crowd of dots.
    const rng = createSeededRandom(4242);
    g.fillStyle = '#6b4a2f';
    g.fillRect(322, 652, 216, 54);
    for (let row = 0; row < 5; row += 1) {
      for (let col = 0; col < 34; col += 1) {
        const tones = ['#e8e6df', '#d64541', '#3d9dbd', '#f6a91c', '#7a9e57', '#e0447c'];
        g.fillStyle = tones[rng.int(0, tones.length - 1)];
        g.fillRect(330 + col * 6, 658 + row * 7, 3.6, 3.6);
      }
    }
    g.fillStyle = '#4a3420';
    g.fillRect(316, 644, 228, 9);
    g.fillStyle = PALETTE.gold;
    g.fillRect(316, 651, 228, 2.5);
  }

  function paintScene(track) {
    const g = background.getContext('2d');
    paintTrack(g, track);
    paintDecorations(g, track);
  }

  function drawCar(g, car, index) {
    g.save();
    g.translate(car.x, car.y);
    // Shadow first, slipped a little against the light.
    g.save();
    g.rotate(car.angle);
    g.fillStyle = 'rgba(30, 18, 4, 0.28)';
    g.beginPath();
    g.ellipse(3, 5, CAR.length / 2, CAR.width / 2 + 1, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
    g.rotate(car.angle);
    // Wheels; the front pair turns with the steering.
    g.fillStyle = '#17171a';
    const wheel = (x, y, steerAngle) => {
      g.save();
      g.translate(x, y);
      g.rotate(steerAngle);
      g.fillRect(-4.5, -2.6, 9, 5.2);
      g.restore();
    };
    const frontSteer = car.steer * 0.38;
    wheel(12, -CAR.width / 2 + 1, frontSteer);
    wheel(12, CAR.width / 2 - 1, frontSteer);
    wheel(-12, -CAR.width / 2 + 1, 0);
    wheel(-12, CAR.width / 2 - 1, 0);
    // Body: a rounded shell, a stripe nose to tail, a darker cockpit, a windshield.
    g.fillStyle = car.body;
    g.beginPath();
    g.roundRect(-CAR.length / 2, -CAR.width / 2, CAR.length, CAR.width, 7);
    g.fill();
    g.fillStyle = car.stripe;
    g.fillRect(-CAR.length / 2 + 3, -2.4, CAR.length - 6, 4.8);
    g.fillStyle = car.trim;
    g.beginPath();
    g.roundRect(-7, -CAR.width / 2 + 4.5, 13, CAR.width - 9, 4);
    g.fill();
    g.fillStyle = 'rgba(190, 225, 240, 0.9)';
    g.fillRect(6.5, -CAR.width / 2 + 5.5, 3.4, CAR.width - 11);
    // The number roundel at the tail.
    g.fillStyle = '#f7f3e8';
    g.beginPath();
    g.arc(-13.5, 0, 5.6, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#22242a';
    g.font = `800 8.5px ${FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(String(index + 1), -13.5, 0.4);
    g.restore();
    // Your marker: a small gold arrow bobbing above the golden car.
    if (car.isPlayer) {
      const bob = Math.sin(performance.now() / 280) * 2.5;
      g.save();
      g.translate(car.x, car.y - 30 + bob);
      g.fillStyle = PALETTE.gold;
      g.beginPath();
      g.moveTo(0, 7);
      g.lineTo(-7, -3);
      g.lineTo(7, -3);
      g.closePath();
      g.fill();
      g.restore();
    }
  }

  function panel(g, x, y, w, h) {
    g.fillStyle = PALETTE.panel;
    g.strokeStyle = PALETTE.panelEdge;
    g.lineWidth = 1.5;
    g.beginPath();
    g.roundRect(x, y, w, h, 12);
    g.fill();
    g.stroke();
  }

  function drawHud(g, race, view) {
    const player = race.player;
    panel(g, 20, 16, 218, 92);
    g.fillStyle = PALETTE.text;
    g.textAlign = 'left';
    g.textBaseline = 'alphabetic';
    g.font = `800 31px ${FONT}`;
    g.fillText(`LAP ${race.playerLap()} / ${GAME.laps}`, 36, 54);
    g.font = `800 23px ${FONT}`;
    g.fillStyle = PALETTE.gold;
    g.fillText(`POS ${race.playerPosition()} / ${race.cars.length}`, 36, 88);

    panel(g, FIELD.width - 238, 16, 218, 92);
    g.textAlign = 'right';
    g.fillStyle = PALETTE.text;
    g.font = `800 27px ${FONT}`;
    g.fillText(race.time > 0 ? formatTime(race.time) : '0:00.0', FIELD.width - 36, 52);
    g.font = `600 16.5px ${FONT}`;
    g.fillStyle = PALETTE.muted;
    g.fillText(`LAP ${formatTime(player.lastLap)}`, FIELD.width - 36, 76);
    g.fillText(`BEST ${formatTime(player.bestLap)}`, FIELD.width - 36, 97);

    // Speed, big, bottom-right, over a bar that fills toward the car's top speed.
    panel(g, FIELD.width - 218, FIELD.height - 108, 198, 92);
    const kmh = Math.round(Math.abs(player.speed) * 0.62);
    g.textAlign = 'right';
    g.fillStyle = PALETTE.text;
    g.font = `800 43px ${FONT}`;
    g.fillText(String(kmh), FIELD.width - 66, FIELD.height - 56);
    g.font = `700 15px ${FONT}`;
    g.fillStyle = PALETTE.muted;
    g.fillText('km/h', FIELD.width - 34, FIELD.height - 56);
    g.fillStyle = 'rgba(255, 246, 224, 0.18)';
    g.fillRect(FIELD.width - 202, FIELD.height - 40, 166, 7);
    g.fillStyle = player.offroad ? '#d64541' : PALETTE.gold;
    g.fillRect(FIELD.width - 202, FIELD.height - 40, 166 * Math.min(1, Math.abs(player.speed) / 305), 7);
    if (player.offroad) {
      g.fillStyle = '#ffb3ae';
      g.font = `800 15px ${FONT}`;
      g.textAlign = 'left';
      g.fillText('OFF ROAD — SAND!', FIELD.width - 202, FIELD.height - 52);
    }

    if (view.flash) {
      const alpha = Math.max(0, Math.min(1, view.flashT / 0.6));
      g.save();
      g.globalAlpha = alpha;
      g.textAlign = 'center';
      g.font = `900 44px ${FONT}`;
      g.lineWidth = 8;
      g.strokeStyle = 'rgba(23, 17, 10, 0.85)';
      const y = 132;
      g.strokeText(view.flash, FIELD.width / 2, y);
      g.fillStyle = PALETTE.gold;
      g.fillText(view.flash, FIELD.width / 2, y);
      g.restore();
    }
    if (race.phase === 'countdown') {
      const count = Math.max(1, Math.ceil(race.countdownT));
      g.textAlign = 'center';
      g.font = `900 150px ${FONT}`;
      g.lineWidth = 16;
      g.strokeStyle = 'rgba(23, 17, 10, 0.8)';
      g.strokeText(String(count), FIELD.width / 2, FIELD.height / 2 + 30);
      g.fillStyle = '#fff6e0';
      g.fillText(String(count), FIELD.width / 2, FIELD.height / 2 + 30);
    } else if (view.justGo) {
      g.textAlign = 'center';
      g.font = `900 120px ${FONT}`;
      g.lineWidth = 14;
      g.strokeStyle = 'rgba(23, 17, 10, 0.8)';
      g.strokeText('GO!', FIELD.width / 2, FIELD.height / 2 + 26);
      g.fillStyle = '#8be26a';
      g.fillText('GO!', FIELD.width / 2, FIELD.height / 2 + 26);
    }
  }

  function drawTitle(g, view) {
    g.fillStyle = 'rgba(23, 17, 10, 0.42)';
    g.fillRect(0, 0, FIELD.width, FIELD.height);
    panel(g, FIELD.width / 2 - 330, 168, 660, 330);
    g.textAlign = 'center';
    g.fillStyle = PALETTE.gold;
    g.font = `900 66px ${FONT}`;
    g.fillText(GAME.title, FIELD.width / 2, 262);
    g.fillStyle = PALETTE.text;
    g.font = `600 22px ${FONT}`;
    g.fillText(GAME.subtitle, FIELD.width / 2, 300);
    g.fillStyle = PALETTE.muted;
    g.font = `500 18.5px ${FONT}`;
    g.fillText(`${GAME.laps} laps · ${GAME.racers} cars · one golden circuit in the dunes`, FIELD.width / 2, 344);
    g.fillText('Steer: arrow keys or A / D — or hold the mouse and point', FIELD.width / 2, 380);
    g.fillText('Gas: W or up · Brake: S or down · Pause: P · Touch buttons on phones', FIELD.width / 2, 408);
    if (view.best > 0) {
      g.fillStyle = PALETTE.text;
      g.font = `700 19px ${FONT}`;
      g.fillText(`Your best race: ${formatTime(view.best)}`, FIELD.width / 2, 444);
    }
    const pulse = 0.72 + 0.28 * Math.sin(view.time * 3.2);
    g.save();
    g.globalAlpha = pulse;
    g.fillStyle = PALETTE.gold;
    g.font = `800 23px ${FONT}`;
    g.fillText('PRESS ENTER OR TAP TO START', FIELD.width / 2, 478);
    g.restore();
  }

  function drawFinish(g, race, view) {
    g.fillStyle = 'rgba(23, 17, 10, 0.45)';
    g.fillRect(0, 0, FIELD.width, FIELD.height);
    panel(g, FIELD.width / 2 - 320, 148, 640, 400);
    g.textAlign = 'center';
    const place = race.playerPosition();
    g.fillStyle = PALETTE.gold;
    g.font = `900 42px ${FONT}`;
    g.fillText(place === 1 ? 'YOU WIN!' : 'FINISH', FIELD.width / 2, 208);
    g.fillStyle = PALETTE.text;
    g.font = `700 23px ${FONT}`;
    g.fillText(`You placed ${ordinal(place)} of ${race.cars.length}`, FIELD.width / 2, 244);
    g.font = `600 17px ${FONT}`;
    g.fillStyle = PALETTE.muted;
    g.fillText(`Race time ${formatTime(race.player.finishTime || race.time)} · Best lap ${formatTime(race.player.bestLap)}`, FIELD.width / 2, 272);
    race.standings.forEach((car, i) => {
      const y = 306 + i * 44;
      if (car.isPlayer) {
        g.fillStyle = 'rgba(246, 169, 28, 0.16)';
        g.beginPath();
        g.roundRect(FIELD.width / 2 - 284, y - 25, 568, 38, 9);
        g.fill();
      }
      g.textAlign = 'left';
      g.fillStyle = PALETTE.text;
      g.font = `800 19px ${FONT}`;
      g.fillText(`${i + 1}`, FIELD.width / 2 - 262, y);
      g.fillStyle = car.body;
      g.beginPath();
      g.roundRect(FIELD.width / 2 - 232, y - 16, 30, 15, 4);
      g.fill();
      g.fillStyle = car.isPlayer ? PALETTE.gold : PALETTE.text;
      g.font = `700 19px ${FONT}`;
      g.fillText(car.name, FIELD.width / 2 - 188, y);
      g.textAlign = 'right';
      g.fillStyle = PALETTE.muted;
      g.font = `600 18px ${FONT}`;
      const detail = car.finished ? formatTime(car.finishTime) : `${Math.max(0, Math.floor(car.progress / race.track.length))} laps done`;
      g.fillText(detail, FIELD.width / 2 + 262, y);
    });
    g.textAlign = 'center';
    g.fillStyle = PALETTE.gold;
    g.font = `800 20px ${FONT}`;
    g.fillText('ENTER OR R — RACE AGAIN', FIELD.width / 2, 518);
    void view;
  }

  let scenePainted = false;

  return {
    /** Paint this track's static scene once; every frame is drawn over it. */
    prepare(track) {
      if (!scenePainted) {
        paintScene(track);
        scenePainted = true;
      }
    },
    /** Turn a client (CSS pixel) point into logical field coordinates. */
    toLogical(clientX, clientY) {
      const rect = canvas.getBoundingClientRect();
      const scale = Math.min(rect.width / FIELD.width, rect.height / FIELD.height);
      const offX = (rect.width - FIELD.width * scale) / 2;
      const offY = (rect.height - FIELD.height * scale) / 2;
      return { x: (clientX - rect.left - offX) / scale, y: (clientY - rect.top - offY) / scale };
    },
    draw(view) {
      const { race, screen } = view;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const cw = canvas.clientWidth || FIELD.width;
      const ch = canvas.clientHeight || FIELD.height;
      if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
        canvas.width = Math.round(cw * dpr);
        canvas.height = Math.round(ch * dpr);
      }
      const scale = Math.min(cw / FIELD.width, ch / FIELD.height);
      const offX = (cw - FIELD.width * scale) / 2;
      const offY = (ch - FIELD.height * scale) / 2;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = PALETTE.border;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * offX, dpr * offY);
      ctx.drawImage(background, 0, 0);

      // Skid marks: laid down while a car steers hard at speed, on asphalt only.
      for (const car of race.cars) {
        if (Math.abs(car.steer) > 0.55 && Math.abs(car.speed) > 150 && !car.offroad) {
          skids.push({ x: car.x - Math.cos(car.angle) * 12, y: car.y - Math.sin(car.angle) * 12, a: 0.34 });
          if (skids.length > 420) skids.shift();
        }
        if (car.dust > 0.35 && !view.shotMode && Math.random() < 0.5) {
          dust.push({
            x: car.x - Math.cos(car.angle) * 18 + (Math.random() - 0.5) * 10,
            y: car.y - Math.sin(car.angle) * 18 + (Math.random() - 0.5) * 10,
            r: 4 + Math.random() * 5,
            life: 1,
          });
          if (dust.length > 130) dust.shift();
        }
      }
      ctx.fillStyle = '#2e2e33';
      for (const skid of skids) {
        ctx.globalAlpha = skid.a;
        ctx.beginPath();
        ctx.arc(skid.x, skid.y, 3.1, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      for (let i = dust.length - 1; i >= 0; i -= 1) {
        const p = dust[i];
        p.life -= 0.022;
        p.r += 0.55;
        if (p.life <= 0) {
          dust.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = p.life * 0.3;
        ctx.fillStyle = '#caa25e';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      const byHeight = [...race.cars].sort((a, b) => a.y - b.y);
      for (const car of byHeight) drawCar(ctx, car, race.cars.indexOf(car));

      if (screen === SCREEN_TITLE) drawTitle(ctx, view);
      else if (screen === SCREEN_FINISH) drawFinish(ctx, race, view);
      else {
        drawHud(ctx, race, view);
        if (screen === SCREEN_PAUSED) {
          ctx.fillStyle = 'rgba(23, 17, 10, 0.5)';
          ctx.fillRect(0, 0, FIELD.width, FIELD.height);
          ctx.textAlign = 'center';
          ctx.fillStyle = PALETTE.text;
          ctx.font = `900 64px ${FONT}`;
          ctx.fillText('PAUSED', FIELD.width / 2, FIELD.height / 2);
          ctx.font = `600 20px ${FONT}`;
          ctx.fillStyle = PALETTE.muted;
          ctx.fillText('P or Esc to race on', FIELD.width / 2, FIELD.height / 2 + 42);
        }
      }
    },
  };
}
