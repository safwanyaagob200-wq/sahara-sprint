[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/safwanyaagob200-wq/sahara-sprint/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/safwanyaagob200-wq/sahara-sprint/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

# Sahara Sprint — Grand Prix of the Golden Dunes

A top-down desert circuit racer that runs entirely in the browser: one
1280×720 canvas, the whole track on screen, six cars, three laps, and a
three-round championship across three very different circuits.

## The game

- **Six cars** — you drive the gold **Golden Falcon**, gridding 3rd against
  Sirocco, Mirage, Nomad, Dune Viper and Sandstorm, each with its own pace
  and gentle ±6% rubber-banding so the pack stays honest.
- **Three tracks** — *Golden Dunes* (flowing daytime desert), *Oasis Dusk*
  (a tighter sunset circuit with headlight glow and a palm-fringed pond),
  and *Canyon Run* (a winding pass between red-rock mesas in late light).
- **Modes** — Quick Race on any track, a three-leg **Championship** with
  points (10/8/6/5/4/3), standings between legs and a podium champion
  ceremony, and **Time Trial** against the clock with a ghost of your best
  lap and split deltas.
- **Feel** — arcade physics with real drift: sand slows you and throws up
  dust plumes, hard slides smoke the tyres, bumps spark, skid marks fade,
  and the HUD carries lap, position, a live tower, race/lap/best times and
  a km/h speedo.

## Controls

- **Steer** ←/→ or A/D · **Gas** ↑ or W · **Brake/reverse** ↓ or S
- **P** pause · **R** restart · **M** mute · **Enter** confirm
- **Touch**: the car auto-accelerates; use the big corner steering buttons
  and the GAS/BRK pedals. Steering is smoothed and the sand penalty is
  gentler, so thumbs can race too.

## Run it

```
node serve.ts        # then open http://localhost:8080
```

`main.ts` is the make.fun hand-in program: it copies `game/` and
`screenshots/` to the output directory and writes `dossier.json` with the
vendored make.fun library (`vendor/makefun-game.ts`, copied unchanged from
the bounty kit).

## Layout

- `game/index.html` + `game/styles.css` — the page
- `game/src/` — one job per module: `config` (constants and roster),
  `random` (seeded RNG), `tracks` (spline circuits and painted scenery),
  `cars` (physics, AI, collisions), `input` (keyboard and touch),
  `sound` (Web Audio), `race` (modes, championship, particles, ghost),
  `render` (cars, HUD, menus, podium), `shots` (staged screenshot scenes),
  `main` (boot and loop)
- `screenshots/` — real renders of the game, staged with `?shot=` scenes
