// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps (several in a slow frame, none in a fast one), and the renderer
// paints what is there. The game moves between four screens: title, play, goal
// banner and full time.
//
// ?seed=N fixes the match. ?shot=start|play|goal|end (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady
// for a screenshot.
import { STEP } from './config.js';
import { createRandom } from './random.js';
import { createAudio } from './audio.js';
import { attackGoal, bestPassTarget } from './ai.js';
import { createWorld, EVENT_FULLTIME, EVENT_GOAL, EVENT_KICK } from './world.js';
import { ACTION_CONFIRM, ACTION_PASS, ACTION_RESTART, ACTION_SHOOT, createInput } from './input.js';
import { createRenderer, SCREEN_FULLTIME, SCREEN_GOAL, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;
/** Where the best result is kept between visits (this browser only). */
const BEST_KEY = 'frietz-soccer-showdown.best';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return window.localStorage.getItem(BEST_KEY) ?? '';
  } catch {
    return '';
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, value);
  } catch {
    // Storage can be off (private windows): the best result then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let accumulator = 0;
  let last = performance.now();

  function bestLine() {
    const best = readBest();
    return best === '' ? 'no match finished yet' : best;
  }

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    world.kickoff(0);
    screen = SCREEN_PLAY;
    audio.unlock();
    audio.whistle(2);
    announce('Kick off. You are the Frietz Blues, attacking right.');
  }

  function endGame() {
    screen = SCREEN_FULLTIME;
    audio.whistle(3);
    const s = world.state.score;
    saveBest(`${s[0]}-${s[1]} vs Crimson Rivals`);
    announce(`Full time. Frietz Blues ${s[0]}, Crimson Rivals ${s[1]}.`);
  }

  /** Build the human control for this frame from the held keys and edge actions. */
  function humanControl(actions) {
    const dir = input.direction();
    const control = {
      mx: dir.x,
      my: dir.y,
      sprint: input.sprinting(),
      pass: false,
      shoot: false,
      passTarget: null,
      shootTarget: null,
    };
    if (world.state.ball.owner === -1) return control;
    const me = world.state.players[world.state.ball.owner];
    if (me.team !== 0) return control;
    const mouseTarget = input.takeMouseTarget();
    if (actions & ACTION_PASS) {
      control.pass = true;
      if (mouseTarget && !mouseTarget.shoot) {
        control.passTarget = { x: mouseTarget.x, y: mouseTarget.y };
      } else {
        const mate = bestPassTarget(world.state, me);
        if (mate) control.passTarget = { x: mate.x + mate.vx * 0.25, y: mate.y + mate.vy * 0.25 };
      }
    }
    if (actions & ACTION_SHOOT) {
      control.shoot = true;
      if (mouseTarget && mouseTarget.shoot) {
        control.shootTarget = { x: mouseTarget.x, y: mouseTarget.y };
      } else {
        const goal = attackGoal(0);
        control.shootTarget = { x: goal.x, y: 368 + (me.y > 368 ? -55 : 55) };
      }
    }
    return control;
  }

  function handleActions(actions) {
    if (actions & ACTION_RESTART && screen !== SCREEN_TITLE) {
      startGame();
      return;
    }
    if (actions & ACTION_CONFIRM) {
      audio.unlock();
      if (screen === SCREEN_TITLE || screen === SCREEN_FULLTIME) startGame();
    } else if (actions & ACTION_PASS && (screen === SCREEN_TITLE || screen === SCREEN_FULLTIME)) {
      // A click on the title / full-time screen kicks off too.
      audio.unlock();
      startGame();
    }
  }

  function step(actions) {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, null, true);
      return;
    }
    const events = world.step(STEP, humanControl(actions), false);
    if (events & EVENT_KICK) audio.kick(0.6);
    if (events & EVENT_GOAL) {
      audio.cheer();
      announce(`Goal! ${world.state.score[0]}-${world.state.score[1]}.`);
    }
    if (events & EVENT_FULLTIME) endGame();
    if (world.state.phase === 'goal') screen = SCREEN_GOAL;
    else if (world.state.phase === 'play') screen = SCREEN_PLAY;
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    // Actions are taken once per frame and handed to the first step only, so a
    // pass or shot is never eaten by a second takeActions() in the same frame.
    const actions = input.takeActions();
    handleActions(actions);
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY || screen === SCREEN_GOAL) {
      let first = true;
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY || screen === SCREEN_GOAL)) {
        step(first ? actions : 0);
        first = false;
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    world.state.bestLine = bestLine();
    renderer.draw(world.state, screen);
  }

  // Leaving the tab pauses a running game rather than letting the match run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      // No pause screen in this game: the clock simply stops with the tab.
      accumulator = 0;
      last = performance.now();
    }
  });

  announce('Frietz Soccer Showdown. Press Enter or click to kick off.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
