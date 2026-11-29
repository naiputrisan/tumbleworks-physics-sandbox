// A tiny deterministic RNG (mulberry32) so screenshot presets replay the same
// scene every time. The live game seeds from the clock; ?shot= scenes seed
// from the URL's seed parameter.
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

/** Integer in [min, max). */
export function range(rng, min, max) {
  return min + rng() * (max - min);
}
