[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/safwanyaagob200-wq/sahara-sprint/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/safwanyaagob200-wq/sahara-sprint/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

# Sahara Sprint — Grand Prix of the Golden Dunes

An original top-down circuit racer built for the
[make.fun best racing game bounty](https://make.fun/bounty/best-racing-game-20261202-2000).
One screen, one desert circuit, four cars, three laps — and the sand is
always waiting for anyone who gets greedy in the corners.

**Play it:** open `game/index.html` in a desktop browser, or run
`node serve.ts` and visit <http://localhost:8080>. No build step, no
network, no assets: every sprite is drawn in code and every sound is a
Web Audio bleep.

## The race

You drive the gold **Golden Falcon** (الصقر الذهبي) against three AI
rivals — **Sirocco**, **Mirage** and **Nomad** — each with its own pace.
The AI steers a racing line, brakes for the hard bends, and is
rubber-banded by ±6% against your progress, so the pack stays in sight
for the whole race instead of stringing out by lap two.

- A full circuit on one 1280×720 screen: start straight, S-bend, hairpin,
  an oasis in the infield and a grandstand full of spectators.
- Lap counter, live positions with a running order, race / lap / best
  times and a km/h speedometer — all in the frame, all the time.
- Arcade physics with real drift: push too hard and the rear steps out,
  laying skid marks that fade over the next few seconds.
- Off the asphalt the sand caps your speed and throws up dust. Touch
  players get a gentler sand penalty, because fingertip steering is
  coarser than a keyboard.
- Countdown start, FINAL LAP banner, and a finish screen with the full
  standings and everyone's times.

## Controls

| Input | Action |
| --- | --- |
| ↑ / W, ↓ / S | Accelerate, brake / reverse |
| ← → / A D | Steer |
| P | Pause |
| R | Restart the race |
| M | Mute |
| Touch | Auto-accelerates; big ◀ ▶ steering buttons in the bottom corners, GAS / BRK pedals above them, steering smoothed so taps don't spin the car |

## Layout

- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to
  the output directory and writes `dossier.json` with the vendored
  library (`MAKEFUN_OUTPUT_DIR` stands in for `/output` locally).
- `game/` — the playable game: `index.html`, `styles.css`, and ES modules
  under `game/src/`, one job each — `config` (constants), `random`
  (seeded RNG), `track` (the circuit), `cars` (physics and AI), `input`
  (keyboard and touch), `race` (the state machine), `render` (canvas
  drawing and HUD), `sound` (Web Audio), `shots` (the staged scenes the
  screenshots were captured from) and `main` (boot and loop).
- `screenshots/` — four real renders of the game at 1280×720, staged
  through `?shot=grid|race|duel|finish&seed=7`.
- `serve.ts` — a tiny local server for `game/`.
- `vendor/makefun-game.ts` — the make.fun dossier library, copied from
  the competition kit unchanged.

## Handing it in locally

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Run it twice and compare: the output is byte-for-byte identical.

## License

MIT — see [LICENSE](LICENSE).
