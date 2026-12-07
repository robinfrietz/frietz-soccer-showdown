// Movement, ball physics, collisions and goal detection. Nothing here knows
// about screens, input or sound: it only moves bodies and reports what happened.

import { BALL, CENTRE, PITCH, PLAYER } from './config.js';

export const GOAL_HOME = 0; // ball crossed the away goal line: home scores
export const GOAL_AWAY = 1; // ball crossed the home goal line: away scores

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function length(x, y) {
  return Math.hypot(x, y);
}

/** Steer a player toward a wanted velocity, with acceleration, and clamp to the pitch. */
export function movePlayer(player, wantX, wantY, dt) {
  const speed = length(wantX, wantY);
  if (speed > 1) {
    wantX /= speed;
    wantY /= speed;
  }
  const targetX = wantX * player.speed;
  const targetY = wantY * player.speed;
  player.vx += clamp(targetX - player.vx, -PLAYER.accel * dt, PLAYER.accel * dt);
  player.vy += clamp(targetY - player.vy, -PLAYER.accel * dt, PLAYER.accel * dt);
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  player.x = clamp(player.x, PITCH.x + PLAYER.radius, PITCH.x + PITCH.width - PLAYER.radius);
  player.y = clamp(player.y, PITCH.y + PLAYER.radius, PITCH.y + PITCH.height - PLAYER.radius);
  if (length(player.vx, player.vy) > 12) {
    player.faceX = player.vx / length(player.vx, player.vy);
    player.faceY = player.vy / length(player.vx, player.vy);
  }
}

/** Push two overlapping players apart so they cannot stand inside each other. */
export function separatePlayers(players) {
  const min = PLAYER.radius * 2 - 2;
  for (let i = 0; i < players.length; i += 1) {
    for (let j = i + 1; j < players.length; j += 1) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = length(dx, dy);
      if (dist === 0 || dist >= min) continue;
      const push = (min - dist) / 2;
      const nx = dx / dist;
      const ny = dy / dist;
      a.x -= nx * push;
      a.y -= ny * push;
      b.x += nx * push;
      b.y += ny * push;
    }
  }
}

/**
 * Advance the ball one step. Returns GOAL_HOME / GOAL_AWAY when it crosses a goal
 * line inside the mouth, or -1. The ball bounces off the pitch edges everywhere
 * else (arcade rules: no throw-ins, the ball never leaves play except into a goal).
 * `onBounce` is called when it hits an edge, so the caller can play a tick.
 */
export function stepBall(ball, dt, onBounce) {
  const decay = Math.pow(BALL.friction, dt);
  ball.vx *= decay;
  ball.vy *= decay;
  const speed = length(ball.vx, ball.vy);
  if (speed > BALL.maxSpeed) {
    ball.vx = (ball.vx / speed) * BALL.maxSpeed;
    ball.vy = (ball.vy / speed) * BALL.maxSpeed;
  }
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;

  const top = PITCH.y + BALL.radius;
  const bottom = PITCH.y + PITCH.height - BALL.radius;
  if (ball.y < top) {
    ball.y = top;
    ball.vy = Math.abs(ball.vy) * BALL.wallBounce;
    if (onBounce) onBounce();
  } else if (ball.y > bottom) {
    ball.y = bottom;
    ball.vy = -Math.abs(ball.vy) * BALL.wallBounce;
    if (onBounce) onBounce();
  }

  const mouthTop = CENTRE.y - PITCH.goalMouth / 2;
  const mouthBottom = CENTRE.y + PITCH.goalMouth / 2;
  const inMouth = ball.y > mouthTop && ball.y < mouthBottom;
  const leftLine = PITCH.x + BALL.radius;
  const rightLine = PITCH.x + PITCH.width - BALL.radius;
  if (ball.x < PITCH.x - 2 && inMouth) return GOAL_AWAY;
  if (ball.x > PITCH.x + PITCH.width + 2 && inMouth) return GOAL_HOME;
  if (ball.x < leftLine) {
    if (inMouth) {
      // Inside the mouth the ball may travel into the net up to the goal depth.
      const netBack = PITCH.x - PITCH.goalDepth;
      if (ball.x < netBack) {
        ball.x = netBack;
        ball.vx = Math.abs(ball.vx) * BALL.wallBounce;
        if (onBounce) onBounce();
      }
    } else {
      ball.x = leftLine;
      ball.vx = Math.abs(ball.vx) * BALL.wallBounce;
      if (onBounce) onBounce();
    }
  } else if (ball.x > rightLine) {
    if (inMouth) {
      const netBack = PITCH.x + PITCH.width + PITCH.goalDepth;
      if (ball.x > netBack) {
        ball.x = netBack;
        ball.vx = -Math.abs(ball.vx) * BALL.wallBounce;
        if (onBounce) onBounce();
      }
    } else {
      ball.x = rightLine;
      ball.vx = -Math.abs(ball.vx) * BALL.wallBounce;
      if (onBounce) onBounce();
    }
  }
  return -1;
}

/**
 * Try to give the free ball to the nearest eligible player. A fast ball is
 * deflected off a player instead of trapped; a goalkeeper parries a fast ball
 * away from goal. Returns the new owner index, or -1 when nobody takes it.
 */
export function tryOwnBall(state, random) {
  const ball = state.ball;
  if (ball.owner !== -1) return ball.owner;
  let best = -1;
  let bestDist = Infinity;
  for (let i = 0; i < state.players.length; i += 1) {
    const p = state.players[i];
    if (p.noOwn > 0) continue;
    const d = length(ball.x - p.x, ball.y - p.y);
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  if (best === -1) return -1;
  const player = state.players[best];
  const speed = length(ball.vx, ball.vy);
  if (bestDist > PLAYER.trapRadius + BALL.radius) return -1;
  if (speed > 430) {
    // Too hot to trap: deflect it. A goalkeeper parries it wide, away from goal.
    const nx = (ball.x - player.x) / Math.max(1, bestDist);
    const ny = (ball.y - player.y) / Math.max(1, bestDist);
    const dot = ball.vx * nx + ball.vy * ny;
    ball.vx = (ball.vx - 2 * dot * nx) * 0.55;
    ball.vy = (ball.vy - 2 * dot * ny) * 0.55;
    if (player.role === 'GK') {
      ball.vy += (random() - 0.5) * 260;
      ball.vx += player.team === 0 ? 140 : -140;
    }
    state.save = player.team;
    return -1;
  }
  ball.owner = best;
  ball.vx = 0;
  ball.vy = 0;
  return best;
}

/** Keep an owned ball glued just ahead of its owner, in the facing direction. */
export function carryBall(state) {
  const ball = state.ball;
  if (ball.owner === -1) return;
  const owner = state.players[ball.owner];
  ball.x = owner.x + owner.faceX * (PLAYER.radius + BALL.radius + 2);
  ball.y = owner.y + owner.faceY * (PLAYER.radius + BALL.radius + 2);
  ball.vx = owner.vx;
  ball.vy = owner.vy;
}

/** A kick: the ball leaves its owner toward (tx, ty) at `speed`, with a short no-own window. */
export function kickBall(state, from, tx, ty, speed) {
  const ball = state.ball;
  const dx = tx - ball.x;
  const dy = ty - ball.y;
  const dist = Math.max(1, length(dx, dy));
  ball.owner = -1;
  ball.vx = (dx / dist) * speed;
  ball.vy = (dy / dist) * speed;
  from.noOwn = PLAYER.kickCooldown;
  from.faceX = dx / dist;
  from.faceY = dy / dist;
}
