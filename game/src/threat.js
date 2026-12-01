// The night's creatures: wisps that drift in from the dark, and the Hollow
// Stalker that hunts from the second night on. Firelight burns wisps and holds
// both back; a torch swing ends them.

import { DAY_LENGTH, FIRE, NIGHT_LENGTH, STALKER, WISP, WORLD } from './config.js';
import { addFloat, addToast } from './fx.js';
import { isNight } from './daynight.js';
import { hurtPlayer } from './player.js';
import { EVENT_BANISH } from './world.js';
import { nearestFireLight } from './world.js';

function spawnPoint(state, minDist, maxDist) {
  const angle = state.rng.range(0, Math.PI * 2);
  const dist = state.rng.range(minDist, maxDist);
  const x = Math.max(40, Math.min(WORLD.width - 40, state.player.x + Math.cos(angle) * dist));
  const y = Math.max(40, Math.min(WORLD.height - 40, state.player.y + Math.sin(angle) * dist));
  return { x, y };
}

export function updateThreats(state, dt) {
  let events = 0;
  const night = isNight(state.clock);
  const player = state.player;

  // Wisps arrive through the night, more of them as the nights go on.
  if (night) {
    state.wispTimer -= dt;
    const cap = 2 + state.day;
    if (state.wispTimer <= 0 && state.wisps.length < cap) {
      state.wispTimer = WISP.spawnInterval;
      const at = spawnPoint(state, 650, 850);
      state.wisps.push({ ...at, hp: WISP.hp, wobble: state.rng.range(0, Math.PI * 2), speed: WISP.speed });
      if (state.wisps.length === 1) addToast(state, 'Something glows between the trees…');
    }
  }

  const fireRadius = state.weather.rain > 0.4 ? FIRE.lightRadiusRain : FIRE.lightRadius;
  for (let i = state.wisps.length - 1; i >= 0; i -= 1) {
    const wisp = state.wisps[i];
    wisp.wobble += dt * 2;
    const dx = player.x - wisp.x;
    const dy = player.y - wisp.y;
    const dist = Math.hypot(dx, dy) || 1;
    const fireDist = nearestFireLight(state, wisp.x, wisp.y);
    const deepNight = state.clock > DAY_LENGTH + 10 && state.clock < DAY_LENGTH + NIGHT_LENGTH - 10;
    const speed = deepNight ? WISP.speedNightDeep : WISP.speed;
    if (fireDist < fireRadius) {
      // Firelight burns a wisp and drives it back out of the glow.
      wisp.hp -= FIRE.wispBurnPerSecond * dt;
      wisp.x -= (dx / dist) * speed * dt * 1.4;
      wisp.y -= (dy / dist) * speed * dt * 1.4;
      if (state.rng.next() < dt * 8) {
        state.particles.push({
          x: wisp.x, y: wisp.y, vx: state.rng.range(-20, 20), vy: state.rng.range(-30, -5),
          life: 0.5, size: 3, colour: '#b678ff', kind: 'ember',
        });
      }
      if (wisp.hp <= 0) {
        state.wisps.splice(i, 1);
        state.stats.banished += 1;
        addFloat(state, wisp.x, wisp.y - 20, 'wisp burned! +15', '#b678ff');
        events |= EVENT_BANISH;
        continue;
      }
    } else {
      wisp.x += (dx / dist) * speed * dt + Math.cos(wisp.wobble) * 14 * dt;
      wisp.y += (dy / dist) * speed * dt + Math.sin(wisp.wobble) * 14 * dt;
    }
    // A fence line turns a wisp aside.
    for (const fence of state.fences) {
      const fx = Math.cos(fence.angle);
      const fy = Math.sin(fence.angle);
      const along = (wisp.x - fence.x) * fx + (wisp.y - fence.y) * fy;
      const across = Math.abs((wisp.x - fence.x) * -fy + (wisp.y - fence.y) * fx);
      if (Math.abs(along) < fence.length / 2 && across < WISP.fireKeepOut * 0.35) {
        wisp.x += (wisp.x - fence.x) * 0.02;
        wisp.y += (wisp.y - fence.y) * 0.02;
      }
    }
    if (dist < WISP.radius + 16) {
      state.wisps.splice(i, 1);
      if (state.time >= state.player.invulnUntil) {
        events |= hurtPlayer(state, WISP.touchDamage, wisp.x, wisp.y);
        addToast(state, 'A wisp brushed you — its touch is cold as river water.');
      }
    }
  }

  // The Stalker hunts once a night from the second night on.
  if (night && state.day >= 2 && state.stalkerSpawnedNight !== state.day && !state.stalker) {
    state.stalkerSpawnedNight = state.day;
    const at = spawnPoint(state, 800, 950);
    state.stalker = { ...at, hp: STALKER.hp };
    addToast(state, 'The Hollow Stalker is hunting tonight. Stay by the fire.');
  }
  const stalker = state.stalker;
  if (stalker) {
    if (!night) {
      state.stalker = null;
      addToast(state, 'Dawn scatters the Stalker.');
    } else {
      const dx = player.x - stalker.x;
      const dy = player.y - stalker.y;
      const dist = Math.hypot(dx, dy) || 1;
      const fireDist = nearestFireLight(state, stalker.x, stalker.y);
      if (fireDist < STALKER.fireKeepOut) {
        stalker.x -= (dx / dist) * STALKER.speed * dt;
        stalker.y -= (dy / dist) * STALKER.speed * dt;
      } else {
        stalker.x += (dx / dist) * STALKER.speed * dt;
        stalker.y += (dy / dist) * STALKER.speed * dt;
      }
      if (dist < STALKER.radius + 16) {
        stalker.x -= (dx / dist) * 60;
        stalker.y -= (dy / dist) * 60;
        if (state.time >= state.player.invulnUntil) {
          events |= hurtPlayer(state, STALKER.touchDamage, stalker.x, stalker.y);
          addToast(state, 'The Stalker struck you — three torch swings end it.');
        }
      }
    }
  }
  return events;
}
