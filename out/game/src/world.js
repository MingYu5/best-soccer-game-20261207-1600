// Harbor Strikers — the match itself: players, ball physics, team AI, the
// clock and the phases of a match (title, kickoff, playing, goal
// celebration, full time). The renderer only reads this state; input arrives
// here as a plain object so the world can be stepped without a browser.

import {
  AI_SHOOT_MIN_HOLD,
  AWAY,
  BALL_FRICTION,
  BALL_MAX_SPEED,
  BALL_MIN_SPEED,
  BALL_PROTECT_SECONDS,
  BALL_RADIUS,
  DRIBBLE_PUSH,
  DRIBBLE_RADIUS,
  FORMATION,
  GK_SAVE_COOLDOWN,
  GK_SAVE_RADIUS,
  GOAL_CELEBRATION_SECONDS,
  GOAL_H,
  GOAL_POST_R,
  HOME,
  KICKOFF_PAUSE_SECONDS,
  MATCH_SECONDS,
  PASS_SPEED,
  PITCH_H,
  PITCH_W,
  PLAYER_ACCEL,
  PLAYER_FRICTION,
  PLAYER_MAX_SPEED,
  PLAYER_RADIUS,
  PLAYER_SPRINT_MULT,
  SHOT_CHARGE_SECONDS,
  SHOT_SPEED_MAX,
  SHOT_SPEED_MIN,
  STAMINA_DRAIN_PER_SEC,
  STAMINA_MAX,
  STAMINA_MIN_TO_SPRINT,
  STAMINA_REGEN_PER_SEC,
  TACKLE_COOLDOWN,
  TACKLE_RADIUS,
} from './config.js';

export const PHASES = {
  TITLE: 'title',
  KICKOFF: 'kickoff',
  PLAYING: 'playing',
  CELEBRATE: 'celebrate',
  FULLTIME: 'fulltime',
};

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function makePlayer(team, slot, index) {
  const fromOwnGoal = slot.x;
  const x = team.key === 'home' ? fromOwnGoal : PITCH_W - fromOwnGoal;
  const y = team.key === 'home' ? slot.y * PITCH_H : PITCH_H - slot.y * PITCH_H;
  return {
    id: `${team.key}-${index}`,
    team: team.key,
    role: slot.role,
    number: slot.number,
    x,
    y,
    vx: 0,
    vy: 0,
    homeX: x,
    homeY: y,
    stamina: STAMINA_MAX,
    tackleCooldown: 0,
    saveCooldown: 0,
    holdTime: 0,
    diveTimer: 0,
    kickCooldown: 0,
    isControlled: false,
    facingX: team.key === 'home' ? 1 : -1,
    facingY: 0,
  };
}

export function createWorld(rng) {
  const players = [];
  for (const team of [HOME, AWAY]) {
    FORMATION.forEach((slot, i) => players.push(makePlayer(team, slot, i)));
  }
  const world = {
    rng,
    players,
    ball: { x: PITCH_W / 2, y: PITCH_H / 2, vx: 0, vy: 0, z: 0, vz: 0, owner: null, freeTimer: 0, protectTimer: 0 },
    score: { home: 0, away: 0 },
    clock: MATCH_SECONDS,
    phase: PHASES.TITLE,
    phaseTimer: 0,
    lastScorer: null,
    shotCharge: 0,
    crowdExcite: 0,
    controlledId: null,
    events: [],
  };
  pickControlled(world);
  return world;
}

export function homePlayers(world) {
  return world.players.filter((p) => p.team === 'home');
}

export function awayPlayers(world) {
  return world.players.filter((p) => p.team === 'away');
}

export function controlledPlayer(world) {
  return world.players.find((p) => p.id === world.controlledId) || null;
}

export function ballOwner(world) {
  return world.ball.owner;
}

// The human plays the home outfield player nearest the ball; the keeper is
// always AI. A switch needs a clear margin so control does not flicker.
export function pickControlled(world) {
  const ball = world.ball;
  let best = null;
  let bestD = Infinity;
  for (const p of homePlayers(world)) {
    if (p.role === 'GK') continue;
    const d = dist(p.x, p.y, ball.x, ball.y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  if (!best) return;
  const current = controlledPlayer(world);
  if (current && current !== best && bestD > dist(current.x, current.y, ball.x, ball.y) - 30) {
    return; // keep control unless the other player is clearly nearer
  }
  for (const p of world.players) p.isControlled = false;
  best.isControlled = true;
  world.controlledId = best.id;
}

export function startMatch(world) {
  world.score = { home: 0, away: 0 };
  world.clock = MATCH_SECONDS;
  world.lastScorer = null;
  world.shotCharge = 0;
  resetKickoff(world, 'away'); // home kicks off first
  world.phase = PHASES.KICKOFF;
  world.phaseTimer = KICKOFF_PAUSE_SECONDS;
  world.events.push({ type: 'whistle', blasts: 1 });
}

export function resetKickoff(world, kickingTeam) {
  for (const p of world.players) {
    p.x = p.homeX;
    p.y = p.homeY;
    p.vx = 0;
    p.vy = 0;
    p.tackleCooldown = 0;
    p.saveCooldown = 0;
    p.holdTime = 0;
    p.diveTimer = 0;
    p.stamina = STAMINA_MAX;
  }
  const ball = world.ball;
  ball.x = PITCH_W / 2;
  ball.y = PITCH_H / 2;
  ball.vx = 0;
  ball.vy = 0;
  ball.z = 0;
  ball.vz = 0;
  ball.freeTimer = 0;
  ball.protectTimer = BALL_PROTECT_SECONDS;
  // The kickoff team's forward starts with the ball at his feet.
  const fw = world.players.find((p) => p.team === kickingTeam && p.role === 'FW');
  if (fw) {
    fw.x = PITCH_W / 2 + (kickingTeam === 'home' ? -22 : 22);
    fw.y = PITCH_H / 2;
    ball.owner = fw;
    ball.x = fw.x + (kickingTeam === 'home' ? 16 : -16);
    ball.y = fw.y;
  } else {
    ball.owner = null;
  }
  pickControlled(world);
}

function goalCenterX(team) {
  // The goal the team attacks.
  return team === 'home' ? PITCH_W : 0;
}

function ownGoalX(team) {
  return team === 'home' ? 0 : PITCH_W;
}

function steer(player, tx, ty, dt, speedMult = 1) {
  const dx = tx - player.x;
  const dy = ty - player.y;
  const d = Math.hypot(dx, dy);
  if (d < 4) return;
  const ax = (dx / d) * PLAYER_ACCEL;
  const ay = (dy / d) * PLAYER_ACCEL;
  player.vx += ax * dt;
  player.vy += ay * dt;
  const max = PLAYER_MAX_SPEED * speedMult;
  const sp = Math.hypot(player.vx, player.vy);
  if (sp > max) {
    player.vx = (player.vx / sp) * max;
    player.vy = (player.vy / sp) * max;
  }
  player.facingX = dx / d;
  player.facingY = dy / d;
}

function movePlayer(player, dt) {
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  const damp = Math.exp(-PLAYER_FRICTION * dt);
  player.vx *= damp;
  player.vy *= damp;
  player.x = clamp(player.x, PLAYER_RADIUS, PITCH_W - PLAYER_RADIUS);
  player.y = clamp(player.y, PLAYER_RADIUS, PITCH_H - PLAYER_RADIUS);
  if (player.tackleCooldown > 0) player.tackleCooldown -= dt;
  if (player.saveCooldown > 0) player.saveCooldown -= dt;
  if (player.kickCooldown > 0) player.kickCooldown -= dt;
  if (player.diveTimer > 0) player.diveTimer -= dt;
}

function bestPassTarget(world, passer) {
  const mates = world.players.filter(
    (p) => p.team === passer.team && p !== passer && p.role !== 'GK',
  );
  let best = null;
  let bestScore = -Infinity;
  const attackDir = passer.team === 'home' ? 1 : -1;
  for (const m of mates) {
    const dx = m.x - passer.x;
    const dy = m.y - passer.y;
    const d = Math.hypot(dx, dy);
    if (d < 30) continue;
    const forward = (dx * attackDir) / d; // 1 = straight upfield
    const facing = (dx * passer.facingX + dy * passer.facingY) / d;
    const space = 1 - Math.min(1, nearestOpponentDist(world, m) / 220);
    const score = forward * 1.4 + facing * 1.2 + space * 0.8 - d / 900;
    if (score > bestScore) {
      bestScore = score;
      best = m;
    }
  }
  return best;
}

function nearestOpponentDist(world, player) {
  let best = Infinity;
  for (const p of world.players) {
    if (p.team === player.team) continue;
    best = Math.min(best, dist(p.x, p.y, player.x, player.y));
  }
  return best;
}

function passBall(world, passer) {
  const target = bestPassTarget(world, passer);
  const ball = world.ball;
  if (!target) return false;
  const leadX = target.x + target.vx * 0.22;
  const leadY = target.y + target.vy * 0.22;
  const dx = leadX - ball.x;
  const dy = leadY - ball.y;
  const d = Math.hypot(dx, dy) || 1;
  ball.vx = (dx / d) * PASS_SPEED;
  ball.vy = (dy / d) * PASS_SPEED;
  ball.vz = 0;
  ball.owner = null;
  ball.freeTimer = 0.22;
  passer.kickCooldown = 0.3;
  world.events.push({ type: 'kick', power: 0.4 });
  return true;
}

function shootBall(world, shooter, tx, ty, power) {
  const ball = world.ball;
  const dx = tx - ball.x;
  const dy = ty - ball.y;
  const d = Math.hypot(dx, dy) || 1;
  const speed = SHOT_SPEED_MIN + (SHOT_SPEED_MAX - SHOT_SPEED_MIN) * power;
  ball.vx = (dx / d) * speed;
  ball.vy = (dy / d) * speed;
  ball.vz = 60 + 140 * power; // a charged shot lifts just off the turf: high
  // enough to see, low enough for the keeper to smother it
  ball.owner = null;
  ball.freeTimer = 0.3;
  shooter.kickCooldown = 0.35;
  world.events.push({ type: 'kick', power: 0.6 + 0.4 * power });
}

function tryTackle(world, defender) {
  const ball = world.ball;
  const owner = ball.owner;
  if (!owner || owner.team === defender.team) return;
  if (ball.protectTimer > 0) return; // the carrier just won it: let him play
  if (defender.tackleCooldown > 0) return;
  if (dist(defender.x, defender.y, ball.x, ball.y) > TACKLE_RADIUS + BALL_RADIUS) return;
  defender.tackleCooldown = TACKLE_COOLDOWN;
  // The ball pops loose in front of the defender.
  const dx = ball.x - defender.x;
  const dy = ball.y - defender.y;
  const d = Math.hypot(dx, dy) || 1;
  ball.owner = null;
  ball.vx = (dx / d) * 190 + defender.vx * 0.4;
  ball.vy = (dy / d) * 190 + defender.vy * 0.4;
  ball.freeTimer = 0.12;
  world.events.push({ type: 'tackle' });
}

// --- AI ---------------------------------------------------------------------

function updateAI(world, player, dt) {
  const ball = world.ball;
  const owner = ball.owner;
  const attackX = goalCenterX(player.team);
  const ownX = ownGoalX(player.team);
  const ballLoose = !owner;

  if (player.role === 'GK') {
    updateGoalkeeper(world, player, dt);
    return;
  }

  // Find the closest teammate to the ball (for pressing decisions).
  let closestMate = null;
  let closestD = Infinity;
  for (const mate of world.players) {
    if (mate.team !== player.team || mate.role === 'GK') continue;
    const d = dist(mate.x, mate.y, ball.x, ball.y);
    if (d < closestD) {
      closestD = d;
      closestMate = mate;
    }
  }

  if (owner === player) {
    // I have the ball: drive at goal, shoot in range, pass when pressed.
    const goalD = dist(ball.x, ball.y, attackX, PITCH_H / 2);
    const pressure = nearestOpponentDist(world, player);
    if (
      goalD < 260 &&
      Math.abs(ball.y - PITCH_H / 2) < 150 &&
      player.kickCooldown <= 0 &&
      player.holdTime > AI_SHOOT_MIN_HOLD
    ) {
      // Aim inside the posts but with a real spread, so some shots miss.
      const aimY = PITCH_H / 2 + (world.rng() - 0.5) * GOAL_H * 0.9;
      shootBall(world, player, attackX, aimY, clamp(1 - goalD / 420, 0.4, 0.9));
      return;
    }
    if (pressure < 55 && player.kickCooldown <= 0 && world.rng() < 0.5) {
      if (passBall(world, player)) return;
    }
    const drift = (world.rng() - 0.5) * 120;
    steer(player, attackX, clamp(PITCH_H / 2 + drift, 60, PITCH_H - 60), dt, 1.1);
    return;
  }

  if (owner && owner.team === player.team) {
    // A teammate has it: spread out and offer a forward option.
    const forward = player.team === 'home' ? 1 : -1;
    const tx = clamp(player.homeX + forward * 130, 60, PITCH_W - 60);
    const ty = clamp(player.homeY + (ball.y - PITCH_H / 2) * 0.35, 50, PITCH_H - 50);
    steer(player, tx, ty, dt, 0.9);
    return;
  }

  if (ballLoose || (owner && owner.team !== player.team)) {
    if (closestMate === player) {
      // I press the ball.
      const leadX = ball.x + ball.vx * 0.12;
      const leadY = ball.y + ball.vy * 0.12;
      const sprint = dist(player.x, player.y, ball.x, ball.y) > 140;
      steer(player, leadX, leadY, dt, sprint ? PLAYER_SPRINT_MULT : 1.05);
    } else {
      // I drop back between the ball and my goal.
      const tx = clamp(player.homeX + (ball.x - PITCH_H / 2) * 0.1 + (ownX === 0 ? -50 : 50), 50, PITCH_W - 50);
      const ty = clamp(player.homeY * 0.6 + ball.y * 0.4, 40, PITCH_H - 40);
      steer(player, tx, ty, dt, 0.9);
    }
    return;
  }

  steer(player, player.homeX, player.homeY, dt, 0.85);
}

function updateGoalkeeper(world, gk, dt) {
  const ball = world.ball;
  const ownX = ownGoalX(gk.team);
  const lineX = ownX === 0 ? 34 : PITCH_W - 34;
  const inMyThird = gk.team === 'home' ? ball.x < 330 : ball.x > PITCH_W - 330;
  const track = inMyThird ? 0.8 : 0.55;
  const targetY = clamp(PITCH_H / 2 + (ball.y - PITCH_H / 2) * track, PITCH_H / 2 - GOAL_H / 2 - 24, PITCH_H / 2 + GOAL_H / 2 + 24);

  // Dive at a fast ball heading for my goal: meet it on the goal line, at
  // the height it will cross, never chase it upfield.
  const towardMe = gk.team === 'home' ? ball.vx < -260 : ball.vx > 260;
  if (towardMe && ball.z < 40 && gk.diveTimer <= 0) {
    const tx = (ownX - ball.x) / ball.vx; // seconds until it reaches my line
    if (tx > 0 && tx < 0.6) {
      const crossY = ball.y + ball.vy * tx;
      if (Math.abs(crossY - PITCH_H / 2) < GOAL_H / 2 + 15) {
        const iy = clamp(crossY, PITCH_H / 2 - GOAL_H / 2 + 6, PITCH_H / 2 + GOAL_H / 2 - 6);
        const dx = lineX - gk.x;
        const dy = iy - gk.y;
        const d = Math.hypot(dx, dy) || 1;
        gk.vx = (dx / d) * PLAYER_MAX_SPEED * 1.9;
        gk.vy = (dy / d) * PLAYER_MAX_SPEED * 1.9;
        gk.diveTimer = 0.4;
        return;
      }
    }
  }
  if (gk.diveTimer > 0) return; // keep flying through the dive
  steer(gk, lineX, targetY, dt, inMyThird ? 1.25 : 1.0);
}

// --- Ball -------------------------------------------------------------------

function updateBall(world, dt) {
  const ball = world.ball;
  if (ball.freeTimer > 0) ball.freeTimer -= dt;
  if (ball.protectTimer > 0) ball.protectTimer -= dt;

  if (ball.owner) {
    const o = ball.owner;
    o.holdTime += dt;
    // The ball rides just ahead of its owner's run.
    const ahead = 17;
    ball.x = o.x + o.facingX * ahead;
    ball.y = o.y + o.facingY * ahead;
    ball.vx = o.vx;
    ball.vy = o.vy;
    ball.z = 0;
    ball.vz = 0;
    return;
  }

  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  const drag = ball.z > 0 ? 0.25 : BALL_FRICTION;
  const damp = Math.exp(-drag * dt);
  ball.vx *= damp;
  ball.vy *= damp;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > BALL_MAX_SPEED) {
    ball.vx = (ball.vx / speed) * BALL_MAX_SPEED;
    ball.vy = (ball.vy / speed) * BALL_MAX_SPEED;
  }
  if (speed < BALL_MIN_SPEED && ball.z === 0) {
    ball.vx = 0;
    ball.vy = 0;
  }

  // Lift and gravity for shots.
  if (ball.z > 0 || ball.vz !== 0) {
    ball.vz -= 950 * dt;
    ball.z += ball.vz * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = Math.abs(ball.vz) > 90 ? -ball.vz * 0.42 : 0;
    }
  }

  // Walls: bounce everywhere except through the goal mouths.
  const inMouth = Math.abs(ball.y - PITCH_H / 2) < GOAL_H / 2 - 2;
  if (ball.y < BALL_RADIUS) {
    ball.y = BALL_RADIUS;
    ball.vy = Math.abs(ball.vy) * 0.55;
  } else if (ball.y > PITCH_H - BALL_RADIUS) {
    ball.y = PITCH_H - BALL_RADIUS;
    ball.vy = -Math.abs(ball.vy) * 0.55;
  }
  if (ball.x < BALL_RADIUS) {
    if (!inMouth) {
      ball.x = BALL_RADIUS;
      ball.vx = Math.abs(ball.vx) * 0.55;
    }
  } else if (ball.x > PITCH_W - BALL_RADIUS) {
    if (!inMouth) {
      ball.x = PITCH_W - BALL_RADIUS;
      ball.vx = -Math.abs(ball.vx) * 0.55;
    }
  }

  // Goalkeeper save: a fast loose ball near the keeper is parried away from
  // the goal instead of flying in.
  if (!ball.owner && ball.z < 45) {
    for (const gk of world.players) {
      if (gk.role !== 'GK' || gk.saveCooldown > 0) continue;
      if (dist(ball.x, ball.y, gk.x, gk.y) > GK_SAVE_RADIUS) continue;
      if (Math.hypot(ball.vx, ball.vy) < 200) continue;
      const awayDir = gk.team === 'home' ? 1 : -1;
      ball.vx = Math.abs(ball.vx) * 0.55 * awayDir + (world.rng() - 0.5) * 200;
      ball.vy = (world.rng() - 0.5) * 320;
      ball.vz = 130;
      gk.saveCooldown = GK_SAVE_COOLDOWN;
      world.events.push({ type: 'save' });
      break;
    }
  }

  // Goal posts: a ball clipping a post bounces off it.
  for (const gx of [0, PITCH_W]) {
    for (const py of [PITCH_H / 2 - GOAL_H / 2, PITCH_H / 2 + GOAL_H / 2]) {
      const d = dist(ball.x, ball.y, gx, py);
      if (d < BALL_RADIUS + GOAL_POST_R && d > 0.01) {
        const nx = (ball.x - gx) / d;
        const ny = (ball.y - py) / d;
        const dot = ball.vx * nx + ball.vy * ny;
        if (dot < 0) {
          ball.vx -= 2 * dot * nx;
          ball.vy -= 2 * dot * ny;
          ball.vx *= 0.7;
          ball.vy *= 0.7;
          world.events.push({ type: 'post' });
        }
      }
    }
  }
}

function checkGoals(world) {
  const ball = world.ball;
  if (ball.x < -BALL_RADIUS - 2) return 'away'; // into the left goal: away scores
  if (ball.x > PITCH_W + BALL_RADIUS + 2) return 'home';
  return null;
}

function claimLooseBall(world) {
  const ball = world.ball;
  if (ball.owner || ball.freeTimer > 0 || ball.z > 14) return;
  let best = null;
  let bestD = Infinity;
  for (const p of world.players) {
    const d = dist(p.x, p.y, ball.x, ball.y);
    if (d < PLAYER_RADIUS + BALL_RADIUS + 2 && d < bestD) {
      bestD = d;
      best = p;
    }
  }
  if (best) {
    ball.owner = best;
    best.holdTime = 0;
    ball.protectTimer = BALL_PROTECT_SECONDS;
    ball.vx = best.vx;
    ball.vy = best.vy;
  }
}

// --- Main step ---------------------------------------------------------------

export function updateWorld(world, dt, input, view) {
  world.events.length = 0;
  world.crowdExcite = Math.max(0, world.crowdExcite - dt * 0.45);

  if (world.phase === PHASES.TITLE) {
    // Idle kickabout behind the title: the ball drifts, players hold spots.
    updateBall(world, dt);
    return;
  }

  if (world.phase === PHASES.KICKOFF) {
    world.phaseTimer -= dt;
    if (world.phaseTimer <= 0) {
      world.phase = PHASES.PLAYING;
      world.events.push({ type: 'whistle', blasts: 1 });
    }
    return;
  }

  if (world.phase === PHASES.CELEBRATE) {
    world.phaseTimer -= dt;
    updateBall(world, dt);
    for (const p of world.players) movePlayer(p, dt);
    if (world.phaseTimer <= 0) {
      resetKickoff(world, world.lastScorer === 'home' ? 'away' : 'home');
      world.phase = PHASES.KICKOFF;
      world.phaseTimer = KICKOFF_PAUSE_SECONDS;
    }
    return;
  }

  if (world.phase === PHASES.FULLTIME) {
    updateBall(world, dt);
    for (const p of world.players) movePlayer(p, dt);
    return;
  }

  // PLAYING
  world.clock -= dt;
  if (world.clock <= 0) {
    world.clock = 0;
    world.phase = PHASES.FULLTIME;
    world.events.push({ type: 'whistle', blasts: 3 });
    world.events.push({ type: 'fulltime' });
    return;
  }

  const me = controlledPlayer(world);
  if (me && input) {
    const mv = input.moveVector();
    const sprinting =
      input.sprintHeld && me.stamina > STAMINA_MIN_TO_SPRINT && (mv.x !== 0 || mv.y !== 0);
    if (sprinting) me.stamina = Math.max(0, me.stamina - STAMINA_DRAIN_PER_SEC * dt);
    else me.stamina = Math.min(STAMINA_MAX, me.stamina + STAMINA_REGEN_PER_SEC * dt);
    const speedMult = sprinting ? PLAYER_SPRINT_MULT : 1;
    if (mv.x !== 0 || mv.y !== 0) {
      me.vx += mv.x * PLAYER_ACCEL * dt;
      me.vy += mv.y * PLAYER_ACCEL * dt;
      const max = PLAYER_MAX_SPEED * speedMult;
      const sp = Math.hypot(me.vx, me.vy);
      if (sp > max) {
        me.vx = (me.vx / sp) * max;
        me.vy = (me.vy / sp) * max;
      }
      me.facingX = mv.x;
      me.facingY = mv.y;
    }

    // Shot charging: hold Space while owning the ball, release to shoot.
    if (world.ball.owner === me) {
      if (input.shootHeld) {
        world.shotCharge = Math.min(1, world.shotCharge + dt / SHOT_CHARGE_SECONDS);
      } else if (world.shotCharge > 0.03) {
        const power = 0.35 + 0.65 * world.shotCharge;
        const aimX = goalCenterX('home');
        let aimY = PITCH_H / 2;
        if (input.mouseInside && view) {
          const wx = view.toWorldX(input.mouseX);
          const wy = view.toWorldY(input.mouseY);
          if (wx > PITCH_W * 0.55) aimY = clamp(wy, PITCH_H / 2 - GOAL_H / 2 + 8, PITCH_H / 2 + GOAL_H / 2 - 8);
        }
        shootBall(world, me, aimX, aimY, power);
        world.shotCharge = 0;
      } else {
        world.shotCharge = 0;
      }
      if (input.passPressed && me.kickCooldown <= 0) passBall(world, me);
      if (input.clicked && input.clickButton === 0 && me.kickCooldown <= 0 && view) {
        const wx = view.toWorldX(input.mouseX);
        const wy = view.toWorldY(input.mouseY);
        shootBall(world, me, wx, wy, 0.75);
      }
    } else {
      world.shotCharge = 0;
    }
  }

  // AI for everyone else (the controlled player's teammates and all away).
  for (const p of world.players) {
    if (p.isControlled) continue;
    updateAI(world, p, dt);
  }

  // Dribble: a player running into a slow loose ball takes it.
  claimLooseBall(world);

  // Tackles from defenders near the carrier.
  for (const p of world.players) tryTackle(world, p);

  // Move everyone, then the ball.
  for (const p of world.players) movePlayer(p, dt);
  updateBall(world, dt);
  claimLooseBall(world);

  // Re-pick who the human controls when the ball changes hands.
  pickControlled(world);

  const scorer = checkGoals(world);
  if (scorer) {
    world.score[scorer] += 1;
    world.lastScorer = scorer;
    world.crowdExcite = 1;
    world.phase = PHASES.CELEBRATE;
    world.phaseTimer = GOAL_CELEBRATION_SECONDS;
    world.ball.vx = 0;
    world.ball.vy = 0;
    world.events.push({ type: 'goal', scorer });
    world.events.push({ type: 'cheer' });
  }
}
