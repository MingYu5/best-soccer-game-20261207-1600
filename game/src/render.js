// Harbor Strikers — every pixel of the game: the pitch and its markings, the
// goals and nets, the crowd around the stands, the players and the ball, the
// scoreboard and clock, and the title, goal and full-time screens. All
// drawing is plain Canvas 2D, so the game needs no image files at all.

import {
  AWAY,
  BALL_RADIUS,
  CROWD_GAP,
  CROWD_ROWS,
  GOAL_CELEBRATION_SECONDS,
  GOAL_H,
  GOAL_POST_R,
  GOAL_W,
  HOME,
  MATCH_SECONDS,
  PITCH_H,
  PITCH_MARGIN,
  PITCH_W,
  PLAYER_RADIUS,
  STAMINA_MAX,
} from './config.js';
import { PHASES } from './world.js';
import { makeRng } from './random.js';

const HUD_H = 62; // scoreboard strip above the pitch

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function formatClock(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const view = {
    scale: 1,
    offsetX: 0,
    offsetY: 0,
    width: 0,
    height: 0,
    dpr: 1,
  };
  // The ball's recent positions, for its motion trail.
  const trail = [];

  // Crowd layout, fixed once so the stands never reshuffle.
  const crowdRng = makeRng(20261207);
  const crowd = [];
  const palette = ['#ffd166', '#ef476f', '#06d6a0', '#118ab2', '#f8f9fa', '#ff9f1c', '#c77dff', '#90be6d'];
  function crowdRow(y, x0, x1) {
    for (let x = x0; x <= x1; x += CROWD_GAP) {
      crowd.push({
        x: x + (crowdRng() - 0.5) * 6,
        y: y + (crowdRng() - 0.5) * 5,
        color: palette[Math.floor(crowdRng() * palette.length)],
        phase: crowdRng() * Math.PI * 2,
        r: 3.4 + crowdRng() * 1.8,
      });
    }
  }
  for (let row = 0; row < CROWD_ROWS; row++) {
    // Rows sit in the margin strips above and below the pitch (world y < 0
    // above it, world y > PITCH_H below it).
    const topY = -12 - row * 13;
    const botY = PITCH_H + 12 + row * 13;
    crowdRow(topY, -PITCH_MARGIN + 4, PITCH_W + PITCH_MARGIN - 4);
    crowdRow(botY, -PITCH_MARGIN + 4, PITCH_W + PITCH_MARGIN - 4);
  }
  for (let row = 0; row < CROWD_ROWS; row++) {
    // Columns sit in the margin strips left and right of the pitch.
    const leftX = -14 - row * 13;
    const rightX = PITCH_W + 14 + row * 13;
    for (let y = 8; y <= PITCH_H - 8; y += CROWD_GAP) {
      crowd.push({ x: leftX, y, color: palette[Math.floor(crowdRng() * palette.length)], phase: crowdRng() * 6.28, r: 3.4 + crowdRng() * 1.8 });
      crowd.push({ x: rightX, y, color: palette[Math.floor(crowdRng() * palette.length)], phase: crowdRng() * 6.28, r: 3.4 + crowdRng() * 1.8 });
    }
  }

  function resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    view.dpr = dpr;
    view.width = w;
    view.height = h;
    const logicalW = PITCH_W + PITCH_MARGIN * 2;
    const logicalH = HUD_H + PITCH_H + PITCH_MARGIN * 2;
    view.scale = Math.min(w / logicalW, h / logicalH);
    view.offsetX = (w - logicalW * view.scale) / 2;
    view.offsetY = (h - logicalH * view.scale) / 2;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function toWorldX(cx) {
    return (cx - view.offsetX) / view.scale - PITCH_MARGIN;
  }
  function toWorldY(cy) {
    return (cy - view.offsetY) / view.scale - HUD_H - PITCH_MARGIN;
  }

  function pitchX(x) {
    return view.offsetX + (x + PITCH_MARGIN) * view.scale;
  }
  function pitchY(y) {
    return view.offsetY + (y + HUD_H + PITCH_MARGIN) * view.scale;
  }

  function drawPitch() {
    const x0 = pitchX(0);
    const y0 = pitchY(0);
    const w = PITCH_W * view.scale;
    const h = PITCH_H * view.scale;
    // Surround first, then the mowing stripes on top of it.
    ctx.fillStyle = '#1f7a33';
    ctx.fillRect(view.offsetX, view.offsetY + HUD_H * view.scale, (PITCH_W + PITCH_MARGIN * 2) * view.scale, (PITCH_H + PITCH_MARGIN * 2) * view.scale);
    const stripes = 12;
    for (let i = 0; i < stripes; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#2f9e44' : '#2b8f3e';
      ctx.fillRect(x0 + (w / stripes) * i, y0, w / stripes + 1, h);
    }
    // Boundary and markings.
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.lineWidth = Math.max(1.5, 2.4 * view.scale);
    ctx.strokeRect(x0, y0, w, h);
    // Halfway line and centre circle.
    ctx.beginPath();
    ctx.moveTo(x0 + w / 2, y0);
    ctx.lineTo(x0 + w / 2, y0 + h);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x0 + w / 2, y0 + h / 2, 62 * view.scale, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.beginPath();
    ctx.arc(x0 + w / 2, y0 + h / 2, 3.4 * view.scale, 0, Math.PI * 2);
    ctx.fill();
    // Penalty boxes, six-yard boxes and arcs, both ends.
    for (const side of [0, 1]) {
      const bx = side === 0 ? x0 : x0 + w;
      const dir = side === 0 ? 1 : -1;
      ctx.strokeRect(bx, y0 + h / 2 - 130 * view.scale, dir * 118 * view.scale, 260 * view.scale);
      ctx.strokeRect(bx, y0 + h / 2 - 62 * view.scale, dir * 48 * view.scale, 124 * view.scale);
      ctx.beginPath();
      ctx.arc(bx + dir * 118 * view.scale, y0 + h / 2, 58 * view.scale, side === 0 ? -Math.PI / 3.1 : Math.PI - Math.PI / 3.1, side === 0 ? Math.PI / 3.1 : Math.PI + Math.PI / 3.1);
      ctx.stroke();
      // Penalty spot.
      ctx.beginPath();
      ctx.arc(bx + dir * 82 * view.scale, y0 + h / 2, 3 * view.scale, 0, Math.PI * 2);
      ctx.fill();
      // Corner arcs.
      for (const cy of [y0, y0 + h]) {
        ctx.beginPath();
        ctx.arc(bx, cy, 12 * view.scale, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  function drawGoals() {
    for (const side of [0, 1]) {
      const gx = side === 0 ? pitchX(0) : pitchX(PITCH_W);
      const gy = pitchY(PITCH_H / 2 - GOAL_H / 2);
      const gw = GOAL_W * view.scale;
      const gh = GOAL_H * view.scale;
      const x = side === 0 ? gx - gw : gx;
      // Net.
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(x, gy, gw, gh);
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 1;
      for (let i = 1; i < 5; i++) {
        ctx.beginPath();
        ctx.moveTo(x + (gw / 5) * i, gy);
        ctx.lineTo(x + (gw / 5) * i, gy + gh);
        ctx.stroke();
      }
      for (let i = 1; i < 9; i++) {
        ctx.beginPath();
        ctx.moveTo(x, gy + (gh / 9) * i);
        ctx.lineTo(x + gw, gy + (gh / 9) * i);
        ctx.stroke();
      }
      // Posts and crossbar.
      ctx.strokeStyle = '#f8f9fa';
      ctx.lineWidth = Math.max(2, GOAL_POST_R * view.scale);
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.lineTo(gx, gy + gh);
      ctx.stroke();
      ctx.fillStyle = '#f8f9fa';
      for (const py of [gy, gy + gh]) {
        ctx.beginPath();
        ctx.arc(gx, py, GOAL_POST_R * view.scale, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawCrowd(time, excite) {
    for (const c of crowd) {
      const bounce = Math.sin(time * 2.2 + c.phase) * 1.2 + excite * Math.abs(Math.sin(time * 9 + c.phase)) * 7;
      ctx.fillStyle = c.color;
      ctx.beginPath();
      ctx.arc(view.offsetX + (c.x + PITCH_MARGIN) * view.scale, view.offsetY + (c.y + HUD_H + PITCH_MARGIN) * view.scale - bounce * view.scale, c.r * view.scale, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function teamColors(teamKey) {
    return teamKey === 'home' ? HOME : AWAY;
  }

  function drawPlayers(world) {
    // The ball carrier draws above the rest; sort so keepers draw first.
    const sorted = [...world.players].sort((a, b) => (a.role === 'GK' ? -1 : 0) - (b.role === 'GK' ? -1 : 0));
    for (const p of sorted) {
      const cx = pitchX(p.x);
      const cy = pitchY(p.y);
      const r = PLAYER_RADIUS * view.scale;
      const colors = teamColors(p.team);
      // Shadow.
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      ctx.ellipse(cx + 2 * view.scale, cy + 3 * view.scale, r * 0.95, r * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
      // Controlled-player ring.
      if (p.isControlled && world.phase === PHASES.PLAYING) {
        ctx.strokeStyle = '#ffd43b';
        ctx.lineWidth = 2.5 * view.scale;
        ctx.beginPath();
        ctx.arc(cx, cy, (PLAYER_RADIUS + 5) * view.scale, 0, Math.PI * 2);
        ctx.stroke();
      }
      // Shirt.
      ctx.fillStyle = colors.shirt;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = colors.shirtTrim;
      ctx.lineWidth = 2 * view.scale;
      ctx.beginPath();
      ctx.arc(cx, cy, r - 1.5 * view.scale, 0, Math.PI * 2);
      ctx.stroke();
      // Facing tick.
      ctx.strokeStyle = colors.shirtTrim;
      ctx.lineWidth = 2.4 * view.scale;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + p.facingX * r * 0.85, cy + p.facingY * r * 0.85);
      ctx.stroke();
      // Number.
      ctx.fillStyle = colors.number;
      ctx.font = `bold ${Math.max(9, 13 * view.scale)}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(p.number), cx, cy + 0.5);
      // Goalkeeper gloves: a white band.
      if (p.role === 'GK') {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.5 * view.scale;
        ctx.beginPath();
        ctx.arc(cx, cy, r * 0.62, -0.6, 0.6);
        ctx.stroke();
      }
    }
  }

  function drawBall(world, time) {
    const ball = world.ball;
    trail.push({ x: ball.x, y: ball.y, z: ball.z, t: time });
    while (trail.length > 14) trail.shift();
    // Trail, fading with age and speed.
    const speed = Math.hypot(ball.vx, ball.vy);
    if (speed > 260) {
      for (let i = 0; i < trail.length; i++) {
        const p = trail[i];
        const a = (i / trail.length) * 0.28;
        ctx.fillStyle = `rgba(255,255,255,${a.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(pitchX(p.x), pitchY(p.y) - p.z * view.scale, BALL_RADIUS * view.scale * (0.4 + 0.6 * (i / trail.length)), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    const cx = pitchX(ball.x);
    const cy = pitchY(ball.y) - ball.z * view.scale;
    const r = (BALL_RADIUS + ball.z * 0.012) * view.scale;
    // Shadow stays on the turf and shrinks as the ball rises.
    const shadowScale = clamp(1 - ball.z / 320, 0.35, 1);
    ctx.fillStyle = `rgba(0,0,0,${(0.32 * shadowScale).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(pitchX(ball.x), pitchY(ball.y) + 3 * view.scale, r * shadowScale, r * 0.5 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();
    // The ball: white with a dark pentagon and seams, so it reads at speed.
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#222222';
    ctx.lineWidth = 1.2 * view.scale;
    ctx.stroke();
    ctx.fillStyle = '#222222';
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#555555';
    ctx.lineWidth = 1 * view.scale;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + time * 0.4;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r * 0.34, cy + Math.sin(a) * r * 0.34);
      ctx.lineTo(cx + Math.cos(a) * r * 0.9, cy + Math.sin(a) * r * 0.9);
      ctx.stroke();
    }
  }

  function drawHUD(world) {
    const w = view.width;
    const barH = HUD_H * view.scale;
    const y0 = view.offsetY;
    // Scoreboard pill.
    const pillW = Math.min(w * 0.62, 560);
    const pillX = (w - pillW) / 2;
    ctx.fillStyle = 'rgba(12,20,32,0.92)';
    roundRect(pillX, y0 + 4, pillW, barH - 8, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 1;
    roundRect(pillX, y0 + 4, pillW, barH - 8, 10);
    ctx.stroke();
    const cy = y0 + barH / 2;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // Team names and score.
    ctx.font = `bold ${Math.max(13, 17 * view.scale)}px system-ui, sans-serif`;
    ctx.fillStyle = HOME.shirt;
    ctx.fillText(HOME.short, pillX + pillW * 0.16, cy - 1);
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold ${Math.max(16, 22 * view.scale)}px system-ui, sans-serif`;
    ctx.fillText(`${world.score.home}  -  ${world.score.away}`, pillX + pillW * 0.5, cy - 1);
    ctx.fillStyle = AWAY.shirt;
    ctx.font = `bold ${Math.max(13, 17 * view.scale)}px system-ui, sans-serif`;
    ctx.fillText(AWAY.short, pillX + pillW * 0.84, cy - 1);
    // Clock.
    ctx.fillStyle = '#ffd43b';
    ctx.font = `bold ${Math.max(12, 15 * view.scale)}px system-ui, monospace`;
    ctx.fillText(formatClock(world.clock), pillX + pillW * 0.5, cy + barH * 0.32);
    // Stamina bar for the controlled player, bottom-left of the pitch.
    const me = world.players.find((p) => p.isControlled);
    if (me && world.phase === PHASES.PLAYING) {
      const bx = view.offsetX + 6;
      const by = view.offsetY + (HUD_H + PITCH_H + PITCH_MARGIN * 2) * view.scale - 26;
      const bw = 170;
      ctx.fillStyle = 'rgba(12,20,32,0.85)';
      roundRect(bx, by, bw, 20, 5);
      ctx.fill();
      ctx.fillStyle = me.stamina > 30 ? '#69db7c' : '#ffa94d';
      const sw = (bw - 8) * (me.stamina / STAMINA_MAX);
      roundRect(bx + 4, by + 4, Math.max(2, sw), 12, 3);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '11px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('SPRINT', bx + 8, by + 10);
      ctx.textAlign = 'right';
      ctx.fillText(`${Math.round(me.stamina)}`, bx + bw - 8, by + 10);
    }
    // Shot charge bar, above the stamina bar while charging.
    if (world.shotCharge > 0.02 && world.phase === PHASES.PLAYING) {
      const bx = view.offsetX + 6;
      const by = view.offsetY + (HUD_H + PITCH_H + PITCH_MARGIN * 2) * view.scale - 52;
      const bw = 170;
      ctx.fillStyle = 'rgba(12,20,32,0.85)';
      roundRect(bx, by, bw, 18, 5);
      ctx.fill();
      ctx.fillStyle = world.shotCharge > 0.7 ? '#ff6b6b' : '#ffd43b';
      roundRect(bx + 4, by + 4, Math.max(2, (bw - 8) * world.shotCharge), 10, 3);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = '11px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('SHOT POWER', bx + 8, by + 9);
    }
    // Controls hint, bottom-right.
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = '11px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('WASD move · Shift sprint · X pass · Space shoot', w - 24, view.offsetY + (HUD_H + PITCH_H + PITCH_MARGIN * 2) * view.scale - 12);
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function centerText(text, y, font, color) {
    ctx.font = font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(text, view.width / 2, y);
  }

  function drawBanner(world, time) {
    if (world.phase !== PHASES.CELEBRATE) return;
    const age = GOAL_CELEBRATION_SECONDS - world.phaseTimer;
    const pop = age < 0.25 ? age / 0.25 : 1;
    const scorer = world.lastScorer === 'home' ? HOME : AWAY;
    const cy = view.height * 0.34;
    ctx.save();
    ctx.globalAlpha = clamp(pop, 0, 1);
    ctx.translate(view.width / 2, cy);
    ctx.scale(1 + (1 - pop) * 0.6, 1 + (1 - pop) * 0.6);
    ctx.font = `bold ${Math.max(40, 84 * view.scale)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 8;
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.strokeText('GOAL!', 0, 0);
    ctx.fillStyle = '#ffd43b';
    ctx.fillText('GOAL!', 0, 0);
    ctx.restore();
    centerText(`${scorer.name} scores — ${world.score.home} : ${world.score.away}`, cy + 64 * view.scale, `bold ${Math.max(15, 22 * view.scale)}px system-ui, sans-serif`, '#ffffff');
    drawConfetti(time);
  }

  // Confetti pieces released over the pitch on a goal.
  const confetti = [];
  const confettiRng = makeRng(777);
  for (let i = 0; i < 90; i++) {
    confetti.push({
      x: confettiRng(),
      y: confettiRng() * 0.5,
      vx: (confettiRng() - 0.5) * 0.12,
      vy: 0.12 + confettiRng() * 0.25,
      color: ['#ffd43b', '#ff6b6b', '#69db7c', '#4dabf7', '#ffffff'][i % 5],
      size: 4 + confettiRng() * 5,
      spin: confettiRng() * 6.28,
    });
  }

  function drawConfetti(time) {
    for (const c of confetti) {
      const x = ((c.x + c.vx * time * 8) % 1) * view.width;
      const y = ((c.y + c.vy * time * 2.4) % 1) * view.height * 0.7;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(c.spin + time * 2);
      ctx.fillStyle = c.color;
      ctx.fillRect(-c.size / 2, -c.size / 4, c.size, c.size / 2);
      ctx.restore();
    }
  }

  function drawTitle(world) {
    ctx.fillStyle = 'rgba(8,16,28,0.72)';
    ctx.fillRect(0, 0, view.width, view.height);
    const cy = view.height * 0.3;
    centerText('HARBOR STRIKERS', cy, `bold ${Math.max(34, 64 * view.scale)}px system-ui, sans-serif`, '#ffffff');
    centerText('Azure Harbor  vs  Ember Rovers', cy + 58 * view.scale, `${Math.max(15, 22 * view.scale)}px system-ui, sans-serif`, '#bfe0ff');
    centerText('A two-minute harbour derby — first to the final whistle wins.', cy + 96 * view.scale, `${Math.max(13, 17 * view.scale)}px system-ui, sans-serif`, '#e9ecef');
    const blink = Math.sin(Date.now() / 350) > -0.2;
    if (blink) {
      centerText('Press Enter or click to kick off', cy + 160 * view.scale, `bold ${Math.max(15, 20 * view.scale)}px system-ui, sans-serif`, '#ffd43b');
    }
    centerText('WASD / arrows — move     Shift — sprint     X — pass     Space (hold) — shoot     Click — shoot at pointer', cy + 210 * view.scale, `${Math.max(12, 15 * view.scale)}px system-ui, sans-serif`, '#ced4da');
    centerText('You control the ringed Azure player — the game switches to the Azure player nearest the ball.', cy + 238 * view.scale, `${Math.max(12, 15 * view.scale)}px system-ui, sans-serif`, '#ced4da');
  }

  function drawFullTime(world) {
    ctx.fillStyle = 'rgba(8,16,28,0.78)';
    ctx.fillRect(0, 0, view.width, view.height);
    const cy = view.height * 0.32;
    centerText('FULL TIME', cy, `bold ${Math.max(34, 60 * view.scale)}px system-ui, sans-serif`, '#ffffff');
    const result =
      world.score.home > world.score.away
        ? 'Azure Harbor win the derby!'
        : world.score.home < world.score.away
          ? 'Ember Rovers take the derby.'
          : 'Honours even — a derby draw.';
    centerText(`${HOME.short} ${world.score.home}  —  ${world.score.away} ${AWAY.short}`, cy + 64 * view.scale, `bold ${Math.max(20, 32 * view.scale)}px system-ui, sans-serif`, '#ffd43b');
    centerText(result, cy + 112 * view.scale, `${Math.max(15, 21 * view.scale)}px system-ui, sans-serif`, '#ffffff');
    const blink = Math.sin(Date.now() / 350) > -0.2;
    if (blink) {
      centerText('Press R to play again', cy + 170 * view.scale, `bold ${Math.max(15, 20 * view.scale)}px system-ui, sans-serif`, '#ffd43b');
    }
  }

  function drawKickoffHint(world) {
    if (world.phase !== PHASES.KICKOFF) return;
    centerText('Kick-off…', view.height * 0.3, `bold ${Math.max(18, 28 * view.scale)}px system-ui, sans-serif`, '#ffffff');
  }

  function render(world, time) {
    resize();
    ctx.clearRect(0, 0, view.width, view.height);
    ctx.fillStyle = '#0c1420';
    ctx.fillRect(0, 0, view.width, view.height);
    drawPitch();
    drawGoals();
    drawCrowd(time, world.crowdExcite);
    drawPlayers(world);
    drawBall(world, time);
    drawHUD(world);
    drawBanner(world, time);
    drawKickoffHint(world);
    if (world.phase === PHASES.TITLE) drawTitle(world);
    if (world.phase === PHASES.FULLTIME) drawFullTime(world);
  }

  return { render, resize, toWorldX, toWorldY, view };
}

export { MATCH_SECONDS };
