[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/safwanyaagob200-wq/sahara-sprint/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/safwanyaagob200-wq/sahara-sprint/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

# Sahara Sprint — Grand Prix of the Golden Dunes

A top-down circuit racing game for the desktop browser, built for the
[make.fun best-racing-game bounty](https://make.fun/bounty/best-racing-game-20261202-2000).
Pick one of nine cars, race eight-car fields across four lush, hand-painted
circuits — a rainy Japanese touge under a torii gate, the Golden Dunes home
circuit, a neon city at night and a red-rock canyon — drift to charge your
boost, and chase the Sahara Cup.

## Play

Serve the `game/` folder with any static file server and open `index.html`:

```
node serve.ts        # then open http://localhost:8077
```

Or run the hand-in program, which copies the game and its screenshots to an
output directory and writes the dossier:

```
MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Controls

- **Arrows / WASD** — steer, accelerate, brake and reverse
- **Space** — boost (fills by drifting and near-miss overtakes)
- **P** pause · **R** restart · **M** mute · **Enter** confirm
- Touch devices get on-screen pedals and steering zones with auto-gas.

## V7 — racecraft update

- **Live standings tower** — every race shows all 8 cars in running order
  with driver nicknames and live time gaps, your row highlighted.
- **Draft / slipstream** — tuck in behind a rival and a DRAFT chip lights
  up: a small speed bonus and faster boost charge while you hold the tow.
- **Brake boards** — 150 / 100 / 50 distance boards stand before the big
  corners on every track, so braking points can be learned and hit.
- **Named rivals** — eight drivers with nicknames ("TORII", "DUSTLINE",
  "EL RAPIDO", "SAKURA", "MIRAGE", "APEX", "CONDOR", "MONSOON") who follow
  you through the tower, the results and the podium.

## Modes

- **Quick Race** — any of the four tracks, 3 laps, 8 cars.
- **Championship** — the four-leg Sahara Cup with points and standings.
- **Time Trial** — solo 3 laps against the ghost of your best lap.

## Layout

- `main.ts` — the hand-in program (copies `game/` + `screenshots/`, writes `dossier.json` via `vendor/makefun-game.ts`)
- `game/` — the playable game: `index.html`, `styles.css` and ES modules under `src/` (config, random, tracks, cars, input, particles, sound, race, render, select, screens, shots, main)
- `screenshots/` — real renders of the game, taken in a browser
- `serve.ts` — a tiny static server for local play

MIT licensed.
