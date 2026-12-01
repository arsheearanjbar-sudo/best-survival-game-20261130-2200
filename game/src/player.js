// The lantern-keeper: movement, the torch swing that chops wood and banishes
// wisps, gathering, eating, feeding the fire, and cooking. One update per step;
// the intent comes from the keyboard and mouse, or from the screenshot autopilot.

import {
  BUSH, FENCE, FIRE, FLAX, PLAYER, ROCK, SCORE, SNARE, TREE, WORLD,
} from './config.js';
import { addFloat, addScore, addToast } from './fx.js';
import { EVENT_BANISH, EVENT_GATHER, EVENT_HURT, EVENT_COOK } from './world.js';
import { tryCraft } from './craft.js';

/** Hurt the keeper: knockback, a red float, and the regen clock reset. */
export function hurtPlayer(state, damage, fromX, fromY) {
  const player = state.player;
  player.health -= damage;
  player.hurtAt = state.time;
  // One second of grace after a hit, so a creature standing on the keeper
  // cannot land three blows in a single second.
  player.invulnUntil = state.time + 1.0;
  addFloat(state, player.x, player.y - 34, `-${damage}`, '#e5484d');
  const dx = player.x - fromX;
  const dy = player.y - fromY;
  const d = Math.hypot(dx, dy) || 1;
  player.x = Math.max(24, Math.min(WORLD.width - 24, player.x + (dx / d) * 26));
  player.y = Math.max(24, Math.min(WORLD.height - 24, player.y + (dy / d) * 26));
  return EVENT_HURT;
}

function nearestNode(list, x, y, range) {
  let best = null;
  let bestD = range;
  for (const node of list) {
    if (!node.alive && node.alive !== undefined) continue;
    const d = Math.hypot(node.x - x, node.y - y);
    if (d < bestD) {
      bestD = d;
      best = node;
    }
  }
  return best;
}

/** What the swing hits first: a tree, a rock, a wisp or the stalker, in that order. */
function resolveSwing(state) {
  const player = state.player;
  const reach = PLAYER.swingRange;
  const angle = player.swingAngle;
  const inArc = (x, y, radius) => {
    const dx = x - player.x;
    const dy = y - player.y;
    const d = Math.hypot(dx, dy);
    if (d > reach + radius) return false;
    const a = Math.atan2(dy, dx);
    let diff = Math.abs(a - angle);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    return diff < PLAYER.swingArc / 2 + Math.atan2(radius, Math.max(d, 1));
  };
  let events = 0;
  const tree = nearestNode(state.trees.filter((t) => t.alive), player.x, player.y, reach + TREE.radius);
  if (tree && inArc(tree.x, tree.y, TREE.radius)) {
    tree.hp -= 1;
    addFloat(state, tree.x, tree.y - 30, 'chop', '#f2e6c9');
    if (tree.hp <= 0) {
      tree.alive = false;
      player.inv.wood += TREE.wood;
      state.stats.gathered += TREE.wood;
      addScore(state, SCORE.gather * TREE.wood);
      addFloat(state, tree.x, tree.y - 44, `+${TREE.wood} wood`, '#c9b458');
      state.particles.push({ x: tree.x, y: tree.y, vx: 0, vy: 0, life: 0.5, size: 20, colour: '#5a3d26', kind: 'ring' });
    }
    return events | EVENT_GATHER;
  }
  const rock = nearestNode(state.rocks.filter((r) => r.alive), player.x, player.y, reach + ROCK.radius);
  if (rock && inArc(rock.x, rock.y, ROCK.radius)) {
    rock.hp -= 1;
    addFloat(state, rock.x, rock.y - 30, 'chip', '#f2e6c9');
    if (rock.hp <= 0) {
      rock.alive = false;
      player.inv.stone += ROCK.stone;
      state.stats.gathered += ROCK.stone;
      addScore(state, SCORE.gather * ROCK.stone);
      addFloat(state, rock.x, rock.y - 44, `+${ROCK.stone} stone`, '#8d8d94');
    }
    return events | EVENT_GATHER;
  }
  for (let i = state.wisps.length - 1; i >= 0; i -= 1) {
    const wisp = state.wisps[i];
    if (inArc(wisp.x, wisp.y, 14)) {
      state.wisps.splice(i, 1);
      state.stats.banished += 1;
      addScore(state, SCORE.banish);
      addFloat(state, wisp.x, wisp.y - 20, 'banished! +15', '#b678ff');
      state.particles.push({ x: wisp.x, y: wisp.y, vx: 0, vy: 0, life: 0.6, size: 26, colour: '#b678ff', kind: 'ring' });
      return events | EVENT_BANISH;
    }
  }
  const stalker = state.stalker;
  if (stalker && inArc(stalker.x, stalker.y, 30)) {
    stalker.hp -= 1;
    addFloat(state, stalker.x, stalker.y - 40, 'hit!', '#f2e6c9');
    if (stalker.hp <= 0) {
      state.stalker = null;
      state.stats.banished += 1;
      addScore(state, 50);
      addToast(state, 'The Hollow Stalker dissolves into mist. +50');
      addFloat(state, stalker.x, stalker.y - 50, 'stalker banished! +50', '#b678ff');
    }
    return events | EVENT_BANISH;
  }
  return events;
}

/** The E key: berries, flax, a caught rabbit, or starting to cook at a fire. */
function interact(state) {
  const player = state.player;
  let best = null;
  let bestD = PLAYER.interactRange;
  for (const bush of state.bushes) {
    if (bush.berries <= 0) continue;
    const d = Math.hypot(bush.x - player.x, bush.y - player.y);
    if (d < bestD) {
      bestD = d;
      best = { kind: 'bush', node: bush };
    }
  }
  for (const tuft of state.flax) {
    if (!tuft.alive) continue;
    const d = Math.hypot(tuft.x - player.x, tuft.y - player.y);
    if (d < bestD) {
      bestD = d;
      best = { kind: 'flax', node: tuft };
    }
  }
  for (const snare of state.snares) {
    if (!snare.caught) continue;
    const d = Math.hypot(snare.x - player.x, snare.y - player.y);
    if (d < bestD) {
      bestD = d;
      best = { kind: 'snare', node: snare };
    }
  }
  for (const fire of state.fires) {
    if (!fire.lit || player.inv.meat <= 0) continue;
    const d = Math.hypot(fire.x - player.x, fire.y - player.y);
    if (d < bestD + 30) {
      bestD = d;
      best = { kind: 'cook', node: fire };
    }
  }
  if (!best) return 0;
  if (best.kind === 'bush') {
    player.inv.berry += best.node.berries;
    state.stats.gathered += best.node.berries;
    addScore(state, SCORE.gather * best.node.berries);
    addFloat(state, best.node.x, best.node.y - 30, `+${best.node.berries} berries`, '#c73e5e');
    best.node.berries = 0;
    best.node.regrow = 0;
    return EVENT_GATHER;
  }
  if (best.kind === 'flax') {
    best.node.alive = false;
    player.inv.fiber += FLAX.fiber;
    state.stats.gathered += FLAX.fiber;
    addScore(state, SCORE.gather * FLAX.fiber);
    addFloat(state, best.node.x, best.node.y - 26, `+${FLAX.fiber} fiber`, '#c9b458');
    return EVENT_GATHER;
  }
  if (best.kind === 'snare') {
    best.node.caught = false;
    player.inv.meat += 1;
    addFloat(state, best.node.x, best.node.y - 26, '+1 raw meat', '#d98a6a');
    addToast(state, 'Raw meat taken. Cook it at a campfire with E.');
    return EVENT_GATHER;
  }
  player.cookAt = state.time;
  return 0;
}

function eat(state) {
  const player = state.player;
  if (player.inv.cooked > 0) {
    player.inv.cooked -= 1;
    player.hunger = Math.min(PLAYER.maxHunger, player.hunger + 45);
    player.health = Math.min(PLAYER.maxHealth, player.health + 8);
    addFloat(state, player.x, player.y - 30, 'ate cooked meat +45', '#7fc76a');
    return;
  }
  if (player.inv.berry > 0) {
    player.inv.berry -= 1;
    player.hunger = Math.min(PLAYER.maxHunger, player.hunger + 18);
    addFloat(state, player.x, player.y - 30, 'ate a berry +18', '#7fc76a');
    return;
  }
  addToast(state, 'Nothing to eat — gather berries or cook meat.');
}

/** F feeds the nearest fire a piece of wood, or relights it when it went out. */
function feedFire(state) {
  const player = state.player;
  if (player.inv.wood <= 0) {
    addToast(state, 'No wood to feed the fire.');
    return;
  }
  let best = null;
  let bestD = PLAYER.interactRange + 40;
  for (const fire of state.fires) {
    const d = Math.hypot(fire.x - player.x, fire.y - player.y);
    if (d < bestD) {
      bestD = d;
      best = fire;
    }
  }
  if (!best) {
    addToast(state, 'No campfire near enough to feed.');
    return;
  }
  player.inv.wood -= 1;
  best.fuel = Math.min(FIRE.maxFuel, best.fuel + FIRE.fuelPerWood);
  if (!best.lit) {
    best.lit = true;
    addToast(state, 'The campfire catches again.');
  } else {
    addFloat(state, best.x, best.y - 30, 'fire fed', '#ff9a2e');
  }
}

export function updatePlayer(state, intent, dt) {
  const player = state.player;
  let events = 0;
  const sprinting = intent.sprint && player.stamina > 1 && (intent.mx !== 0 || intent.my !== 0);
  const speed = sprinting ? PLAYER.sprintSpeed : PLAYER.speed;
  if (sprinting) player.stamina = Math.max(0, player.stamina - PLAYER.staminaDrain * dt);
  else player.stamina = Math.min(PLAYER.maxStamina, player.stamina + PLAYER.staminaRegen * dt);

  const mx = intent.mx || 0;
  const my = intent.my || 0;
  const len = Math.hypot(mx, my);
  if (len > 0) {
    player.vx = (mx / len) * speed;
    player.vy = (my / len) * speed;
    player.face = Math.atan2(my, mx);
  } else {
    player.vx = 0;
    player.vy = 0;
  }
  player.x = Math.max(24, Math.min(WORLD.width - 24, player.x + player.vx * dt));
  player.y = Math.max(24, Math.min(WORLD.height - 24, player.y + player.vy * dt));

  // Trees and rocks are solid; fences are warded, so the keeper walks through them.
  for (const tree of state.trees) {
    if (!tree.alive) continue;
    const dx = player.x - tree.x;
    const dy = player.y - tree.y;
    const d = Math.hypot(dx, dy);
    const min = TREE.radius * 0.7 + PLAYER.radius;
    if (d > 0 && d < min) {
      player.x = tree.x + (dx / d) * min;
      player.y = tree.y + (dy / d) * min;
    }
  }
  for (const rock of state.rocks) {
    if (!rock.alive) continue;
    const dx = player.x - rock.x;
    const dy = player.y - rock.y;
    const d = Math.hypot(dx, dy);
    const min = ROCK.radius * 0.8 + PLAYER.radius;
    if (d > 0 && d < min) {
      player.x = rock.x + (dx / d) * min;
      player.y = rock.y + (dy / d) * min;
    }
  }

  if (player.torch > 0) player.torch -= dt;
  if (player.swing > 0) player.swing -= dt;
  if (intent.attack && player.swing <= 0) {
    player.swing = PLAYER.swingSeconds;
    player.swingAngle = Math.atan2(intent.aimY - player.y, intent.aimX - player.x);
    events |= resolveSwing(state);
  }
  if (intent.interact) events |= interact(state);
  if (intent.eat) eat(state);
  if (intent.feed) feedFire(state);
  if (intent.craft) {
    const built = tryCraft(state, intent.craft, intent.aimX, intent.aimY);
    if (built) events |= 2;
  }

  // Cooking finishes after three seconds beside the fire.
  if (player.cookAt >= 0) {
    const fire = state.fires.find((f) => f.lit && Math.hypot(f.x - player.x, f.y - player.y) < PLAYER.interactRange + 40);
    if (!fire || player.inv.meat <= 0) {
      player.cookAt = -1;
    } else if (state.time - player.cookAt >= FIRE.cookSeconds) {
      player.inv.meat -= 1;
      player.inv.cooked += 1;
      state.stats.cooked += 1;
      addScore(state, SCORE.cook);
      addFloat(state, player.x, player.y - 30, 'cooked meat +1', '#ff9a2e');
      player.cookAt = -1;
      events |= EVENT_COOK;
    }
  }
  return events;
}
