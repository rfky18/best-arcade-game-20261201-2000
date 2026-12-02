// The game's rules and state, with no drawing and no browser in it: the player
// ship, its bullets, the enemy waves, collisions, the risk-paying score, lives
// and combo. step() advances one fixed step and returns what happened as bit
// flags, so the caller can react (sound, announcements) without the world
// knowing about screens or audio. Nothing here allocates after createWorld.
import { ENEMY, FIELD, PLAYER, RISK, STEP, WAVE } from './config.js';

export const EVENT_HIT = 1;
export const EVENT_KILL = 2;
export const EVENT_CLOSE_KILL = 4;
export const EVENT_OVER = 8;
export const EVENT_WAVE = 16;
export const EVENT_LIFE = 32;

export const KIND_NAMES = {
  drifter: 'Drifter',
  darter: 'Darter',
  splitter: 'Splitter',
  shard: 'Shard',
  orbiter: 'Orbiter',
};

const TWO_PI = Math.PI * 2;

function distance(a, b) {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.sqrt(dx * dx + dy * dy);
}

function pickSpawnEdge(random, player) {
  // Spawn on a random edge, at least 260px from the player so nothing appears on top of it.
  for (let tries = 0; tries < 8; tries += 1) {
    const edge = Math.floor(random() * 4);
    let x = 0;
    let y = 0;
    if (edge === 0) { x = random() * FIELD.width; y = -30; }
    else if (edge === 1) { x = FIELD.width + 30; y = random() * FIELD.height; }
    else if (edge === 2) { x = random() * FIELD.width; y = FIELD.height + 30; }
    else { x = -30; y = random() * FIELD.height; }
    if (Math.hypot(x - player.x, y - player.y) > 260) return { x, y };
  }
  return { x: FIELD.width / 2, y: -30 };
}

export function createWorld(random) {
  const player = { x: FIELD.width / 2, y: FIELD.height / 2, angle: -Math.PI / 2, invulnerable: 0, fireTimer: 0 };
  const bullets = [];
  for (let i = 0; i < 64; i += 1) bullets.push({ active: false, x: 0, y: 0, vx: 0, vy: 0 });
  const enemies = [];
  for (let i = 0; i < 40; i += 1) {
    enemies.push({ active: false, kind: 'drifter', x: 0, y: 0, vx: 0, vy: 0, hp: 1, radius: 20, angle: 0, spin: 0, t: 0 });
  }
  const particles = [];
  for (let i = 0; i < 120; i += 1) particles.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, color: '#fff', size: 3 });
  const floats = [];
  for (let i = 0; i < 16; i += 1) floats.push({ active: false, x: 0, y: 0, life: 0, text: '', color: '#fff', size: 20 });

  const state = {
    player, bullets, enemies, particles, floats,
    score: 0, lives: PLAYER.startLives, wave: 1, waveBanner: 0,
    combo: 1, comboTimer: 0, kills: 0, streak: 0,
    spawnQueue: [], spawnTimer: 0, waveClear: false,
    deathCause: '', lastKillText: '', time: 0, shotsFired: 0,
  };

  function reset() {
    player.x = FIELD.width / 2;
    player.y = FIELD.height / 2;
    player.angle = -Math.PI / 2;
    player.invulnerable = 0;
    player.fireTimer = 0;
    for (const b of bullets) b.active = false;
    for (const e of enemies) e.active = false;
    for (const p of particles) p.active = false;
    for (const f of floats) f.active = false;
    state.score = 0;
    state.lives = PLAYER.startLives;
    state.wave = 1;
    state.waveBanner = 0;
    state.combo = 1;
    state.comboTimer = 0;
    state.kills = 0;
    state.streak = 0;
    state.spawnQueue = [];
    state.spawnTimer = 0;
    state.waveClear = false;
    state.deathCause = '';
    state.lastKillText = '';
    state.time = 0;
    state.shotsFired = 0;
    startWave(1);
  }

  function unlockedKinds(wave) {
    const kinds = ['drifter'];
    if (wave >= WAVE.unlockWave.darter) kinds.push('darter');
    if (wave >= WAVE.unlockWave.splitter) kinds.push('splitter');
    if (wave >= WAVE.unlockWave.orbiter) kinds.push('orbiter');
    return kinds;
  }

  function startWave(wave) {
    state.wave = wave;
    state.waveBanner = 2.0;
    const count = WAVE.baseCount + WAVE.countPerWave * (wave - 1);
    const kinds = unlockedKinds(wave);
    const queue = [];
    for (let i = 0; i < count; i += 1) {
      // Later waves weight the newer, nastier kinds more heavily.
      let kind = 'drifter';
      const roll = random();
      if (wave >= 4 && roll < 0.25) kind = 'orbiter';
      else if (wave >= 3 && roll < 0.5) kind = 'splitter';
      else if (wave >= 2 && roll < 0.65) kind = 'darter';
      else kind = kinds[Math.floor(random() * kinds.length)];
      queue.push(kind);
    }
    state.spawnQueue = queue;
    state.spawnTimer = 0.6;
    state.waveClear = false;
  }

  function freeEnemy() {
    for (const e of enemies) if (!e.active) return e;
    return null;
  }

  function spawnEnemy(kind) {
    const e = freeEnemy();
    if (e === null) return;
    const spec = ENEMY[kind];
    const at = pickSpawnEdge(random, player);
    e.active = true;
    e.kind = kind;
    e.x = at.x;
    e.y = at.y;
    e.hp = spec.hp;
    e.radius = spec.radius;
    e.angle = random() * TWO_PI;
    e.spin = (random() - 0.5) * 3;
    e.t = random() * TWO_PI;
    e.vx = 0;
    e.vy = 0;
  }

  function burst(x, y, color, count, speed) {
    let made = 0;
    for (const p of particles) {
      if (made >= count) break;
      if (p.active) continue;
      p.active = true;
      p.x = x;
      p.y = y;
      const a = random() * TWO_PI;
      const s = speed * (0.4 + random() * 0.8);
      p.vx = Math.cos(a) * s;
      p.vy = Math.sin(a) * s;
      p.maxLife = 0.4 + random() * 0.4;
      p.life = p.maxLife;
      p.color = color;
      p.size = 2 + random() * 4;
      made += 1;
    }
  }

  function floatText(x, y, text, color, size) {
    // Stack simultaneous floats so they never print on top of each other.
    let stack = 0;
    for (const f of floats) if (f.active) stack += 1;
    for (const f of floats) {
      if (f.active) continue;
      f.active = true;
      f.x = Math.min(FIELD.width - 180, Math.max(180, x));
      // Stack downward so simultaneous floats never share a line or climb into the HUD.
      f.y = Math.min(660, Math.max(96, y) + stack * 26);
      f.life = 1.1;
      f.text = text;
      f.color = color;
      f.size = size || 20;
      return;
    }
  }

  function nearestEnemy() {
    let best = null;
    let bestD = Infinity;
    for (const e of enemies) {
      if (!e.active) continue;
      const d = distance(e, player);
      if (d < bestD) { bestD = d; best = e; }
    }
    return best;
  }

  function killEnemy(e) {
    let flags = 0;
    e.active = false;
    const spec = ENEMY[e.kind];
    const dist = distance(e, player);
    const close = dist <= RISK.closeDistance;
    // Combo: each kill inside the window raises the multiplier half a step.
    if (state.comboTimer > 0) state.combo = Math.min(RISK.comboMax, state.combo + RISK.comboStep);
    else state.combo = 1;
    state.comboTimer = RISK.comboWindow;
    const mult = state.combo * (close ? RISK.closeMultiplier : 1);
    const gained = Math.round(spec.points * mult);
    state.score += gained;
    state.kills += 1;
    state.streak += 1;
    state.lastKillText = close
      ? `CLOSE KILL +${gained} (x${mult})`
      : `+${gained}`;
    floatText(e.x, e.y - 10, state.lastKillText, close ? '#ffd23f' : '#f4f6ff', close ? 24 : 20);
    burst(e.x, e.y, spec.color, e.kind === 'splitter' ? 22 : 12, 220);
    if (e.kind === 'splitter') {
      // A splitter bursts into two fast shards.
      for (let i = 0; i < 2; i += 1) {
        const shard = freeEnemy();
        if (shard === null) break;
        const shardSpec = ENEMY.shard;
        shard.active = true;
        shard.kind = 'shard';
        shard.x = e.x + (i === 0 ? -14 : 14);
        shard.y = e.y;
        shard.hp = shardSpec.hp;
        shard.radius = shardSpec.radius;
        shard.angle = random() * TWO_PI;
        shard.spin = 4;
        shard.t = random() * TWO_PI;
      }
    }
    if (state.streak > 0 && state.streak % RISK.streakLife === 0 && state.lives < 5) {
      state.lives += 1;
      floatText(player.x, player.y - 40, 'BONUS LIFE!', '#2ee6a8', 26);
      flags |= EVENT_LIFE;
    }
    return flags | (close ? EVENT_CLOSE_KILL : EVENT_KILL);
  }

  function hitPlayer(kind) {
    state.lives -= 1;
    state.streak = 0;
    state.combo = 1;
    state.comboTimer = 0;
    player.invulnerable = PLAYER.invulnerable;
    state.deathCause = `Destroyed by a ${KIND_NAMES[kind]} — it rammed your ship.`;
    burst(player.x, player.y, '#4df3ff', 20, 260);
    if (state.lives <= 0) return EVENT_HIT | EVENT_OVER;
    return EVENT_HIT;
  }

  /**
   * One fixed step. `move` is {x, y} steering (-1..1), `aim` is the field point
   * to shoot toward (or null to auto-aim at the nearest enemy), `firing` holds
   * the trigger. `harmless` runs the title-screen backdrop: things drift but
   * nothing shoots, scores or dies.
   */
  function step(dt, move, aim, firing, harmless) {
    let events = 0;
    state.time += dt;
    if (state.waveBanner > 0) state.waveBanner -= dt;
    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) state.combo = 1;
    }

    // Player movement, clamped to the field and clear of the HUD bar (64px).
    const len = Math.hypot(move.x, move.y);
    const mx = len > 0 ? move.x / len : 0;
    const my = len > 0 ? move.y / len : 0;
    player.x = Math.min(FIELD.width - PLAYER.radius - 8, Math.max(PLAYER.radius + 8, player.x + mx * PLAYER.speed * dt));
    player.y = Math.min(FIELD.height - PLAYER.radius - 8, Math.max(PLAYER.radius + 64, player.y + my * PLAYER.speed * dt));
    if (player.invulnerable > 0) player.invulnerable = Math.max(0, player.invulnerable - dt);

    // Aim: mouse point, else nearest enemy, else straight up.
    let target = aim;
    if (!target && !harmless) {
      const near = nearestEnemy();
      target = near ? { x: near.x, y: near.y } : { x: player.x, y: player.y - 100 };
    }
    if (target) player.angle = Math.atan2(target.y - player.y, target.x - player.x);

    // Firing.
    player.fireTimer -= dt;
    if (firing && !harmless && player.fireTimer <= 0) {
      player.fireTimer = PLAYER.fireInterval;
      for (const b of bullets) {
        if (b.active) continue;
        b.active = true;
        b.x = player.x + Math.cos(player.angle) * (PLAYER.radius + 6);
        b.y = player.y + Math.sin(player.angle) * (PLAYER.radius + 6);
        b.vx = Math.cos(player.angle) * PLAYER.bulletSpeed;
        b.vy = Math.sin(player.angle) * PLAYER.bulletSpeed;
        state.shotsFired += 1;
        break;
      }
    }

    // Spawning from the wave queue.
    if (!harmless && state.spawnQueue.length > 0) {
      state.spawnTimer -= dt;
      if (state.spawnTimer <= 0) {
        const alive = enemies.reduce((n, e) => n + (e.active ? 1 : 0), 0);
        if (alive < WAVE.maxAlive) {
          spawnEnemy(state.spawnQueue.shift());
          state.spawnTimer = Math.max(0.22, 0.8 - state.wave * 0.07);
        } else {
          state.spawnTimer = 0.4;
        }
      }
    }

    // Bullets.
    for (const b of bullets) {
      if (!b.active) continue;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.x < -20 || b.x > FIELD.width + 20 || b.y < -20 || b.y > FIELD.height + 20) b.active = false;
    }

    // Enemies: each kind moves differently, so the pattern reads.
    const speedScale = 1 + (state.wave - 1) * (WAVE.speedPerWave / 100);
    for (const e of enemies) {
      if (!e.active) continue;
      e.t += dt;
      const spec = ENEMY[e.kind];
      const dx = player.x - e.x;
      const dy = player.y - e.y;
      const d = Math.hypot(dx, dy) || 1;
      if (e.kind === 'drifter') {
        e.x += (dx / d) * spec.speed * speedScale * dt;
        e.y += (dy / d) * spec.speed * speedScale * dt;
        e.angle += e.spin * dt;
      } else if (e.kind === 'darter') {
        // Fast, zig-zagging charge with a sideways wobble.
        const wob = Math.sin(e.t * 7) * 0.9;
        const px = -dy / d;
        const py = dx / d;
        e.x += ((dx / d) + px * wob) * spec.speed * speedScale * dt;
        e.y += ((dy / d) + py * wob) * spec.speed * speedScale * dt;
        e.angle = Math.atan2(dy, dx);
      } else if (e.kind === 'splitter') {
        e.x += (dx / d) * spec.speed * speedScale * dt;
        e.y += (dy / d) * spec.speed * speedScale * dt;
        e.angle += e.spin * dt * 0.5;
      } else if (e.kind === 'shard') {
        e.x += (dx / d) * spec.speed * speedScale * dt;
        e.y += (dy / d) * spec.speed * speedScale * dt;
        e.angle += e.spin * dt;
      } else if (e.kind === 'orbiter') {
        // Circles the player at ~140px, closing in slowly.
        const orbitR = Math.max(90, 170 - e.t * 6);
        const targetAngle = Math.atan2(dy, dx) + Math.PI / 2;
        const wantX = player.x + Math.cos(Math.atan2(dy, dx)) * orbitR;
        const wantY = player.y + Math.sin(Math.atan2(dy, dx)) * orbitR;
        e.x += (wantX - e.x) * 0.6 * dt + Math.cos(targetAngle) * spec.speed * dt * 0.4;
        e.y += (wantY - e.y) * 0.6 * dt + Math.sin(targetAngle) * spec.speed * dt * 0.4;
        e.angle += dt * 2;
      }
    }

    // Bullet hits.
    for (const b of bullets) {
      if (!b.active) continue;
      for (const e of enemies) {
        if (!e.active) continue;
        const dx = b.x - e.x;
        const dy = b.y - e.y;
        const rr = e.radius + 6;
        if (dx * dx + dy * dy < rr * rr) {
          b.active = false;
          e.hp -= 1;
          if (e.hp <= 0) events |= killEnemy(e);
          else burst(b.x, b.y, '#ffe94d', 3, 120);
          break;
        }
      }
    }

    // Player collisions.
    if (!harmless && player.invulnerable === 0) {
      for (const e of enemies) {
        if (!e.active) continue;
        const rr = e.radius + PLAYER.radius - 6;
        const dx = e.x - player.x;
        const dy = e.y - player.y;
        if (dx * dx + dy * dy < rr * rr) {
          e.active = false;
          burst(e.x, e.y, ENEMY[e.kind].color, 14, 240);
          events |= hitPlayer(e.kind);
          if (events & EVENT_OVER) break;
        }
      }
    }

    // Wave clear: queue empty and nothing alive.
    if (!harmless && !state.waveClear && state.spawnQueue.length === 0) {
      let alive = false;
      for (const e of enemies) if (e.active) { alive = true; break; }
      if (!alive) {
        state.waveClear = true;
        state.score += 100 * state.wave;
        floatText(FIELD.width / 2, FIELD.height / 2 - 60, `WAVE ${state.wave} CLEAR  +${100 * state.wave}`, '#2ee6a8', 30);
        startWave(state.wave + 1);
        events |= EVENT_WAVE;
      }
    }

    // Particles and floating texts decay.
    for (const p of particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) { p.active = false; continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.98;
      p.vy *= 0.98;
    }
    for (const f of floats) {
      if (!f.active) continue;
      f.life -= dt;
      // Floats rise but never into the HUD bar or the bottom hint line.
      f.y = Math.min(660, Math.max(96, f.y - 34 * dt));
      if (f.life <= 0) f.active = false;
    }

    return events;
  }

  reset();
  return { state, reset, step, nearestEnemy };
}
