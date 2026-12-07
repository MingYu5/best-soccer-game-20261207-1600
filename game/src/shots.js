// Harbor Strikers — screenshot scenes. The game reads ?shot=<name>&seed=<n>
// from the URL and sets the match up exactly that way, so the screenshots in
// screenshots/ are reproducible renders of the game's own code:
//   start — the title screen over an idle pitch
//   play  — mid-match, 1-0, the ball live at the feet of the Azure forward
//   goal  — a goal celebration, 2-1, banner and confetti over the pitch
//   end   — the full-time screen after a 3-2 derby
// Anything else (or no ?shot=) starts the title screen for a human player.

import { GOAL_CELEBRATION_SECONDS, PITCH_H, PITCH_W } from './config.js';
import { PHASES, resetKickoff, startMatch } from './world.js';

function placeForPlay(world) {
  // A lively mid-match picture: players spread across the pitch, the ball
  // with the Azure forward driving at the Ember goal.
  const spots = [
    // [team, role, x, y]
    ['home', 'GK', 40, 300],
    ['home', 'DF', 250, 180],
    ['home', 'MF', 430, 420],
    ['home', 'FW', 620, 300],
    ['away', 'GK', 920, 300],
    ['away', 'DF', 700, 210],
    ['away', 'MF', 520, 380],
    ['away', 'FW', 330, 290],
  ];
  for (const [team, role, x, y] of spots) {
    const p = world.players.find((q) => q.team === team && q.role === role);
    if (!p) continue;
    p.x = x;
    p.y = y;
    p.vx = team === 'home' ? 60 : -50;
    p.vy = team === 'home' ? 10 : -20;
    p.facingX = team === 'home' ? 1 : -1;
    p.facingY = 0;
  }
  const fw = world.players.find((p) => p.team === 'home' && p.role === 'FW');
  world.ball.owner = fw;
  world.ball.x = fw.x + 18;
  world.ball.y = fw.y;
  world.ball.vx = 0;
  world.ball.vy = 0;
  world.ball.z = 0;
  world.ball.vz = 0;
}

export function applyShot(world, search) {
  const params = new URLSearchParams(search || '');
  const shot = params.get('shot');
  if (!shot) return false;

  if (shot === 'start') {
    world.phase = PHASES.TITLE;
    return true;
  }
  if (shot === 'play') {
    startMatch(world);
    world.score = { home: 1, away: 0 };
    world.clock = 83; // 01:23 left, mid-match
    world.phase = PHASES.PLAYING;
    placeForPlay(world);
    return true;
  }
  if (shot === 'goal') {
    startMatch(world);
    world.score = { home: 2, away: 1 };
    world.clock = 41;
    world.lastScorer = 'home';
    world.crowdExcite = 1;
    world.phase = PHASES.CELEBRATE;
    world.phaseTimer = GOAL_CELEBRATION_SECONDS - 0.7;
    // The scorer wheels away; the ball rests in the net.
    placeForPlay(world);
    const fw = world.players.find((p) => p.team === 'home' && p.role === 'FW');
    fw.x = 830;
    fw.y = 250;
    world.ball.owner = null;
    world.ball.x = PITCH_W - 12;
    world.ball.y = PITCH_H / 2 + 10;
    world.ball.vx = 0;
    world.ball.vy = 0;
    return true;
  }
  if (shot === 'end') {
    startMatch(world);
    world.score = { home: 3, away: 2 };
    world.clock = 0;
    world.lastScorer = 'home';
    world.phase = PHASES.FULLTIME;
    placeForPlay(world);
    world.ball.owner = null;
    world.ball.x = PITCH_W / 2;
    world.ball.y = PITCH_H / 2;
    return true;
  }
  return false;
}

export { resetKickoff };
