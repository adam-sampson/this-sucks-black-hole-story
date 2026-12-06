// Seeded random numbers: the same seed always builds the same map.
export function hashString(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^= h >>> 16) >>> 0;
}

export function makeRng(seed) {
  let a = typeof seed === 'number' ? seed >>> 0 : hashString(String(seed));
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const rng = {
    next,
    range: (lo, hi) => lo + (hi - lo) * next(),
    int: (lo, hi) => Math.floor(lo + (hi - lo + 1) * next()),
    pick: (arr) => arr[Math.floor(next() * arr.length)],
    chance: (p) => next() < p,
    gauss: () => {
      let u = 0, v = 0;
      while (u === 0) u = next();
      while (v === 0) v = next();
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    },
    weighted: (items, key = 'weight') => {
      let total = 0;
      for (const it of items) total += it[key] ?? 1;
      let x = next() * total;
      for (const it of items) { x -= it[key] ?? 1; if (x <= 0) return it; }
      return items[items.length - 1];
    },
  };
  return rng;
}

const WORDS = ['comet', 'donut', 'gulp', 'void', 'mango', 'nova', 'pickle', 'swirl', 'crumb', 'zap',
  'noodle', 'quasar', 'waffle', 'orbit', 'pebble', 'blip', 'taco', 'nebula', 'gizmo', 'muffin'];
export function randomSeed() {
  const w = WORDS[Math.floor(Math.random() * WORDS.length)];
  return `${w}-${Math.floor(Math.random() * 900 + 100)}`;
}
