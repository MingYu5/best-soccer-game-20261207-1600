// Harbor Strikers — a tiny seeded random generator (mulberry32).
// The game seeds it from the URL (?seed=) so a screenshot setup replays the
// same crowd and the same kickoff, while normal play seeds from the clock.

export function makeRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pick(rng, list) {
  return list[Math.floor(rng() * list.length)];
}

// A stable seed from the page URL, or from the clock when none is given.
export function seedFromUrl(search) {
  const params = new URLSearchParams(search || '');
  const raw = params.get('seed');
  if (raw !== null && /^-?\d+$/.test(raw)) return Number(raw) | 0;
  return (Date.now() % 2147483647) | 0;
}
