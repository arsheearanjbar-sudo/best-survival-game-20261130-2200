// The small shared state effects: toasts the HUD shows, floating pickup text in
// the world, and the score. Kept apart so player, craft and threat can all use
// them without importing the world module back.

export function addToast(state, text) {
  state.toasts.push({ text, life: 3.2 });
  if (state.toasts.length > 4) state.toasts.shift();
}

export function addFloat(state, x, y, text, colour) {
  state.floats.push({ x, y, text, colour: colour || '#f2e6c9', life: 1.4 });
}

export function addScore(state, points) {
  state.score += points;
}
