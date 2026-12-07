// The brains for every player the human is not controlling: teammates holding
// formation and supporting, opponents pressing and tackling, goalkeepers guarding
// their line — plus the autopilot that plays both sides in screenshot mode.

import { BALL, CENTRE, FORMATION, GK, PITCH, PLAYER } from './config.js';

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** The spot a player should hold: formation, shifted toward the ball a little. */
export function formationSpot(player, ball, indexInRole) {
  const team = player.team;
  const spots = FORMATION[player.role];
  const spot = Array.isArray(spots) ? spots[indexInRole % spots.length] : spots;
  const dir = team === 0 ? 1 : -1; // home attacks right, away attacks left
  const baseX = PITCH.x + (dir === 1 ? spot.fx : 1 - spot.fx) * PITCH.width;
  const baseY = PITCH.y + spot.fy * PITCH.height;
  // The whole shape leans toward the ball so the team stays compact around play.
  const leanX = (ball.x - CENTRE.x) * 0.22;
  const leanY = (ball.y - CENTRE.y) * 0.18;
  return { x: baseX + leanX, y: baseY + leanY };
}

/** Goal centre the given team attacks. */
export function attackGoal(team) {
  return team === 0
    ? { x: PITCH.x + PITCH.width, y: CENTRE.y }
    : { x: PITCH.x, y: CENTRE.y };
}

/** Own goal centre the given team defends. */
export function ownGoal(team) {
  return team === 0
    ? { x: PITCH.x, y: CENTRE.y }
    : { x: PITCH.x + PITCH.width, y: CENTRE.y };
}

/** Pick the best pass: the teammate most in the facing direction, weighted by openness. */
export function bestPassTarget(state, player) {
  let best = null;
  let bestScore = -Infinity;
  for (let i = 0; i < state.players.length; i += 1) {
    const mate = state.players[i];
    if (mate.team !== player.team || mate === player) continue;
    const dx = mate.x - player.x;
    const dy = mate.y - player.y;
    const d = Math.hypot(dx, dy);
    if (d < 30) continue;
    const align = (dx * player.faceX + dy * player.faceY) / d; // 1 = straight ahead
    // Prefer forward passes, but reward a mate with space around them.
    let openness = 0;
    for (const foe of state.players) {
      if (foe.team === player.team) continue;
      openness += Math.min(120, dist(mate.x, mate.y, foe.x, foe.y));
    }
    const score = align * 2 + openness / 400 - d / 900;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

/**
 * Decide one AI player's move for this step. Returns { mx, my, sprint, pass,
 * shoot, passTarget, shootTarget } — the same shape the human input produces.
 */
export function decidePlayer(state, player, indexInRole, random) {
  const ball = state.ball;
  const out = { mx: 0, my: 0, sprint: false, pass: false, shoot: false, passTarget: null, shootTarget: null };
  const goal = attackGoal(player.team);
  const own = ownGoal(player.team);
  const ballD = dist(player.x, player.y, ball.x, ball.y);
  const hasBall = ball.owner !== -1 && state.players[ball.owner] === player;
  const teamHasBall = ball.owner !== -1 && state.players[ball.owner].team === player.team;

  if (player.role === 'GK') {
    if (hasBall) {
      // A keeper never holds the ball: distribute to a teammate at once, or
      // punt it upfield when nobody offers. Otherwise the match stalls here.
      const mate = bestPassTarget(state, player);
      if (mate) {
        out.pass = true;
        out.passTarget = { x: mate.x + mate.vx * 0.25, y: mate.y + mate.vy * 0.25 };
        return out;
      }
      out.shoot = true;
      const far = attackGoal(player.team);
      out.shootTarget = { x: far.x - (player.team === 0 ? 420 : -420), y: CENTRE.y };
      return out;
    }
    // Stay on the line, shuffle with the ball, and rush out only for a close,
    // SLOW ball: a shot or hard pass is met from the line, not chased.
    const guardX = own.x + (player.team === 0 ? 42 : -42);
    let tx = guardX;
    let ty = CENTRE.y + (ball.y - CENTRE.y) * 0.55;
    const ballSpeed = Math.hypot(ball.vx, ball.vy);
    if (ball.owner === -1 && ballD < 170 && Math.abs(ball.x - own.x) < 260 && ballSpeed < GK.rushMaxSpeed) {
      tx = ball.x;
      ty = ball.y;
      out.sprint = true;
    }
    const dx = tx - player.x;
    const dy = ty - player.y;
    const d = Math.hypot(dx, dy);
    if (d > 6) {
      out.mx = dx / d;
      out.my = dy / d;
    }
    return out;
  }

  if (hasBall) {
    // Dribble at the goal; shoot when in range, pass when an opponent closes in.
    const goalD = dist(player.x, player.y, goal.x, goal.y);
    let pressed = false;
    for (const foe of state.players) {
      if (foe.team !== player.team && dist(player.x, player.y, foe.x, foe.y) < 70) pressed = true;
    }
    if (goalD < 270 && Math.abs(player.y - CENTRE.y) < 210) {
      out.shoot = true;
      out.shootTarget = { x: goal.x, y: CENTRE.y + (random() - 0.5) * 110 };
      return out;
    }
    if (pressed && random() < 0.5) {
      const mate = bestPassTarget(state, player);
      if (mate) {
        out.pass = true;
        out.passTarget = { x: mate.x + mate.vx * 0.25, y: mate.y + mate.vy * 0.25 };
        return out;
      }
    }
    const dx = goal.x - player.x;
    const dy = goal.y - player.y;
    const d = Math.max(1, Math.hypot(dx, dy));
    out.mx = dx / d;
    out.my = dy / d;
    // Cut inside toward the centre when hugging a touchline.
    if (player.y < PITCH.y + 90) out.my += 0.5;
    if (player.y > PITCH.y + PITCH.height - 90) out.my -= 0.5;
    out.sprint = goalD > 320;
    return out;
  }

  if (ball.owner === -1) {
    // Loose ball: the closest player of each team chases it; the rest hold shape.
    let closest = null;
    let closestD = Infinity;
    for (const mate of state.players) {
      if (mate.team !== player.team || mate.role === 'GK') continue;
      const d = dist(mate.x, mate.y, ball.x, ball.y);
      if (d < closestD) {
        closestD = d;
        closest = mate;
      }
    }
    if (closest === player) {
      const dx = ball.x - player.x;
      const dy = ball.y - player.y;
      const d = Math.max(1, Math.hypot(dx, dy));
      out.mx = dx / d;
      out.my = dy / d;
      out.sprint = ballD > 120;
      return out;
    }
  } else if (!teamHasBall) {
    // Opponents have it: the nearest outfield player presses the carrier.
    const carrier = state.players[ball.owner];
    let closest = null;
    let closestD = Infinity;
    for (const mate of state.players) {
      if (mate.team !== player.team || mate.role === 'GK') continue;
      const d = dist(mate.x, mate.y, carrier.x, carrier.y);
      if (d < closestD) {
        closestD = d;
        closest = mate;
      }
    }
    if (closest === player) {
      const dx = carrier.x - player.x;
      const dy = carrier.y - player.y;
      const d = Math.max(1, Math.hypot(dx, dy));
      out.mx = dx / d;
      out.my = dy / d;
      out.sprint = true;
      return out;
    }
  } else {
    // Our team has it: spread out to offer a pass — push up toward the attack.
    const spot = formationSpot(player, ball, indexInRole);
    const push = player.team === 0 ? 90 : -90;
    const dx = spot.x + push - player.x;
    const dy = spot.y - player.y;
    const d = Math.hypot(dx, dy);
    if (d > 14) {
      out.mx = dx / d;
      out.my = dy / d;
    }
    return out;
  }

  // Default: hold the formation spot.
  const spot = formationSpot(player, ball, indexInRole);
  const dx = spot.x - player.x;
  const dy = spot.y - player.y;
  const d = Math.hypot(dx, dy);
  if (d > 14) {
    out.mx = dx / d;
    out.my = dy / d;
  }
  return out;
}

/**
 * Autopilot for screenshot mode: drives one team's controlled player with the
 * same decisions an AI teammate would make, so a staged frame is a real match
 * played forward, not a posed picture.
 */
export function autopilotControl(state, team, random) {
  const controlled = state.players[state.controlled[team]];
  const indexInRole = state.players.filter((p) => p.team === team && p.role === controlled.role).indexOf(controlled);
  return decidePlayer(state, controlled, indexInRole, random);
}
