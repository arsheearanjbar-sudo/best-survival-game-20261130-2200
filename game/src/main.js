// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between five screens: title, play, paused,
// game over and victory.
//
// ?seed=N fixes the hollow. ?shot=day|craft|night|dawn (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady
// for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createWorld, stepGame } from './world.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { createShotWorld, stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const state = createShotWorld(name);
  const scene = stageShot(name, state);
  let painted = 0;
  function paint() {
    renderer.draw(scene.screen, state, { best: 0, showCraft: scene.showCraft, muted: audio.muted });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  const state = createWorld(seed);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.ensure();
    audio.play('click');
    screen = SCREEN_PLAY;
    announce('Playing. Gather by day — build a fire before dark.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    audio.play('nightfall');
    if (state.score > best) {
      best = state.score;
      saveBest(best);
    }
    announce(`Game over. Score ${state.score}. Best ${best}.`);
  }

  function winGame() {
    screen = SCREEN_WIN;
    audio.play('dawn');
    if (state.score > best) {
      best = state.score;
      saveBest(best);
    }
    announce(`You survived. Score ${state.score}. Best ${best}.`);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const raw = input.takeIntent();
    // Screen-space mouse to world-space aim, through the camera.
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(canvas.width / 1280, canvas.height / 720);
    const ox = (canvas.width - 1280 * scale) / 2;
    const oy = (canvas.height - 720 * scale) / 2;
    const viewX = (raw.aimSX * (canvas.width / rect.width) - ox) / scale;
    const viewY = (raw.aimSY * (canvas.height / rect.height) - oy) / scale;
    const intent = {
      ...raw,
      aimX: state.camera.x + viewX - 640,
      aimY: state.camera.y + viewY - 360,
    };
    if (intent.mute) audio.setMuted(!audio.muted);
    if (screen === SCREEN_TITLE) {
      if (intent.confirm) startGame();
    } else if (screen === SCREEN_PLAY) {
      if (intent.pause) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      }
    } else if (screen === SCREEN_PAUSED) {
      if (intent.pause || intent.confirm) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    } else if ((screen === SCREEN_OVER || screen === SCREEN_WIN) && intent.restart) {
      window.location.reload();
      return;
    }
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP) {
        const events = stepGame(state, intent, STEP);
        accumulator -= STEP;
        if (events & 4) audio.play('hurt');
        if (events & 8) audio.play('banish');
        if (events & 1) audio.play('pickup');
        if (events & 2) audio.play('craft');
        if (events & 16) audio.play('cook');
        if (events & 32) {
          endGame();
          break;
        }
        if (events & 64) {
          winGame();
          break;
        }
      }
      audio.setNight(state.clock > 88 && state.clock < 140);
    } else {
      accumulator = 0;
    }
    renderer.draw(screen, state, { best, showCraft: false, muted: audio.muted });
  }

  announce('Lantern Hollow. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
