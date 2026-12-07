// The screenshot scenes behind ?shot=start|play|goal|end. Each one plays the real
// rules forward from a fresh world for a fixed number of steps, with the autopilot
// driving both teams, so the frame is what a real match looks like and the same
// seed always gives the same frame.

import { CENTRE, PITCH, STEP } from './config.js';
import { EVENT_FULLTIME, EVENT_GOAL } from './world.js';
import { SCREEN_FULLTIME, SCREEN_GOAL, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

/** Simulated seconds behind the title backdrop (attract mode, clock frozen). */
const START_SECONDS = 5;
/** Match-minutes of autopilot play behind the play scene. */
const PLAY_MINUTES = 20;
/** Match-minutes the goal scene may search for a real goal before staging one. */
const GOAL_SEARCH_MINUTES = 60;
const SAMPLE = STEP;

/** Step the world forward until the match clock reaches `minutes` (or full time). */
function playMinutes(world, minutes) {
  let events = 0;
  // Clock-driven, not step-counted: a GOAL! banner freezes the clock for 2.6 s,
  // so a fixed step count would end the scene minutes short after several goals.
  for (let i = 0; i < 30000; i += 1) {
    events |= world.step(STEP, null, false);
    if (events & EVENT_FULLTIME) break;
    if (world.state.clock >= minutes) break;
  }
  return events;
}

/** Let a GOAL! banner run out so play resumes from the kickoff. */
function settleBanner(world) {
  for (let i = 0; i < 600 && world.state.phase === 'goal'; i += 1) world.step(STEP, null, false);
}

/**
 * Stage a real goal when the autopilot has not scored one yet: put the ball
 * just outside the away goal, tight to the post and out of the keeper's reach,
 * moving into the net, and step until the world reports the goal. The frame is
 * still a render of the real rules — the ball crossed the line by physics.
 */
function forceGoal(world) {
  const ball = world.state.ball;
  ball.owner = -1;
  ball.x = PITCH.x + PITCH.width - 20;
  ball.y = CENTRE.y + 72;
  ball.vx = 800;
  ball.vy = 0;
  for (let i = 0; i < 120; i += 1) {
    if (world.step(STEP, null, false) & EVENT_GOAL) return true;
  }
  return false;
}

/**
 * Set `world` to the named scene (start, play, goal or end; any other name is
 * start) and return the screen to draw over it.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'goal' && name !== 'end') {
    for (let i = 0; i < START_SECONDS / SAMPLE; i += 1) world.step(SAMPLE, null, true);
    return { screen: SCREEN_TITLE };
  }
  world.kickoff(0);
  if (name === 'play') {
    playMinutes(world, PLAY_MINUTES);
    settleBanner(world);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'end') {
    playMinutes(world, 90);
    // Float accumulation can leave the clock a hair under 90, and a late goal
    // banner can hold the clock: step until the whistle actually blows.
    for (let i = 0; i < 900 && world.state.phase !== 'fulltime'; i += 1) world.step(STEP, null, false);
    settleBanner(world);
    return { screen: world.state.phase === 'fulltime' ? SCREEN_FULLTIME : SCREEN_PLAY };
  }
  // Goal: first let the autopilot earn one; if it cannot, stage one.
  let scored = false;
  for (let m = 0; m < GOAL_SEARCH_MINUTES && !scored; m += 1) {
    if (playMinutes(world, 1) & EVENT_GOAL) scored = true;
    if (world.state.phase === 'fulltime') break;
  }
  if (!scored && world.state.phase === 'play') scored = forceGoal(world);
  if (!scored) settleBanner(world);
  return { screen: world.state.phase === 'goal' ? SCREEN_GOAL : SCREEN_PLAY };
}
