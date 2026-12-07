// Harbor Strikers — shared constants for the pitch, the teams and the match.
// One place for every number the other modules agree on, so tuning the feel
// of the game means editing this file and nothing else.

// Logical pitch size in world units. The renderer scales it to the canvas.
export const PITCH_W = 960;
export const PITCH_H = 600;
export const PITCH_MARGIN = 46; // space around the pitch for the crowd
export const GOAL_W = 26; // goal depth, drawn outside the pitch line
export const GOAL_H = 170; // goal mouth height
export const GOAL_POST_R = 5;

// Match length in seconds of play (the clock only runs while the ball is live).
export const MATCH_SECONDS = 120;
export const GOAL_CELEBRATION_SECONDS = 2.6;
export const KICKOFF_PAUSE_SECONDS = 0.9;

// Player physics.
export const PLAYER_RADIUS = 15;
export const PLAYER_ACCEL = 1500; // units per second^2
export const PLAYER_MAX_SPEED = 235;
export const PLAYER_SPRINT_MULT = 1.45;
export const PLAYER_FRICTION = 5.2; // exponential damping per second
export const STAMINA_MAX = 100;
export const STAMINA_DRAIN_PER_SEC = 34; // while sprinting
export const STAMINA_REGEN_PER_SEC = 16; // while not sprinting
export const STAMINA_MIN_TO_SPRINT = 12;

// Ball physics.
export const BALL_RADIUS = 9;
export const BALL_FRICTION = 1.15; // rolling drag per second
export const BALL_MAX_SPEED = 980;
export const BALL_MIN_SPEED = 4; // below this the ball is at rest
export const DRIBBLE_RADIUS = 26; // ball sticks to a dribbling player inside this
export const DRIBBLE_PUSH = 640; // ball speed while being dribbled
export const PASS_SPEED = 520;
export const SHOT_SPEED_MIN = 480;
export const SHOT_SPEED_MAX = 940;
export const SHOT_CHARGE_SECONDS = 0.85; // hold Space to charge a shot
export const TACKLE_RADIUS = 24;
export const TACKLE_COOLDOWN = 1.2;
// A player who just won the ball cannot be tackled for this long, so a
// dribble has a chance to develop instead of ping-ponging between feet.
export const BALL_PROTECT_SECONDS = 0.5;
// A keeper smothers a fast ball inside this radius of his body.
export const GK_SAVE_RADIUS = 48;
export const GK_SAVE_COOLDOWN = 0.8;
// An AI carrier must hold the ball this long before it may shoot.
export const AI_SHOOT_MIN_HOLD = 0.35;

// Teams. Original names, kits and home colours, invented for this game.
export const HOME = {
  key: 'home',
  name: 'Azure Harbor',
  short: 'AZURE',
  shirt: '#1f7ae0',
  shirtTrim: '#bfe0ff',
  shorts: '#0d3f7d',
  socks: '#1f7ae0',
  number: '#ffffff',
};

export const AWAY = {
  key: 'away',
  name: 'Ember Rovers',
  short: 'EMBER',
  shirt: '#e04a1f',
  shirtTrim: '#ffd9b0',
  shorts: '#5c1a05',
  socks: '#e04a1f',
  number: '#ffffff',
};

// Starting formation: goalkeeper, defender, midfielder, forward.
// x is measured from the team's own goal line; y is across the pitch.
export const FORMATION = [
  { role: 'GK', x: 52, y: 0.5, number: 1 },
  { role: 'DF', x: 250, y: 0.3, number: 4 },
  { role: 'MF', x: 430, y: 0.62, number: 8 },
  { role: 'FW', x: 610, y: 0.42, number: 9 },
];

// Crowd: rows of spectators around the pitch, drawn as coloured dots.
export const CROWD_ROWS = 3;
export const CROWD_GAP = 17;
