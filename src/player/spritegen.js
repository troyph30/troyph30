// ============================================================================
//  CHARACTER SPRITE GENERATOR
// ============================================================================
//  This is the layer that turns an NFT (or any Appearance object) into a real,
//  animated pixel character. Nothing here knows about wallets or metadata — it
//  consumes a plain Appearance and bakes animation frames on demand.
//
//     Appearance -> layered pixel drawing -> outlined frame -> LRU frame cache
//
//  Frames are baked lazily and cached, so a world full of players costs a few
//  drawImage calls per entity per frame.
// ============================================================================

import { makeCanvas } from '../core/engine.js';
import { px, ellipse, line, outlined, mirrored } from '../render/pixel.js';
import { shade, mix, OUTLINE, elementOf } from '../render/palette.js';
import { hashStr } from '../core/util.js';
import { RNG } from '../core/rng.js';

export const FRAME_W = 32;
export const FRAME_H = 34;
export const ANCHOR_X = 16;   // sprite x that sits on the entity's x
export const ANCHOR_Y = 31;   // sprite y that sits on the entity's feet

export const STATES = {
  idle:    { frames: 4, fps: 4,  loop: true },
  walk:    { frames: 6, fps: 9,  loop: true },
  run:     { frames: 6, fps: 13, loop: true },
  attack:  { frames: 5, fps: 16, loop: false },
  cast:    { frames: 5, fps: 11, loop: false },
  hurt:    { frames: 2, fps: 9,  loop: false },
  dodge:   { frames: 4, fps: 14, loop: false },
  death:   { frames: 6, fps: 7,  loop: false },
  victory: { frames: 4, fps: 6,  loop: true },
  levelup: { frames: 4, fps: 7,  loop: false },
  sit:     { frames: 2, fps: 2,  loop: true },
  wave:    { frames: 4, fps: 7,  loop: false },
  dance:   { frames: 6, fps: 10, loop: true },
};

export const DIRS = ['down', 'up', 'left', 'right'];

// ---------------------------------------------------------------------------
//  Pose model — every state is expressed as offsets so any Appearance animates.
// ---------------------------------------------------------------------------
function poseFor(state, f, dir) {
  const p = {
    bodyY: 0, headY: 0, headX: 0, lean: 0,
    legA: 0, legB: 0, armA: 0, armB: 0,
    armLift: 0, weapon: 0, squash: 0,
    alpha: 1, rot: 0, hideLegs: false, flash: 0,
  };
  const S = STATES[state] || STATES.idle;
  const t = f / S.frames;

  switch (state) {
    case 'idle': {
      const b = [0, -1, 0, 0][f] ?? 0;
      p.bodyY = b; p.headY = b; p.armA = b * 0.5; p.armB = b * 0.5;
      p.weapon = f === 1 ? -1 : 0;
      break;
    }
    case 'walk': {
      const ph = (f / 6) * Math.PI * 2;
      p.legA = Math.sin(ph) * 2.6;
      p.legB = -Math.sin(ph) * 2.6;
      p.armA = -Math.sin(ph) * 1.9;
      p.armB = Math.sin(ph) * 1.9;
      p.bodyY = -Math.abs(Math.sin(ph)) * 1.1;
      p.headY = p.bodyY;
      break;
    }
    case 'run': {
      const ph = (f / 6) * Math.PI * 2;
      p.legA = Math.sin(ph) * 4.0;
      p.legB = -Math.sin(ph) * 4.0;
      p.armA = -Math.sin(ph) * 3.0;
      p.armB = Math.sin(ph) * 3.0;
      p.bodyY = -Math.abs(Math.sin(ph)) * 2.0;
      p.headY = p.bodyY - 0.4;
      p.lean = dir === 'left' ? -1 : dir === 'right' ? 1 : 0;
      break;
    }
    case 'attack': {
      // wind-up, strike, follow-through
      const seq = [-2, -4, 5, 3, 1];
      p.weapon = seq[f];
      p.armLift = [-1, -3, 2, 1, 0][f];
      p.lean = [-1, -2, 3, 2, 1][f] * (dir === 'left' ? -1 : 1) * (dir === 'up' || dir === 'down' ? 0.4 : 1);
      p.bodyY = [0, -1, 1, 0, 0][f];
      p.squash = f === 2 ? 1 : 0;
      break;
    }
    case 'cast': {
      p.armLift = [-1, -4, -6, -5, -2][f];
      p.bodyY = [0, -1, -2, -1, 0][f];
      p.headY = p.bodyY;
      p.weapon = -3;
      break;
    }
    case 'hurt': {
      p.lean = f === 0 ? -3 : -2;
      p.bodyY = 1; p.headY = 1; p.flash = f === 0 ? 1 : 0.4;
      break;
    }
    case 'dodge': {
      p.bodyY = [-2, -5, -3, 0][f];
      p.alpha = [0.85, 0.5, 0.55, 0.9][f];
      p.lean = [2, 4, 3, 1][f] * (dir === 'left' ? -1 : 1);
      p.legA = 3; p.legB = -3;
      break;
    }
    case 'death': {
      p.rot = [0, 12, 32, 55, 72, 82][f] * Math.PI / 180;
      p.alpha = [1, 1, 0.92, 0.8, 0.62, 0.42][f];
      p.bodyY = [0, 1, 2, 4, 6, 7][f];
      break;
    }
    case 'victory': {
      p.armLift = [-5, -7, -5, -6][f];
      p.bodyY = [0, -2, 0, -1][f];
      p.headY = p.bodyY;
      p.weapon = -6;
      break;
    }
    case 'levelup': {
      p.armLift = -8; p.bodyY = [-1, -3, -5, -3][f]; p.headY = p.bodyY - 1; p.weapon = -8;
      break;
    }
    case 'sit': { p.bodyY = 5; p.headY = 5; p.hideLegs = true; break; }
    case 'wave': { p.armLift = [-2, -6, -3, -6][f]; p.headY = [0, -1, 0, -1][f]; break; }
    case 'dance': {
      const ph = (f / 6) * Math.PI * 2;
      p.bodyY = -Math.abs(Math.sin(ph)) * 2.5;
      p.headY = p.bodyY; p.lean = Math.sin(ph) * 2.5;
      p.armLift = -4 - Math.sin(ph * 2) * 2;
      p.legA = Math.sin(ph) * 3; p.legB = -Math.sin(ph) * 3;
      break;
    }
    default: break;
  }
  p.t = t;
  return p;
}

// ---------------------------------------------------------------------------
//  Part drawing
// ---------------------------------------------------------------------------

/** Bell-shaped torso — the silhouette that reads instantly at 16px. */
function drawTorso(ctx, cx, top, bot, wTop, wBot, base, opts = {}) {
  const dark = shade(base, -0.16), lightC = shade(base, 0.12);
  const h = bot - top;
  for (let y = 0; y <= h; y++) {
    const t = y / h;
    const w = wTop + (wBot - wTop) * (t * t * 0.6 + t * 0.4);
    const half = Math.round(w / 2);
    ctx.fillStyle = base;
    ctx.fillRect(Math.round(cx - half), Math.round(top + y), half * 2, 1);
    // rim light on the upper-left, shadow on the lower-right
    ctx.fillStyle = lightC;
    ctx.fillRect(Math.round(cx - half), Math.round(top + y), 1, 1);
    ctx.fillStyle = dark;
    ctx.fillRect(Math.round(cx + half - 1), Math.round(top + y), 1, 1);
  }
  if (opts.belt) {
    px(ctx, cx - wBot / 2 + 1, bot - Math.round(h * 0.34), wBot - 2, 2, opts.belt);
    px(ctx, cx - 1, bot - Math.round(h * 0.34), 2, 2, shade(opts.belt, 0.25));
  }
  if (opts.trim) {
    px(ctx, cx - wBot / 2 + 1, bot - 1, wBot - 2, 1, opts.trim);
  }
  if (opts.plate) {
    // chest plate highlight for armour outfits
    px(ctx, cx - 3, top + 2, 6, 4, shade(base, 0.2));
    px(ctx, cx - 2, top + 3, 4, 2, shade(base, 0.34));
  }
}

function drawLeg(ctx, x, top, len, furC, bootC) {
  px(ctx, x, top, 3, len, furC);
  px(ctx, x, top, 1, len, shade(furC, 0.1));
  if (bootC) px(ctx, x - 1, top + len - 3, 5, 3, bootC);
  else px(ctx, x - 1, top + len - 2, 5, 2, shade(furC, -0.28));
}

function drawArm(ctx, x, top, len, furC, sleeveC) {
  if (sleeveC) px(ctx, x, top, 3, Math.max(2, len - 3), sleeveC);
  px(ctx, x, top + Math.max(0, len - 4), 3, 4, furC);
}

/** Bull head: skull mass, snout, ears — readable from any facing. */
function drawHead(ctx, cx, cy, dir, app, pose) {
  const fur = app.fur, furD = shade(fur, -0.18), furL = shade(fur, 0.14);
  const hooded = app.hat.style === 'hood' || app.outfit.style === 'cloak';

  if (dir === 'left' || dir === 'right') {
    ellipse(ctx, cx, cy, 5, 5, fur);
    ellipse(ctx, cx - 1, cy - 1, 4, 3.4, furL);
    // snout juts forward
    const sx = cx + 3;
    ellipse(ctx, sx, cy + 2, 3, 2.4, app.snout);
    px(ctx, sx + 2, cy + 2, 1, 1, shade(app.snout, -0.35));
    // ear
    ellipse(ctx, cx - 4, cy - 1, 2, 1.5, furD);
  } else if (dir === 'up') {
    ellipse(ctx, cx, cy, 5.4, 5, furD);
    ellipse(ctx, cx, cy - 1, 4.6, 3.6, fur);
    ellipse(ctx, cx - 5, cy, 2, 1.6, furD);
    ellipse(ctx, cx + 5, cy, 2, 1.6, furD);
  } else {
    ellipse(ctx, cx, cy, 5.6, 5.2, fur);
    ellipse(ctx, cx, cy - 1.4, 5, 3.4, furL);
    ellipse(ctx, cx - 5.4, cy, 2, 1.6, furD);
    ellipse(ctx, cx + 5.4, cy, 2, 1.6, furD);
    // muzzle
    ellipse(ctx, cx, cy + 2.6, 3.4, 2.2, app.snout);
    px(ctx, cx - 2, cy + 2, 1, 1, shade(app.snout, -0.4));
    px(ctx, cx + 1, cy + 2, 1, 1, shade(app.snout, -0.4));
  }

  if (hooded) {
    // Hood shell over the skull: the reference silhouette.
    const hc = app.hat.style === 'hood' ? app.hat.color : app.outfit.color;
    ellipse(ctx, cx, cy - 0.5, 6.2, 5.8, hc);
    ellipse(ctx, cx - 1, cy - 2, 4.4, 3, shade(hc, 0.1));
    if (dir === 'down') ellipse(ctx, cx, cy + 1.2, 4.2, 3.4, shade(hc, -0.45));
    else if (dir === 'left' || dir === 'right') ellipse(ctx, cx + 2, cy + 1, 3.4, 3, shade(hc, -0.45));
  }
}

function drawEyes(ctx, cx, cy, dir, app, pose) {
  if (dir === 'up') return;
  const e = app.eyes;
  const hooded = app.hat.style === 'hood' || app.outfit.style === 'cloak';
  const ey = cy + (hooded ? 0.5 : 0);
  const positions = (dir === 'left' || dir === 'right') ? [[cx + 1.5, ey]] : [[cx - 2.2, ey], [cx + 2.2, ey]];

  for (const [ex, eyy] of positions) {
    switch (e.style) {
      case 'glow':
        px(ctx, ex - 1, eyy - 1, 2, 2, e.color);
        px(ctx, ex - 1, eyy - 1, 1, 1, '#ffffff');
        break;
      case 'laser':
        px(ctx, ex - 1, eyy - 1, 2, 2, '#ffffff');
        px(ctx, ex - 1, eyy, 2, 1, e.color);
        break;
      case 'visor':
        px(ctx, cx - 4, eyy - 1, 8, 2, e.color);
        px(ctx, cx - 3, eyy - 1, 2, 1, '#ffffff');
        break;
      case 'closed':
        px(ctx, ex - 1, eyy, 3, 1, shade(app.fur, -0.4));
        break;
      case 'angry':
        px(ctx, ex - 1, eyy, 2, 2, e.color);
        px(ctx, ex - 1, eyy - 1, 2, 1, shade(app.fur, -0.45));
        break;
      default:
        px(ctx, ex - 1, eyy - 1, 2, 2, '#ffffff');
        px(ctx, ex - 1, eyy, 1, 1, e.color);
    }
  }
  if (e.style === 'laser' && (pose.state === 'attack' || pose.state === 'cast')) {
    for (const [ex, eyy] of positions) line(ctx, ex, eyy, ex + (dir === 'left' ? -8 : 8), eyy + 2, e.color);
  }
}

/** Horns are the single most recognisable NFT trait, so they get real shapes. */
function drawHorns(ctx, cx, cy, dir, app) {
  const h = app.horns;
  if (!h || h.style === 'none') return;
  const c = h.color, cl = shade(c, 0.18), cd = shade(c, -0.22);
  const s = h.size ?? 1;
  const side = (dir === 'left') ? -1 : (dir === 'right') ? 1 : 0;

  const horn = (bx, by, dirx) => {
    switch (h.style) {
      case 'antler': {
        // upward branching antlers, like the reference character
        for (let i = 0; i < 7 * s; i++) {
          px(ctx, bx + dirx * Math.round(i * 0.34), by - i, 1, 1, i < 3 ? c : cl);
        }
        px(ctx, bx + dirx * 2, by - 4, 1, 1, cl);
        px(ctx, bx + dirx * 3, by - 5, 1, 1, cl);
        px(ctx, bx + dirx * 3, by - 6, 1, 1, cl);
        px(ctx, bx + dirx * 1, by - 6, 1, 1, cl);
        px(ctx, bx + dirx * 1, by - 7, 1, 1, cl);
        px(ctx, bx + dirx * 4, by - 7, 1, 1, cl);
        break;
      }
      case 'ram': {
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 1.6;
          px(ctx, bx + dirx * Math.round(Math.sin(a) * 3.6), by - Math.round((1 - Math.cos(a)) * 2.6), 2, 1, i % 2 ? c : cd);
        }
        break;
      }
      case 'demon': {
        for (let i = 0; i < 6; i++) px(ctx, bx + dirx * Math.round(i * 0.7), by - i * 1.1, 2 - Math.floor(i / 4), 2, i < 3 ? c : cd);
        px(ctx, bx + dirx * 4, by - 7, 1, 2, cl);
        break;
      }
      case 'crystal': {
        for (let i = 0; i < 6; i++) px(ctx, bx + dirx * Math.round(i * 0.45), by - i * 1.2, 2, 2, i % 2 ? c : cl);
        px(ctx, bx + dirx * 3, by - 8, 1, 2, '#ffffff');
        break;
      }
      case 'short': {
        px(ctx, bx, by - 2, 2, 3, c); px(ctx, bx + dirx, by - 4, 2, 2, cl);
        break;
      }
      default: { // classic bull: out then up
        px(ctx, bx, by, 2, 2, c);
        px(ctx, bx + dirx * 2, by - 1, 2, 2, c);
        px(ctx, bx + dirx * 3, by - 3, 2, 3, cl);
        px(ctx, bx + dirx * 3, by - 5, 2, 2, shade(c, 0.3));
      }
    }
  };

  if (side === 0) {
    horn(cx - 6, cy - 2, -1);
    horn(cx + 5, cy - 2, 1);
  } else {
    horn(cx - side * 1, cy - 3, side);
    horn(cx - side * 3, cy - 2, side);
  }
}

function drawHair(ctx, cx, cy, dir, app) {
  const hr = app.hair;
  if (!hr || hr.style === 'none') return;
  if (app.hat.style === 'hood' || app.outfit.style === 'cloak') return;
  const c = hr.color, cl = shade(c, 0.16);
  switch (hr.style) {
    case 'mane':
      ellipse(ctx, cx, cy - 4, 5.4, 2.4, c);
      ellipse(ctx, cx - 2, cy - 5, 2.4, 1.6, cl);
      break;
    case 'mohawk':
      px(ctx, cx - 1, cy - 9, 2, 5, c);
      px(ctx, cx - 1, cy - 9, 1, 3, cl);
      break;
    case 'long':
      ellipse(ctx, cx, cy - 4, 5.6, 2.6, c);
      px(ctx, cx - 6, cy - 4, 2, 9, c);
      px(ctx, cx + 4, cy - 4, 2, 9, c);
      break;
    case 'topknot':
      ellipse(ctx, cx, cy - 4.5, 4.6, 2, c);
      ellipse(ctx, cx, cy - 8, 2, 2, cl);
      break;
    case 'spiky':
      for (let i = -2; i <= 2; i++) px(ctx, cx + i * 2, cy - 6 - Math.abs(i), 2, 3, i % 2 ? c : cl);
      break;
    default: break;
  }
}

function drawHat(ctx, cx, cy, dir, app) {
  const h = app.hat;
  if (!h || h.style === 'none' || h.style === 'hood') return;
  const c = h.color, cl = shade(c, 0.2), cd = shade(c, -0.25);
  switch (h.style) {
    case 'crown':
      px(ctx, cx - 5, cy - 6, 10, 3, c);
      for (let i = 0; i < 5; i++) px(ctx, cx - 5 + i * 2, cy - 8, 1, 2, i % 2 ? cl : c);
      px(ctx, cx - 1, cy - 9, 2, 2, h.gem || '#ff5ad6');
      px(ctx, cx - 4, cy - 5, 8, 1, cd);
      break;
    case 'helm':
      ellipse(ctx, cx, cy - 3.5, 6, 4, c);
      px(ctx, cx - 6, cy - 3, 12, 2, cd);
      px(ctx, cx - 1, cy - 8, 2, 4, cl);
      if (dir !== 'up') px(ctx, cx - 5, cy - 2, 10, 1, cd);
      break;
    case 'cap':
      ellipse(ctx, cx, cy - 4, 5.6, 2.6, c);
      px(ctx, cx - (dir === 'left' ? 8 : 2), cy - 3, 8, 1, cd);
      break;
    case 'wizard':
      for (let i = 0; i < 9; i++) px(ctx, cx - Math.round((9 - i) * 0.55), cy - 4 - i, Math.max(1, Math.round((9 - i) * 1.1)), 1, i % 3 ? c : cl);
      px(ctx, cx - 6, cy - 4, 12, 2, cd);
      break;
    case 'halo':
      ellipse(ctx, cx, cy - 9, 5, 1.8, h.color);
      ellipse(ctx, cx, cy - 9, 3.2, 0.9, 'rgba(0,0,0,0)');
      break;
    case 'horns_only':
    default: break;
  }
}

function drawCape(ctx, cx, top, bot, dir, app, pose) {
  const cp = app.cape;
  if (!cp || cp.style === 'none') return;
  const c = cp.color, cd = shade(c, -0.22), cl = shade(c, 0.14);
  if (cp.style === 'wings') {
    const flap = Math.round(pose.bodyY);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        const len = 6 - i;
        px(ctx, cx + s * (5 + i), top + 1 + i * 2 + flap, len, 2, i % 2 ? c : cl);
      }
    }
    return;
  }
  if (cp.style === 'halo') return;
  // cloth cape: hangs behind, sways with motion
  const sway = Math.round(pose.legA * 0.5);
  for (let y = top; y <= bot + 2; y++) {
    const t = (y - top) / (bot - top);
    const w = 8 + t * 7;
    const off = sway * t;
    ctx.fillStyle = t > 0.75 ? cd : c;
    ctx.fillRect(Math.round(cx - w / 2 + off), y, Math.round(w), 1);
    ctx.fillStyle = cl;
    ctx.fillRect(Math.round(cx - w / 2 + off), y, 1, 1);
  }
}

/** Weapons draw in the hand and swing with the attack pose. */
function drawWeapon(ctx, hx, hy, dir, app, pose) {
  const w = app.weapon;
  if (!w || w.style === 'none') return;
  const c = w.color, cl = shade(c, 0.22), cd = shade(c, -0.25);
  const grip = w.grip || '#5a3a22';
  const swing = pose.weapon;
  const face = dir === 'left' ? -1 : 1;

  const blade = (len, wid) => {
    for (let i = 0; i < len; i++) {
      const yy = hy - i - 2 + Math.round(swing * (i / len));
      const xx = hx + face * Math.round(i * (swing / 8));
      px(ctx, xx, yy, wid, 1, i > len - 3 ? cl : c);
      px(ctx, xx, yy, 1, 1, cl);
    }
  };

  switch (w.style) {
    case 'sword':
      px(ctx, hx, hy - 1, 2, 3, grip);
      px(ctx, hx - 1, hy - 2, 4, 1, cd);
      blade(9, 2);
      break;
    case 'greatsword':
      px(ctx, hx, hy - 1, 2, 4, grip);
      px(ctx, hx - 2, hy - 2, 6, 1, cd);
      blade(12, 3);
      break;
    case 'axe':
      px(ctx, hx, hy - 8, 2, 10, grip);
      px(ctx, hx + face * 1, hy - 9, 4, 5, c);
      px(ctx, hx + face * 2, hy - 8, 3, 3, cl);
      break;
    case 'hammer':
      px(ctx, hx, hy - 8, 2, 10, grip);
      px(ctx, hx - 2, hy - 11, 6, 4, c);
      px(ctx, hx - 1, hy - 10, 4, 2, cl);
      break;
    case 'spear':
      px(ctx, hx, hy - 12, 2, 15, grip);
      px(ctx, hx, hy - 15, 2, 4, c);
      px(ctx, hx, hy - 16, 2, 1, cl);
      break;
    case 'dagger':
      px(ctx, hx, hy - 1, 2, 2, grip);
      blade(5, 2);
      break;
    case 'staff':
      px(ctx, hx, hy - 13, 2, 16, grip);
      ellipse(ctx, hx + 1, hy - 15, 2.6, 2.6, c);
      ellipse(ctx, hx + 1, hy - 15.5, 1.4, 1.4, cl);
      break;
    case 'bow':
      for (let i = -6; i <= 6; i++) px(ctx, hx + face * (2 - Math.round(Math.abs(i) * 0.28)), hy - 3 + i, 1, 1, c);
      line(ctx, hx + face * 1, hy - 9, hx + face * 1, hy + 3, cl);
      break;
    case 'scythe':
      px(ctx, hx, hy - 12, 2, 15, grip);
      for (let i = 0; i < 7; i++) px(ctx, hx + face * (1 + i), hy - 13 - Math.round(Math.sqrt(i) * 2), 2, 1, i > 4 ? cl : c);
      break;
    case 'wand':
      px(ctx, hx, hy - 6, 2, 8, grip);
      px(ctx, hx, hy - 8, 2, 2, c);
      break;
    default:
      px(ctx, hx, hy - 4, 2, 6, c);
  }
}

function drawOffhand(ctx, hx, hy, dir, app) {
  const o = app.offhand;
  if (!o || o.style === 'none') return;
  const c = o.color, cl = shade(c, 0.2), cd = shade(c, -0.25);
  switch (o.style) {
    case 'shield':
      ellipse(ctx, hx, hy - 2, 3.6, 4.4, c);
      ellipse(ctx, hx - 0.5, hy - 3, 2.2, 2.6, cl);
      px(ctx, hx - 1, hy - 3, 2, 2, cd);
      break;
    case 'orb':
      ellipse(ctx, hx, hy - 3, 2.6, 2.6, c);
      px(ctx, hx - 1, hy - 4, 1, 1, '#ffffff');
      break;
    case 'torch':
      px(ctx, hx, hy - 5, 2, 7, '#5a3a22');
      ellipse(ctx, hx + 1, hy - 7, 2, 2.6, '#ff9a3c');
      ellipse(ctx, hx + 1, hy - 7.5, 1, 1.4, '#ffe9a8');
      break;
    case 'book':
      px(ctx, hx - 2, hy - 3, 5, 4, c);
      px(ctx, hx - 2, hy - 3, 5, 1, cl);
      break;
    default: break;
  }
}

function drawMarkings(ctx, cx, top, bot, app) {
  if (!app.markings || app.markings === 'none') return;
  const c = shade(app.fur, app.markingsLight ? 0.3 : -0.3);
  switch (app.markings) {
    case 'stripes':
      for (let y = top + 2; y < bot; y += 3) px(ctx, cx - 4, y, 8, 1, c);
      break;
    case 'spots':
      ellipse(ctx, cx - 3, top + 4, 1.6, 1.4, c);
      ellipse(ctx, cx + 2, top + 7, 2, 1.6, c);
      break;
    case 'runes':
      px(ctx, cx - 1, top + 3, 2, 2, c);
      px(ctx, cx - 3, top + 6, 1, 3, c);
      px(ctx, cx + 2, top + 6, 1, 3, c);
      break;
    default: break;
  }
}

// ---------------------------------------------------------------------------
//  Frame composition
// ---------------------------------------------------------------------------

function drawCharacterFrame(ctx, app, dir, state, f) {
  const pose = poseFor(state, f, dir);
  pose.state = state;
  const rng = new RNG(app.key + dir + state + f);

  const cx = ANCHOR_X;
  const feet = ANCHOR_Y;
  const build = app.build ?? 1;
  const bodyBot = feet - 5;
  const bodyTop = bodyBot - Math.round(12 * build) + Math.round(pose.bodyY);
  const headY = bodyTop - 5 + Math.round(pose.headY);
  const lean = Math.round(pose.lean);

  ctx.save();
  ctx.globalAlpha = pose.alpha;
  if (pose.rot) { ctx.translate(cx, feet); ctx.rotate(pose.rot); ctx.translate(-cx, -feet); }

  const drawSide = dir === 'left' || dir === 'right';
  const bodyX = cx + lean;

  // --- behind layers
  drawCape(ctx, bodyX, bodyTop - 1, bodyBot + 2, dir, app, pose);
  if (dir === 'up' && app.weapon.style !== 'none') {
    drawWeapon(ctx, bodyX + 5, bodyBot - 3 + Math.round(pose.armLift), dir, app, pose);
  }

  // --- legs
  if (!pose.hideLegs) {
    const legTop = bodyBot - 1;
    const legLen = feet - legTop;
    if (drawSide) {
      drawLeg(ctx, bodyX - 2 + Math.round(pose.legB * 0.5), legTop + Math.abs(Math.round(pose.legB * 0.25)), legLen, shade(app.fur, -0.2), app.boots.color);
      drawLeg(ctx, bodyX - 1 + Math.round(pose.legA * 0.5), legTop + Math.abs(Math.round(pose.legA * 0.25)), legLen, app.fur, app.boots.color);
    } else {
      drawLeg(ctx, bodyX - 4 + Math.round(pose.legA * 0.4), legTop, legLen, app.fur, app.boots.color);
      drawLeg(ctx, bodyX + 1 + Math.round(pose.legB * 0.4), legTop, legLen, app.fur, app.boots.color);
    }
  } else {
    px(ctx, bodyX - 4, feet - 3, 9, 3, shade(app.fur, -0.24));
  }

  // --- torso
  const outfit = app.outfit;
  const torsoBase = outfit.style === 'bare' ? app.fur : outfit.color;
  const wTop = outfit.style === 'cloak' ? 9 : 8;
  const wBot = outfit.style === 'cloak' || outfit.style === 'robe' ? 14 : 10;
  drawTorso(ctx, bodyX, bodyTop, bodyBot + (outfit.style === 'cloak' ? 3 : 0), wTop * build, wBot * build, torsoBase, {
    belt: outfit.style !== 'bare' && outfit.style !== 'cloak' ? outfit.accent : null,
    trim: outfit.style === 'cloak' || outfit.style === 'robe' ? shade(torsoBase, -0.3) : null,
    plate: outfit.style === 'armor',
  });
  if (outfit.style === 'bare' || outfit.style === 'tunic') drawMarkings(ctx, bodyX, bodyTop, bodyBot, app);

  // --- arms
  const armTop = bodyTop + 2;
  const sleeve = outfit.style === 'bare' ? null : shade(torsoBase, -0.06);
  const armLen = 7;
  const liftA = Math.round(pose.armLift);
  if (drawSide) {
    drawArm(ctx, bodyX - 4, armTop + Math.round(pose.armB), armLen, app.fur, sleeve);
  } else {
    drawArm(ctx, bodyX - 6, armTop + Math.round(pose.armA) + (dir === 'up' ? liftA : 0), armLen, app.fur, sleeve);
    drawArm(ctx, bodyX + 4, armTop + Math.round(pose.armB) + liftA, armLen, app.fur, sleeve);
  }

  // --- offhand (drawn on the far hand)
  if (dir !== 'up') {
    const ox = drawSide ? bodyX - 4 : bodyX - 6;
    drawOffhand(ctx, ox + 1, armTop + armLen + Math.round(pose.armA), dir, app);
  }

  // --- head stack
  drawHead(ctx, bodyX, headY, dir, app, pose);
  drawHair(ctx, bodyX, headY, dir, app);
  drawEyes(ctx, bodyX, headY, dir, app, pose);
  drawHorns(ctx, bodyX, headY - 3, dir, app);
  drawHat(ctx, bodyX, headY, dir, app);

  // --- weapon hand (front)
  if (dir !== 'up' && app.weapon.style !== 'none') {
    const hx = drawSide ? (dir === 'right' ? bodyX + 3 : bodyX - 5) : bodyX + 4;
    const hy = armTop + armLen + liftA + Math.round(pose.armB);
    drawWeapon(ctx, hx, hy, dir, app, pose);
  }

  // --- side-facing near arm sits on top of the torso
  if (drawSide) drawArm(ctx, bodyX + 1, armTop + Math.round(pose.armA) + liftA, armLen, app.fur, sleeve);

  ctx.restore();
}

// ---------------------------------------------------------------------------
//  Cache
// ---------------------------------------------------------------------------

const frameCache = new Map();   // key -> canvas
const MAX_FRAMES = 2400;        // ~ 30 distinct appearances fully animated

function cacheKey(app, dir, state, f) { return `${app.key}|${dir}|${state}|${f}`; }

export function getFrame(app, dir = 'down', state = 'idle', f = 0) {
  const S = STATES[state] || STATES.idle;
  f = ((f % S.frames) + S.frames) % S.frames;

  // left is a mirror of right — halves the bake cost
  const bakeDir = dir === 'left' ? 'right' : dir;
  const key = cacheKey(app, bakeDir, state, f);
  let c = frameCache.get(key);
  if (!c) {
    const raw = makeCanvas(FRAME_W, FRAME_H);
    const rctx = raw.getContext('2d');
    rctx.imageSmoothingEnabled = false;
    drawCharacterFrame(rctx, app, bakeDir, state, f);
    c = outlined(raw, app.outline || OUTLINE, 0);
    if (frameCache.size > MAX_FRAMES) frameCache.clear();
    frameCache.set(key, c);
  }
  if (dir === 'left') {
    const mkey = key + '|m';
    let m = frameCache.get(mkey);
    if (!m) { m = mirrored(c); frameCache.set(mkey, m); }
    return m;
  }
  return c;
}

export function clearSpriteCache() { frameCache.clear(); }

/**
 * Draw a character at world position. `x` is the entity centre, `y` its feet.
 */
export function drawCharacter(ctx, app, x, y, dir, state, frame, opts = {}) {
  const img = getFrame(app, dir, state, frame);
  const dx = Math.round(x - ANCHOR_X);
  const dy = Math.round(y - ANCHOR_Y);
  if (opts.alpha != null && opts.alpha < 1) { ctx.save(); ctx.globalAlpha = opts.alpha; }
  ctx.drawImage(img, dx, dy);
  if (opts.flash) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = opts.flash;
    ctx.drawImage(tintCache(img, opts.flashColor || '#ffffff'), dx, dy);
    ctx.restore();
  }
  if (opts.alpha != null && opts.alpha < 1) ctx.restore();
}

const tintMap = new WeakMap();
function tintCache(img, color) {
  let m = tintMap.get(img);
  if (!m) { m = new Map(); tintMap.set(img, m); }
  let c = m.get(color);
  if (!c) {
    c = makeCanvas(img.width, img.height);
    const x = c.getContext('2d');
    x.imageSmoothingEnabled = false;
    x.drawImage(img, 0, 0);
    x.globalCompositeOperation = 'source-in';
    x.fillStyle = color;
    x.fillRect(0, 0, c.width, c.height);
    m.set(color, c);
  }
  return c;
}

// ---------------------------------------------------------------------------
//  Portrait (HUD / profile) — bust framing of the same appearance
// ---------------------------------------------------------------------------
export function drawPortrait(canvas, app, opts = {}) {
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const el = elementOf(app.aura);
  // subtle elemental backdrop so the portrait reads as "your power"
  const g = ctx.createLinearGradient(0, 0, 0, canvas.height);
  g.addColorStop(0, mix('#0e131d', el.main, 0.22));
  g.addColorStop(1, '#0b0e14');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const src = getFrame(app, opts.dir || 'down', opts.state || 'idle', opts.frame || 0);
  const scale = opts.scale || Math.max(1, Math.floor(canvas.width / 16));
  // frame the head+shoulders
  const sw = 20, sh = 18, sx = (FRAME_W - sw) / 2, sy = 2;
  ctx.drawImage(src, sx, sy, sw, sh,
    Math.round((canvas.width - sw * scale) / 2), Math.round((canvas.height - sh * scale) / 2),
    sw * scale, sh * scale);
}

/** Full-body render for cards, previews and profiles. */
export function drawCharacterCard(canvas, app, opts = {}) {
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const src = getFrame(app, opts.dir || 'down', opts.state || 'idle', opts.frame || 0);
  const scale = opts.scale || Math.max(1, Math.floor(Math.min(canvas.width / FRAME_W, canvas.height / FRAME_H)));
  ctx.drawImage(src,
    Math.round((canvas.width - FRAME_W * scale) / 2),
    Math.round((canvas.height - FRAME_H * scale) / 2),
    FRAME_W * scale, FRAME_H * scale);
}

export function appearanceKey(app) {
  const parts = [
    app.fur, app.snout, app.build, app.markings,
    app.eyes.style, app.eyes.color,
    app.horns.style, app.horns.color, app.horns.size,
    app.hair.style, app.hair.color,
    app.outfit.style, app.outfit.color, app.outfit.accent,
    app.hat.style, app.hat.color,
    app.cape.style, app.cape.color,
    app.weapon.style, app.weapon.color,
    app.offhand.style, app.offhand.color,
    app.boots.color, app.aura,
  ].join(':');
  return 'a' + hashStr(parts).toString(36);
}
