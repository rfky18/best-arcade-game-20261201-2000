// The screenshot scenes behind ?shot=cover|wave|risk|over. Each one plays the
// real rules forward from a fresh world for a fixed number of steps, steered by
// a simple autopilot, so the frame is what a short game really looks like and
// the same seed always gives the same frame. The cover pilot fights well; the
// risk pilot dives into the close-kill ring; the over pilot stands still and
// gets caught, as a hurried player is.
import { FIELD, STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const COVER_SECONDS = 20;
const WAVE_SECONDS = 45;
const RISK_SECONDS = 22;
const OVER_LIMIT_SECONDS = 600;

/** Steer toward the nearest enemy and keep firing; used for cover/wave shots.
 * Deliberately human-paced — bursts of fire and a loose chase — so the frame
 * still holds enemies instead of a cleared field. */
function fightPilot(world) {
  const state = world.state;
  const player = state.player;
  const near = world.nearestEnemy();
  if (near === null) return { move: { x: 0, y: -1 }, aim: null, firing: false };
  const dx = near.x - player.x;
  const dy = near.y - player.y;
  const d = Math.hypot(dx, dy) || 1;
  // Hold a little distance: close enough to score, far enough to live.
  const want = d > 260 ? 1 : d < 170 ? -1 : 0;
  const firing = d < 520 && (state.time % 1.2) < 0.8;
  return {
    move: { x: (dx / d) * want * 0.6, y: (dy / d) * want * 0.6 },
    aim: { x: near.x + Math.sin(state.time * 2.1) * 36, y: near.y + Math.cos(state.time * 1.7) * 36 },
    firing,
  };
}

/** Dive at the nearest enemy and fire point-blank: close kills pay triple. */
function riskPilot(world) {
  const state = world.state;
  const player = state.player;
  const near = world.nearestEnemy();
  if (near === null) return { move: { x: 0, y: 0 }, aim: null, firing: false };
  const dx = near.x - player.x;
  const dy = near.y - player.y;
  const d = Math.hypot(dx, dy) || 1;
  return { move: { x: dx / d, y: dy / d }, aim: { x: near.x, y: near.y }, firing: true };
}

/** Stand still and never fire: the game over scene. */
function stillPilot() {
  return { move: { x: 0, y: 0 }, aim: null, firing: false };
}

function playFor(world, seconds, pilot) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const input = pilot(world);
    const events = world.step(STEP, input.move, input.aim, input.firing, false);
    if (events & EVENT_OVER) return true;
  }
  return false;
}

/**
 * Set `world` to the named scene and return the screen to draw over it and the
 * best score to show. cover: wave 1 mid-fight. wave: wave 3+, dense and mixed.
 * risk: point-blank fight with the combo live. over: game over with a score.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'wave') {
    playFor(world, WAVE_SECONDS, fightPilot);
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'risk') {
    // Build a combo first, then dive point-blank: the frame shows the risk
    // payoff (close-kill text, live combo) mid-field, not in a corner.
    playFor(world, 16, fightPilot);
    playFor(world, 5, riskPilot);
    // If the risk pilot died early, the frame is still a real game-over; keep it honest.
    if (world.state.lives === 0) return { screen: SCREEN_OVER, best: world.state.score };
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'over') {
    // Fight a while first so the game over shows a real score, then stand
    // still and get caught like a hurried player.
    playFor(world, 14, fightPilot);
    const died = playFor(world, OVER_LIMIT_SECONDS, stillPilot);
    void died;
    return { screen: SCREEN_OVER, best: world.state.score };
  }
  if (name === 'title') {
    for (let i = 0; i < 5 / STEP; i += 1) world.step(STEP, { x: 0, y: 0 }, null, false, true);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  playFor(world, COVER_SECONDS, fightPilot);
  return { screen: SCREEN_PLAY, best: world.state.score };
}

// Re-exported so main.js can reach the pilot for its live playtest hook.
export const _pilots = { fightPilot, riskPilot, stillPilot };
