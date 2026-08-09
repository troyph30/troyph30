// ============================================================================
//  ENEMY SPRITE BAKERY — procedural monsters in the same visual language as
//  the player characters (dark outline, top-light shading, chunky silhouette).
// ============================================================================

import { makeCanvas } from '../core/engine.js';
import { px, ellipse, outlined, mirrored, line } from '../render/pixel.js';
import { shade, ELEMENTS } from '../render/palette.js';
import { RNG } from '../core/rng.js';
import { hashStr } from '../core/util.js';

export const E_W = 40, E_H = 40;
export const E_AX = 20, E_AY = 37;

export const E_STATES = {
  idle:   { frames: 4, fps: 4, loop: true },
  walk:   { frames: 4, fps: 8, loop: true },
  attack: { frames: 4, fps: 12, loop: false },
  hurt:   { frames: 2, fps: 10, loop: false },
  death:  { frames: 5, fps: 8, loop: false },
  cast:   { frames: 4, fps: 8, loop: false },
};

const cache = new Map();

function bob(state, f) {
  switch (state) {
    case 'idle': return [0, -1, 0, 0][f];
    case 'walk': return [-1, 0, -2, 0][f];
    case 'attack': return [1, -2, 2, 1][f];
    case 'hurt': return [2, 1][f] ?? 1;
    case 'cast': return [-1, -2, -3, -2][f];
    default: return 0;
  }
}

function drawBlob(ctx, d, dir, state, f, rng) {
  const c = d.color, cl = shade(c, 0.18), cd = shade(c, -0.22);
  const squash = state === 'walk' ? [0, 1, 0, -1][f] : state === 'attack' ? [1, -2, 2, 0][f] : 0;
  const w = 12 + squash, h = 10 - squash * 0.6;
  const y = E_AY - h;
  ellipse(ctx, E_AX, y, w, h, c);
  ellipse(ctx, E_AX - 2, y - 2, w * 0.62, h * 0.5, cl);
  ellipse(ctx, E_AX, y + h * 0.5, w * 0.9, h * 0.36, cd);
  // highlight blob
  px(ctx, E_AX - 5, y - 5, 3, 2, shade(cl, 0.3));
  // eyes
  const ey = y - 1;
  const ex = dir === 'left' ? -2 : dir === 'right' ? 2 : 0;
  if (state !== 'death') {
    px(ctx, E_AX - 4 + ex, ey, 3, 3, '#12161c');
    px(ctx, E_AX + 2 + ex, ey, 3, 3, '#12161c');
    px(ctx, E_AX - 4 + ex, ey, 1, 1, '#ffffff');
    px(ctx, E_AX + 2 + ex, ey, 1, 1, '#ffffff');
  }
  // drips
  if (rng.bool(0.5)) px(ctx, E_AX + rng.int(-8, 8), E_AY - 2, 2, 2, cd);
}

function drawQuad(ctx, d, dir, state, f, rng) {
  const c = d.color, cl = shade(c, 0.14), cd = shade(c, -0.24);
  const acc = d.accent || cd;
  const lift = bob(state, f);
  const bodyY = E_AY - 13 + lift;
  const legPhase = state === 'walk' ? [3, 0, -3, 0][f] : 0;
  const lunge = state === 'attack' ? [-2, -4, 5, 2][f] : 0;
  const face = dir === 'left' ? -1 : 1;

  if (dir === 'up' || dir === 'down') {
    // legs
    for (const lx of [-8, -3, 3, 8]) px(ctx, E_AX + lx, E_AY - 7, 3, 7, cd);
    ellipse(ctx, E_AX, bodyY, 12, 9, c);
    ellipse(ctx, E_AX, bodyY - 3, 10, 6, cl);
    // head
    const hy = dir === 'down' ? bodyY + 6 : bodyY - 8;
    ellipse(ctx, E_AX, hy, 7.5, 6, c);
    ellipse(ctx, E_AX, hy - 1, 6, 4, cl);
    px(ctx, E_AX - 8, hy - 4, 3, 3, cd);
    px(ctx, E_AX + 5, hy - 4, 3, 3, cd);
    if (dir === 'down' && state !== 'death') {
      px(ctx, E_AX - 4, hy - 1, 2, 2, '#12161c');
      px(ctx, E_AX + 2, hy - 1, 2, 2, '#12161c');
      ellipse(ctx, E_AX, hy + 3, 3, 2, acc);
      if (state === 'attack') { px(ctx, E_AX - 2, hy + 4, 1, 2, '#ffffff'); px(ctx, E_AX + 1, hy + 4, 1, 2, '#ffffff'); }
    }
  } else {
    // side view
    px(ctx, E_AX - 7 + legPhase, E_AY - 8, 3, 8, cd);
    px(ctx, E_AX + 5 - legPhase, E_AY - 8, 3, 8, cd);
    px(ctx, E_AX - 4 - legPhase, E_AY - 8, 3, 8, shade(c, -0.32));
    px(ctx, E_AX + 2 + legPhase, E_AY - 8, 3, 8, shade(c, -0.32));
    ellipse(ctx, E_AX, bodyY, 13, 8, c);
    ellipse(ctx, E_AX - 2, bodyY - 3, 10, 5, cl);
    // head forward
    const hx = E_AX + face * (10 + lunge);
    ellipse(ctx, hx, bodyY - 2, 7, 5.5, c);
    ellipse(ctx, hx + face * 4, bodyY, 3.5, 3, acc);
    px(ctx, hx - face * 5, bodyY - 6, 3, 3, cd);
    if (state !== 'death') px(ctx, hx + face * 1, bodyY - 3, 2, 2, '#12161c');
    // tail
    px(ctx, E_AX - face * 13, bodyY - 2, 4, 2, cd);
  }
}

function drawWisp(ctx, d, dir, state, f, rng) {
  const c = d.color, cl = shade(c, 0.25), cd = shade(c, -0.2);
  const float = [0, -2, -3, -1][f % 4];
  const cy = E_AY - 18 + float;
  ellipse(ctx, E_AX, cy, 8, 8, c);
  ellipse(ctx, E_AX - 2, cy - 2, 5, 4.4, cl);
  // trailing wisps
  for (let i = 0; i < 4; i++) {
    const t = i / 4;
    ellipse(ctx, E_AX + Math.sin(f + i) * 2, cy + 8 + i * 3, 5 - i, 2.6 - i * 0.4, i % 2 ? cd : c);
  }
  if (state !== 'death') {
    const ex = dir === 'left' ? -2 : dir === 'right' ? 2 : 0;
    px(ctx, E_AX - 4 + ex, cy - 1, 2, 3, '#12161c');
    px(ctx, E_AX + 2 + ex, cy - 1, 2, 3, '#12161c');
    px(ctx, E_AX - 4 + ex, cy - 1, 2, 1, '#ffffff');
    px(ctx, E_AX + 2 + ex, cy - 1, 2, 1, '#ffffff');
  }
}

function drawHumanoid(ctx, d, dir, state, f, rng) {
  const c = d.color, cl = shade(c, 0.16), cd = shade(c, -0.26);
  const acc = d.accent || cl;
  const lift = bob(state, f);
  const legSwing = state === 'walk' ? [2, 0, -2, 0][f] : 0;
  const armLift = state === 'attack' ? [-2, -5, 4, 1][f] : state === 'cast' ? [-3, -6, -7, -4][f] : 0;
  const feet = E_AY;
  const bodyBot = feet - 6;
  const bodyTop = bodyBot - 12 + lift;
  const headY = bodyTop - 5;

  // legs
  px(ctx, E_AX - 5 + legSwing, bodyBot - 1, 4, 7, cd);
  px(ctx, E_AX + 1 - legSwing, bodyBot - 1, 4, 7, cd);
  // torso (hooded silhouette)
  for (let y = bodyTop; y <= bodyBot; y++) {
    const t = (y - bodyTop) / (bodyBot - bodyTop);
    const w = 9 + t * 6;
    ctx.fillStyle = t > 0.7 ? cd : c;
    ctx.fillRect(Math.round(E_AX - w / 2), y, Math.round(w), 1);
    ctx.fillStyle = cl;
    ctx.fillRect(Math.round(E_AX - w / 2), y, 1, 1);
  }
  // arms
  px(ctx, E_AX - 7, bodyTop + 2 + armLift, 3, 7, c);
  px(ctx, E_AX + 4, bodyTop + 2 + armLift, 3, 7, c);
  // head
  ellipse(ctx, E_AX, headY, 5.4, 5, c);
  ellipse(ctx, E_AX - 1, headY - 1.5, 4, 3, cl);
  if (dir !== 'up' && state !== 'death') {
    const ex = dir === 'left' ? -2 : dir === 'right' ? 2 : 0;
    px(ctx, E_AX - 3 + ex, headY, 2, 2, acc);
    px(ctx, E_AX + 1 + ex, headY, 2, 2, acc);
  }
  // weapon
  if (d.weapon !== false) {
    const wx = E_AX + 6, wy = bodyTop + 6 + armLift;
    px(ctx, wx, wy - 1, 2, 3, '#5a3a22');
    for (let i = 0; i < 7; i++) px(ctx, wx + Math.round(i * (state === 'attack' ? 0.5 : 0)), wy - 3 - i, 2, 1, i > 4 ? '#e8ecf5' : '#b9c3d6');
  }
  // horns / crest for elemental types
  if (d.element) {
    const el = ELEMENTS[d.element];
    px(ctx, E_AX - 6, headY - 5, 2, 3, el.main);
    px(ctx, E_AX + 4, headY - 5, 2, 3, el.main);
  }
}

function drawGolem(ctx, d, dir, state, f, rng) {
  const c = d.color, cl = shade(c, 0.16), cd = shade(c, -0.28);
  const acc = d.accent || '#ff7a34';
  const lift = bob(state, f);
  const armLift = state === 'attack' ? [-3, -7, 6, 2][f] : 0;
  const feet = E_AY;
  // legs
  px(ctx, E_AX - 8, feet - 9, 6, 9, cd);
  px(ctx, E_AX + 2, feet - 9, 6, 9, cd);
  // body
  const top = feet - 26 + lift;
  px(ctx, E_AX - 10, top, 20, 18, c);
  px(ctx, E_AX - 10, top, 20, 3, cl);
  px(ctx, E_AX - 10, top + 15, 20, 3, cd);
  // cracks glowing with the element
  px(ctx, E_AX - 4, top + 4, 2, 8, acc);
  px(ctx, E_AX + 3, top + 7, 2, 6, acc);
  // arms
  px(ctx, E_AX - 15, top + 2 + armLift, 5, 14, c);
  px(ctx, E_AX + 10, top + 2 + armLift, 5, 14, c);
  px(ctx, E_AX - 16, top + 14 + armLift, 7, 6, cd);
  px(ctx, E_AX + 9, top + 14 + armLift, 7, 6, cd);
  // head
  px(ctx, E_AX - 6, top - 8, 12, 9, c);
  px(ctx, E_AX - 6, top - 8, 12, 2, cl);
  if (state !== 'death') {
    px(ctx, E_AX - 4, top - 5, 3, 2, acc);
    px(ctx, E_AX + 1, top - 5, 3, 2, acc);
  }
}

const BODIES = { blob: drawBlob, quad: drawQuad, wisp: drawWisp, humanoid: drawHumanoid, golem: drawGolem };

export function getEnemyFrame(def, dir = 'down', state = 'idle', f = 0) {
  const S = E_STATES[state] || E_STATES.idle;
  f = ((f % S.frames) + S.frames) % S.frames;
  const bakeDir = dir === 'left' ? 'right' : dir;
  const key = `${def.id}|${def.color}|${bakeDir}|${state}|${f}`;
  let c = cache.get(key);
  if (!c) {
    const raw = makeCanvas(E_W, E_H);
    const ctx = raw.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    const rng = new RNG(hashStr(key));
    if (state === 'death') {
      ctx.save();
      ctx.translate(E_AX, E_AY);
      ctx.rotate((f / 5) * 1.3);
      ctx.globalAlpha = 1 - f / 6;
      ctx.translate(-E_AX, -E_AY);
    }
    (BODIES[def.body] || drawBlob)(ctx, def, bakeDir, state, f, rng);
    if (state === 'death') ctx.restore();
    c = outlined(raw, '#12161c', 0);
    if (cache.size > 1800) cache.clear();
    cache.set(key, c);
  }
  if (dir === 'left') {
    const mk = key + '|m';
    let m = cache.get(mk);
    if (!m) { m = mirrored(c); cache.set(mk, m); }
    return m;
  }
  return c;
}

export function clearEnemySpriteCache() { cache.clear(); }
