[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/safwanyaagob200-wq/sahara-sprint/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/safwanyaagob200-wq/sahara-sprint/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

# Sahara Sprint — Grand Prix of the Golden Dunes

A top-down circuit racer in a single 1280×720 screen, built for the
[make.fun best-racing-game bounty](https://make.fun/bounty/best-racing-game-20261202-2000).
Eight cars, four circuits, a nine-car garage whose stat sheets genuinely
change the physics, and a night race in the rain.

## What's in the game

- **9 playable cars** on a cinematic CHOOSE YOUR CAR grid — GT, Hypercar,
  Muscle, Rally, Prototype, Roadster, Desert Truck, Stealth GT — each with
  SPEED / ACCEL / BRAKES / GRIP / DRIFT bars that map to real physics
  numbers (top speed, acceleration, braking, lateral grip, slide).
- **4 tracks**: Golden Dunes (day desert), Oasis Dusk (sunset, headlight
  cones, the oasis pond), Canyon Run (red-rock S-bends between strata
  mesas) and Midnight Rain (night street circuit — wet reflective asphalt,
  neon signs, street lamps, animated rain, spray plumes).
- **3 modes**: Quick Race on any track; a four-leg **Championship** with
  points, standings screens and a podium finale on Midnight Rain; and
  **Time Trial** with a ghost of your best lap and split deltas.
- **8-car races** with rubber-banding AI, soft car-to-car bumps with
  sparks, drift smoke, skid marks, sand dust and rain spray.
- Full HUD: lap, position, live position tower, race/lap/best times and a
  big km/h readout. Podium celebrations with confetti at every finish.
- Synthesized Web Audio: countdown, lap and finish jingles, bump thuds and
  an engine hum that follows your speed. No audio files.

## Controls

- **Keyboard**: arrows / WASD drive, Space (or Shift) handbrake, P pause,
  R restart, M mute, Enter confirms menus.
- **Touch**: auto-gas while racing, big corner steering buttons, GAS/BRK
  pedals, smoothed steering with a high-speed fade, and a gentler
  off-road penalty for thumb drivers.
- **Mouse**: click menu rows and car cards.

## Run it

```
node serve.ts          # then open http://localhost:8080
```

or open `game/index.html` through any static file server. The entry
program (`node main.ts`) copies `game/` and `screenshots/` to the output
directory and writes `dossier.json` with the vendored make.fun library.

## Layout

- `game/index.html` + `game/styles.css` — the page.
- `game/src/` — ES modules, one job each: `config` (constants),
  `random` (seeded RNG), `tracks` (the four circuits), `cars` (roster,
  physics, AI), `particles` (dust/smoke/sparks/spray/confetti/rain),
  `input` (keyboard/mouse/touch), `select` (car & track menus),
  `race` (session, modes, championship, time trial), `render` (all
  drawing), `sound` (Web Audio), `shots` (staged screenshot scenes),
  `main` (boot + fixed-step loop).
- `screenshots/` — four real renders of the game (Midnight Rain action,
  the car grid, a Golden Dunes battle, the championship podium).

MIT licensed — see `LICENSE`.
