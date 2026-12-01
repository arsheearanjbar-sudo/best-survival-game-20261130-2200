// Keyboard and mouse: WASD or arrows to walk, Shift to sprint, mouse click to
// swing the torch (or chop and mine), E to interact, Q to eat, F to feed a fire,
// 1-4 to craft, P to pause, M to mute, Space or click to confirm on the screens.

const KEYS = {
  KeyW: 'up', ArrowUp: 'up',
  KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
};

export function createInput(canvas) {
  const held = new Set();
  let mouseX = 0;
  let mouseY = 0;
  let mouseDown = false;
  let clicked = false;
  const pressed = new Set();
  let paused = false;

  function onKeyDown(event) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
    if (!event.repeat) pressed.add(event.code);
    held.add(event.code);
  }
  function onKeyUp(event) {
    held.delete(event.code);
  }
  function onMouseMove(event) {
    const rect = canvas.getBoundingClientRect();
    mouseX = event.clientX - rect.left;
    mouseY = event.clientY - rect.top;
  }
  function onMouseDown(event) {
    mouseDown = true;
    clicked = true;
    onMouseMove(event);
  }
  function onMouseUp() {
    mouseDown = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);

  return {
    /** The intent for this frame; edge-triggered actions are consumed once. */
    takeIntent() {
      const mx = (held.has('KeyD') || held.has('ArrowRight') ? 1 : 0)
        - (held.has('KeyA') || held.has('ArrowLeft') ? 1 : 0);
      const my = (held.has('KeyS') || held.has('ArrowDown') ? 1 : 0)
        - (held.has('KeyW') || held.has('ArrowUp') ? 1 : 0);
      let craft = 0;
      if (pressed.has('Digit1')) craft = '1';
      else if (pressed.has('Digit2')) craft = '2';
      else if (pressed.has('Digit3')) craft = '3';
      else if (pressed.has('Digit4')) craft = '4';
      const intent = {
        mx, my,
        sprint: held.has('ShiftLeft') || held.has('ShiftRight'),
        attack: mouseDown,
        clicked,
        interact: pressed.has('KeyE'),
        eat: pressed.has('KeyQ'),
        feed: pressed.has('KeyF'),
        craft,
        confirm: pressed.has('Space') || pressed.has('Enter') || clicked,
        pause: pressed.has('KeyP') || pressed.has('Escape'),
        mute: pressed.has('KeyM'),
        restart: pressed.has('KeyR'),
        aimSX: mouseX,
        aimSY: mouseY,
      };
      pressed.clear();
      clicked = false;
      return intent;
    },
    get mouse() {
      return { x: mouseX, y: mouseY, down: mouseDown };
    },
  };
}
