// The match itself: state, kickoffs, the clock, scoring, stamina, tackles and
// the dead-ball restart. No drawing and no browser in here — step() advances one
// fixed step and returns what happened as bit flags, so the caller can react
// (sound, banner) without the world knowing about screens.

import {
  BALL,
  CENTRE,
  GOAL_BANNER_SECONDS,
  MATCH_MINUTES,
  PITCH,
  PLAYER,
} from './config.js';
import { attackGoal, decidePlayer, formationSpot } from './ai.js';
import { carryBall, GOAL_AWAY, GOAL_HOME, kickBall, movePlayer, separatePlayers, stepBall, tryOwnBall } from './physics.js';

export const EVENT_GOAL = 1;
export const EVENT_KICK = 2;
export const EVENT_FULLTIME = 4;
export const EVENT_SAVE = 8;
export const EVENT_TACKLE = 16;

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** The five players of a team: keeper, two defenders, a midfielder, a striker. */
function makeTeam(team) {
  const roles = ['GK', 'DF', 'DF', 'MF', 'FW'];
  return roles.map((role, i) => ({
    team,
    role,
    num: i + 1,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    faceX: team === 0 ? 1 : -1,
    faceY: 0,
    speed: PLAYER.walkSpeed,
    stamina: PLAYER.staminaMax,
    noOwn: 0,
    tackleTimer: 0,
  }));
}

export function createWorld(random) {
  const players = [...makeTeam(0), ...makeTeam(1)];
  const state = {
    players,
    ball: { x: CENTRE.x, y: CENTRE.y, vx: 0, vy: 0, owner: -1 },
    score: [0, 0],
    clock: 0, // match-minutes; one real second of play is one minute
    phase: 'title', // title | play | goal | fulltime
    banner: 0, // seconds left on the GOAL! banner
    bannerText: '',
    bannerTeam: 0,
    stuck: 0,
    confetti: [],
    controlled: [4, 9], // index of each team's currently controlled player
    kickoffTeam: 0,
    save: -1, // team of the last parry, cleared by the caller each step
    elapsed: 0, // real seconds simulated (drives the clock)
  };

  /** Place both teams in formation and the ball on the centre spot. */
  function placeTeams() {
    for (const p of players) {
      const roleIndex = players.filter((q) => q.team === p.team && q.role === p.role).indexOf(p);
      const spot = formationSpot(p, state.ball, roleIndex);
      p.x = spot.x;
      p.y = spot.y;
      p.vx = 0;
      p.vy = 0;
      p.faceX = p.team === 0 ? 1 : -1;
      p.faceY = 0;
      p.stamina = PLAYER.staminaMax;
      p.noOwn = 0;
      p.speed = PLAYER.walkSpeed;
    }
  }

  function reset() {
    state.score = [0, 0];
    state.clock = 0;
    state.elapsed = 0;
    state.phase = 'title';
    state.banner = 0;
    state.bannerText = '';
    state.stuck = 0;
    state.confetti = [];
    state.kickoffTeam = 0;
    state.ball.x = CENTRE.x;
    state.ball.y = CENTRE.y;
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.ball.owner = -1;
    placeTeams();
    state.controlled = [4, 9];
  }

  /** Kickoff after a goal (or at the start): the named team takes the centre. */
  function kickoff(team) {
    placeTeams();
    state.ball.x = CENTRE.x;
    state.ball.y = CENTRE.y;
    state.ball.vx = 0;
    state.ball.vy = 0;
    state.ball.owner = team === 0 ? 4 : 9; // the striker takes it
    state.players[state.ball.owner].faceX = team === 0 ? 1 : -1;
    state.kickoffTeam = team;
    state.stuck = 0;
    state.phase = 'play';
    state.banner = 0;
  }

  function spawnConfetti(team) {
    const goalX = team === 0 ? PITCH.x + PITCH.width : PITCH.x;
    for (let i = 0; i < 90; i += 1) {
      state.confetti.push({
        x: goalX + (random() - 0.5) * 120,
        y: CENTRE.y + (random() - 0.5) * 160,
        vx: (random() - 0.5) * 260,
        vy: -random() * 260 - 40,
        color: ['#ffd23e', '#2f7de1', '#e14b4b', '#ffffff', '#7ee787'][i % 5],
        life: 1.6 + random() * 1.2,
      });
    }
  }

  function onGoal(scoringTeam) {
    state.score[scoringTeam] += 1;
    state.phase = 'goal';
    state.banner = GOAL_BANNER_SECONDS;
    state.bannerTeam = scoringTeam;
    state.bannerText = 'GOAL!';
    state.ball.owner = -1;
    state.ball.vx = 0;
    state.ball.vy = 0;
    spawnConfetti(scoringTeam);
  }

  /** The human's controlled player: nearest home player to the ball, with hysteresis. */
  function updateControlled() {
    const current = state.players[state.controlled[0]];
    const currentD = dist(current.x, current.y, state.ball.x, state.ball.y);
    let best = state.controlled[0];
    let bestD = currentD;
    for (let i = 0; i < 5; i += 1) {
      const d = dist(players[i].x, players[i].y, state.ball.x, state.ball.y);
      if (d < bestD - 40) {
        bestD = d;
        best = i;
      }
    }
    state.controlled[0] = best;
  }

  function applyControl(player, control, dt) {
    const wantSprint = control.sprint && player.stamina > PLAYER.staminaFloor;
    player.speed = wantSprint ? PLAYER.sprintSpeed : PLAYER.walkSpeed;
    if (wantSprint) player.stamina = Math.max(0, player.stamina - PLAYER.staminaDrain * dt);
    else player.stamina = Math.min(PLAYER.staminaMax, player.stamina + PLAYER.staminaRegen * dt);
    movePlayer(player, control.mx, control.my, dt);
  }

  /**
   * One fixed step. `control` drives the human's player ({ mx, my, sprint, pass,
   * shoot, passTarget, shootTarget }); pass null for attract mode, where both
   * teams are autopiloted. `attract` freezes the clock and ignores goals, for
   * the title screen backdrop. Returns event bit flags.
   */
  function step(dt, control, attract = false) {
    let events = 0;
    state.save = -1;
    if (state.phase === 'goal') {
      state.banner -= dt;
      for (const c of state.confetti) {
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.vy += 420 * dt;
        c.life -= dt;
      }
      state.confetti = state.confetti.filter((c) => c.life > 0);
      if (state.banner <= 0) kickoff(1 - state.bannerTeam);
      return events;
    }
    if (state.phase === 'fulltime') return events;
    if (state.phase !== 'play' && !attract) return events;

    if (!attract) {
      state.elapsed += dt;
      state.clock = Math.min(MATCH_MINUTES, state.elapsed);
      if (state.clock >= MATCH_MINUTES - 1e-9) {
        state.phase = 'fulltime';
        return EVENT_FULLTIME;
      }
    }

    updateControlled();
    // The away team's controlled slot is just its nearest player to the ball,
    // used by the autopilot in screenshot mode.
    let awayBest = 9;
    let awayBestD = Infinity;
    for (let i = 5; i < 10; i += 1) {
      const d = dist(players[i].x, players[i].y, state.ball.x, state.ball.y);
      if (d < awayBestD) {
        awayBestD = d;
        awayBest = i;
      }
    }
    state.controlled[1] = awayBest;

    for (let i = 0; i < players.length; i += 1) {
      const p = players[i];
      if (p.noOwn > 0) p.noOwn -= dt;
      if (p.tackleTimer > 0) p.tackleTimer -= dt;
      let c;
      if (i === state.controlled[0] && control) c = control;
      else {
        const roleIndex = players.filter((q) => q.team === p.team && q.role === p.role).indexOf(p);
        c = decidePlayer(state, p, roleIndex, random);
      }
      applyControl(p, c, dt);

      // Kicks happen after moving, so the ball leaves from the new position.
      if (state.ball.owner === i) {
        if (c.shoot) {
          const goal = attackGoal(p.team);
          const target = c.shootTarget ?? { x: goal.x, y: CENTRE.y + (random() - 0.5) * 90 };
          kickBall(state, p, target.x, target.y, BALL.shootSpeed);
          events |= EVENT_KICK;
        } else if (c.pass) {
          const target = c.passTarget ?? null;
          if (target) {
            kickBall(state, p, target.x, target.y, BALL.passSpeed);
            events |= EVENT_KICK;
          }
        }
      }
    }

    separatePlayers(players);

    // Tackles: a defender glued to the carrier can win the ball loose.
    if (state.ball.owner !== -1) {
      const carrier = players[state.ball.owner];
      for (const foe of players) {
        if (foe.team === carrier.team || foe.tackleTimer > 0) continue;
        if (dist(foe.x, foe.y, carrier.x, carrier.y) < PLAYER.tackleRadius) {
          foe.tackleTimer = 0.6;
          if (random() < 0.45) {
            state.ball.owner = -1;
            state.ball.vx = (random() - 0.5) * 260;
            state.ball.vy = (random() - 0.5) * 260;
            carrier.noOwn = PLAYER.kickCooldown;
            events |= EVENT_TACKLE;
          }
          break;
        }
      }
    }

    if (state.ball.owner !== -1) carryBall(state);
    else {
      const goal = stepBall(state.ball, dt, null);
      if (goal === GOAL_HOME || goal === GOAL_AWAY) {
        if (!attract) {
          onGoal(goal === GOAL_HOME ? 0 : 1);
          events |= EVENT_GOAL;
        } else {
          // In attract mode a goal just restarts from the centre, no banner.
          kickoff(goal === GOAL_HOME ? 1 : 0);
        }
      } else {
        tryOwnBall(state, random);
      }
    }
    if (state.save !== -1) events |= EVENT_SAVE;

    // Dead ball: a free ball nobody reaches restarts with a kickoff.
    if (state.ball.owner === -1 && !attract) {
      const speed = Math.hypot(state.ball.vx, state.ball.vy);
      if (speed < BALL.stuckSpeed) {
        state.stuck += dt;
        if (state.stuck > BALL.stuckSeconds) kickoff(state.kickoffTeam);
      } else state.stuck = 0;
    }
    return events;
  }

  reset();
  return { state, reset, kickoff, step };
}
