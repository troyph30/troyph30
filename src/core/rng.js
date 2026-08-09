// Deterministic RNG — seeded world generation must look the same on every device.

export function xmur3(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return function () {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return (h ^= h >>> 16) >>> 0;
  };
}

export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class RNG {
  constructor(seed = 'bulltoshi') {
    this.reseed(seed);
  }
  reseed(seed) {
    this._next = mulberry32(typeof seed === 'number' ? seed : xmur3(String(seed))());
    return this;
  }
  float() { return this._next(); }
  range(a, b) { return a + this._next() * (b - a); }
  int(a, b) { return Math.floor(this.range(a, b + 1)); }
  bool(p = 0.5) { return this._next() < p; }
  pick(arr) { return arr[Math.floor(this._next() * arr.length)]; }
  /** Weighted pick: entries `[{ weight, ... }]`. */
  weighted(entries, key = 'weight') {
    let total = 0;
    for (const e of entries) total += (e[key] ?? 1);
    let r = this._next() * total;
    for (const e of entries) { r -= (e[key] ?? 1); if (r <= 0) return e; }
    return entries[entries.length - 1];
  }
  shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(this._next() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }
}

/** Global non-deterministic rolls (loot, crits) — gameplay feel, not world layout. */
export const rand = {
  float: () => Math.random(),
  range: (a, b) => a + Math.random() * (b - a),
  int: (a, b) => Math.floor(a + Math.random() * (b - a + 1)),
  bool: (p = 0.5) => Math.random() < p,
  pick: (arr) => arr[Math.floor(Math.random() * arr.length)],
  weighted(entries, key = 'weight') {
    let total = 0;
    for (const e of entries) total += (e[key] ?? 1);
    let r = Math.random() * total;
    for (const e of entries) { r -= (e[key] ?? 1); if (r <= 0) return e; }
    return entries[entries.length - 1];
  },
};

/** Cheap value noise for terrain scatter. */
export function makeNoise2D(seed = 1337) {
  const p = new Uint8Array(512);
  const r = mulberry32(seed);
  const perm = [...Array(256).keys()];
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [perm[i], perm[j]] = [perm[j], perm[i]]; }
  for (let i = 0; i < 512; i++) p[i] = perm[i & 255];
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  const grad = (h, x, y) => ((h & 1) ? -x : x) + ((h & 2) ? -y : y);
  return (x, y) => {
    const X = Math.floor(x) & 255, Y = Math.floor(y) & 255;
    x -= Math.floor(x); y -= Math.floor(y);
    const u = fade(x), v = fade(y);
    const A = p[X] + Y, B = p[X + 1] + Y;
    const n = lerpN(v,
      lerpN(u, grad(p[A], x, y), grad(p[B], x - 1, y)),
      lerpN(u, grad(p[A + 1], x, y - 1), grad(p[B + 1], x - 1, y - 1)));
    return n * 0.7; // roughly -1..1
  };
}
const lerpN = (t, a, b) => a + t * (b - a);
