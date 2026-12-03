// The race as a whole: the grid, the countdown, the running order, and the
// moment a lap counts. A car's progress is its distance along the centreline,
// unwrapped each time it crosses the start line, so a lap is a lap however the
// car wiggles — and cutting across the infield wins nothing, because the
// centreline does not move just because you did.
import { GAME, RACERS } from './config.js';
import { createCar, createDriver, placeCar, stepCar, collideCars } from './cars.js';

export const EVENT_LAP = 1;
export const EVENT_FINAL_LAP = 2;
export const EVENT_FINISH = 4;
export const EVENT_COUNT = 8;
export const EVENT_GO = 16;

/** Who stands where on the grid: rival, rival, you, rival. You start third. */
const GRID_ORDER = [1, 2, 0, 3];
/** Each rival's dealt pace, a top speed in px/s (your car tops out at 305). */
const RIVAL_TOP_SPEEDS = [292, 283, 274];

export function createRace(track, rng) {
  const cars = RACERS.map((racer, index) => createCar(racer, index === 0));
  const drivers = cars.map((car, index) => (index === 0 ? null : createDriver(rng, index)));
  cars.forEach((car, index) => {
    if (index > 0) car.topSpeed = RIVAL_TOP_SPEEDS[index - 1];
  });
  const player = cars[0];

  const race = {
    track,
    cars,
    player,
    phase: 'grid', // grid | countdown | running | finished
    countdownT: 0,
    lastCount: -1,
    time: 0,
    standings: [...cars],
    playerFinished: false,
    reset() {
      race.phase = 'grid';
      race.countdownT = 0;
      race.lastCount = -1;
      race.time = 0;
      race.playerFinished = false;
      cars.forEach((car) => {
        car.progress = 0;
        car.lastS = 0;
        car.lap = 0;
        car.lapStart = 0;
        car.lastLap = 0;
        car.bestLap = 0;
        car.finished = false;
        car.finishTime = 0;
        car.nearIndex = 0;
      });
      GRID_ORDER.forEach((carIndex, slot) => {
        const row = Math.floor(slot / 2);
        const col = slot % 2;
        const pose = track.pointAt(-30 - row * 34, col === 0 ? -15 : 15);
        placeCar(cars[carIndex], pose);
        const near = track.nearest(cars[carIndex].x, cars[carIndex].y, -1);
        cars[carIndex].nearIndex = near.index;
        cars[carIndex].lastS = near.s;
        cars[carIndex].progress = -30 - row * 34;
      });
      race.standings = [...cars];
    },
    startCountdown() {
      race.phase = 'countdown';
      race.countdownT = GAME.countdownSeconds;
      race.lastCount = GAME.countdownSeconds + 1;
    },
    /**
     * Advance the race by dt. playerControl drives your car; pass autoPilot (a
     * driver) to let the code drive it instead — the screenshot scenes and the
     * title backdrop do. Returns EVENT_* flags for this step's sounds and banners.
     */
    step(dt, playerControl, autoPilot = null) {
      let events = 0;
      if (race.phase === 'countdown') {
        race.countdownT -= dt;
        const count = Math.ceil(race.countdownT);
        if (count !== race.lastCount && count > 0) {
          race.lastCount = count;
          events |= EVENT_COUNT;
        }
        if (race.countdownT <= 0) {
          race.phase = 'running';
          events |= EVENT_GO;
        }
        return events;
      }
      if (race.phase !== 'running') return events;
      race.time += dt;

      // Rubber-banding, deliberately gentle: a rival a long way back gains a
      // little top speed, one a long way ahead sheds a little. The field stays a field.
      for (let i = 1; i < cars.length; i += 1) {
        const gap = player.progress - cars[i].progress;
        const factor = 1 + Math.max(-0.045, Math.min(0.075, gap / 2600));
        cars[i].topSpeed = RIVAL_TOP_SPEEDS[i - 1] * factor;
      }

      cars.forEach((car, index) => {
        if (car.finished) return;
        const control = index === 0
          ? (autoPilot ? autoPilot.control(car, track, cars, dt) : playerControl)
          : drivers[index].control(car, track, cars, dt);
        stepCar(car, control, track, dt);
        // Unwrap the centreline distance into one continuous progress number.
        const s = track.samples[car.nearIndex].s;
        let ds = s - car.lastS;
        if (ds < -track.length / 2) ds += track.length;
        else if (ds > track.length / 2) ds -= track.length;
        car.progress += ds;
        car.lastS = s;
        const lap = Math.floor(car.progress / track.length);
        if (lap > car.lap) {
          car.lap = lap;
          const lapTime = race.time - car.lapStart;
          car.lapStart = race.time;
          if (lap >= 1 && lapTime > 5) {
            car.lastLap = lapTime;
            if (car.bestLap === 0 || lapTime < car.bestLap) car.bestLap = lapTime;
          }
          if (car === player) {
            if (lap === GAME.laps) events |= EVENT_FINISH;
            else if (lap === GAME.laps - 1) events |= EVENT_FINAL_LAP;
            else if (lap >= 1) events |= EVENT_LAP;
          }
          if (lap >= GAME.laps && !car.finished) {
            car.finished = true;
            car.finishTime = race.time;
          }
        }
      });
      for (let i = 0; i < cars.length; i += 1) {
        for (let j = i + 1; j < cars.length; j += 1) collideCars(cars[i], cars[j]);
      }
      race.standings = [...cars].sort((a, b) => {
        if (a.finished && b.finished) return a.finishTime - b.finishTime;
        if (a.finished) return -1;
        if (b.finished) return 1;
        return b.progress - a.progress;
      });
      if (player.finished && !race.playerFinished) {
        race.playerFinished = true;
        race.phase = 'finished';
      }
      return events;
    },
    /** Your position, 1-based. */
    playerPosition() {
      return race.standings.indexOf(player) + 1;
    },
    /** The lap you are on, 1-based, never more than the race's laps. */
    playerLap() {
      return Math.min(GAME.laps, player.lap + 1);
    },
  };
  race.reset();
  return race;
}
