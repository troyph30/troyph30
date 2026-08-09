// Low-level pixel drawing helpers shared by sprite baking and world generation.

import { makeCanvas } from '../core/engine.js';
import { OUTLINE, withAlpha } from './palette.js';

/** Filled rect, integer-snapped. */
export function px(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
}

/** Pixel-perfect filled ellipse (midpoint scanlines, no anti-aliasing). */
export function ellipse(ctx, cx, cy, rx, ry, color) {
  ctx.fillStyle = color;
  rx = Math.max(0.5, rx); ry = Math.max(0.5, ry);
  const y0 = Math.round(cy - ry), y1 = Math.round(cy + ry);
  for (let y = y0; y <= y1; y++) {
    const dy = (y + 0.5 - cy) / ry;
    const s = 1 - dy * dy;
    if (s <= 0) continue;
    const half = rx * Math.sqrt(s);
    const xa = Math.round(cx - half), xb = Math.round(cx + half);
    if (xb > xa) ctx.fillRect(xa, y, xb - xa, 1);
  }
}

export function circle(ctx, cx, cy, r, color) { ellipse(ctx, cx, cy, r, r, color); }

/** Soft ground shadow — one of the biggest "this looks like a real game" wins. */
export function groundShadow(ctx, cx, cy, rx, ry, alpha = 0.28) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ellipse(ctx, cx, cy, rx, ry, '#000000');
  ctx.globalAlpha = alpha * 0.55;
  ellipse(ctx, cx, cy, rx * 1.28, ry * 1.25, '#000000');
  ctx.restore();
}

/** Bresenham-ish 1px line. */
export function line(ctx, x0, y0, x1, y1, color, w = 1) {
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0), sx = x0 < x1 ? 1 : -1;
  const dy = -Math.abs(y1 - y0), sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  ctx.fillStyle = color;
  for (;;) {
    ctx.fillRect(x0, y0, w, w);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
}

/**
 * Adds a hard 1px outline around every opaque cluster, the way the reference art
 * treats foliage and characters. Returns a NEW canvas padded by `pad`.
 */
export function outlined(src, color = OUTLINE, pad = 1) {
  const out = makeCanvas(src.width + pad * 2, src.height + pad * 2);
  const octx = out.getContext('2d');
  octx.imageSmoothingEnabled = false;
  octx.drawImage(src, pad, pad);

  const w = out.width, h = out.height;
  const img = octx.getImageData(0, 0, w, h);
  const d = img.data;
  const alphaAt = (x, y) => (x < 0 || y < 0 || x >= w || y >= h) ? 0 : d[(y * w + x) * 4 + 3];
  const c = parseInt(color.slice(1), 16);
  const cr = (c >> 16) & 255, cg = (c >> 8) & 255, cb = c & 255;
  const targets = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (alphaAt(x, y) > 8) continue;
      if (alphaAt(x - 1, y) > 128 || alphaAt(x + 1, y) > 128 ||
          alphaAt(x, y - 1) > 128 || alphaAt(x, y + 1) > 128) targets.push((y * w + x) * 4);
    }
  }
  for (const i of targets) { d[i] = cr; d[i + 1] = cg; d[i + 2] = cb; d[i + 3] = 255; }
  octx.putImageData(img, 0, 0);
  return out;
}

/** Recolours every opaque pixel — used for hit flashes and silhouettes. */
export function tinted(src, color, alpha = 1) {
  const c = makeCanvas(src.width, src.height);
  const x = c.getContext('2d');
  x.imageSmoothingEnabled = false;
  x.drawImage(src, 0, 0);
  x.globalCompositeOperation = 'source-atop';
  x.globalAlpha = alpha;
  x.fillStyle = color;
  x.fillRect(0, 0, c.width, c.height);
  return c;
}

/** Horizontal mirror — left/right facings are one bake, flipped. */
export function mirrored(src) {
  const c = makeCanvas(src.width, src.height);
  const x = c.getContext('2d');
  x.imageSmoothingEnabled = false;
  x.translate(src.width, 0);
  x.scale(-1, 1);
  x.drawImage(src, 0, 0);
  return c;
}

/**
 * Layered organic canopy blob — the signature look of the reference forest:
 * dark base mass, mid body, a couple of lit tufts, all under one outline.
 */
export function canopyBlob(ctx, cx, cy, r, pal, rng, lobes = 5) {
  const parts = [];
  for (let i = 0; i < lobes; i++) {
    const a = (i / lobes) * Math.PI * 2 + rng.range(-0.3, 0.3);
    const d = r * rng.range(0.28, 0.55);
    parts.push({ x: cx + Math.cos(a) * d, y: cy + Math.sin(a) * d * 0.8, r: r * rng.range(0.44, 0.62) });
  }
  parts.push({ x: cx, y: cy, r: r * 0.72 });
  for (const p of parts) ellipse(ctx, p.x, p.y + 1, p.r, p.r * 0.86, pal.dark);
  for (const p of parts) ellipse(ctx, p.x, p.y - 0.5, p.r * 0.92, p.r * 0.78, pal.mid);
  // Light comes from the upper-left in this world.
  for (const p of parts) {
    if (rng.bool(0.62)) ellipse(ctx, p.x - p.r * 0.24, p.y - p.r * 0.34, p.r * 0.5, p.r * 0.38, pal.light);
  }
  for (let i = 0; i < lobes; i++) {
    const p = parts[i];
    if (rng.bool(0.4)) ellipse(ctx, p.x - p.r * 0.3, p.y - p.r * 0.45, p.r * 0.24, p.r * 0.18, pal.tuft);
  }
}

/** Noise speckles for terrain texture. */
export function speckle(ctx, x, y, w, h, colors, rng, density = 0.10) {
  const n = Math.floor(w * h * density);
  for (let i = 0; i < n; i++) {
    const sx = x + Math.floor(rng.float() * w);
    const sy = y + Math.floor(rng.float() * h);
    ctx.fillStyle = colors[Math.floor(rng.float() * colors.length)];
    ctx.fillRect(sx, sy, 1, 1);
  }
}

/** Vertical gradient made of hard bands — keeps the pixel look. */
export function bandGradient(ctx, x, y, w, h, top, bottom, steps = 6) {
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1);
    const r0 = parseInt(top.slice(1), 16), r1 = parseInt(bottom.slice(1), 16);
    const r = Math.round((((r0 >> 16) & 255) * (1 - t)) + (((r1 >> 16) & 255) * t));
    const g = Math.round((((r0 >> 8) & 255) * (1 - t)) + (((r1 >> 8) & 255) * t));
    const b = Math.round(((r0 & 255) * (1 - t)) + ((r1 & 255) * t));
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(x, Math.round(y + (h * i) / steps), w, Math.ceil(h / steps));
  }
}

/** Glow disc used behind auras, legendary items and boss telegraphs. */
export function glow(ctx, cx, cy, r, color, alpha = 0.35) {
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
  g.addColorStop(0, withAlpha(color, alpha));
  g.addColorStop(0.55, withAlpha(color, alpha * 0.4));
  g.addColorStop(1, withAlpha(color, 0));
  ctx.fillStyle = g;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
}

/** 9-slice-ish pixel frame for in-world panels (speech bubbles, signs). */
export function pixelBox(ctx, x, y, w, h, fill = 'rgba(10,13,20,0.92)', edge = '#e8ecf5') {
  x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h);
  px(ctx, x, y, w, h, fill);
  px(ctx, x, y, w, 1, edge); px(ctx, x, y + h - 1, w, 1, edge);
  px(ctx, x, y, 1, h, edge); px(ctx, x + w - 1, y, 1, h, edge);
  // clipped corners read as pixel-art rounding
  ctx.clearRect(x, y, 1, 1); ctx.clearRect(x + w - 1, y, 1, 1);
  ctx.clearRect(x, y + h - 1, 1, 1); ctx.clearRect(x + w - 1, y + h - 1, 1, 1);
}
