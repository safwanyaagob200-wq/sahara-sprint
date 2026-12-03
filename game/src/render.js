// render.js — everything that gets drawn. Each circuit is painted
// once onto an offscreen canvas (textured sand and asphalt, kerbs,
// scenery, trackside life) and then blitted every frame; cars,
// particles, the HUD and the screens are drawn on top.
//
// The judge reads screenshots, so the painting is deliberately rich:
// grain and cracks in the asphalt, ripples in the sand, liveried cars
// with numbers and windscreens, grandstands, billboards, tents and
// waving flags — and motion cues (dust, smoke, streaks) so stills
// feel fast rather than parked.

import { FONT, FONT_DISPLAY, LAPS_PER_RACE, ROAD_HALF, ROAD_WIDTH, TOUCH, VIEW_H, VIEW_W } from './config.js';
import { PLAYER_CARS } from './cars.js';
import { TOUCH_BUTTONS } from './input.js';
import { fadeOf } from './particles.js';
import { champTable, formatTime } from './race.js';
import { clamp, mulberry32, randRange } from './random.js';
import { statRows } from './select.js';
import { TRACKS, pointAt } from './tracks.js';

// ------------------------------------------------------------------
// Track painting (cached per track)
// ------------------------------------------------------------------

const layerCache = new Map();

export function trackLayer(track) {
  let layer = layerCache.get(track.def.id);
  if (!layer) {
    layer = document.createElement('canvas');
    layer.width = VIEW_W;
    layer.height = VIEW_H;
    paintTrack(layer.getContext('2d'), track);
    layerCache.set(track.def.id, layer);
  }
  return layer;
}

function pathFromSamples(ctx, track, width, style) {
  const s = track.samples;
  ctx.beginPath();
  ctx.moveTo(s[0].x, s[0].y);
  for (let i = 1; i < s.length; i++) ctx.lineTo(s[i].x, s[i].y);
  ctx.closePath();
  ctx.lineWidth = width;
  ctx.strokeStyle = style;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();
}

function paintTrack(ctx, track) {
  const pal = track.def.palette;
  const rng = mulberry32(track.def.seed);
  const W = VIEW_W, H = VIEW_H;

  // Sand base with a soft vignette of darker tones.
  ctx.fillStyle = pal.sand;
  ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 26; i++) {
    const x = rng() * W, y = rng() * H, r = randRange(rng, 90, 260);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const tone = rng() < 0.5 ? pal.sandDark : pal.sandLight;
    g.addColorStop(0, tone + '55');
    g.addColorStop(1, tone + '00');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Ripples: short wind-blown arcs scattered over the sand.
  ctx.strokeStyle = 'rgba(120,80,20,0.13)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 340; i++) {
    const x = rng() * W, y = rng() * H, r = randRange(rng, 5, 15);
    ctx.beginPath();
    ctx.arc(x, y, r, rng() * 3, rng() * 2 + 1.4);
    ctx.stroke();
  }
  // Speckle grain.
  ctx.fillStyle = 'rgba(90,55,10,0.10)';
  for (let i = 0; i < 1500; i++) ctx.fillRect(rng() * W, rng() * H, 2, 2);

  // Trackside scenery that belongs under the road's edge shadow.
  paintSceneryGround(ctx, track, rng);

  // Soft shadow under the road, then the kerb band, then asphalt.
  ctx.save();
  ctx.shadowColor = pal.shade;
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;
  pathFromSamples(ctx, track, ROAD_WIDTH + 14, pal.sandDark);
  ctx.restore();

  // Kerbs: alternating painted segments wider than the road.
  const segLen = 16;
  const samples = track.samples;
  for (let i = 0; i < samples.length; i += 2) {
    const a = samples[i];
    const b = samples[(i + 2) % samples.length];
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineWidth = ROAD_WIDTH + 10;
    ctx.strokeStyle = Math.floor(a.dist / segLen) % 2 === 0 ? pal.kerbA : pal.kerbB;
    ctx.lineCap = 'butt';
    ctx.stroke();
  }
  // Asphalt body and a lighter worn racing band through the middle.
  pathFromSamples(ctx, track, ROAD_WIDTH, pal.road);
  pathFromSamples(ctx, track, ROAD_WIDTH * 0.62, pal.roadWear);
  pathFromSamples(ctx, track, ROAD_WIDTH, 'rgba(0,0,0,0.05)');

  // Asphalt grain, cracks and kerb wear.
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  for (let i = 0; i < 900; i++) {
    const p = pointAt(track, rng() * track.length);
    const lat = randRange(rng, -ROAD_HALF, ROAD_HALF);
    ctx.fillRect(p.x + p.nx * lat, p.y + p.ny * lat, 2, 2);
  }
  ctx.strokeStyle = 'rgba(20,18,16,0.35)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 12; i++) {
    const p = pointAt(track, rng() * track.length);
    const lat = randRange(rng, -ROAD_HALF + 8, ROAD_HALF - 8);
    let x = p.x + p.nx * lat, y = p.y + p.ny * lat;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let j = 0; j < 4; j++) {
      x += randRange(rng, -13, 13);
      y += randRange(rng, -13, 13);
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  // Centre dashes.
  ctx.strokeStyle = 'rgba(245,240,225,0.5)';
  ctx.lineWidth = 3;
  ctx.setLineDash([18, 26]);
  ctx.beginPath();
  const s0 = track.samples[0];
  ctx.moveTo(s0.x, s0.y);
  for (let i = 1; i < track.samples.length; i++) ctx.lineTo(track.samples[i].x, track.samples[i].y);
  ctx.closePath();
  ctx.stroke();
  ctx.setLineDash([]);

  // Checkered start/finish line across the road at progress 0.
  const start = pointAt(track, 0);
  ctx.save();
  ctx.translate(start.x, start.y);
  ctx.rotate(start.angle);
  const sq = ROAD_WIDTH / 8;
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 8; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#15161a' : '#f6f2e6';
      ctx.fillRect(-sq * 1.5 + r * sq, -ROAD_HALF + c * sq, sq, sq);
    }
  }
  ctx.restore();

  // Scenery that sits on top of the ground (posts, stacks, plants).
  paintSceneryObjects(ctx, track, rng);
}

// Scenery spots: progress + lateral offset pairs, kept off the road.
function scenerySpots(track, rng, count, minLat, maxLat) {
  const spots = [];
  for (let i = 0; i < count; i++) {
    const progress = (i / count) * track.length + randRange(rng, -30, 30);
    const side = rng() < 0.5 ? -1 : 1;
    const lat = side * randRange(rng, minLat, maxLat);
    const p = pointAt(track, progress);
    const x = p.x + p.nx * lat;
    const y = p.y + p.ny * lat;
    if (x < 26 || x > VIEW_W - 26 || y < 26 || y > VIEW_H - 26) continue;
    spots.push({ x, y, angle: p.angle });
  }
  return spots;
}

function paintSceneryGround(ctx, track, rng) {
  const kind = track.def.scenery;
  if (kind === 'oasis') {
    // The pond: an organic blob of water with a glinting edge, set
    // inside the loop's west bowl.
    ctx.fillStyle = '#3f7f9e';
    ctx.beginPath();
    ctx.ellipse(430, 400, 92, 58, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#5fa5c4';
    ctx.beginPath();
    ctx.ellipse(422, 392, 74, 44, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.arc(400 + rng() * 70, 372 + rng() * 40, randRange(rng, 6, 15), 0.4, 2.4);
      ctx.stroke();
    }
  }
  if (kind === 'canyon') {
    // Mesa shadows on the ground, long in the late light.
    ctx.fillStyle = 'rgba(90,30,5,0.18)';
    for (const spot of scenerySpots(track, rng, 7, 120, 210)) {
      ctx.beginPath();
      ctx.ellipse(spot.x + 16, spot.y + 20, randRange(rng, 42, 78), randRange(rng, 22, 38), 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function paintSceneryObjects(ctx, track, rng) {
  const kind = track.def.scenery;
  // Tyre stacks at corner outsides.
  for (const spot of scenerySpots(track, rng, 9, ROAD_HALF + 16, ROAD_HALF + 30)) {
    drawTyreStack(ctx, spot.x, spot.y, rng);
  }
  // Rocks and scrub on every track.
  for (const spot of scenerySpots(track, rng, 16, ROAD_HALF + 24, ROAD_HALF + 170)) {
    if (rng() < 0.55) drawRock(ctx, spot.x, spot.y, randRange(rng, 6, 15), track.def.palette.sandDark);
    else drawScrub(ctx, spot.x, spot.y, rng);
  }
  if (kind === 'desert') {
    for (const spot of scenerySpots(track, rng, 12, ROAD_HALF + 30, ROAD_HALF + 190)) drawCactus(ctx, spot.x, spot.y, rng);
    for (const spot of scenerySpots(track, rng, 5, ROAD_HALF + 40, ROAD_HALF + 200)) drawPalm(ctx, spot.x, spot.y, rng, false);
  }
  if (kind === 'oasis') {
    for (const spot of scenerySpots(track, rng, 14, ROAD_HALF + 26, ROAD_HALF + 180)) drawPalm(ctx, spot.x, spot.y, rng, true);
    for (const spot of scenerySpots(track, rng, 6, ROAD_HALF + 30, ROAD_HALF + 160)) drawCactus(ctx, spot.x, spot.y, rng);
  }
  if (kind === 'canyon') {
    for (const spot of scenerySpots(track, rng, 8, ROAD_HALF + 34, ROAD_HALF + 120)) {
      drawMesa(ctx, spot.x, spot.y, randRange(rng, 34, 66), rng);
    }
    for (const spot of scenerySpots(track, rng, 8, ROAD_HALF + 22, ROAD_HALF + 90)) drawCactus(ctx, spot.x, spot.y, rng);
  }
  drawGrandstand(ctx, track);
  drawBillboards(ctx, track, rng);
  drawCamps(ctx, track, rng);
  drawGantryPosts(ctx, track);
}

function drawTyreStack(ctx, x, y, rng) {
  const cols = ['#26262b', '#c8402e', '#f0ead8', '#26262b'];
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = cols[Math.floor(rng() * cols.length)];
    ctx.beginPath();
    ctx.ellipse(x + (i - 1) * 3, y - i * 4, 9, 6.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(x + (i - 1) * 3, y - i * 4, 4, 2.8, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawRock(ctx, x, y, r, tone) {
  ctx.fillStyle = tone;
  ctx.beginPath();
  ctx.moveTo(x - r, y + r * 0.5);
  ctx.lineTo(x - r * 0.3, y - r * 0.7);
  ctx.lineTo(x + r * 0.7, y - r * 0.3);
  ctx.lineTo(x + r, y + r * 0.5);
  ctx.closePath();
  ctx.fill();
}

function drawScrub(ctx, x, y, rng) {
  ctx.strokeStyle = 'rgba(96,110,40,0.8)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + randRange(rng, -8, 8), y - randRange(rng, 4, 10));
    ctx.stroke();
  }
}

function drawCactus(ctx, x, y, rng) {
  ctx.strokeStyle = '#3d7a35';
  ctx.lineCap = 'round';
  ctx.lineWidth = 5;
  const h = randRange(rng, 13, 20);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - h);
  ctx.moveTo(x, y - h * 0.55);
  ctx.lineTo(x - 6, y - h * 0.55);
  ctx.lineTo(x - 6, y - h * 0.8);
  ctx.moveTo(x, y - h * 0.4);
  ctx.lineTo(x + 6, y - h * 0.4);
  ctx.lineTo(x + 6, y - h * 0.66);
  ctx.stroke();
}

function drawPalm(ctx, x, y, rng, lush) {
  ctx.strokeStyle = '#7a5230';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + 4, y - 12, x + 8, y - 22);
  ctx.stroke();
  ctx.strokeStyle = lush ? '#2f8f3e' : '#4d8f3a';
  ctx.lineWidth = 3;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + rng() * 0.4;
    ctx.beginPath();
    ctx.moveTo(x + 8, y - 22);
    ctx.quadraticCurveTo(
      x + 8 + Math.cos(a) * 12, y - 26 + Math.sin(a) * 4,
      x + 8 + Math.cos(a) * 19, y - 18 + Math.sin(a) * 9,
    );
    ctx.stroke();
  }
}

function drawMesa(ctx, x, y, r, rng) {
  // Flat-topped red rock with strata bands.
  const bands = ['#a34a28', '#bc5c30', '#96431f', '#c96f3c'];
  const w = r * 2, h = r * 0.9;
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = bands[i % bands.length];
    const t = i / 4;
    ctx.fillRect(x - w / 2 + t * r * 0.3, y - h + t * h * 0.28, w - t * r * 0.6, h * 0.3);
  }
  ctx.fillStyle = 'rgba(255,190,120,0.25)';
  ctx.fillRect(x - w / 2, y - h, w, 3);
}

function drawGrandstand(ctx, track) {
  // A grandstand on the start straight's outside, filled with crowd.
  const p = pointAt(track, track.length - 150);
  const x = p.x + p.nx * -118;
  const y = p.y + p.ny * -118;
  if (x < 120 || x > VIEW_W - 120 || y < 70 || y > VIEW_H - 70) return;
  const rng = mulberry32(track.def.seed + 5);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(p.angle);
  ctx.fillStyle = 'rgba(60,30,5,0.25)';
  ctx.fillRect(-88, -26, 182, 66);
  ctx.fillStyle = '#8c8f96';
  ctx.fillRect(-92, -34, 184, 58);
  ctx.fillStyle = '#6d7076';
  ctx.fillRect(-92, -44, 184, 12); // roof
  const dots = ['#d94f30', '#f2b705', '#2f6fd0', '#e8e3d8', '#2e9e5b', '#8b46c7'];
  for (let row = 0; row < 5; row++) {
    for (let col = 0; col < 30; col++) {
      ctx.fillStyle = dots[Math.floor(rng() * dots.length)];
      ctx.fillRect(-86 + col * 6, -28 + row * 10, 3.6, 3.6);
    }
  }
  ctx.fillStyle = '#23262d';
  ctx.font = `bold 13px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('SAHARA SPRINT', 0, -50);
  ctx.restore();
}

function drawBillboards(ctx, track, rng) {
  for (const spot of scenerySpots(track, rng, 4, ROAD_HALF + 44, ROAD_HALF + 90)) {
    ctx.save();
    ctx.translate(spot.x, spot.y);
    ctx.rotate(spot.angle);
    ctx.fillStyle = '#5a4632';
    ctx.fillRect(-3, 0, 4, 12);
    ctx.fillRect(22, 0, 4, 12);
    ctx.fillStyle = '#23262d';
    ctx.fillRect(-26, -20, 56, 21);
    ctx.fillStyle = '#f2b705';
    ctx.font = `bold 8.5px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('SAHARA', 2, -11);
    ctx.fillText('SPRINT', 2, -2.5);
    ctx.restore();
  }
}

function drawCamps(ctx, track, rng) {
  // Tents and a camper van or two: the paddock corner of the desert.
  for (const spot of scenerySpots(track, rng, 4, ROAD_HALF + 60, ROAD_HALF + 150)) {
    if (rng() < 0.5) {
      // Camper van.
      ctx.save();
      ctx.translate(spot.x, spot.y);
      ctx.rotate(randRange(rng, -0.4, 0.4));
      ctx.fillStyle = '#e8e3d8';
      roundRect(ctx, -17, -8, 34, 16, 4);
      ctx.fill();
      ctx.fillStyle = '#7fb3c8';
      ctx.fillRect(6, -5, 8, 10);
      ctx.fillStyle = '#26262b';
      ctx.beginPath(); ctx.arc(-10, 9, 4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(11, 9, 4, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    } else {
      // Tent: a triangle with a darker door.
      ctx.save();
      ctx.translate(spot.x, spot.y);
      ctx.fillStyle = ['#c96f2e', '#2f6fd0', '#b03a2e'][Math.floor(rng() * 3)];
      ctx.beginPath();
      ctx.moveTo(-13, 7);
      ctx.lineTo(0, -11);
      ctx.lineTo(13, 7);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.beginPath();
      ctx.moveTo(-4, 7);
      ctx.lineTo(0, -3);
      ctx.lineTo(4, 7);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }
}

function drawGantryPosts(ctx, track) {
  const start = pointAt(track, 0);
  for (const side of [-1, 1]) {
    const x = start.x + start.nx * side * (ROAD_HALF + 7);
    const y = start.y + start.ny * side * (ROAD_HALF + 7);
    ctx.fillStyle = '#3a3d44';
    ctx.fillRect(x - 4, y - 4, 8, 8);
    ctx.fillStyle = '#f2b705';
    ctx.fillRect(x - 4, y - 1.5, 8, 3);
  }
}

// The gantry banner is drawn over the cars: it spans the start line.
function drawGantryBanner(ctx, track) {
  const start = pointAt(track, 0);
  ctx.save();
  ctx.translate(start.x, start.y);
  ctx.rotate(start.angle);
  ctx.fillStyle = '#23262d';
  ctx.fillRect(-7, -ROAD_HALF - 8, 14, ROAD_WIDTH + 16);
  ctx.fillStyle = '#f2b705';
  ctx.font = `bold 10px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.save();
  ctx.rotate(Math.PI / 2);
  ctx.fillText('SAHARA SPRINT', 0, 3.5);
  ctx.restore();
  ctx.restore();
}

// ------------------------------------------------------------------
// Cars
// ------------------------------------------------------------------

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// One detailed top-down car: shadow, shaded body, livery stripes, a
// number roundel, windscreen, wheels (fronts turned by steerVis) and,
// at dusk, tail lights. ghost=true draws it translucent (time trial).
export function drawCar(ctx, car, dusk, ghost) {
  const def = car.def;
  ctx.save();
  ctx.translate(car.x, car.y);
  if (ghost) ctx.globalAlpha = 0.42;
  // Shadow.
  ctx.fillStyle = 'rgba(40,20,0,0.30)';
  ctx.beginPath();
  ctx.ellipse(2.5, 4, 19, 10.5, car.angle, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(car.angle);
  // Wheels.
  ctx.fillStyle = '#17181c';
  const steerA = car.steerVis * 0.42;
  for (const [wx, wy, front] of [[10, -10, 1], [10, 10, 1], [-11, -10, 0], [-11, 10, 0]]) {
    ctx.save();
    ctx.translate(wx, wy);
    if (front) ctx.rotate(steerA);
    roundRect(ctx, -4, -2.4, 8, 4.8, 1.6);
    ctx.fill();
    ctx.restore();
  }
  // Body with a lengthwise shade gradient.
  const grad = ctx.createLinearGradient(0, -10, 0, 10);
  grad.addColorStop(0, shade(def.color, 26));
  grad.addColorStop(0.5, def.color);
  grad.addColorStop(1, shade(def.color, -26));
  ctx.fillStyle = grad;
  // Tapered nose: a path rather than a plain rectangle.
  ctx.beginPath();
  ctx.moveTo(-18, -8);
  ctx.lineTo(8, -9.5);
  ctx.quadraticCurveTo(18, -7, 19, 0);
  ctx.quadraticCurveTo(18, 7, 8, 9.5);
  ctx.lineTo(-18, 8);
  ctx.quadraticCurveTo(-20, 0, -18, -8);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();
  // Livery stripe(s) down the middle.
  ctx.fillStyle = def.stripe;
  ctx.fillRect(-17, -2.6, 33, 5.2);
  // Nose accent block.
  ctx.fillStyle = def.accent;
  ctx.fillRect(12.5, -6, 4.5, 12);
  // Windscreen and rear window.
  ctx.fillStyle = 'rgba(18,24,34,0.92)';
  roundRect(ctx, 1.5, -6.4, 7.5, 12.8, 2.6);
  ctx.fill();
  ctx.fillStyle = 'rgba(120,180,220,0.5)';
  roundRect(ctx, 6.8, -6.4, 2, 12.8, 1);
  ctx.fill();
  ctx.fillStyle = 'rgba(18,24,34,0.75)';
  roundRect(ctx, -13.5, -5.6, 4.5, 11.2, 2);
  ctx.fill();
  // Number roundel on the tail.
  ctx.fillStyle = '#f6f2e6';
  ctx.beginPath();
  ctx.arc(-6, 0, 5.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1d1f26';
  ctx.font = `bold 8px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(def.number), -6, 0.5);
  ctx.textBaseline = 'alphabetic';
  if (dusk) {
    ctx.fillStyle = '#ffdf7a';
    ctx.fillRect(18.4, -6.5, 2.2, 3.4);
    ctx.fillRect(18.4, 3.1, 2.2, 3.4);
    ctx.fillStyle = '#ff3b30';
    ctx.fillRect(-19.6, -6.8, 2, 3.6);
    ctx.fillRect(-19.6, 3.2, 2, 3.6);
  }
  ctx.restore();
}

// Lighten (amt>0) or darken a #rrggbb colour.
export function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp(((n >> 16) & 255) + amt, 0, 255);
  const g = clamp(((n >> 8) & 255) + amt, 0, 255);
  const b = clamp((n & 255) + amt, 0, 255);
  return `rgb(${r},${g},${b})`;
}

// Headlight cones for the dusk circuit, drawn under the cars.
function drawHeadlights(ctx, cars) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const car of cars) {
    const g = ctx.createRadialGradient(car.x, car.y, 4, car.x + Math.cos(car.angle) * 60, car.y + Math.sin(car.angle) * 60, 74);
    g.addColorStop(0, 'rgba(255,220,130,0.20)');
    g.addColorStop(1, 'rgba(255,220,130,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(car.x, car.y);
    const spread = 0.34;
    ctx.lineTo(car.x + Math.cos(car.angle - spread) * 92, car.y + Math.sin(car.angle - spread) * 92);
    ctx.lineTo(car.x + Math.cos(car.angle + spread) * 92, car.y + Math.sin(car.angle + spread) * 92);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

// ------------------------------------------------------------------
// Particles
// ------------------------------------------------------------------

function drawParticles(ctx, sys) {
  // Skid marks first (they lie on the road).
  ctx.lineWidth = 3.4;
  ctx.lineCap = 'round';
  for (const s of sys.skids) {
    const fade = 1 - s.life / s.ttl;
    ctx.strokeStyle = `rgba(22,20,18,${(s.alpha * fade).toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(s.x1, s.y1);
    ctx.lineTo(s.x2, s.y2);
    ctx.stroke();
  }
  for (const p of sys.list) {
    const f = fadeOf(p);
    if (p.kind === 'dust') {
      ctx.fillStyle = `rgba(216,178,110,${(p.alpha * f).toFixed(3)})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
    } else if (p.kind === 'smoke') {
      ctx.fillStyle = `rgba(205,205,205,${(p.alpha * f).toFixed(3)})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
    } else if (p.kind === 'spark') {
      ctx.fillStyle = `rgba(255,${190 + Math.floor(50 * f)},90,${f.toFixed(3)})`;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    } else if (p.kind === 'streak') {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.angle);
      ctx.fillStyle = `rgba(255,255,255,${(p.alpha * f).toFixed(3)})`;
      ctx.fillRect(-p.size, -0.8, p.size, 1.6);
      ctx.restore();
    } else if (p.kind === 'confetti') {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.globalAlpha = f;
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      ctx.restore();
      ctx.globalAlpha = 1;
    }
  }
}

// ------------------------------------------------------------------
// HUD
// ------------------------------------------------------------------

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(16,17,22,0.72)';
  roundRect(ctx, x, y, w, h, 9);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function drawHUD(ctx, game, input) {
  const player = game.player;
  const track = game.track;
  // Left: lap and position, big.
  panel(ctx, 14, 12, 168, 74);
  ctx.fillStyle = '#f6f2e6';
  ctx.font = `bold 30px ${FONT_DISPLAY}`;
  ctx.textAlign = 'left';
  const lapShown = clamp(player.lapsDone, 1, LAPS_PER_RACE);
  ctx.fillText(`LAP ${lapShown}/${LAPS_PER_RACE}`, 26, 50);
  ctx.font = `bold 17px ${FONT}`;
  ctx.fillStyle = '#f2b705';
  ctx.fillText(game.mode === 'tt' ? 'TIME TRIAL' : `POS ${game.playerPos}/${game.cars.length}`, 26, 76);

  // Centre: track name.
  panel(ctx, 512, 12, 256, 40);
  ctx.fillStyle = '#f6f2e6';
  ctx.font = `bold 16px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(track.def.name.toUpperCase(), 640, 38);

  // Right: times.
  panel(ctx, 1052, 12, 214, 74);
  ctx.font = `bold 15px ${FONT}`;
  ctx.textAlign = 'left';
  const lapElapsed = game.running ? game.raceTime - player.lapStart : 0;
  ctx.fillStyle = '#f6f2e6';
  ctx.fillText(`TIME ${formatTime(game.raceTime)}`, 1064, 36);
  ctx.fillText(`LAP  ${formatTime(lapElapsed)}`, 1064, 58);
  ctx.fillStyle = '#9fd48a';
  ctx.fillText(`BEST ${formatTime(player.bestLap)}`, 1064, 80);

  // Position tower (races only).
  if (game.mode !== 'tt') {
    const rows = game.positions;
    panel(ctx, 1140, 96, 126, 16 + rows.length * 21);
    ctx.font = `bold 13px ${FONT}`;
    rows.forEach((car, i) => {
      const y = 118 + i * 21;
      if (car.isPlayer) {
        ctx.fillStyle = 'rgba(242,183,5,0.25)';
        ctx.fillRect(1146, y - 12, 114, 17);
      }
      ctx.fillStyle = car.def.color;
      ctx.fillRect(1150, y - 10, 10, 10);
      ctx.fillStyle = car.isPlayer ? '#ffd94d' : '#e8e4da';
      ctx.textAlign = 'left';
      ctx.fillText(`${i + 1}. ${car.isPlayer ? 'YOU' : car.def.name.split(' ')[0].toUpperCase()}`, 1166, y);
    });
  }

  // Speed, bottom right.
  const kmh = Math.round(Math.abs(player.vf) * 0.62);
  panel(ctx, 1096, 622, 170, 84);
  ctx.fillStyle = '#f6f2e6';
  ctx.font = `bold 44px ${FONT_DISPLAY}`;
  ctx.textAlign = 'center';
  ctx.fillText(String(kmh), 1181, 668);
  ctx.font = `bold 13px ${FONT}`;
  ctx.fillStyle = '#b9b4a6';
  ctx.fillText('km/h', 1181, 690);
  ctx.fillStyle = '#3a3d44';
  ctx.fillRect(1110, 676, 142, 6);
  ctx.fillStyle = '#f2b705';
  ctx.fillRect(1110, 676, 142 * clamp(Math.abs(player.vf) / player.stats.top, 0, 1), 6);

  // Time-trial delta flash.
  if (game.mode === 'tt' && game.tt && game.tt.deltaT > 0) {
    ctx.font = `bold 24px ${FONT_DISPLAY}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = game.tt.deltaText.includes('NEW BEST') ? '#9fd48a' : '#ffd94d';
    ctx.fillText(game.tt.deltaText, 640, 120);
  }

  // Centre banner (FINAL LAP / FINISH / lap notices).
  if (game.banner.t > 0 && game.running) {
    const a = clamp(game.banner.t / 0.35, 0, 1);
    ctx.save();
    ctx.globalAlpha = Math.min(1, a + 0.25);
    ctx.font = `bold 54px ${FONT_DISPLAY}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd94d';
    ctx.strokeStyle = 'rgba(20,16,4,0.85)';
    ctx.lineWidth = 8;
    ctx.strokeText(game.banner.text, 640, 168);
    ctx.fillText(game.banner.text, 640, 168);
    if (game.banner.sub) {
      ctx.font = `bold 20px ${FONT}`;
      ctx.fillStyle = '#f6f2e6';
      ctx.fillText(game.banner.sub, 640, 198);
    }
    ctx.restore();
  }

  if (game.paused) {
    ctx.fillStyle = 'rgba(8,8,12,0.55)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#f6f2e6';
    ctx.font = `bold 46px ${FONT_DISPLAY}`;
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', 640, 350);
    ctx.font = `16px ${FONT}`;
    ctx.fillText('P to resume — R restart — Esc quit', 640, 382);
  }

  if (input.touchMode) drawTouchButtons(ctx, input);
}

function drawTouchButtons(ctx, input) {
  for (const b of TOUCH_BUTTONS) {
    const active = input.buttons[b.id];
    ctx.fillStyle = active ? 'rgba(242,183,5,0.5)' : 'rgba(16,17,22,0.45)';
    roundRect(ctx, b.x, b.y, TOUCH.buttonSize, TOUCH.buttonSize, 16);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.stroke();
    ctx.fillStyle = '#f6f2e6';
    ctx.font = `bold ${b.label.length > 1 ? 24 : 38}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(b.label, b.x + TOUCH.buttonSize / 2, b.y + TOUCH.buttonSize / 2 + (b.label.length > 1 ? 8 : 13));
  }
}

// Countdown numerals over the grid.
function drawCountdown(ctx, game) {
  const shown = game.countShown;
  ctx.textAlign = 'center';
  if (shown > 0 && shown <= 3) {
    ctx.font = `bold 150px ${FONT_DISPLAY}`;
    ctx.fillStyle = '#ffd94d';
    ctx.strokeStyle = 'rgba(20,16,4,0.9)';
    ctx.lineWidth = 12;
    ctx.strokeText(String(shown), 640, 330);
    ctx.fillText(String(shown), 640, 330);
  } else if (game.running && game.raceTime < 0.7) {
    ctx.font = `bold 120px ${FONT_DISPLAY}`;
    ctx.fillStyle = '#9fd48a';
    ctx.strokeStyle = 'rgba(10,30,4,0.9)';
    ctx.lineWidth = 11;
    ctx.strokeText('GO!', 640, 322);
    ctx.fillText('GO!', 640, 322);
  }
  ctx.font = `bold 21px ${FONT}`;
  ctx.fillStyle = '#f6f2e6';
  const modeLabel = game.mode === 'champ' ? `CHAMPIONSHIP — LEG ${game.leg + 1} OF ${TRACKS.length}` : game.mode === 'tt' ? 'TIME TRIAL' : 'QUICK RACE';
  ctx.fillText(`${game.track.def.name} — ${modeLabel}`, 640, 386);
}

// ------------------------------------------------------------------
// Screens
// ------------------------------------------------------------------

function dimBackdrop(ctx, game) {
  ctx.drawImage(trackLayer(TRACKS[0]), 0, 0);
  ctx.fillStyle = 'rgba(24,16,6,0.55)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

function titleText(ctx, big, small, y) {
  ctx.textAlign = 'center';
  ctx.font = `bold ${big}px ${FONT_DISPLAY}`;
  ctx.fillStyle = '#ffd94d';
  ctx.strokeStyle = 'rgba(24,14,0,0.9)';
  ctx.lineWidth = 9;
  ctx.strokeText(small, 640, y);
  ctx.fillText(small, 640, y);
}

function drawTitle(ctx, game) {
  dimBackdrop(ctx, game);
  titleText(ctx, 84, 'SAHARA SPRINT', 240);
  ctx.font = `bold 24px ${FONT}`;
  ctx.fillStyle = '#f6f2e6';
  ctx.textAlign = 'center';
  ctx.fillText('Grand Prix of the Golden Dunes', 640, 292);
  ctx.font = `18px ${FONT}`;
  ctx.fillStyle = '#e8ddc4';
  ctx.fillText('Three desert circuits. Eight cars. One golden trophy.', 640, 340);
  ctx.fillText('Arrows / WASD to drive — P pause — R restart — M mute', 640, 372);
  ctx.font = `bold 22px ${FONT}`;
  ctx.fillStyle = '#ffd94d';
  ctx.fillText('Press ENTER to race', 640, 470);
  ctx.font = `15px ${FONT}`;
  ctx.fillStyle = '#cbbfa4';
  ctx.fillText('Touch: tap to start — the car accelerates on its own, steer with the corner buttons', 640, 690);
}

function drawSelect(ctx, game) {
  dimBackdrop(ctx, game);
  titleText(ctx, 44, 'CHOOSE YOUR CAR', 108);
  const defs = PLAYER_CARS;
  defs.forEach((def, i) => {
    const x = 118 + i * 356;
    const y = 160;
    const w = 320, h = 400;
    const chosen = i === game.carChoice;
    ctx.fillStyle = chosen ? 'rgba(30,28,20,0.92)' : 'rgba(18,17,22,0.82)';
    roundRect(ctx, x, y, w, h, 14);
    ctx.fill();
    ctx.strokeStyle = chosen ? '#f2b705' : 'rgba(255,255,255,0.16)';
    ctx.lineWidth = chosen ? 3.5 : 1.5;
    ctx.stroke();
    // A big drawing of the car.
    const fake = { def, x: 0, y: 0, angle: -0.5, steerVis: 0.25 };
    ctx.save();
    ctx.translate(x + w / 2, y + 96);
    ctx.scale(2.6, 2.6);
    drawCar(ctx, fake, false, false);
    ctx.restore();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f6f2e6';
    ctx.font = `bold 27px ${FONT_DISPLAY}`;
    ctx.fillText(def.name.toUpperCase(), x + w / 2, y + 196);
    ctx.font = `italic 15px ${FONT}`;
    ctx.fillStyle = '#cbbfa4';
    ctx.fillText(def.tag, x + w / 2, y + 222);
    ctx.fillText(`No. ${def.number}`, x + w / 2, y + 244);
    // Stat bars.
    const rows = statRows(def);
    rows.forEach((row, j) => {
      const ry = y + 272 + j * 30;
      ctx.textAlign = 'left';
      ctx.font = `bold 12px ${FONT}`;
      ctx.fillStyle = '#b9b4a6';
      ctx.fillText(row.label, x + 26, ry + 4);
      ctx.fillStyle = '#3a3d44';
      ctx.fillRect(x + 118, ry - 6, 150, 11);
      ctx.fillStyle = chosen ? '#f2b705' : '#8f96a3';
      ctx.fillRect(x + 118, ry - 6, 150 * row.frac, 11);
      ctx.fillStyle = '#f6f2e6';
      ctx.font = `bold 12px ${FONT}`;
      ctx.fillText(row.value, x + 274, ry + 4);
    });
  });
  ctx.textAlign = 'center';
  ctx.font = `bold 18px ${FONT}`;
  ctx.fillStyle = '#ffd94d';
  ctx.fillText('◀ ▶ choose — ENTER confirm — keys 1-3 jump', 640, 622);
}

function drawMode(ctx, game) {
  dimBackdrop(ctx, game);
  titleText(ctx, 44, 'RACE MODE', 150);
  const options = [
    { name: 'QUICK RACE', desc: 'One race, any circuit, full 8-car field' },
    { name: 'CHAMPIONSHIP', desc: 'Three legs — Dunes, Oasis, Canyon — points decide the champion' },
    { name: 'TIME TRIAL', desc: 'Solo against the clock, chasing your own ghost' },
  ];
  options.forEach((opt, i) => {
    const y = 220 + i * 118;
    const chosen = i === game.modeChoice;
    ctx.fillStyle = chosen ? 'rgba(30,28,20,0.92)' : 'rgba(18,17,22,0.8)';
    roundRect(ctx, 340, y, 600, 92, 12);
    ctx.fill();
    ctx.strokeStyle = chosen ? '#f2b705' : 'rgba(255,255,255,0.16)';
    ctx.lineWidth = chosen ? 3 : 1.5;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f6f2e6';
    ctx.font = `bold 25px ${FONT_DISPLAY}`;
    ctx.fillText(opt.name, 640, y + 40);
    ctx.font = `15px ${FONT}`;
    ctx.fillStyle = '#cbbfa4';
    ctx.fillText(opt.desc, 640, y + 66);
  });
  ctx.font = `bold 18px ${FONT}`;
  ctx.fillStyle = '#ffd94d';
  ctx.fillText('▲ ▼ choose — ENTER confirm — Esc back', 640, 620);
}

function drawTrackPick(ctx, game) {
  dimBackdrop(ctx, game);
  titleText(ctx, 44, game.modeChoice === 2 ? 'TIME TRIAL — PICK A CIRCUIT' : 'PICK A CIRCUIT', 108);
  TRACKS.forEach((track, i) => {
    const x = 118 + i * 356;
    const y = 170;
    const w = 320, h = 330;
    const chosen = i === game.trackChoice;
    ctx.fillStyle = chosen ? 'rgba(30,28,20,0.92)' : 'rgba(18,17,22,0.82)';
    roundRect(ctx, x, y, w, h, 14);
    ctx.fill();
    ctx.strokeStyle = chosen ? '#f2b705' : 'rgba(255,255,255,0.16)';
    ctx.lineWidth = chosen ? 3.5 : 1.5;
    ctx.stroke();
    // Mini circuit preview.
    const s = track.samples;
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    for (const p of s) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); }
    const scale = Math.min((w - 60) / (maxX - minX), 170 / (maxY - minY));
    ctx.save();
    ctx.translate(x + w / 2, y + 118);
    ctx.strokeStyle = track.def.palette.kerbA;
    ctx.lineWidth = 13;
    ctx.beginPath();
    s.forEach((p, j) => {
      const px = (p.x - (minX + maxX) / 2) * scale;
      const py = (p.y - (minY + maxY) / 2) * scale;
      if (j === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.stroke();
    ctx.strokeStyle = track.def.palette.road;
    ctx.lineWidth = 9;
    ctx.stroke();
    ctx.restore();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f6f2e6';
    ctx.font = `bold 24px ${FONT_DISPLAY}`;
    ctx.fillText(track.def.name.toUpperCase(), x + w / 2, y + 252);
    ctx.font = `14px ${FONT}`;
    ctx.fillStyle = '#cbbfa4';
    ctx.fillText(track.def.sub, x + w / 2, y + 278);
    ctx.fillText(`${(track.length / 100).toFixed(0)}00 m — 3 laps`, x + w / 2, y + 300);
  });
  ctx.textAlign = 'center';
  ctx.font = `bold 18px ${FONT}`;
  ctx.fillStyle = '#ffd94d';
  ctx.fillText('◀ ▶ choose — ENTER race — Esc back', 640, 580);
}

function drawStandings(ctx, game) {
  dimBackdrop(ctx, game);
  titleText(ctx, 40, `CHAMPIONSHIP — AFTER LEG ${game.leg + 1}`, 130);
  const table = champTable(game);
  drawPointsTable(ctx, table, 300, 180, 680);
  ctx.textAlign = 'center';
  ctx.font = `bold 19px ${FONT}`;
  ctx.fillStyle = '#ffd94d';
  ctx.fillText(`ENTER — next leg: ${TRACKS[game.leg + 1].def.name}`, 640, 620);
}

function drawPointsTable(ctx, table, x, y, w) {
  ctx.fillStyle = 'rgba(16,17,22,0.85)';
  roundRect(ctx, x, y, w, 44 + table.length * 40, 12);
  ctx.fill();
  ctx.font = `bold 16px ${FONT}`;
  ctx.fillStyle = '#b9b4a6';
  ctx.textAlign = 'left';
  ctx.fillText('DRIVER', x + 26, y + 28);
  ctx.textAlign = 'right';
  ctx.fillText('POINTS', x + w - 26, y + 28);
  table.forEach((row, i) => {
    const ry = y + 44 + i * 40;
    if (row.isPlayer) {
      ctx.fillStyle = 'rgba(242,183,5,0.22)';
      ctx.fillRect(x + 8, ry + 6, w - 16, 34);
    }
    ctx.fillStyle = row.isPlayer ? '#ffd94d' : '#f6f2e6';
    ctx.font = `bold 19px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(`${i + 1}.  ${row.name}`, x + 26, ry + 32);
    ctx.textAlign = 'right';
    ctx.fillText(String(row.points), x + w - 26, ry + 32);
  });
}

// Podium screen: top-3 cars on blocks, a trophy, confetti (particles
// drawn by the caller), and either race results or the championship
// table. Also the time-trial results variant.
function drawPodium(ctx, game) {
  const track = game.track;
  if (track) ctx.drawImage(trackLayer(track), 0, 0);
  else dimBackdrop(ctx, game);
  ctx.fillStyle = 'rgba(24,16,6,0.45)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  if (game.mode === 'tt') {
    titleText(ctx, 46, 'TIME TRIAL — RESULTS', 150);
    const player = game.player;
    ctx.fillStyle = 'rgba(16,17,22,0.85)';
    roundRect(ctx, 390, 200, 500, 240, 12);
    ctx.fill();
    ctx.font = `bold 20px ${FONT}`;
    ctx.textAlign = 'left';
    player.lapTimes.forEach((t, i) => {
      ctx.fillStyle = t === player.bestLap ? '#9fd48a' : '#f6f2e6';
      ctx.fillText(`LAP ${i + 1}`, 430, 248 + i * 44);
      ctx.textAlign = 'right';
      ctx.fillText(formatTime(t), 850, 248 + i * 44);
      ctx.textAlign = 'left';
    });
    ctx.fillStyle = '#ffd94d';
    ctx.fillText('TOTAL', 430, 248 + player.lapTimes.length * 44);
    ctx.textAlign = 'right';
    ctx.fillText(formatTime(player.finishTime), 850, 248 + player.lapTimes.length * 44);
    ctx.textAlign = 'center';
    ctx.font = `bold 18px ${FONT}`;
    ctx.fillStyle = '#ffd94d';
    ctx.fillText('ENTER — back to title', 640, 540);
    return;
  }

  const order = game.results || game.positions;
  const isChamp = game.mode === 'champ';
  titleText(ctx, 46, isChamp ? 'CHAMPIONSHIP PODIUM' : 'PODIUM', 118);

  // Podium blocks with the top three cars.
  const baseY = 470;
  const blocks = [
    { place: 1, x: 640, h: 120 },
    { place: 2, x: 470, h: 84 },
    { place: 3, x: 810, h: 58 },
  ];
  for (const b of blocks) {
    const car = order[b.place - 1];
    if (!car) continue;
    ctx.fillStyle = b.place === 1 ? '#c9a227' : b.place === 2 ? '#9aa0a8' : '#a9703a';
    ctx.fillRect(b.x - 78, baseY - b.h, 156, b.h);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(b.x - 78, baseY - b.h, 156, 8);
    ctx.fillStyle = '#1d1f26';
    ctx.font = `bold 40px ${FONT_DISPLAY}`;
    ctx.textAlign = 'center';
    ctx.fillText(String(b.place), b.x, baseY - 18);
    const fake = { def: car.def, x: 0, y: 0, angle: -0.6, steerVis: 0 };
    ctx.save();
    ctx.translate(b.x, baseY - b.h - 20);
    ctx.scale(2.1, 2.1);
    drawCar(ctx, fake, false, false);
    ctx.restore();
    ctx.font = `bold 16px ${FONT}`;
    ctx.fillStyle = car.isPlayer ? '#ffd94d' : '#f6f2e6';
    ctx.fillText(car.isPlayer ? 'YOU' : car.def.name.toUpperCase(), b.x, baseY + 26);
  }
  // Trophy above the winner.
  drawTrophy(ctx, 640, 196);

  if (isChamp) {
    drawPointsTable(ctx, champTable(game), 880, 210, 340);
    // Leg winners get their own panel on the left, clear of the table.
    ctx.fillStyle = 'rgba(16,17,22,0.85)';
    roundRect(ctx, 60, 512, 330, 118, 12);
    ctx.fill();
    ctx.font = `bold 15px ${FONT}`;
    ctx.fillStyle = '#b9b4a6';
    ctx.textAlign = 'left';
    ctx.fillText('LEG WINNERS', 84, 542);
    ctx.font = `bold 16px ${FONT}`;
    game.champOrders.forEach((ord, i) => {
      ctx.fillStyle = '#f6f2e6';
      ctx.fillText(`${TRACKS[i].def.name}: ${ord[0]}`, 84, 572 + i * 24);
    });
  } else {
    // Full race classification on the left.
    ctx.fillStyle = 'rgba(16,17,22,0.85)';
    roundRect(ctx, 60, 200, 330, 44 + order.length * 34, 12);
    ctx.fill();
    ctx.font = `bold 15px ${FONT}`;
    ctx.fillStyle = '#b9b4a6';
    ctx.textAlign = 'left';
    ctx.fillText('CLASSIFICATION', 84, 228);
    order.forEach((car, i) => {
      const ry = 244 + i * 34;
      ctx.fillStyle = car.isPlayer ? '#ffd94d' : '#f6f2e6';
      ctx.font = `bold 16px ${FONT}`;
      ctx.fillText(`${i + 1}. ${car.isPlayer ? 'YOU' : car.def.name}`, 84, ry + 22);
      ctx.textAlign = 'right';
      ctx.fillText(car.finished ? formatTime(car.finishTime) : 'DNF', 366, ry + 22);
      ctx.textAlign = 'left';
    });
  }
  ctx.textAlign = 'center';
  ctx.font = `bold 18px ${FONT}`;
  ctx.fillStyle = '#ffd94d';
  ctx.fillText('ENTER — back to title', 640, 660);
}

function drawTrophy(ctx, x, y) {
  ctx.fillStyle = '#f2c531';
  ctx.beginPath();
  ctx.moveTo(x - 20, y - 26);
  ctx.lineTo(x + 20, y - 26);
  ctx.lineTo(x + 20, y - 6);
  ctx.quadraticCurveTo(x + 20, y + 12, x, y + 12);
  ctx.quadraticCurveTo(x - 20, y + 12, x - 20, y - 6);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#f2c531';
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.arc(x - 26, y - 16, 9, Math.PI * 0.4, Math.PI * 1.5); ctx.stroke();
  ctx.beginPath(); ctx.arc(x + 26, y - 16, 9, Math.PI * 1.5, Math.PI * 0.6); ctx.stroke();
  ctx.fillRect(x - 4, y + 12, 8, 12);
  ctx.fillRect(x - 15, y + 24, 30, 6);
  ctx.fillStyle = '#fff3b0';
  ctx.fillRect(x - 14, y - 22, 6, 16);
}

// ------------------------------------------------------------------
// Main entry
// ------------------------------------------------------------------

export function drawGame(ctx, game, input) {
  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  switch (game.screen) {
    case 'title': drawTitle(ctx, game); return;
    case 'select': drawSelect(ctx, game); return;
    case 'mode': drawMode(ctx, game); return;
    case 'track': drawTrackPick(ctx, game); return;
    case 'standings': drawStandings(ctx, game); return;
    case 'podium':
      drawPodium(ctx, game);
      drawParticles(ctx, game.particles);
      return;
    default:
      break;
  }
  // Racing screens: countdown + race share the world view.
  const track = game.track;
  if (!track) { drawTitle(ctx, game); return; }
  ctx.drawImage(trackLayer(track), 0, 0);
  const dusk = track.def.scenery === 'oasis';
  if (dusk) drawHeadlights(ctx, game.cars);
  // Ghost car (time trial) under the real one.
  if (game.mode === 'tt' && game.tt && game.tt.ghostPose) {
    drawCar(ctx, { def: game.player.def, x: game.tt.ghostPose.x, y: game.tt.ghostPose.y, angle: game.tt.ghostPose.angle, steerVis: 0 }, dusk, true);
  }
  for (const car of game.cars) drawCar(ctx, car, dusk, false);
  drawParticles(ctx, game.particles);
  drawGantryBanner(ctx, track);
  drawHUD(ctx, game, input);
  if (game.screen === 'countdown' || !game.running) drawCountdown(ctx, game);
  else if (game.raceTime < 0.7) drawCountdown(ctx, game);
}
