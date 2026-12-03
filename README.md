[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/safwanyaagob200-wq/sahara-sprint/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/safwanyaagob200-wq/sahara-sprint/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

# Sahara Sprint — Grand Prix of the Golden Dunes

A top-down desert circuit racer that runs entirely in the browser: no build
step, no assets, no network. Two circuits, six cars, one golden falcon.

## The game

- **Six-car fields** — you drive the gold **Golden Falcon** against five
  rivals (Sirocco, Mirage, Nomad, Dune Viper, Sandstorm) with distinct AI
  skills and gentle rubber-banding, so the pack stays close and honest.
- **Two tracks** — *Golden Dunes*, a flowing daytime desert circuit, and
  *Oasis Dusk*, a tighter course at sunset with headlight glow, palm shade
  and a glinting oasis.
- **Championship mode** — race both tracks back to back, score points by
  finishing position (10/8/6/5/4/3), and lift the Golden Dunes trophy on the
  champion screen. Or take a single 3-lap Quick Race on either track.
- **Arcade handling** — speed-scaled steering with a touch of drift, sand
  that drags you down off-line, dust bursts, fading skid marks, soft car
  bumps, a 3-2-1-GO countdown and a FINAL LAP flash.
- **Full HUD** — lap counter, live position tower, race / lap / best times
  and a km/h speed readout.
- **Keyboard and touch** — arrows or WASD (P pause, R restart, M mute); on
  touch screens the car auto-accelerates and big corner buttons steer, with
  GAS/BRK pedals.
- **Sound** — small Web Audio bleeps and an engine hum, synthesized live;
  nothing is loaded.

## Run it

```sh
node serve.ts            # then open http://localhost:8080
```

## Hand it in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` copies `game/` and `screenshots/` to the output directory and
writes `dossier.json` with the vendored make.fun library. Running it twice
produces identical bytes.

## Layout

- `game/index.html` — the page; `game/styles.css` — page and touch controls.
- `game/src/` — one job per module: `config` (constants and roster),
  `random` (seeded RNG), `tracks` (both circuits and their scenery),
  `cars` (physics and AI drivers), `input` (keyboard and touch),
  `race` (state machine, timing, championship), `render` (track painting,
  HUD and screens), `sound` (Web Audio), `shots` (staged screenshot
  scenes), `main` (boot and loop).
- `vendor/makefun-game.ts` — the make.fun dossier library, vendored
  unchanged from the competition kit.

An entry to the make.fun bounty
[best-racing-game-20261202-2000](https://make.fun/bounty/best-racing-game-20261202-2000).
Referral: [make.fun/r/r4ps8fd3](https://make.fun/r/r4ps8fd3).

## License

MIT — see `LICENSE`.
