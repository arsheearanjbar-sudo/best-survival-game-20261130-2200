// Crafting: what the keeper can build from what the hollow gave them, and where
// it may stand. Every recipe spends one resource to answer a danger: firelight
// against the dark, a snare for meat, a fence against the wisps.

import { FENCE, FIRE, PLAYER, SCORE, WORLD } from './config.js';
import { addFloat, addScore, addToast } from './fx.js';

export const RECIPES = [
  { key: '1', id: 'fire', name: 'Campfire', cost: { wood: 3, stone: 2 }, hint: 'light + cooking' },
  { key: '2', id: 'torch', name: 'Torch', cost: { wood: 1, fiber: 1 }, hint: 'portable light' },
  { key: '3', id: 'snare', name: 'Snare', cost: { wood: 0, fiber: 2 }, hint: 'catches rabbits' },
  { key: '4', id: 'fence', name: 'Palisade', cost: { wood: 4, stone: 0 }, hint: 'blocks wisps' },
];

export function recipeFor(key) {
  return RECIPES.find((r) => r.key === key || r.id === key) || null;
}

export function canAfford(inv, cost) {
  return (inv.wood >= (cost.wood || 0)) && (inv.stone >= (cost.stone || 0)) && (inv.fiber >= (cost.fiber || 0));
}

function spend(inv, cost) {
  inv.wood -= cost.wood || 0;
  inv.stone -= cost.stone || 0;
  inv.fiber -= cost.fiber || 0;
}

/** Place a recipe at the mouse point (or equip a torch). Returns true when built. */
export function tryCraft(state, key, aimX, aimY) {
  const recipe = recipeFor(key);
  if (!recipe) return false;
  const player = state.player;
  if (!canAfford(player.inv, recipe.cost)) {
    const missing = [];
    if (player.inv.wood < (recipe.cost.wood || 0)) missing.push('wood');
    if (player.inv.stone < (recipe.cost.stone || 0)) missing.push('stone');
    if (player.inv.fiber < (recipe.cost.fiber || 0)) missing.push('fiber');
    addToast(state, `${recipe.name} needs more ${missing.join(' and ')}.`);
    return false;
  }
  if (recipe.id === 'torch') {
    spend(player.inv, recipe.cost);
    player.torch = PLAYER.torchSeconds;
    state.stats.built += 1;
    addScore(state, SCORE.build);
    addFloat(state, player.x, player.y - 30, 'torch lit', '#ff9a2e');
    return true;
  }
  const x = Math.max(40, Math.min(WORLD.width - 40, aimX));
  const y = Math.max(40, Math.min(WORLD.height - 40, aimY));
  const dist = Math.hypot(x - player.x, y - player.y);
  if (dist > PLAYER.buildRange) {
    addToast(state, 'Too far to build there — step closer.');
    return false;
  }
  if (recipe.id === 'fire') {
    if (state.fires.some((f) => Math.hypot(f.x - x, f.y - y) < 90)) {
      addToast(state, 'Too close to another campfire.');
      return false;
    }
    spend(player.inv, recipe.cost);
    state.fires.push({ x, y, fuel: FIRE.maxFuel, lit: true });
    state.stats.built += 1;
    addScore(state, SCORE.build);
    addFloat(state, x, y - 30, 'campfire built', '#ff9a2e');
    addToast(state, 'Campfire built — its light keeps the wisps back.');
    return true;
  }
  if (recipe.id === 'snare') {
    if (state.snares.some((s) => Math.hypot(s.x - x, s.y - y) < 70)) {
      addToast(state, 'Too close to another snare.');
      return false;
    }
    spend(player.inv, recipe.cost);
    state.snares.push({ x, y, armed: true, caught: false, wait: 0 });
    state.stats.built += 1;
    addScore(state, SCORE.build);
    addFloat(state, x, y - 26, 'snare set', '#c9b458');
    return true;
  }
  if (recipe.id === 'fence') {
    if (state.fences.some((f) => Math.hypot(f.x - x, f.y - y) < 70)) {
      addToast(state, 'Too close to another palisade.');
      return false;
    }
    spend(player.inv, recipe.cost);
    const angle = Math.atan2(y - player.y, x - player.x) + Math.PI / 2;
    state.fences.push({ x, y, angle, length: FENCE.length });
    state.stats.built += 1;
    addScore(state, SCORE.build);
    addFloat(state, x, y - 26, 'palisade raised', '#7a5a34');
    return true;
  }
  return false;
}
