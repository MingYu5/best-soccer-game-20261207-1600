// Harbor Strikers — all sound is synthesised with WebAudio, so the game
// ships no audio files: a kick thump, a referee whistle, a goal cheer and a
// soft UI click. Everything is best-effort: if the browser has no audio or
// the context is blocked before a gesture, the game plays on silently.

let ctx = null;
let master = null;

function ensureContext() {
  if (ctx) return ctx;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
  } catch {
    ctx = null;
  }
  return ctx;
}

// Call from a user gesture (click / key) so the context may start.
export function unlockAudio() {
  const c = ensureContext();
  if (c && c.state === 'suspended') c.resume().catch(() => {});
}

// A short low thump for a kick: a sine that falls in pitch plus a noise tap.
export function playKick(power = 0.5) {
  const c = ensureContext();
  if (!c || !master) return;
  try {
    const t = c.currentTime;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(160 + 90 * power, t);
    osc.frequency.exponentialRampToValueAtTime(55, t + 0.1);
    gain.gain.setValueAtTime(0.5 * (0.4 + power), t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
    osc.connect(gain).connect(master);
    osc.start(t);
    osc.stop(t + 0.14);
  } catch {
    /* silent */
  }
}

// Two referee blasts: a square wave with a fast tremolo, twice.
export function playWhistle(blasts = 2) {
  const c = ensureContext();
  if (!c || !master) return;
  try {
    for (let i = 0; i < blasts; i++) {
      const t = c.currentTime + i * 0.32;
      const osc = c.createOscillator();
      const trem = c.createOscillator();
      const tremGain = c.createGain();
      const gain = c.createGain();
      osc.type = 'square';
      osc.frequency.value = 2350;
      trem.type = 'sine';
      trem.frequency.value = 32;
      tremGain.gain.value = 0.35;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.16, t + 0.02);
      gain.gain.setValueAtTime(0.16, t + 0.2);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.27);
      trem.connect(tremGain);
      tremGain.connect(gain.gain);
      osc.connect(gain).connect(master);
      osc.start(t);
      osc.stop(t + 0.3);
      trem.start(t);
      trem.stop(t + 0.3);
    }
  } catch {
    /* silent */
  }
}

// A crowd roar: filtered noise that swells and fades over about a second.
export function playCheer() {
  const c = ensureContext();
  if (!c || !master) return;
  try {
    const t = c.currentTime;
    const len = Math.floor(c.sampleRate * 1.4);
    const buffer = c.createBuffer(1, len, c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = Math.min(1, i / (c.sampleRate * 0.12)) * (1 - i / len);
      data[i] = (Math.random() * 2 - 1) * env * 0.5;
    }
    const src = c.createBufferSource();
    src.buffer = buffer;
    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 900;
    filter.Q.value = 0.6;
    const gain = c.createGain();
    gain.gain.setValueAtTime(0.55, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 1.4);
    src.connect(filter).connect(gain).connect(master);
    src.start(t);
  } catch {
    /* silent */
  }
}

// A short blip for menu moves.
export function playClick() {
  const c = ensureContext();
  if (!c || !master) return;
  try {
    const t = c.currentTime;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = 'triangle';
    osc.frequency.value = 660;
    gain.gain.setValueAtTime(0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
    osc.connect(gain).connect(master);
    osc.start(t);
    osc.stop(t + 0.08);
  } catch {
    /* silent */
  }
}
