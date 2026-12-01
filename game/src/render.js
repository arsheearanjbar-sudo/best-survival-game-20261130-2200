// Everything the eye sees: the hollow, its creatures and fires, the day-night
// light, the rain and mist, the HUD, and the title, pause and ending screens.
// The game is drawn on a fixed 1280x720 logical view through a camera; the
// canvas itself is scaled to whatever window holds it.

import {
  BUSH, DAY_LENGTH, FENCE, FIRE, FLAX, FONT, NIGHT_LENGTH, PALETTE, PLAYER,
  ROCK, SNARE, TREE, VIEW, WORLD,
} from './config.js';
import { dayProgress, isNight, lightLevel, nightProgress } from './daynight.js';
import { RECIPES, canAfford } from './craft.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'pause';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function mix(a, b, t) {
  return a + (b - a) * t;
}

function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mixHex(a, b, t) {
  const ca = hexRgb(a);
  const cb = hexRgb(b);
  return `rgb(${Math.round(mix(ca[0], cb[0], t))},${Math.round(mix(ca[1], cb[1], t))},${Math.round(mix(ca[2], cb[2], t))})`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const lightCanvas = document.createElement('canvas');
  lightCanvas.width = VIEW.width;
  lightCanvas.height = VIEW.height;
  const lightCtx = lightCanvas.getContext('2d');

  function fit() {
    const w = canvas.clientWidth || VIEW.width;
    const h = canvas.clientHeight || VIEW.height;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const scale = Math.min(canvas.width / VIEW.width, canvas.height / VIEW.height);
    const ox = (canvas.width - VIEW.width * scale) / 2;
    const oy = (canvas.height - VIEW.height * scale) / 2;
    return { scale, ox, oy };
  }

  function drawGround(state, light) {
    const ground = mixHex(PALETTE.groundDay, PALETTE.groundNight, 1 - light);
    ctx.fillStyle = ground;
    // The ground is drawn inside the camera transform, so fill the region
    // the camera can see — (0,0,VIEW) would only cover the world's corner.
    const cam = state.camera;
    ctx.fillRect(cam.x - VIEW.width / 2 - 4, cam.y - VIEW.height / 2 - 4, VIEW.width + 8, VIEW.height + 8);
    // Soft patches of darker earth so the ground is not one flat colour.
    ctx.fillStyle = light > 0.5 ? 'rgba(0,0,0,0.08)' : 'rgba(0,0,0,0.18)';
    for (let i = 0; i < state.grass.length; i += 1) {
      const g = state.grass[i];
      if (i % 3 !== 0) continue;
      ctx.beginPath();
      ctx.ellipse(g.x, g.y, 26 * g.s, 14 * g.s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Ponds.
    for (const pond of state.ponds) {
      ctx.fillStyle = mixHex(PALETTE.pond, PALETTE.pondNight, 1 - light);
      ctx.beginPath();
      ctx.ellipse(pond.x, pond.y, pond.rx, pond.ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(pond.x, pond.y, pond.rx * 0.7, pond.ry * 0.6, 0, 0.2, Math.PI * 0.9);
      ctx.stroke();
    }
    // Grass tufts.
    ctx.strokeStyle = light > 0.5 ? '#4a6a35' : '#243d22';
    ctx.lineWidth = 2;
    for (const g of state.grass) {
      ctx.beginPath();
      ctx.moveTo(g.x - 4 * g.s, g.y);
      ctx.lineTo(g.x - 5 * g.s, g.y - 8 * g.s);
      ctx.moveTo(g.x, g.y);
      ctx.lineTo(g.x, g.y - 10 * g.s);
      ctx.moveTo(g.x + 4 * g.s, g.y);
      ctx.lineTo(g.x + 5 * g.s, g.y - 8 * g.s);
      ctx.stroke();
    }
  }

  function drawTree(state, tree) {
    if (!tree.alive) {
      ctx.fillStyle = PALETTE.trunk;
      ctx.fillRect(tree.x - 14, tree.y - 4, 28, 8);
      return;
    }
    const sway = Math.sin(state.time * 0.8 + tree.sway) * 2;
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(tree.x, tree.y + 16, 24, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.trunk;
    ctx.fillRect(tree.x - 5, tree.y - 6, 10, 22);
    const green = tree.autumn ? PALETTE.treeAutumn : PALETTE.tree;
    const dark = tree.autumn ? '#8a4f1e' : PALETTE.treeDark;
    ctx.fillStyle = dark;
    drawPine(tree.x + sway * 0.4, tree.y - 8, 34, 52);
    ctx.fillStyle = green;
    drawPine(tree.x + sway, tree.y - 14, 30, 46);
  }

  function drawPine(x, y, w, h) {
    ctx.beginPath();
    ctx.moveTo(x, y - h);
    ctx.lineTo(x - w / 2, y);
    ctx.lineTo(x - w / 4, y);
    ctx.lineTo(x - w / 2, y + h * 0.25);
    ctx.lineTo(x + w / 2, y + h * 0.25);
    ctx.lineTo(x + w / 4, y);
    ctx.lineTo(x + w / 2, y);
    ctx.closePath();
    ctx.fill();
  }

  function drawRock(rock) {
    if (!rock.alive) return;
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(rock.x, rock.y + 12, 26, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.rockDark;
    ctx.beginPath();
    ctx.moveTo(rock.x - 24, rock.y + 10);
    ctx.lineTo(rock.x - 18, rock.y - 16);
    ctx.lineTo(rock.x + 4, rock.y - 24);
    ctx.lineTo(rock.x + 24, rock.y - 6);
    ctx.lineTo(rock.x + 20, rock.y + 12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.rock;
    ctx.beginPath();
    ctx.moveTo(rock.x - 16, rock.y + 6);
    ctx.lineTo(rock.x - 12, rock.y - 12);
    ctx.lineTo(rock.x + 6, rock.y - 18);
    ctx.lineTo(rock.x + 18, rock.y - 2);
    ctx.lineTo(rock.x + 12, rock.y + 8);
    ctx.closePath();
    ctx.fill();
  }

  function drawBush(bush) {
    ctx.fillStyle = '#2c5233';
    ctx.beginPath();
    ctx.arc(bush.x - 10, bush.y, 13, 0, Math.PI * 2);
    ctx.arc(bush.x + 10, bush.y - 2, 13, 0, Math.PI * 2);
    ctx.arc(bush.x, bush.y - 10, 13, 0, Math.PI * 2);
    ctx.fill();
    if (bush.berries > 0) {
      ctx.fillStyle = PALETTE.berry;
      for (let i = 0; i < bush.berries; i += 1) {
        const a = (i / 3) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(bush.x + Math.cos(a) * 10, bush.y - 4 + Math.sin(a) * 7, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawFlax(tuft) {
    if (!tuft.alive) return;
    ctx.strokeStyle = PALETTE.flax;
    ctx.lineWidth = 2;
    for (let i = -2; i <= 2; i += 1) {
      ctx.beginPath();
      ctx.moveTo(tuft.x + i * 4, tuft.y + 6);
      ctx.quadraticCurveTo(tuft.x + i * 5, tuft.y - 10, tuft.x + i * 7, tuft.y - 16);
      ctx.stroke();
    }
    ctx.fillStyle = '#e8d27a';
    ctx.beginPath();
    ctx.arc(tuft.x, tuft.y - 18, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawFire(state, fire) {
    ctx.fillStyle = '#6f6f76';
    for (let i = 0; i < 7; i += 1) {
      const a = (i / 7) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(fire.x + Math.cos(a) * 18, fire.y + Math.sin(a) * 12, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#4a2f1a';
    ctx.fillRect(fire.x - 14, fire.y - 4, 28, 6);
    ctx.fillRect(fire.x - 12, fire.y + 2, 24, 5);
    if (!fire.lit) {
      ctx.fillStyle = '#3a3a3a';
      ctx.beginPath();
      ctx.arc(fire.x, fire.y - 4, 7, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    const flick = 1 + Math.sin(state.time * 11 + fire.x) * 0.12 + Math.sin(state.time * 23) * 0.08;
    const flame = (colour, w, h) => {
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.moveTo(fire.x - w, fire.y - 2);
      ctx.quadraticCurveTo(fire.x - w * 0.7, fire.y - h * 0.7, fire.x, fire.y - h);
      ctx.quadraticCurveTo(fire.x + w * 0.7, fire.y - h * 0.7, fire.x + w, fire.y - 2);
      ctx.closePath();
      ctx.fill();
    };
    flame(PALETTE.ember, 16 * flick, 34 * flick);
    flame(PALETTE.fire, 11 * flick, 24 * flick);
    flame('#ffe08a', 6 * flick, 14 * flick);
  }

  function drawSnare(snare) {
    ctx.strokeStyle = '#8a6f4d';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(snare.x, snare.y, 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(snare.x - 14, snare.y);
    ctx.lineTo(snare.x + 14, snare.y);
    ctx.moveTo(snare.x, snare.y - 14);
    ctx.lineTo(snare.x, snare.y + 14);
    ctx.stroke();
    if (snare.caught) {
      ctx.fillStyle = PALETTE.rabbit;
      ctx.beginPath();
      ctx.ellipse(snare.x, snare.y, 10, 7, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawFence(fence) {
    ctx.save();
    ctx.translate(fence.x, fence.y);
    ctx.rotate(fence.angle);
    ctx.fillStyle = PALETTE.fence;
    for (let i = -2; i <= 2; i += 1) {
      ctx.fillRect(i * 26 - 6, -22, 12, 44);
      ctx.fillStyle = i % 2 === 0 ? '#8a6a3e' : PALETTE.fence;
    }
    ctx.fillStyle = '#5f4526';
    ctx.fillRect(-FENCE.length / 2, -4, FENCE.length, 5);
    ctx.fillRect(-FENCE.length / 2, 12, FENCE.length, 5);
    ctx.restore();
  }

  function drawRabbit(rabbit) {
    if (rabbit.state === 'caught') return;
    ctx.fillStyle = PALETTE.rabbit;
    ctx.beginPath();
    ctx.ellipse(rabbit.x, rabbit.y, 12, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(rabbit.x + 8, rabbit.y - 6, 5, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = PALETTE.rabbit;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(rabbit.x + 8, rabbit.y - 10);
    ctx.lineTo(rabbit.x + 10, rabbit.y - 18);
    ctx.moveTo(rabbit.x + 12, rabbit.y - 10);
    ctx.lineTo(rabbit.x + 14, rabbit.y - 18);
    ctx.stroke();
  }

  function drawPlayer(state) {
    const p = state.player;
    const bob = Math.hypot(p.vx, p.vy) > 10 ? Math.sin(state.time * 12) * 2 : 0;
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 16, 16, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    // Torch swing arc.
    if (p.swing > 0) {
      const progress = 1 - p.swing / PLAYER.swingSeconds;
      const a0 = p.swingAngle - 1.1 + progress * 2.2;
      ctx.strokeStyle = 'rgba(255, 200, 90, 0.85)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(p.x, p.y, PLAYER.swingRange * 0.8, a0 - 0.5, a0 + 0.5);
      ctx.stroke();
    }
    // Cloak and hood.
    ctx.fillStyle = PALETTE.cloak;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - 18 + bob);
    ctx.lineTo(p.x - 13, p.y + 14);
    ctx.lineTo(p.x + 13, p.y + 14);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#8a5a34';
    ctx.beginPath();
    ctx.arc(p.x, p.y - 14 + bob, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f2d8a0';
    ctx.beginPath();
    ctx.arc(p.x + Math.cos(p.face) * 3, p.y - 14 + bob, 4.5, 0, Math.PI * 2);
    ctx.fill();
    // The lantern, always in hand.
    const lx = p.x + Math.cos(p.face) * 16;
    const ly = p.y + 2 + bob;
    ctx.fillStyle = '#3a2c14';
    ctx.fillRect(lx - 3, ly - 6, 6, 12);
    ctx.fillStyle = p.torch > 0 ? '#ffd76a' : '#ffb84d';
    ctx.beginPath();
    ctx.arc(lx, ly, 4, 0, Math.PI * 2);
    ctx.fill();
    // Cooking progress ring.
    if (p.cookAt >= 0) {
      const frac = Math.min(1, (state.time - p.cookAt) / 3);
      ctx.strokeStyle = '#ff9a2e';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(p.x, p.y - 30, 12, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = PALETTE.hudText;
      ctx.font = `12px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('cooking…', p.x, p.y - 48);
    }
  }

  function drawWisp(wisp, time) {
    const pulse = 1 + Math.sin(time * 5 + wisp.wobble) * 0.15;
    ctx.fillStyle = 'rgba(182, 120, 255, 0.35)';
    ctx.beginPath();
    ctx.arc(wisp.x, wisp.y, 22 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.wisp;
    ctx.beginPath();
    ctx.arc(wisp.x, wisp.y, 11 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1a1026';
    ctx.beginPath();
    ctx.arc(wisp.x - 4, wisp.y - 2, 2, 0, Math.PI * 2);
    ctx.arc(wisp.x + 4, wisp.y - 2, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(182, 120, 255, 0.6)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(wisp.x, wisp.y + 8);
    ctx.quadraticCurveTo(wisp.x + Math.sin(time * 3 + wisp.wobble) * 10, wisp.y + 22, wisp.x, wisp.y + 34);
    ctx.stroke();
  }

  function drawStalker(stalker, time) {
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath();
    ctx.ellipse(stalker.x, stalker.y + 24, 34, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.stalker;
    ctx.beginPath();
    ctx.moveTo(stalker.x, stalker.y - 34);
    ctx.lineTo(stalker.x - 26, stalker.y + 22);
    ctx.lineTo(stalker.x + 26, stalker.y + 22);
    ctx.closePath();
    ctx.fill();
    const glow = 0.7 + Math.sin(time * 4) * 0.3;
    ctx.fillStyle = `rgba(255, 60, 60, ${glow})`;
    ctx.beginPath();
    ctx.arc(stalker.x - 9, stalker.y - 8, 4, 0, Math.PI * 2);
    ctx.arc(stalker.x + 9, stalker.y - 8, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawParticles(state) {
    for (const p of state.particles) {
      if (p.kind === 'ring') {
        ctx.strokeStyle = p.colour;
        ctx.globalAlpha = Math.max(0, p.life / 0.6);
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1.6 - p.life), 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      } else {
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.colour;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }
  }

  function drawLighting(state, light) {
    const darkness = (1 - light) * 0.86;
    lightCtx.clearRect(0, 0, VIEW.width, VIEW.height);
    lightCtx.fillStyle = `rgba(7, 9, 34, ${darkness})`;
    lightCtx.fillRect(0, 0, VIEW.width, VIEW.height);
    const cam = state.camera;
    const toScreen = (x, y) => [x - cam.x + VIEW.width / 2, y - cam.y + VIEW.height / 2];
    lightCtx.globalCompositeOperation = 'destination-out';
    const hole = (x, y, r) => {
      const [sx, sy] = toScreen(x, y);
      const g = lightCtx.createRadialGradient(sx, sy, 0, sx, sy, r);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(0.7, 'rgba(0,0,0,0.85)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lightCtx.fillStyle = g;
      lightCtx.beginPath();
      lightCtx.arc(sx, sy, r, 0, Math.PI * 2);
      lightCtx.fill();
    };
    const p = state.player;
    hole(p.x, p.y, p.torch > 0 ? PLAYER.torchRadius : PLAYER.lanternRadius);
    for (const fire of state.fires) {
      if (fire.lit) hole(fire.x, fire.y, state.weather.rain > 0.4 ? FIRE.lightRadiusRain : FIRE.lightRadius);
    }
    for (const wisp of state.wisps) hole(wisp.x, wisp.y, 46);
    lightCtx.globalCompositeOperation = 'source-over';
    ctx.drawImage(lightCanvas, 0, 0);
    // Warm glows on top, so firelight reads even in the dark.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const glow = (x, y, r, colour, alpha) => {
      const [sx, sy] = toScreen(x, y);
      const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
      g.addColorStop(0, colour.replace('A', String(alpha)));
      g.addColorStop(1, colour.replace('A', '0'));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    };
    for (const fire of state.fires) {
      if (fire.lit) glow(fire.x, fire.y, 150, 'rgba(255,150,40,A)', 0.22);
    }
    glow(p.x, p.y, p.torch > 0 ? 120 : 70, 'rgba(255,200,100,A)', 0.16);
    ctx.restore();
  }

  function drawWeather(state) {
    if (state.weather.rain > 0.05) {
      ctx.strokeStyle = `rgba(180, 200, 230, ${0.35 * state.weather.rain})`;
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 90; i += 1) {
        const x = ((i * 137 + state.weather.drift * 3) % (VIEW.width + 40)) - 20;
        const y = ((i * 211 + state.time * 900) % (VIEW.height + 40)) - 20;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - 6, y + 18);
        ctx.stroke();
      }
    }
    if (state.weather.mist > 0.08) {
      ctx.fillStyle = `rgba(200, 210, 225, ${0.10 * state.weather.mist})`;
      for (let i = 0; i < 7; i += 1) {
        const x = ((i * 331 + state.weather.drift) % (VIEW.width + 500)) - 250;
        const y = ((i * 173) % VIEW.height) + Math.sin(state.time * 0.3 + i) * 20;
        ctx.beginPath();
        ctx.ellipse(x, y, 260, 46, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function bar(x, y, w, h, frac, colour, bg) {
    ctx.fillStyle = bg || 'rgba(0,0,0,0.55)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = colour;
    ctx.fillRect(x + 1, y + 1, Math.max(0, (w - 2) * clamp(frac, 0, 1)), h - 2);
  }

  function drawHud(state, opts) {
    const p = state.player;
    ctx.fillStyle = PALETTE.hudPanel;
    ctx.fillRect(14, 14, 300, 92);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `bold 20px ${FONT}`;
    ctx.textAlign = 'left';
    const night = isNight(state.clock);
    ctx.fillText(night ? `Night ${state.day}` : `Day ${state.day}`, 26, 40);
    // Sun/moon dial.
    const cx = 288;
    const cy = 40;
    ctx.strokeStyle = PALETTE.hudMuted;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 12, Math.PI, 0);
    ctx.stroke();
    const prog = night ? nightProgress(state.clock) : dayProgress(state.clock);
    const ax = cx - 12 + prog * 24;
    const ay = cy - Math.sin(prog * Math.PI) * 12;
    ctx.fillStyle = night ? '#d8d8f0' : '#ffd76a';
    ctx.beginPath();
    ctx.arc(ax, ay, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = `13px ${FONT}`;
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.fillText(night ? 'night' : 'daylight', 26, 62);
    bar(26, 70, 200, 10, p.health / PLAYER.maxHealth, PALETTE.heart);
    ctx.fillStyle = PALETTE.hudText;
    ctx.fillText(`${Math.ceil(p.health)}`, 232, 79);
    bar(26, 86, 200, 10, p.hunger / PLAYER.maxHunger, PALETTE.hunger);
    ctx.fillText(`${Math.ceil(p.hunger)}`, 232, 95);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `bold 16px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(`Score ${state.score}`, VIEW.width - 20, 34);
    ctx.font = `13px ${FONT}`;
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.fillText(`Best ${opts.best}`, VIEW.width - 20, 54);
    if (p.torch > 0) {
      ctx.fillStyle = PALETTE.hudText;
      ctx.fillText(`Torch ${Math.ceil(p.torch)}s`, VIEW.width - 20, 74);
    }
    ctx.textAlign = 'left';

    // Toasts.
    ctx.textAlign = 'center';
    let ty = 120;
    for (const toast of state.toasts) {
      ctx.globalAlpha = Math.min(1, toast.life);
      ctx.fillStyle = PALETTE.hudPanel;
      const w = ctx.measureText(toast.text).width + 28;
      ctx.fillRect(VIEW.width / 2 - w / 2, ty, w, 26);
      ctx.fillStyle = PALETTE.hudText;
      ctx.font = `14px ${FONT}`;
      ctx.fillText(toast.text, VIEW.width / 2, ty + 18);
      ty += 32;
    }
    ctx.globalAlpha = 1;

    drawInventory(state);
    drawCraftMenu(state, opts);
  }

  function drawInventory(state) {
    const inv = state.player.inv;
    const items = [
      { key: 'wood', label: 'Wood', count: inv.wood, colour: '#8a5a34' },
      { key: 'stone', label: 'Stone', count: inv.stone, colour: '#8d8d94' },
      { key: 'berry', label: 'Berries', count: inv.berry, colour: '#c73e5e' },
      { key: 'fiber', label: 'Fiber', count: inv.fiber, colour: '#c9b458' },
      { key: 'meat', label: 'Raw meat', count: inv.meat, colour: '#d98a6a' },
      { key: 'cooked', label: 'Cooked', count: inv.cooked, colour: '#a06a3a' },
    ];
    const w = 64;
    const total = items.length * w + 10;
    const x0 = (VIEW.width - total) / 2;
    const y0 = VIEW.height - 66;
    ctx.fillStyle = PALETTE.hudPanel;
    ctx.fillRect(x0, y0, total, 52);
    ctx.font = `12px ${FONT}`;
    items.forEach((item, i) => {
      const x = x0 + 5 + i * w;
      ctx.fillStyle = item.colour;
      ctx.beginPath();
      ctx.arc(x + 16, y0 + 16, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.hudText;
      ctx.textAlign = 'left';
      ctx.fillText(String(item.count), x + 30, y0 + 20);
      ctx.fillStyle = PALETTE.hudMuted;
      ctx.font = `11px ${FONT}`;
      ctx.fillText(item.label, x + 2, y0 + 42);
      ctx.font = `12px ${FONT}`;
    });
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = `12px ${FONT}`;
    ctx.fillText('Q eat · F feed fire · E interact', x0, y0 - 8);
  }

  function drawCraftMenu(state, opts) {
    const inv = state.player.inv;
    const x0 = 14;
    const h = 22 + RECIPES.length * 16;
    const y0 = VIEW.height - 12 - h;
    ctx.fillStyle = PALETTE.hudPanel;
    ctx.fillRect(x0, y0, 258, h);
    ctx.font = `bold 12px ${FONT}`;
    ctx.fillStyle = PALETTE.hudText;
    ctx.textAlign = 'left';
    ctx.fillText('Craft', x0 + 10, y0 + 16);
    ctx.font = `12px ${FONT}`;
    RECIPES.forEach((recipe, i) => {
      const ok = canAfford(inv, recipe.cost);
      const cost = Object.entries(recipe.cost).filter(([, v]) => v > 0).map(([k, v]) => `${v} ${k}`).join(' + ');
      ctx.fillStyle = ok ? PALETTE.hudText : PALETTE.hudMuted;
      ctx.fillText(`${recipe.key} ${recipe.name} — ${cost}`, x0 + 10, y0 + 36 + i * 16);
    });
    if (opts.showCraft) {
      ctx.strokeStyle = '#ffd76a';
      ctx.lineWidth = 2;
      ctx.strokeRect(x0 - 2, y0 - 2, 262, h + 4);
    }
  }

  function overlay(title, lines, hint) {
    ctx.fillStyle = 'rgba(8, 10, 24, 0.72)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `bold 52px ${FONT}`;
    ctx.fillText(title, VIEW.width / 2, 220);
    ctx.font = `19px ${FONT}`;
    ctx.fillStyle = PALETTE.hudMuted;
    let y = 268;
    for (const line of lines) {
      ctx.fillText(line, VIEW.width / 2, y);
      y += 30;
    }
    if (hint) {
      ctx.fillStyle = '#ffd76a';
      ctx.font = `bold 18px ${FONT}`;
      ctx.fillText(hint, VIEW.width / 2, y + 26);
    }
    ctx.textAlign = 'left';
  }

  function draw(screen, state, opts) {
    const { scale, ox, oy } = fit();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#0b1026';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(scale, 0, 0, scale, ox, oy);
    const light = lightLevel(state.clock);
    const cam = state.camera;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, VIEW.width, VIEW.height);
    ctx.clip();
    ctx.translate(VIEW.width / 2 - cam.x, VIEW.height / 2 - cam.y);
    drawGround(state, light);
    // Painter's order: far things first, the keeper last.
    const drawables = [];
    for (const snare of state.snares) drawables.push({ y: snare.y, fn: () => drawSnare(snare) });
    for (const fence of state.fences) drawables.push({ y: fence.y, fn: () => drawFence(fence) });
    for (const bush of state.bushes) drawables.push({ y: bush.y, fn: () => drawBush(bush) });
    for (const tuft of state.flax) drawables.push({ y: tuft.y, fn: () => drawFlax(tuft) });
    for (const fire of state.fires) drawables.push({ y: fire.y, fn: () => drawFire(state, fire) });
    for (const rock of state.rocks) drawables.push({ y: rock.y, fn: () => drawRock(rock) });
    for (const tree of state.trees) drawables.push({ y: tree.y, fn: () => drawTree(state, tree) });
    for (const rabbit of state.rabbits) drawables.push({ y: rabbit.y, fn: () => drawRabbit(rabbit) });
    for (const wisp of state.wisps) drawables.push({ y: wisp.y, fn: () => drawWisp(wisp, state.time) });
    if (state.stalker) drawables.push({ y: state.stalker.y, fn: () => drawStalker(state.stalker, state.time) });
    drawables.push({ y: state.player.y, fn: () => drawPlayer(state) });
    drawables.sort((a, b) => a.y - b.y);
    for (const d of drawables) d.fn();
    drawParticles(state);
    // Floating pickup text.
    ctx.textAlign = 'center';
    ctx.font = `bold 15px ${FONT}`;
    for (const f of state.floats) {
      ctx.globalAlpha = Math.min(1, f.life);
      ctx.fillStyle = f.colour;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
    drawLighting(state, light);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, VIEW.width, VIEW.height);
    ctx.clip();
    drawWeather(state);
    ctx.restore();

    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) drawHud(state, opts);
    if (screen === SCREEN_TITLE) {
      overlay('LANTERN HOLLOW', [
        'You are Wren, keeper of the last lantern in a hollow that forgets the sun.',
        'Gather wood, stone, berries and fiber by day. Build a campfire before dark.',
        'At night the wisps come. Firelight burns them; a torch swing banishes them.',
        'Eat to stay strong. Survive three nights and see the fourth dawn.',
        '',
        'WASD move · Shift sprint · Mouse click chop / swing · E interact · Q eat',
        'F feed the fire · 1-4 craft · P pause · M mute',
      ], 'Click or press Space to begin');
    } else if (screen === SCREEN_PAUSED) {
      overlay('Paused', ['The hollow waits for you.'], 'Press P to keep playing');
    } else if (screen === SCREEN_OVER) {
      overlay('The hollow took you', [
        state.overReason,
        `You survived ${state.day - 1} night${state.day - 1 === 1 ? '' : 's'} · Score ${state.score}`,
        `Best ${opts.best}`,
      ], 'Press R to try again');
    } else if (screen === SCREEN_WIN) {
      overlay('Dawn of the fourth day', [
        'You survived three nights in Lantern Hollow.',
        `Score ${state.score} · Best ${opts.best}`,
      ], 'Press R to play again');
    }
  }

  return { draw };
}
