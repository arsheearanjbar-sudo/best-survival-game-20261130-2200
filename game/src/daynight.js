// The day-night clock and the weather: what the light is doing, and whether the
// hollow is raining or drifting with mist. Nothing here draws anything; it only
// answers questions the world and the renderer ask every step.

import { CYCLE, DAY_LENGTH, NIGHT_LENGTH } from './config.js';

/** 1.0 at noon, 0.0 in the deep night; smooth at dawn and dusk. */
export function lightLevel(clock) {
  const day = DAY_LENGTH;
  const night = NIGHT_LENGTH;
  if (clock < day - 12) return 1;
  if (clock < day) return 1 - ((clock - (day - 12)) / 12) * 0.85;
  if (clock < day + 8) return 0.15;
  if (clock < day + night - 10) return 0.15;
  if (clock < day + night) return 0.15 + ((clock - (day + night - 10)) / 10) * 0.85;
  return 1;
}

export function isNight(clock) {
  return clock >= DAY_LENGTH - 12 && clock < DAY_LENGTH + NIGHT_LENGTH - 10;
}

/** 0 at dawn, 1 at dusk, for the sun/moon dial on the HUD. */
export function dayProgress(clock) {
  return Math.min(1, Math.max(0, clock / DAY_LENGTH));
}

export function nightProgress(clock) {
  return Math.min(1, Math.max(0, (clock - DAY_LENGTH) / NIGHT_LENGTH));
}

/**
 * Weather drifts slowly: rain comes in bursts, mist rolls in and out. The caller
 * passes the state's weather object and the step size; it mutates in place.
 */
export function updateWeather(weather, rng, dt) {
  weather.timer -= dt;
  if (weather.timer <= 0) {
    weather.timer = rng.range(18, 45);
    const roll = rng.next();
    if (roll < 0.22) {
      weather.rainTarget = rng.range(0.5, 1);
      weather.mistTarget = rng.range(0.25, 0.5);
    } else if (roll < 0.55) {
      weather.rainTarget = 0;
      weather.mistTarget = rng.range(0.35, 0.8);
    } else {
      weather.rainTarget = 0;
      weather.mistTarget = rng.range(0.05, 0.3);
    }
  }
  const ease = Math.min(1, dt * 0.25);
  weather.rain += (weather.rainTarget - weather.rain) * ease;
  weather.mist += (weather.mistTarget - weather.mist) * ease;
  weather.drift += dt * 12;
}

export function createWeather(rng) {
  return { rain: 0, rainTarget: 0, mist: 0.25, mistTarget: 0.25, drift: rng.range(0, 1000), timer: rng.range(10, 30) };
}
