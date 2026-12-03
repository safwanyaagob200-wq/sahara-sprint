// The staged scenes behind ?shot=grid|race|duel|finish. A scene resets the race
// and then plays the real rules forward for a fixed count of fixed steps, with a
// rival-style driver at your wheel, so the frame is an honest moment of a real
// race — and because the deals are seeded, the same seed stages the same frame
// every time.
import { STEP } from './config.js';
import { createDriver } from './cars.js';
import { SCREEN_FINISH, SCREEN_RACE } from './render.js';

function runSeconds(race, pilot, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    race.step(STEP, null, pilot);
    if (race.phase === 'finished') break;
  }
}

/**
 * Put the race into the named scene and say which screen to draw over it.
 * Anything that is not race, duel or finish is the start grid.
 */
export function stageShot(name, race, rng) {
  const pilot = createDriver(rng, 0);
  race.reset();
  if (name !== 'race' && name !== 'duel' && name !== 'finish') {
    race.startCountdown();
    return SCREEN_RACE;
  }
  race.phase = 'running';
  if (name === 'race') {
    runSeconds(race, pilot, 13);
    return SCREEN_RACE;
  }
  if (name === 'duel') {
    runSeconds(race, pilot, 31);
    return SCREEN_RACE;
  }
  // finish: drive until your race is done, under a long cap so a scene that
  // goes wrong hands back a race in progress, never a hang.
  runSeconds(race, pilot, 240);
  return race.playerFinished ? SCREEN_FINISH : SCREEN_RACE;
}
