// VOID HARVEST — every tuning number and colour in one place.
// Original arena survival shooter: the playfield is a fixed 1280x720 logical
// area; the renderer scales it to the window, so no rule depends on screen size.
export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second. */
export const STEP = 1 / 60;

export const PLAYER = {
  radius: 20,
  speed: 340,
  fireInterval: 0.16,
  bulletSpeed: 640,
  invulnerable: 1.6,
  startLives: 3,
};

/** Enemy kinds, each a distinct shape and colour so the threat reads at a glance. */
export const ENEMY = {
  drifter: { radius: 22, speed: 70, hp: 1, points: 50, color: '#ff4fd8' },
  darter: { radius: 15, speed: 190, hp: 1, points: 100, color: '#ff9f1c' },
  splitter: { radius: 34, speed: 55, hp: 3, points: 200, color: '#b388ff' },
  shard: { radius: 11, speed: 150, hp: 1, points: 40, color: '#e0aaff' },
  orbiter: { radius: 18, speed: 120, hp: 2, points: 150, color: '#2ee6a8' },
};

/** A wave is a budget of enemies; later waves are denser, faster and mixed. */
export const WAVE = {
  secondsBetween: 2.2,
  baseCount: 6,
  countPerWave: 4,
  speedPerWave: 12,
  maxAlive: 26,
  /** Wave N unlocks a new enemy kind: darter 2, splitter 3, orbiter 4. */
  unlockWave: { darter: 2, splitter: 3, orbiter: 4 },
};

/** Risk pays: kills close to the player and fast chains multiply the points. */
export const RISK = {
  closeDistance: 150,
  closeMultiplier: 3,
  comboWindow: 2.0,
  comboStep: 0.5,
  comboMax: 5,
  streakLife: 8,
};

export const PALETTE = {
  backdrop: '#07060f',
  field: '#0d0b1e',
  grid: '#1c1840',
  player: '#4df3ff',
  playerCore: '#ffffff',
  bullet: '#ffe94d',
  text: '#f4f6ff',
  muted: '#9aa3c7',
  gold: '#ffd23f',
  danger: '#ff3b5c',
  panel: '#14122b',
  panelEdge: '#4df3ff',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'void-harvest.best';
