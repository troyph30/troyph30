// Small shared helpers. Kept dependency-free on purpose.

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const dist2 = (ax, ay, bx, by) => { const dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; };
export const dist = (ax, ay, bx, by) => Math.sqrt(dist2(ax, ay, bx, by));
export const now = () => performance.now();

/** Frame-rate independent approach factor. */
export const damp = (rate, dt) => 1 - Math.exp(-rate * dt);

export function rectsOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

/** 8-way direction name from a vector; falls back to `fallback`. */
export function dirFromVec(dx, dy, fallback = 'down') {
  if (dx === 0 && dy === 0) return fallback;
  return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
}

export const DIR_VEC = {
  down: [0, 1], up: [0, -1], left: [-1, 0], right: [1, 0],
};

export function fmt(n) {
  n = Math.floor(n);
  if (n >= 1e9) return (n / 1e9).toFixed(1) + 'B';
  if (n >= 1e6) return (n / 1e6).toFixed(1) + 'M';
  if (n >= 1e4) return (n / 1e3).toFixed(1) + 'K';
  return String(n);
}

export function pad2(n) { return n < 10 ? '0' + n : String(n); }

export function hhmm(d = new Date()) { return pad2(d.getHours()) + ':' + pad2(d.getMinutes()); }

/** Stable 32-bit string hash — used for sprite cache keys and deterministic looks. */
export function hashStr(s) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h >>> 0;
}

export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

/** Sanitises anything a player typed before it reaches a chat log or a name tag. */
export function cleanText(s, max = 140) {
  return String(s ?? '').replace(/[\x00-\x1f\x7f]/g, '').slice(0, max).trim();
}

export function uid(prefix = 'id') {
  return prefix + '_' + Math.random().toString(36).slice(2, 10);
}

export function shortAddr(a) {
  if (!a || a.length < 12) return a || '';
  return a.slice(0, 6) + '…' + a.slice(-4);
}

/** Local calendar day key (YYYY-MM-DD) using the player's device timezone. */
export function todayKey(d = new Date()) {
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
}

export function msUntilMidnight(d = new Date()) {
  const n = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 0, 0, 0, 0);
  return n - d;
}

export function daysBetweenKeys(a, b) {
  const pa = a.split('-').map(Number), pb = b.split('-').map(Number);
  const da = new Date(pa[0], pa[1] - 1, pa[2]), db = new Date(pb[0], pb[1] - 1, pb[2]);
  return Math.round((db - da) / 86400000);
}

export function isTouchDevice() {
  return (('ontouchstart' in window) || navigator.maxTouchPoints > 0) &&
    window.matchMedia('(pointer: coarse)').matches;
}
