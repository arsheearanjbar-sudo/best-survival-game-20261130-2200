// The screenshot scenes behind ?shot=day|craft|night|dawn. Each one plays the
// real rules forward from a fresh world for a fixed plan, steered by a simple
// autopilot, so every frame is what a short game really looks like and the same
// seed always gives the same frame.

import { DAY_LENGTH, NIGHT_LENGTH, PLAYER, STEP } from './config.js';
import { createWorld, stepGame } from './world.js';
import { SCREEN_PLAY } from './render.js';

function baseIntent(state) {
  return {
    mx: 0, my: 0, sprint: false, attack: false, interact: false, eat: false,
    feed: false, craft: 0, aimX: state.player.x, aimY: state.player.y,
  };
}

function moveToward(state, x, y) {
  const dx = x - state.player.x;
  const dy = y - state.player.y;
  const d = Math.hypot(dx, dy);
  if (d < 1) return { mx: 0, my: 0 };
  return { mx: dx / d, my: dy / d };
}

function nearest(list, x, y, test) {
  let best = null;
  let bestD = Infinity;
  for (const node of list) {
    if (test && !test(node)) continue;
    const d = Math.hypot(node.x - x, node.y - y);
    if (d < bestD) {
      bestD = d;
      best = node;
    }
  }
  return best;
}

/** Walk to a point; done once inside `range` of it. */
function gotoStep(x, y, range) {
  return {
    tick(state) {
      const d = Math.hypot(x - state.player.x, y - state.player.y);
      if (d <= range) return { intent: baseIntent(state), done: true };
      return { intent: { ...baseIntent(state), ...moveToward(state, x, y), aimX: x, aimY: y }, done: false };
    },
  };
}

/** Chop a tree, mine a rock, or gather berries / flax: walk there, work it, done. */
function harvestStep(kind) {
  let target = null;
  let pulsed = false;
  return {
    tick(state) {
      const p = state.player;
      if (kind === 'tree' || kind === 'rock') {
        if (!target) {
          target = nearest(kind === 'tree' ? state.trees : state.rocks, p.x, p.y, (n) => n.alive);
          if (!target) return { intent: baseIntent(state), done: true };
        }
        if (!target.alive) return { intent: baseIntent(state), done: true };
        const d = Math.hypot(target.x - p.x, target.y - p.y);
        if (d > PLAYER.gatherRange) {
          return { intent: { ...baseIntent(state), ...moveToward(state, target.x, target.y), aimX: target.x, aimY: target.y }, done: false };
        }
        return { intent: { ...baseIntent(state), attack: true, aimX: target.x, aimY: target.y }, done: false };
      }
      if (!target) {
        target = kind === 'bush'
          ? nearest(state.bushes, p.x, p.y, (n) => n.berries > 0)
          : nearest(state.flax, p.x, p.y, (n) => n.alive);
        if (!target) return { intent: baseIntent(state), done: true };
      }
      const d = Math.hypot(target.x - p.x, target.y - p.y);
      if (d > PLAYER.interactRange - 6) {
        return { intent: { ...baseIntent(state), ...moveToward(state, target.x, target.y), aimX: target.x, aimY: target.y }, done: false };
      }
      if (!pulsed) {
        pulsed = true;
        return { intent: { ...baseIntent(state), interact: true }, done: false };
      }
      return { intent: baseIntent(state), done: true };
    },
  };
}

/** Build a recipe once it is affordable, at the keeper's side plus an offset. */
function craftStep(id, dx, dy) {
  let pulsed = false;
  let before = -1;
  return {
    tick(state) {
      const p = state.player;
      if (before < 0) {
        before = id === 'fire' ? state.fires.length : id === 'snare' ? state.snares.length : id === 'fence' ? state.fences.length : p.torch;
      }
      if (!pulsed) {
        pulsed = true;
        return { intent: { ...baseIntent(state), craft: id, aimX: p.x + dx, aimY: p.y + dy }, done: false };
      }
      const now = id === 'fire' ? state.fires.length : id === 'snare' ? state.snares.length : id === 'fence' ? state.fences.length : p.torch;
      if (now !== before) return { intent: baseIntent(state), done: true };
      return { intent: baseIntent(state), done: true };
    },
  };
}

/** Feed the nearest fire one piece of wood, twice — feeding relights a dead fire. */
function feedStep() {
  let ticks = 0;
  return {
    tick(state) {
      const fire = nearest(state.fires, state.player.x, state.player.y, null);
      if (!fire) return { intent: baseIntent(state), done: true };
      const d = Math.hypot(fire.x - state.player.x, fire.y - state.player.y);
      if (d > PLAYER.interactRange) {
        return { intent: { ...baseIntent(state), ...moveToward(state, fire.x, fire.y), aimX: fire.x, aimY: fire.y }, done: false };
      }
      ticks += 1;
      if (ticks <= 2) return { intent: { ...baseIntent(state), feed: true }, done: false };
      return { intent: baseIntent(state), done: true };
    },
  };
}

/** Wait until a condition holds (or a timeout, so a shot never hangs). */
function waitUntilStep(test, timeoutSeconds) {
  let waited = 0;
  return {
    tick(state) {
      waited += STEP;
      if (test(state) || waited >= timeoutSeconds) return { intent: baseIntent(state), done: true };
      return { intent: baseIntent(state), done: false };
    },
  };
}

function waitStep(seconds) {
  let waited = 0;
  return {
    tick(state) {
      waited += STEP;
      if (waited >= seconds) return { intent: baseIntent(state), done: true };
      return { intent: baseIntent(state), done: false };
    },
  };
}

/** Hunt the nearest wisp: walk to it and swing when it is in reach. */
function fightStep(seconds) {
  let waited = 0;
  return {
    tick(state) {
      waited += STEP;
      if (waited >= seconds) return { intent: baseIntent(state), done: true };
      const wisp = nearest(state.wisps, state.player.x, state.player.y, null);
      if (!wisp) return { intent: baseIntent(state), done: false };
      const d = Math.hypot(wisp.x - state.player.x, wisp.y - state.player.y);
      if (d > PLAYER.swingRange * 0.8) {
        return { intent: { ...baseIntent(state), ...moveToward(state, wisp.x, wisp.y), aimX: wisp.x, aimY: wisp.y }, done: false };
      }
      return { intent: { ...baseIntent(state), attack: true, aimX: wisp.x, aimY: wisp.y }, done: false };
    },
  };
}

/** Set a snare where a grazing rabbit is headed, step away, and wait for the catch. */
function snareStep() {
  let phase = 0;
  let spot = null;
  let waited = 0;
  return {
    tick(state) {
      const p = state.player;
      if (phase === 0) {
        const rabbit = nearest(state.rabbits, p.x, p.y, (r) => r.state !== 'caught');
        if (!rabbit) return { intent: baseIntent(state), done: true };
        spot = { x: rabbit.tx, y: rabbit.ty };
        phase = 1;
      }
      if (phase === 1) {
        const d = Math.hypot(spot.x - p.x, spot.y - p.y);
        if (d > 30) {
          return { intent: { ...baseIntent(state), ...moveToward(state, spot.x, spot.y), aimX: spot.x, aimY: spot.y }, done: false };
        }
        phase = 2;
        return { intent: { ...baseIntent(state), craft: '3', aimX: spot.x, aimY: spot.y }, done: false };
      }
      if (phase === 2) {
        if (state.snares.length === 0) return { intent: baseIntent(state), done: true };
        phase = 3;
        const away = { x: p.x + 200, y: p.y - 120 };
        return { intent: { ...baseIntent(state), ...moveToward(state, away.x, away.y), aimX: away.x, aimY: away.y }, done: false };
      }
      waited += STEP;
      const snare = state.snares[state.snares.length - 1];
      if (snare.caught || waited > 45) return { intent: baseIntent(state), done: true };
      const d = Math.hypot(spot.x - p.x, spot.y - p.y);
      if (d < 150) {
        return { intent: { ...baseIntent(state), ...moveToward(state, p.x + 220, p.y - 140), aimX: p.x + 220, aimY: p.y - 140 }, done: false };
      }
      return { intent: baseIntent(state), done: false };
    },
  };
}

/** Take meat from a caught snare, then cook it at the fire. */
function cookStep() {
  let phase = 0;
  let pulsed = false;
  return {
    tick(state) {
      const p = state.player;
      if (phase === 0) {
        const snare = state.snares.find((s) => s.caught);
        if (!snare) return { intent: baseIntent(state), done: true };
        const d = Math.hypot(snare.x - p.x, snare.y - p.y);
        if (d > PLAYER.interactRange - 6) {
          return { intent: { ...baseIntent(state), ...moveToward(state, snare.x, snare.y), aimX: snare.x, aimY: snare.y }, done: false };
        }
        if (!pulsed) {
          pulsed = true;
          return { intent: { ...baseIntent(state), interact: true }, done: false };
        }
        phase = 1;
        pulsed = false;
      }
      if (phase === 1) {
        const fire = nearest(state.fires, p.x, p.y, (f) => f.lit);
        if (!fire || p.inv.meat <= 0) return { intent: baseIntent(state), done: true };
        const d = Math.hypot(fire.x - p.x, fire.y - p.y);
        if (d > PLAYER.interactRange) {
          return { intent: { ...baseIntent(state), ...moveToward(state, fire.x, fire.y), aimX: fire.x, aimY: fire.y }, done: false };
        }
        if (!pulsed) {
          pulsed = true;
          return { intent: { ...baseIntent(state), interact: true }, done: false };
        }
        if (p.cookAt < 0 && p.inv.cooked > 0) return { intent: baseIntent(state), done: true };
        return { intent: baseIntent(state), done: false };
      }
      return { intent: baseIntent(state), done: true };
    },
  };
}

/** Walk back to the nearest campfire and stand by it for a couple of seconds. */
function gotoFireStep() {
  let waited = 0;
  return {
    tick(state) {
      const fire = nearest(state.fires, state.player.x, state.player.y, null);
      if (!fire) return { intent: baseIntent(state), done: true };
      const d = Math.hypot(fire.x - state.player.x, fire.y - state.player.y);
      if (d > 120) {
        return { intent: { ...baseIntent(state), ...moveToward(state, fire.x, fire.y), aimX: fire.x, aimY: fire.y }, done: false };
      }
      waited += STEP;
      if (waited >= 2) return { intent: baseIntent(state), done: true };
      return { intent: baseIntent(state), done: false };
    },
  };
}

/** Stay alive until a condition holds: fight anything close, eat when hungry,
    keep the campfire fed, and hold near the firelight. */
function surviveStep(test, timeoutSeconds) {
  let waited = 0;
  let ateAt = -99;
  return {
    tick(state) {
      waited += STEP;
      if (test(state) || waited >= timeoutSeconds || state.over || state.won) {
        return { intent: baseIntent(state), done: true };
      }
      const p = state.player;
      // Fight the nearest threat that comes close.
      let foe = null;
      if (state.stalker) foe = { x: state.stalker.x, y: state.stalker.y };
      const wisp = nearest(state.wisps, p.x, p.y, null);
      if (wisp) {
        const dw = Math.hypot(wisp.x - p.x, wisp.y - p.y);
        if (!foe || dw < Math.hypot(foe.x - p.x, foe.y - p.y)) foe = { x: wisp.x, y: wisp.y };
      }
      if (foe) {
        const d = Math.hypot(foe.x - p.x, foe.y - p.y);
        if (d < 240) {
          if (d > PLAYER.swingRange * 0.8) {
            return { intent: { ...baseIntent(state), ...moveToward(state, foe.x, foe.y), aimX: foe.x, aimY: foe.y }, done: false };
          }
          return { intent: { ...baseIntent(state), attack: true, aimX: foe.x, aimY: foe.y }, done: false };
        }
      }
      // Eat when hungry and food is at hand (one bite a second at most).
      if (p.hunger < 50 && (p.inv.cooked > 0 || p.inv.berry > 0) && state.time - ateAt > 1) {
        ateAt = state.time;
        return { intent: { ...baseIntent(state), eat: true }, done: false };
      }
      // Tend the fire when standing by it and wood is spare.
      const fire = nearest(state.fires, p.x, p.y, null);
      if (fire && Math.hypot(fire.x - p.x, fire.y - p.y) <= PLAYER.interactRange
          && p.inv.wood > 0 && (!fire.lit || fire.fuel < 40)) {
        return { intent: { ...baseIntent(state), feed: true }, done: false };
      }
      // Hold near the firelight; otherwise stand and watch.
      if (fire) {
        const d = Math.hypot(fire.x - p.x, fire.y - p.y);
        if (d > 120) {
          return { intent: { ...baseIntent(state), ...moveToward(state, fire.x, fire.y), aimX: fire.x, aimY: fire.y }, done: false };
        }
      }
      return { intent: baseIntent(state), done: false };
    },
  };
}

function runPlan(state, steps, maxSeconds) {
  let index = 0;
  const limit = Math.floor(maxSeconds / STEP);
  for (let i = 0; i < limit && index < steps.length; i += 1) {
    if (state.over || state.won) break;
    const result = steps[index].tick(state);
    stepGame(state, result.intent, STEP);
    if (result.done) index += 1;
  }
  // Let the camera settle on the keeper before the frame is taken.
  for (let i = 0; i < 30; i += 1) stepGame(state, baseIntent(state), STEP);
}

const GATHER = [harvestStep('tree'), harvestStep('tree'), harvestStep('rock'), harvestStep('rock'), harvestStep('flax')];

/**
 * Set `state` to the named scene and return the screen to draw over it.
 * Any other name stages the day scene.
 */
export function stageShot(name, state) {
  if (name === 'craft') {
    runPlan(state, [...GATHER, craftStep('fire', 70, 40), craftStep('torch', 0, 0)], 80);
    return { screen: SCREEN_PLAY, showCraft: true };
  }
  if (name === 'night') {
    runPlan(state, [
      ...GATHER,
      craftStep('fire', 70, 40),
      harvestStep('tree'),
      feedStep(),
      craftStep('torch', 0, 0),
      waitUntilStep((s) => s.clock > DAY_LENGTH + 12, 120),
      feedStep(),
      fightStep(8),
      gotoFireStep(),
      waitStep(2),
    ], 190);
    return { screen: SCREEN_PLAY, showCraft: false };
  }
  if (name === 'dawn') {
    runPlan(state, [
      ...GATHER,
      harvestStep('bush'),
      craftStep('fire', 70, 40),
      craftStep('fence', -90, 60),
      craftStep('fence', 90, -40),
      snareStep(),
      feedStep(),
      cookStep(),
      harvestStep('tree'),
      surviveStep((s) => s.day >= 3 && s.clock < 24, 400),
    ], 420);
    return { screen: SCREEN_PLAY, showCraft: false };
  }
  runPlan(state, [harvestStep('tree'), harvestStep('bush'), harvestStep('rock')], 40);
  return { screen: SCREEN_PLAY, showCraft: false };
}

export function createShotWorld(name) {
  const seeds = { day: 7, craft: 7, night: 11, dawn: 3 };
  return createWorld(seeds[name] || 7);
}
