[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/safwanyaagob200-wq/sahara-sprint/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/safwanyaagob200-wq/sahara-sprint/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

# Sahara Sprint — Grand Prix of the Golden Dunes

A top-down desert circuit racer for the [make.fun best-racing-game bounty](https://make.fun/bounty/best-racing-game-20261202-2000). The whole circuit fits on one 1280×720 screen: eight liveried cars, three laps, painted kerbs, a checkered start line, and a golden trophy at the end.

## What's in the game

- **Eight cars on track** — you plus seven named rivals (Sirocco, Mirage, Nomad, Dune Viper, Sandstorm, Zephyr, Boulder), each with its own livery, racing number and driving skill, kept honest by gentle ±6% rubber-banding so the pack stays close.
- **Car select** — three playable machines with real stat differences: the balanced **Falcon GT**, the fast-but-loose **Viper S**, and the grippy **Dune Runner**, presented with stat bars before every race.
- **Three circuits** — the flowing **Golden Dunes** at midday, the tight **Oasis Dusk** at sunset (headlight cones, tail lights, a glinting pond), and the winding **Canyon Run** through red-rock mesas.
- **Three modes** — Quick Race on any circuit, a three-leg **Championship** with a points table (10-8-6-5-4-3-2-1) and a podium finale, and **Time Trial** against the ghost of your best lap with split deltas.
- **Feel** — arcade drift physics, sand that drags you down off-track, dust bursts, tyre smoke, skid marks, spark flashes on contact, speed streaks, soft car-to-car bumps, and a synthesized Web Audio engine (no audio files).
- **Painted art** — textured asphalt with grain and cracks, rippled sand, grandstands with crowds, a start gantry, SAHARA SPRINT billboards, tents and camper vans, waving kerbs and trackside cacti, palms and mesas.

## Controls

- **Arrows / WASD** — steer, accelerate, brake and reverse
- **Enter / Space** — confirm · **Esc** — back · **P** — pause · **R** — restart race · **M** — mute
- **Touch** — the car accelerates on its own; steer with the big corner buttons, brake with BRK, and tap to confirm menus

## Run it

```sh
node serve.ts            # serves game/ on http://localhost:8080
```

No build step and no dependencies: the game is plain static files (`game/index.html` and its ES modules) that run offline in a desktop browser.

## Hand it in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/` to the output directory and writes `dossier.json` with the vendored make.fun library in `vendor/`.

## Layout

- `game/src/config.js` — shared constants · `random.js` — seeded RNG
- `game/src/tracks.js` — the three circuits and their centrelines
- `game/src/cars.js` — car definitions, physics, AI, collisions
- `game/src/select.js` — car-select logic · `input.js` — keyboard + touch
- `game/src/race.js` — state machine, championship, time-trial ghost
- `game/src/render.js` — painted tracks, cars, HUD, screens
- `game/src/particles.js` — dust, smoke, sparks, skids, confetti
- `game/src/sound.js` — Web Audio engine · `shots.js` — staged screenshot scenes
- `game/src/main.js` — boot and the fixed-step frame loop

Screenshots in `shots.json` are real renders of the game's own staged scenes (`?shot=grid|battle|canyon|podium&seed=7`).

MIT licensed — see `LICENSE`.
