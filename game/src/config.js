// Frietz Soccer Showdown — every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the
// window, so no rule below depends on the screen size. Home (Frietz Blues) attacks
// to the right (+x), away (Crimson Rivals) attacks to the left (-x).

export const PITCH = {
  x: 48,
  y: 64,
  width: 1184,
  height: 608,
  goalMouth: 150, // height of the goal opening, centred on the pitch middle
  goalDepth: 26, // how far the net sticks out past the goal line
};

/** Centre of the pitch, used by formations, kickoffs and the renderer's markings. */
export const CENTRE = { x: PITCH.x + PITCH.width / 2, y: PITCH.y + PITCH.height / 2 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** A full match is 90 match-minutes; one real second of play is one match-minute. */
export const MATCH_MINUTES = 90;

export const PLAYER = {
  radius: 16,
  walkSpeed: 205,
  sprintSpeed: 315,
  accel: 1500, // how fast a player reaches the wanted velocity
  staminaMax: 100,
  staminaDrain: 34, // per second while sprinting
  staminaRegen: 16, // per second while not sprinting
  staminaFloor: 12, // below this, sprinting is refused until it recovers past it
  kickCooldown: 0.3, // seconds after kicking before the kicker may own the ball again
  trapRadius: 24, // how close a slow ball must be to be trapped (owned)
  // A tackle needs the defender to be this close to the carrier. It must
  // exceed the separation floor (two players are never closer than
  // radius*2-2 = 30), or no tackle can ever trigger — 26 was below that
  // floor, so tackling was dead code and carriers dribbled unopposed.
  tackleRadius: 36,
};

export const BALL = {
  radius: 9,
  friction: 0.62, // velocity kept per second (exponential decay)
  wallBounce: 0.68, // speed kept after bouncing off a pitch edge
  passSpeed: 540,
  shootSpeed: 800,
  maxSpeed: 950,
  // A free ball slower than this, with no owner for this long, is a dead ball:
  // the referee restarts with a kickoff instead of letting the game soft-lock.
  stuckSpeed: 9,
  stuckSeconds: 5,
};

/** How long the GOAL! banner stays up before the kickoff restart. */
export const GOAL_BANNER_SECONDS = 2.6;

/** Goalkeeper rush-out tuning (see ai.js): the keeper leaves the line only
 * for a slow loose ball it can actually collect. A shot or hard pass
 * (500-800) must be met from the line — charging at it strands the keeper
 * off its line while the rebound is shot straight back in, which was the
 * main source of the 12-goals-a-match scorelines. */
export const GK = {
  rushMaxSpeed: 300,
};

export const TEAMS = [
  { name: 'Frietz Blues', short: 'FRZ', colour: '#2f7de1', dark: '#1d5cb0', attack: 1 },
  { name: 'Crimson Rivals', short: 'CRI', colour: '#e14b4b', dark: '#b03030', attack: -1 },
];

/** Formation spots for one team, as fractions of the pitch from its own goal line. */
export const FORMATION = {
  GK: { fx: 0.035, fy: 0.5 },
  DF: [
    { fx: 0.24, fy: 0.28 },
    { fx: 0.24, fy: 0.72 },
  ],
  MF: { fx: 0.46, fy: 0.5 },
  FW: { fx: 0.66, fy: 0.5 },
};

export const PALETTE = {
  backdrop: '#0d1a12',
  pitchA: '#2f9e4f',
  pitchB: '#2a8f47',
  line: 'rgba(255,255,255,0.85)',
  hud: '#10231a',
  hudText: '#f2f7f3',
  muted: '#b9cdc0',
  ball: '#f8f8f2',
  banner: '#ffd23e',
  confetti: ['#ffd23e', '#2f7de1', '#e14b4b', '#ffffff', '#7ee787'],
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
