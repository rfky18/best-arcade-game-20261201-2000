// Drawing only: the world's state and the current screen in, pixels out. The
// 1280x720 playfield is scaled to fit the window and centred, the margin filled
// with the backdrop colour. Bold flat shapes, thick outlines, high contrast:
// the nearest threat is the brightest thing on screen.
import { ENEMY, FIELD, FONT, PALETTE, PLAYER } from './config.js';
import { KIND_NAMES } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 680, top: 150, line: 34, bottom: 76 };

function cachedLabel(prefix) {
  let value = null;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const scoreLabel = cachedLabel('SCORE ');
  const waveLabel = cachedLabel('WAVE ');
  const finalLabel = cachedLabel('FINAL SCORE ');
  const bestLabel = cachedLabel('BEST ');
  const comboLabel = cachedLabel('COMBO x');
  const killsLabel = cachedLabel('KILLS ');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  /** Convert a CSS-pixel pointer point into field coordinates. */
  function toField(cssX, cssY) {
    const ratio = window.devicePixelRatio || 1;
    return {
      x: (cssX * ratio - view.x) / view.scale,
      y: (cssY * ratio - view.y) / view.scale,
    };
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, weight) {
    const key = size + (weight || '');
    if (!fonts.has(key)) fonts.set(key, `${weight || '600'} ${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  function drawGrid() {
    context.strokeStyle = PALETTE.grid;
    context.lineWidth = 1;
    context.beginPath();
    for (let x = 80; x < FIELD.width; x += 80) {
      context.moveTo(x, 0);
      context.lineTo(x, FIELD.height);
    }
    for (let y = 80; y < FIELD.height; y += 80) {
      context.moveTo(0, y);
      context.lineTo(FIELD.width, y);
    }
    context.stroke();
    context.strokeStyle = '#2a2560';
    context.lineWidth = 4;
    context.strokeRect(2, 2, FIELD.width - 4, FIELD.height - 4);
  }

  function drawShip(x, y, angle, radius, color, core) {
    context.save();
    context.translate(x, y);
    context.rotate(angle);
    context.fillStyle = color;
    context.strokeStyle = core;
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(radius + 6, 0);
    context.lineTo(-radius * 0.8, radius * 0.75);
    context.lineTo(-radius * 0.4, 0);
    context.lineTo(-radius * 0.8, -radius * 0.75);
    context.closePath();
    context.fill();
    context.stroke();
    context.fillStyle = core;
    context.beginPath();
    context.arc(0, 0, radius * 0.28, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  function drawEnemy(e) {
    const spec = ENEMY[e.kind];
    context.save();
    context.translate(e.x, e.y);
    context.fillStyle = spec.color;
    context.strokeStyle = '#ffffff';
    context.lineWidth = 3;
    if (e.kind === 'drifter') {
      // Diamond.
      context.rotate(e.angle);
      context.beginPath();
      context.moveTo(0, -e.radius);
      context.lineTo(e.radius * 0.8, 0);
      context.lineTo(0, e.radius);
      context.lineTo(-e.radius * 0.8, 0);
      context.closePath();
    } else if (e.kind === 'darter') {
      // Narrow triangle, nose-first.
      context.rotate(e.angle);
      context.beginPath();
      context.moveTo(e.radius + 4, 0);
      context.lineTo(-e.radius, e.radius * 0.7);
      context.lineTo(-e.radius * 0.4, 0);
      context.lineTo(-e.radius, -e.radius * 0.7);
      context.closePath();
    } else if (e.kind === 'splitter') {
      // Hexagon with a hot core; hp shown as core rings.
      context.rotate(e.angle);
      context.beginPath();
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * Math.PI * 2;
        const px = Math.cos(a) * e.radius;
        const py = Math.sin(a) * e.radius;
        if (i === 0) context.moveTo(px, py);
        else context.lineTo(px, py);
      }
      context.closePath();
      context.fill();
      context.stroke();
      context.fillStyle = '#ffffff';
      context.beginPath();
      context.arc(0, 0, 4 + e.hp * 3, 0, Math.PI * 2);
      context.fill();
      context.restore();
      return;
    } else if (e.kind === 'shard') {
      context.rotate(e.angle);
      context.beginPath();
      context.moveTo(0, -e.radius);
      context.lineTo(e.radius, e.radius);
      context.lineTo(-e.radius, e.radius);
      context.closePath();
    } else {
      // Orbiter: ring with a bright eye.
      context.beginPath();
      context.arc(0, 0, e.radius, 0, Math.PI * 2);
      context.fill();
      context.stroke();
      context.fillStyle = '#ffffff';
      context.beginPath();
      context.arc(0, 0, 6, 0, Math.PI * 2);
      context.fill();
      context.restore();
      return;
    }
    context.fill();
    context.stroke();
    context.restore();
  }

  function drawField(state) {
    context.fillStyle = PALETTE.field;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    drawGrid();

    for (const p of state.particles) {
      if (!p.active) continue;
      context.globalAlpha = Math.max(0, p.life / p.maxLife);
      context.fillStyle = p.color;
      context.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    context.globalAlpha = 1;

    for (const b of state.bullets) {
      if (!b.active) continue;
      context.fillStyle = '#ffe94d';
      context.strokeStyle = '#fff7ae';
      context.lineWidth = 2;
      context.beginPath();
      context.arc(b.x, b.y, 5, 0, Math.PI * 2);
      context.fill();
      context.stroke();
    }

    for (const e of state.enemies) {
      if (e.active) drawEnemy(e);
    }

    const player = state.player;
    // Faint ring: kills inside it pay triple — the risk zone reads on screen.
    context.strokeStyle = 'rgba(255, 210, 63, 0.28)';
    context.lineWidth = 2;
    context.setLineDash([8, 10]);
    context.beginPath();
    context.arc(player.x, player.y, 150, 0, Math.PI * 2);
    context.stroke();
    context.setLineDash([]);

    // Blink while invulnerable after a hit.
    if (player.invulnerable === 0 || Math.floor(player.invulnerable * 10) % 2 === 1) {
      drawShip(player.x, player.y, player.angle, PLAYER.radius, PALETTE.player, PALETTE.playerCore);
    }

    for (const f of state.floats) {
      if (!f.active) continue;
      context.globalAlpha = Math.min(1, f.life);
      text(f.text, f.x, f.y, f.size, f.color, 'center', '800');
    }
    context.globalAlpha = 1;

    // Wave banner across the middle of the field.
    if (state.waveBanner > 0) {
      context.globalAlpha = Math.min(1, state.waveBanner);
      text(`WAVE ${state.wave}`, FIELD.width / 2, 300, 64, PALETTE.gold, 'center', '800');
      const kinds = state.wave === 1 ? 'Drifters incoming'
        : state.wave === 2 ? 'New threat: DARTERS — fast zig-zag'
        : state.wave === 3 ? 'New threat: SPLITTERS — they break apart'
        : state.wave === 4 ? 'New threat: ORBITERS — they circle you'
        : 'Faster. Denser. Meaner.';
      text(kinds, FIELD.width / 2, 348, 26, PALETTE.text, 'center', '600');
      context.globalAlpha = 1;
    }
  }

  function drawHud(state) {
    // Top bar: wave left, score centre, lives right — all on one line.
    context.fillStyle = 'rgba(7, 6, 15, 0.72)';
    context.fillRect(0, 0, FIELD.width, 64);
    context.textBaseline = 'top';
    text(waveLabel(state.wave), 24, 16, 30, PALETTE.gold, 'left', '800');
    text(scoreLabel(state.score), FIELD.width / 2, 12, 36, PALETTE.text, 'center', '800');
    const lifeSlots = 5;
    const slotGap = 34;
    const slotsX = FIELD.width - 24 - lifeSlots * slotGap;
    text('LIVES', slotsX - 12, 16, 30, PALETTE.text, 'right', '800');
    for (let i = 0; i < lifeSlots; i += 1) {
      const cx = slotsX + i * slotGap + 17;
      if (i < state.lives) drawShip(cx, 34, -Math.PI / 2, 11, PALETTE.player, PALETTE.playerCore);
      else {
        context.strokeStyle = '#3a355e';
        context.lineWidth = 2;
        context.beginPath();
        context.arc(cx, 34, 9, 0, Math.PI * 2);
        context.stroke();
      }
    }
    // Combo + kills under the score, only while a combo is live.
    if (state.combo > 1) {
      text(comboLabel(state.combo.toFixed(1)), FIELD.width / 2, 56, 24, '#ffd23f', 'center', '800');
    }
    text(killsLabel(state.kills), 24, 56, 20, PALETTE.muted, 'left', '600');
    // Controls hint along the bottom edge, clear of the action.
    text('WASD/arrows move · mouse aims · hold click/Space to fire · P pause · M mute', FIELD.width / 2, FIELD.height - 22, 15, PALETTE.muted, 'center', '600');
  }

  function drawPanel(title, lines, prompt) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 3;
    context.strokeRect(x, y, PANEL.width, height);
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 78, 48, PALETTE.text, 'center', '800');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 22, PALETTE.muted, 'center', '600');
    }
    text(prompt, FIELD.width / 2, y + height - 40, 24, PALETTE.gold, 'center', '700');
  }

  /** Paint one frame: the field, then the HUD or a panel for the screen. */
  function draw(state, screen, best, extra) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawField(state);
    if (screen === SCREEN_TITLE) {
      const lines = [
        'Survive the waves. Blast Drifters, Darters,',
        'Splitters and Orbiters.',
        'Kills CLOSE to your ship pay TRIPLE — risk pays.',
        'Chain kills to raise your combo multiplier.',
        'Every 8-kill streak without a hit earns a life.',
        '',
        'Move: WASD / arrows · Aim: mouse',
        'Fire: hold click or Space · P: pause · M: mute',
        best > 0 ? bestLabel(best) : 'No best score yet — set one!',
      ];
      drawPanel('VOID HARVEST', lines, 'Press Space or click to start');
      return;
    }
    drawHud(state);
    if (screen === SCREEN_PAUSED) {
      drawPanel('PAUSED', ['The void waits for you.'], 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      const cause = state.deathCause || 'Your ship was destroyed.';
      const lines = [
        finalLabel(state.score),
        bestLabel(best),
        `Reached WAVE ${state.wave} · ${state.kills} kills`,
        '',
        cause,
      ];
      drawPanel('GAME OVER', lines, 'Press Space or click to play again — instant restart');
    } else if (extra && extra.flash) {
      context.globalAlpha = 0.12;
      context.fillStyle = '#ff3b5c';
      context.fillRect(0, 0, FIELD.width, FIELD.height);
      context.globalAlpha = 1;
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, toField };
}
