// NEON SWARM — seeded random numbers.
// The game takes its randomness from one small generator so a screenshot
// run with a fixed seed plays out exactly the same way every time.
// mulberry32 is tiny, fast, and good enough for spawn patterns.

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

// A whole number from min to max, inclusive on both ends.
export function rollInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

// A decimal between min (inclusive) and max (exclusive).
export function rollFloat(rng, min, max) {
  return min + rng() * (max - min);
}

// One element of a list, picked uniformly.
export function rollPick(rng, list) {
  return list[Math.floor(rng() * list.length)];
}

// A fresh list with the same elements in a shuffled order.
export function shuffled(rng, list) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}
