// Harbor Strikers — the entry point the browser loads: build the world, run
// the loop, wire input to the match phases, and play the sounds the world
// asks for. A screenshot scene (?shot=) takes over the setup instead.

import { createWorld, startMatch, updateWorld, PHASES } from './world.js';
import { createRenderer } from './render.js';
import { createInput } from './input.js';
import { makeRng, seedFromUrl } from './random.js';
import { applyShot } from './shots.js';
import { playCheer, playClick, playKick, playWhistle, unlockAudio } from './audio.js';

const canvas = document.getElementById('game');
const renderer = createRenderer(canvas);
const input = createInput(canvas);

const rng = makeRng(seedFromUrl(window.location.search));
const world = createWorld(rng);
const usedShot = applyShot(world, window.location.search);

let lastTime = performance.now();
let time = 0;

function handleEvents() {
  for (const e of world.events) {
    if (e.type === 'kick') playKick(e.power ?? 0.5);
    else if (e.type === 'whistle') playWhistle(e.blasts ?? 1);
    else if (e.type === 'cheer') playCheer();
    else if (e.type === 'goal') playCheer();
    else if (e.type === 'post') playKick(0.3);
  }
}

function frame(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
  lastTime = now;
  time += dt;

  // Title screen: any key or click kicks off.
  if (world.phase === PHASES.TITLE && (input.anyKeyPressed || input.clicked)) {
    unlockAudio();
    playClick();
    startMatch(world);
  }
  // Full time: R restarts, click does too.
  if (world.phase === PHASES.FULLTIME) {
    if (input.keys.has('KeyR') || input.clicked) {
      unlockAudio();
      playClick();
      startMatch(world);
    }
  }
  // Any gesture unlocks audio once.
  if (input.anyKeyPressed || input.clicked) unlockAudio();

  updateWorld(world, dt, input, renderer);
  handleEvents();
  renderer.render(world, time);
  input.consumeFramePresses();
  requestAnimationFrame(frame);
}

// A shot scene renders one frame as soon as the page loads, so a headless
// screenshot catches the scene even before the loop settles.
renderer.render(world, 0);
requestAnimationFrame(frame);

// A tiny self-check for the console: the game reports its phase, so a
// headless run can confirm the scene loaded.
console.log(`[harbor-strikers] phase=${world.phase} shot=${usedShot ? new URLSearchParams(window.location.search).get('shot') : 'none'} score=${world.score.home}-${world.score.away} clock=${Math.round(world.clock)}`);
