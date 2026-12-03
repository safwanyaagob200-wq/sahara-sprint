# Sahara Sprint — Grand Prix of the Golden Dunes

[![make.fun bounty](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/safwanyaagob200-wq/sahara-sprint/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/safwanyaagob200-wq/sahara-sprint/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

An entry to the make.fun bounty
[Make the best racing game](https://make.fun/bounty/best-racing-game-20261202-2000):
a top-down desert circuit racer. The whole Golden Dunes circuit fits on one
screen — three laps against three rival cars around an oasis, past the palms
and the grandstand, over a checkered finish line.

## The game

You drive the golden **Golden Falcon**, starting third on the grid against
Sirocco, Mirage and Nomad. The rivals brake for corners, change lanes on the
straights, refuse to rear-end each other, and are gently rubber-banded so the
field stays a field. Leave the asphalt and the sand slows you hard and throws
up dust; clip another car and you trade speed and shove each other apart.

- **Screens** — title, 3-2-1 countdown, racing (lap counter, position, race /
  lap / best times, big speed readout with an off-road warning), pause, and a
  finish screen with the full standings and times.
- **Controls** — Arrows / WASD to drive · P or Esc pauses · R restarts after
  the finish. Mouse: hold and the car steers toward the pointer. Touch (an
  extra for phones): the car accelerates on its own, you steer with the big
  corner buttons — or hold a half of the screen — and brake with BRK; the sand
  is a little kinder to thumbs.
- **Sound** — a synthesized engine note that follows your speed, plus
  countdown, lap and finish jingles, all from the Web Audio API.
- **Best race time** is saved in localStorage.

## Running

No build step — open `game/index.html` in a desktop browser, or serve it:

```
node serve.ts
```

then open http://localhost:8080. `main.ts` is the make.fun hand-in program
(it copies `game/` and `screenshots/` to the output directory and writes
`dossier.json`):

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Files

- `game/index.html` — the page: canvas, styles and the on-screen touch buttons.
- `game/src/` — the game itself, one job per module: `config` (every tuning
  number and colour), `track` (the circuit), `cars` (physics and the rival
  drivers), `race` (grid, laps, standings), `input` (keyboard, mouse, touch),
  `render` (all drawing and the HUD), `sound`, `shots` (the staged screenshot
  scenes) and `main` (boot and the game loop). No libraries, no images, no
  network requests.
- `screenshots/` — 1-grid.jpg, 2-race.jpg, 3-duel.jpg, 4-finish.jpg, real
  renders of the game (see `shots.json` for the staged scenes).
- `vendor/makefun-game.ts` — the make.fun dossier library, copied unchanged
  from the competition kit.
- `serve.ts` — a tiny dev-only static server for `game/`.
- `main.ts` — the hand-in program for the make.fun harness.
