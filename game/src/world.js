// The hollow itself: the state every other module works on, how it is grown from a
// seed, and the one step that advances the whole game. The game loop and the
// screenshot stager both call stepGame with an intent; the rules run the same way
// for a player and for the autopilot.

import {
  BUSH, COUNTS, CYCLE, DAY_LENGTH, FENCE, FIRE, FLAX, NIGHT_LENGTH, NIGHTS_TO_WIN,
  PLAYER, RABBIT, ROCK, SCORE, SNARE, STALKER, STEP, TREE, WORLD,
} from './config.js';
import { createRandom } from './random.js';
import { createWeather, isNight, updateWeather } from './daynight.js';
import { addFloat, addScore, addToast } from './fx.js';
import { updatePlayer } from './player.js';
import { updateThreats } from './threat.js';

export { addFloat, addScore, addToast } from './fx.js';

export const EVENT_GATHER = 1;
export const EVENT_BUILD = 2;
export const EVENT_HURT = 4;
export const EVENT_BANISH = 8;
export const EVENT_COOK = 16;
export const EVENT_OVER = 32;
export const EVENT_WIN = 64;

function scatter(rng, count, margin, avoid) {
  const spots = [];
  let guard = 0;
  while (spots.length < count && guard < count * 40) {
    guard += 1;
    const x = rng.range(margin, WORLD.width - margin);
    const y = rng.range(margin, WORLD.height - margin);
    if (avoid.some((a) => Math.hypot(x - a.x, y - a.y) < a.r)) continue;
    if (spots.some((s) => Math.hypot(x - s.x, y - s.y) < 70)) continue;
    spots.push({ x, y });
  }
  return spots;
}

/** A fresh hollow: the keeper at the clearing, resources scattered, nothing built yet. */
export function createWorld(seed) {
  const rng = createRandom(seed);
  const centre = { x: WORLD.width / 2, y: WORLD.height / 2, r: 220 };
  const trees = scatter(rng, COUNTS.trees, 80, [centre]).map((s) => ({
    ...s, hp: TREE.hp, alive: true, sway: rng.range(0, Math.PI * 2), autumn: rng.next() < 0.3,
  }));
  const rocks = scatter(rng, COUNTS.rocks, 80, [centre]).map((s) => ({ ...s, hp: ROCK.hp, alive: true }));
  const bushes = scatter(rng, COUNTS.bushes, 80, [centre]).map((s) => ({
    ...s, berries: BUSH.berries, regrow: 0,
  }));
  const flax = scatter(rng, COUNTS.flax, 80, [centre]).map((s) => ({ ...s, alive: true }));
  const ponds = scatter(rng, COUNTS.ponds, 220, [centre]).map((s) => ({
    ...s, rx: rng.range(90, 150), ry: rng.range(55, 85),
  }));
  const rabbits = scatter(rng, COUNTS.rabbits, 120, [centre]).map((s) => ({
    x: s.x, y: s.y, tx: s.x, ty: s.y, wait: rng.range(0, 3), state: 'graze',
  }));
  const grass = [];
  for (let i = 0; i < 420; i += 1) {
    grass.push({ x: rng.range(40, WORLD.width - 40), y: rng.range(40, WORLD.height - 40), s: rng.range(0.6, 1.4) });
  }
  return {
    seed,
    rng,
    time: 0,
    clock: 8,
    day: 1,
    weather: createWeather(rng),
    player: {
      x: centre.x, y: centre.y, vx: 0, vy: 0, face: 0,
      health: PLAYER.maxHealth, hunger: PLAYER.maxHunger, stamina: PLAYER.maxStamina,
      torch: 0, swing: 0, swingAngle: 0, hurtAt: -99, invulnUntil: 0, cookAt: -1,
      inv: { wood: 0, stone: 0, berry: 0, fiber: 0, meat: 0, cooked: 0 },
    },
    trees, rocks, bushes, flax, ponds, rabbits, grass,
    fires: [], snares: [], fences: [],
    wisps: [], stalker: null,
    particles: [], floats: [], toasts: [],
    stats: { gathered: 0, built: 0, banished: 0, cooked: 0, days: 0 },
    score: 0,
    wispTimer: 8,
    stalkerSpawnedNight: 0,
    over: false, won: false, overReason: '',
    camera: { x: centre.x, y: centre.y },
    best: 0,
  };
}

/** The one step: clock, weather, player, creatures, fires, snares, hunger, particles. */
export function stepGame(state, intent, dt) {
  if (state.over || state.won) return 0;
  let events = 0;
  state.time += dt;
  const wasNight = isNight(state.clock);
  state.clock += dt;
  if (state.clock >= CYCLE) {
    state.clock -= CYCLE;
    state.day += 1;
    state.stats.days += 1;
    addScore(state, SCORE.day);
    addToast(state, `Day ${state.day} dawns — you survived the night.`);
  }
  const nightNow = isNight(state.clock);
  if (nightNow && !wasNight) {
    addToast(state, 'Night falls — the wisps wake. Keep a fire lit.');
  }
  if (!nightNow && wasNight && state.day > NIGHTS_TO_WIN) {
    state.won = true;
    return EVENT_WIN;
  }
  updateWeather(state.weather, state.rng, dt);

  events |= updatePlayer(state, intent, dt);

  // Fires burn down; a fire with no fuel goes out and can be relit with wood.
  for (const fire of state.fires) {
    if (!fire.lit) continue;
    const drain = state.weather.rain > 0.4 ? FIRE.fuelDrainRain : FIRE.fuelDrain;
    fire.fuel -= drain * dt;
    if (state.rng.next() < dt * 6) {
      state.particles.push({
        x: fire.x + state.rng.range(-14, 14), y: fire.y + state.rng.range(-10, 6),
        vx: state.rng.range(-6, 6), vy: state.rng.range(-34, -16), life: state.rng.range(0.4, 0.9),
        size: state.rng.range(2, 4.5), colour: state.rng.next() < 0.5 ? '#ff9a2e' : '#ff5a1f', kind: 'ember',
      });
    }
    if (fire.fuel <= 0) {
      fire.fuel = 0;
      fire.lit = false;
      addToast(state, 'Your campfire has gone out — feed it wood to relight it.');
    }
  }

  // Snares wait for a rabbit to wander in.
  for (const snare of state.snares) {
    if (!snare.armed || snare.caught) continue;
    snare.wait += dt;
    for (const rabbit of state.rabbits) {
      if (rabbit.state !== 'caught' && Math.hypot(rabbit.x - snare.x, rabbit.y - snare.y) < SNARE.radius) {
        rabbit.state = 'caught';
        snare.caught = true;
        snare.armed = false;
        addToast(state, 'Your snare caught a rabbit — press E beside it to take the meat.');
        break;
      }
    }
    if (snare.wait > SNARE.catchSeconds * 2 && !snare.caught) {
      snare.armed = false;
      addToast(state, 'A snare sat empty too long and came undone.');
    }
  }

  // Berry bushes grow their berries back.
  for (const bush of state.bushes) {
    if (bush.berries < BUSH.berries) {
      bush.regrow += dt;
      if (bush.regrow >= BUSH.regrowSeconds) {
        bush.berries = BUSH.berries;
        bush.regrow = 0;
      }
    }
  }

  // Rabbits graze, wander, and bolt from the keeper and from wisps.
  for (const rabbit of state.rabbits) {
    if (rabbit.state === 'caught') continue;
    rabbit.wait -= dt;
    const dx = state.player.x - rabbit.x;
    const dy = state.player.y - rabbit.y;
    const dist = Math.hypot(dx, dy);
    const wispNear = state.wisps.some((w) => Math.hypot(w.x - rabbit.x, w.y - rabbit.y) < 150);
    if (dist < RABBIT.fleeRadius || wispNear) {
      const away = Math.atan2(rabbit.y - state.player.y, rabbit.x - state.player.x);
      rabbit.tx = rabbit.x + Math.cos(away) * 220;
      rabbit.ty = rabbit.y + Math.sin(away) * 220;
      rabbit.state = 'flee';
    } else if (rabbit.wait <= 0) {
      rabbit.tx = rabbit.x + state.rng.range(-160, 160);
      rabbit.ty = rabbit.y + state.rng.range(-160, 160);
      rabbit.wait = state.rng.range(2, 6);
      rabbit.state = 'graze';
    }
    const tx = Math.max(30, Math.min(WORLD.width - 30, rabbit.tx));
    const ty = Math.max(30, Math.min(WORLD.height - 30, rabbit.ty));
    const ddx = tx - rabbit.x;
    const ddy = ty - rabbit.y;
    const dd = Math.hypot(ddx, ddy);
    if (dd > 6) {
      const speed = rabbit.state === 'flee' ? RABBIT.speed * 1.7 : RABBIT.speed * 0.45;
      rabbit.x += (ddx / dd) * speed * dt;
      rabbit.y += (ddy / dd) * speed * dt;
      rabbit.face = Math.atan2(ddy, ddx);
    }
  }

  events |= updateThreats(state, dt);

  // Hunger drains; an empty belly eats into health.
  const player = state.player;
  player.hunger = Math.max(0, player.hunger - (PLAYER.maxHunger / PLAYER.hungerSeconds) * dt);
  if (player.hunger <= 0) {
    player.health -= 2 * dt;
    if (state.rng.next() < dt * 0.5) addFloat(state, player.x, player.y - 30, 'starving…', '#e5484d');
  } else if (player.hunger > 60 && state.time - player.hurtAt > PLAYER.regenDelay) {
    player.health = Math.min(PLAYER.maxHealth, player.health + PLAYER.regenPerSecond * dt);
  }
  if (player.health <= 0) {
    player.health = 0;
    state.over = true;
    state.overReason = state.wisps.length > 0 || state.stalker
      ? 'The hollow took you in the dark.'
      : 'Hunger took you in the hollow.';
    return events | EVENT_OVER;
  }

  // Particles and floating texts fade.
  for (let i = state.particles.length - 1; i >= 0; i -= 1) {
    const p = state.particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
    if (p.life <= 0) state.particles.splice(i, 1);
  }
  for (let i = state.floats.length - 1; i >= 0; i -= 1) {
    const f = state.floats[i];
    f.y -= 26 * dt;
    f.life -= dt;
    if (f.life <= 0) state.floats.splice(i, 1);
  }
  for (let i = state.toasts.length - 1; i >= 0; i -= 1) {
    state.toasts[i].life -= dt;
    if (state.toasts[i].life <= 0) state.toasts.splice(i, 1);
  }

  // The camera follows the keeper, leaning toward where the mouse points, so the
  // danger ahead is on screen before it arrives.
  const cam = state.camera;
  const lookX = intent && intent.aimX !== undefined ? (intent.aimX - player.x) * 0.22 : 0;
  const lookY = intent && intent.aimY !== undefined ? (intent.aimY - player.y) * 0.22 : 0;
  const targetX = Math.max(640, Math.min(WORLD.width - 640, player.x + lookX));
  const targetY = Math.max(360, Math.min(WORLD.height - 360, player.y + lookY));
  cam.x += (targetX - cam.x) * Math.min(1, dt * 5);
  cam.y += (targetY - cam.y) * Math.min(1, dt * 5);
  return events;
}

/** Distance from the keeper to the nearest lit fire, or Infinity when none burns. */
export function nearestFireLight(state, x, y) {
  let best = Infinity;
  for (const fire of state.fires) {
    if (!fire.lit) continue;
    const d = Math.hypot(fire.x - x, fire.y - y);
    if (d < best) best = d;
  }
  return best;
}

export { STEP };
