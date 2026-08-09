// ============================================================================
//  TILE + PROP SPRITE BAKERY
// ============================================================================
//  Everything the world is built from is generated once into small canvases and
//  reused. No external art assets, no network requests, pixel-perfect at any zoom.
// ============================================================================

import { makeCanvas } from '../core/engine.js';
import { px, ellipse, line, outlined, canopyBlob, speckle, groundShadow } from '../render/pixel.js';
import { TERRAIN, FOLIAGE, shade, mix, OUTLINE } from '../render/palette.js';
import { RNG } from '../core/rng.js';

export const TILE = 16;

const tileCache = new Map();
const propCache = new Map();

// ---------------------------------------------------------------------------
//  Terrain
// ---------------------------------------------------------------------------

const TILE_RECIPES = {
  grass:    { base: TERRAIN.grass,     speck: TERRAIN.grassDark, blades: true },
  grassdark:{ base: TERRAIN.grassDark, speck: TERRAIN.grass,     blades: true },
  lush:     { base: TERRAIN.grassLush, speck: TERRAIN.grass,     blades: true },
  dirt:     { base: TERRAIN.dirt,      speck: TERRAIN.path },
  path:     { base: TERRAIN.path,      speck: TERRAIN.dirt,      pebbles: true },
  sand:     { base: TERRAIN.sand,      speck: TERRAIN.dirt },
  stone:    { base: TERRAIN.stone,     speck: TERRAIN.stoneDark, cracks: true },
  stonedark:{ base: TERRAIN.stoneDark, speck: TERRAIN.stone,     cracks: true },
  cave:     { base: TERRAIN.cave,      speck: TERRAIN.stoneDark, cracks: true },
  snow:     { base: TERRAIN.snow,      speck: TERRAIN.ice },
  ice:      { base: TERRAIN.ice,       speck: TERRAIN.snow },
  ash:      { base: TERRAIN.ash,       speck: TERRAIN.stoneDark },
  void:     { base: TERRAIN.void,      speck: ['#3b3255', '#1a1626'] },
  planks:   { base: TERRAIN.planks,    speck: TERRAIN.wood,      planks: true },
  water:    { base: TERRAIN.water,     speck: TERRAIN.waterDeep, animated: true },
  lava:     { base: TERRAIN.lava,      speck: ['#ff9a3c', '#8a2410'], animated: true },
};

export const VARIANTS = 6;

export function getTile(type, variant = 0, phase = 0) {
  const recipe = TILE_RECIPES[type] || TILE_RECIPES.grass;
  const key = `${type}:${variant}:${recipe.animated ? phase : 0}`;
  let c = tileCache.get(key);
  if (c) return c;

  c = makeCanvas(TILE, TILE);
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const rng = new RNG(`${type}${variant}`);

  ctx.fillStyle = recipe.base[0];
  ctx.fillRect(0, 0, TILE, TILE);
  // large soft patches so big fields do not look like a grid
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = recipe.base[rng.int(0, recipe.base.length - 1)];
    ellipse(ctx, rng.range(0, TILE), rng.range(0, TILE), rng.range(3, 7), rng.range(2, 5), ctx.fillStyle);
  }
  speckle(ctx, 0, 0, TILE, TILE, recipe.speck, rng, 0.06);

  if (recipe.blades) {
    for (let i = 0; i < 4; i++) {
      const x = rng.int(1, TILE - 2), y = rng.int(2, TILE - 2);
      const col = shade(recipe.base[0], rng.bool() ? 0.12 : -0.14);
      px(ctx, x, y - 1, 1, 2, col);
    }
  }
  if (recipe.pebbles) {
    for (let i = 0; i < 3; i++) px(ctx, rng.int(1, TILE - 3), rng.int(1, TILE - 3), rng.int(1, 2), 1, shade(recipe.base[0], -0.2));
  }
  if (recipe.cracks) {
    const x0 = rng.int(2, TILE - 3), y0 = rng.int(2, TILE - 3);
    line(ctx, x0, y0, x0 + rng.int(-4, 4), y0 + rng.int(-4, 4), shade(recipe.base[0], -0.22));
  }
  if (recipe.planks) {
    for (let y = 0; y < TILE; y += 4) px(ctx, 0, y, TILE, 1, shade(recipe.base[0], -0.22));
    px(ctx, variant % 2 ? 5 : 11, 0, 1, TILE, shade(recipe.base[0], -0.16));
  }
  if (type === 'water') {
    const off = phase * 2;
    for (let i = 0; i < 3; i++) {
      const y = (rng.int(0, TILE - 1) + off) % TILE;
      px(ctx, rng.int(0, TILE - 5), y, rng.int(3, 6), 1, shade(TERRAIN.water[0], 0.22));
    }
  }
  if (type === 'lava') {
    const off = phase;
    for (let i = 0; i < 4; i++) {
      const y = (rng.int(0, TILE - 1) + off * 3) % TILE;
      px(ctx, rng.int(0, TILE - 4), y, rng.int(2, 5), 1, '#ff9a3c');
    }
  }

  tileCache.set(key, c);
  return c;
}

// ---------------------------------------------------------------------------
//  Trees — the signature prop: layered canopy, outline, trunk, shadow.
// ---------------------------------------------------------------------------

/**
 * @returns {{canvas:HTMLCanvasElement, ax:number, ay:number, r:number}}
 *          ax/ay is the anchor (trunk base) inside the canvas.
 */
export function getTree(foliageKey = 'forest', size = 1, variant = 0) {
  const key = `tree:${foliageKey}:${size}:${variant}`;
  let p = propCache.get(key);
  if (p) return p;

  const pal = FOLIAGE[foliageKey] || FOLIAGE.forest;
  const rng = new RNG(key);
  const r = Math.round(23 * size);            // canopy radius
  const trunkH = Math.round(19 * size);
  const w = r * 3 + 8, h = r * 2 + trunkH + 12;
  const raw = makeCanvas(w, h);
  const ctx = raw.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  const cx = w / 2, baseY = h - 4;

  // trunk
  const tw = Math.max(3, Math.round(r * 0.34));
  const trunkTop = baseY - trunkH;
  const bark = mix(TERRAIN.wood[0], pal.dark, 0.18);
  for (let y = 0; y < trunkH; y++) {
    const t = y / trunkH;
    const ww = tw + Math.round(t * t * tw * 1.2);
    px(ctx, cx - ww / 2, trunkTop + y, ww, 1, bark);
    px(ctx, cx - ww / 2, trunkTop + y, 1, 1, shade(bark, 0.16));
    px(ctx, cx + ww / 2 - 1, trunkTop + y, 1, 1, shade(bark, -0.2));
  }
  // roots
  px(ctx, cx - tw, baseY - 3, 2, 3, shade(bark, -0.15));
  px(ctx, cx + tw - 1, baseY - 3, 2, 3, shade(bark, -0.15));
  // a branch or two
  if (size > 0.8) {
    line(ctx, cx, trunkTop + 4, cx - r * 0.5, trunkTop - 2, bark, 2);
    line(ctx, cx, trunkTop + 8, cx + r * 0.55, trunkTop + 1, bark, 2);
  }

  // canopy — several overlapping blobs, drawn back to front
  const cy = trunkTop - r * 0.35;
  canopyBlob(ctx, cx, cy, r, pal, rng, 5 + (variant % 3));
  if (size > 0.9) canopyBlob(ctx, cx - r * 0.5, cy + r * 0.18, r * 0.62, pal, rng, 4);
  if (size > 0.9) canopyBlob(ctx, cx + r * 0.55, cy + r * 0.1, r * 0.58, pal, rng, 4);

  const canvas = outlined(raw, pal.edge, 1);
  p = { canvas, ax: cx + 1, ay: baseY + 1, r, h: canvas.height, shadowR: r * 0.8 };
  propCache.set(key, p);
  return p;
}

export function getPine(foliageKey = 'pine', size = 1, variant = 0) {
  const key = `pine:${foliageKey}:${size}:${variant}`;
  let p = propCache.get(key);
  if (p) return p;
  const pal = FOLIAGE[foliageKey] || FOLIAGE.pine;
  const rng = new RNG(key);
  const H = Math.round(62 * size), W = Math.round(34 * size);
  const raw = makeCanvas(W + 8, H + 8);
  const ctx = raw.getContext('2d');
  const cx = (W + 8) / 2, baseY = H + 4;
  px(ctx, cx - 2, baseY - 8, 4, 8, TERRAIN.wood[1]);
  const tiers = 4;
  for (let i = 0; i < tiers; i++) {
    const t = i / tiers;
    const yy = baseY - 8 - t * (H - 12);
    const ww = (W / 2) * (1 - t * 0.72);
    for (let k = 0; k < 8; k++) {
      const y2 = yy - k;
      const w2 = ww * (1 - k / 9);
      ctx.fillStyle = k < 2 ? pal.dark : k < 5 ? pal.mid : pal.light;
      ctx.fillRect(Math.round(cx - w2), Math.round(y2), Math.round(w2 * 2), 1);
    }
    if (rng.bool(0.6)) px(ctx, cx - ww * 0.5, yy - 6, 2, 1, pal.tuft);
  }
  const canvas = outlined(raw, pal.edge, 1);
  p = { canvas, ax: cx + 1, ay: baseY + 1, r: W / 2, shadowR: W * 0.3 };
  propCache.set(key, p);
  return p;
}

export function getDeadTree(variant = 0) {
  const key = `dead:${variant}`;
  let p = propCache.get(key);
  if (p) return p;
  const rng = new RNG(key);
  const W = 34, H = 46;
  const raw = makeCanvas(W, H);
  const ctx = raw.getContext('2d');
  const cx = W / 2, baseY = H - 3;
  const bark = '#4a4238';
  for (let y = 0; y < 26; y++) px(ctx, cx - 2 + Math.round(Math.sin(y * 0.2) * 1.5), baseY - y, 4, 1, y % 5 === 0 ? shade(bark, 0.12) : bark);
  for (let i = 0; i < 4; i++) {
    const y0 = baseY - 12 - i * 4;
    const dir = i % 2 ? 1 : -1;
    line(ctx, cx, y0, cx + dir * rng.int(6, 12), y0 - rng.int(6, 14), bark, 2);
  }
  const canvas = outlined(raw, '#1c1a15', 1);
  p = { canvas, ax: cx + 1, ay: baseY + 1, r: 8, shadowR: 6 };
  propCache.set(key, p);
  return p;
}

// ---------------------------------------------------------------------------
//  Small props
// ---------------------------------------------------------------------------

export function getRock(size = 1, variant = 0, tone = TERRAIN.stone) {
  const key = `rock:${size}:${variant}:${tone[0]}`;
  let p = propCache.get(key);
  if (p) return p;
  const rng = new RNG(key);
  const R = Math.round(9 * size);
  const raw = makeCanvas(R * 3, R * 2.4);
  const ctx = raw.getContext('2d');
  const cx = R * 1.5, baseY = R * 2.4 - 2;
  ellipse(ctx, cx, baseY - R * 0.55, R, R * 0.7, tone[1]);
  ellipse(ctx, cx - R * 0.2, baseY - R * 0.75, R * 0.78, R * 0.5, tone[0]);
  ellipse(ctx, cx - R * 0.35, baseY - R * 0.9, R * 0.4, R * 0.26, tone[2] || shade(tone[0], 0.15));
  if (rng.bool(0.5)) px(ctx, cx + R * 0.3, baseY - R * 0.5, 2, 1, shade(tone[0], -0.25));
  const canvas = outlined(raw, '#20242a', 1);
  p = { canvas, ax: cx + 1, ay: baseY + 1, r: R * 0.8, shadowR: R * 0.8 };
  propCache.set(key, p);
  return p;
}

export function getBush(foliageKey = 'forest', variant = 0) {
  const key = `bush:${foliageKey}:${variant}`;
  let p = propCache.get(key);
  if (p) return p;
  const pal = FOLIAGE[foliageKey] || FOLIAGE.forest;
  const rng = new RNG(key);
  const R = 14;
  const raw = makeCanvas(R * 3, R * 2.4);
  const ctx = raw.getContext('2d');
  const cx = R * 1.5, baseY = R * 2.4 - 2;
  canopyBlob(ctx, cx, baseY - R * 0.7, R, pal, rng, 4);
  if (rng.bool(0.35)) {
    for (let i = 0; i < 3; i++) px(ctx, cx + rng.int(-6, 6), baseY - R + rng.int(-3, 3), 2, 2, '#d94a5a');
  }
  const canvas = outlined(raw, pal.edge, 1);
  p = { canvas, ax: cx + 1, ay: baseY + 1, r: R * 0.7, shadowR: R * 0.6 };
  propCache.set(key, p);
  return p;
}

export function getFlower(variant = 0) {
  const key = `flower:${variant}`;
  let p = propCache.get(key);
  if (p) return p;
  const colors = ['#e8d24a', '#e86a8a', '#8ad0e8', '#e8e8e8', '#c98ae8'];
  const raw = makeCanvas(8, 10);
  const ctx = raw.getContext('2d');
  const c = colors[variant % colors.length];
  px(ctx, 3, 4, 1, 5, '#3f6b3a');
  px(ctx, 2, 6, 1, 1, '#4f8a44'); px(ctx, 5, 5, 1, 1, '#4f8a44');
  px(ctx, 2, 2, 3, 2, c); px(ctx, 3, 1, 1, 1, c); px(ctx, 3, 4, 1, 1, shade(c, -0.2));
  px(ctx, 3, 2, 1, 1, '#ffffff');
  p = { canvas: raw, ax: 3, ay: 9, r: 2, shadowR: 0 };
  propCache.set(key, p);
  return p;
}

export function getStump(variant = 0) {
  const key = `stump:${variant}`;
  let p = propCache.get(key);
  if (p) return p;
  const raw = makeCanvas(18, 16);
  const ctx = raw.getContext('2d');
  const bark = TERRAIN.wood[1];
  ellipse(ctx, 9, 10, 6, 4, bark);
  ellipse(ctx, 9, 8, 6, 3.4, shade(bark, 0.2));
  ellipse(ctx, 9, 8, 3.6, 2, shade(bark, 0.34));
  ellipse(ctx, 9, 8, 1.6, 0.9, shade(bark, 0.1));
  const canvas = outlined(raw, '#241a12', 1);
  p = { canvas, ax: 10, ay: 15, r: 6, shadowR: 6 };
  propCache.set(key, p);
  return p;
}

export function getCrystal(color = '#8de8ff', size = 1) {
  const key = `crystal:${color}:${size}`;
  let p = propCache.get(key);
  if (p) return p;
  const H = Math.round(20 * size), W = Math.round(14 * size);
  const raw = makeCanvas(W + 6, H + 6);
  const ctx = raw.getContext('2d');
  const cx = (W + 6) / 2, baseY = H + 3;
  for (let i = 0; i < H; i++) {
    const t = i / H;
    const w = Math.max(1, Math.round((W / 2) * (1 - t) * (1 - t * 0.2)));
    px(ctx, cx - w, baseY - i, w * 2, 1, i % 3 === 0 ? shade(color, 0.2) : color);
  }
  px(ctx, cx - 2, baseY - H + 3, 1, Math.round(H * 0.6), shade(color, 0.4));
  px(ctx, cx + 2, baseY - 4, Math.round(W * 0.2), 4, shade(color, -0.25));
  const canvas = outlined(raw, '#1a2430', 1);
  p = { canvas, ax: cx + 1, ay: baseY + 1, r: W / 2, shadowR: W * 0.35, glow: color };
  propCache.set(key, p);
  return p;
}

// ---------------------------------------------------------------------------
//  Buildings
// ---------------------------------------------------------------------------

/** Village building. `kind` picks the roof colour and the sign. */
export function getBuilding(kind = 'house', wTiles = 4, hTiles = 3, variant = 0) {
  const key = `bld:${kind}:${wTiles}:${hTiles}:${variant}`;
  let p = propCache.get(key);
  if (p) return p;

  const ROOFS = {
    house: '#8d4a3a', shop: '#3f6b8a', forge: '#5e4a3a', inn: '#8a6a2a',
    bank: '#5a5a6b', temple: '#c9c2b0', hall: '#6b3a5a', stall: '#7a5533',
  };
  const roofC = ROOFS[kind] || ROOFS.house;
  const wallC = '#b09a72';
  const W = wTiles * TILE, wallH = hTiles * TILE, roofH = Math.round(W * 0.36);
  const H = wallH + roofH + 6;
  const raw = makeCanvas(W + 12, H + 6);
  const ctx = raw.getContext('2d');
  const x0 = 6, yWall = roofH + 2, baseY = yWall + wallH;

  // walls
  px(ctx, x0, yWall, W, wallH, wallC);
  px(ctx, x0, yWall, 2, wallH, shade(wallC, 0.12));
  px(ctx, x0 + W - 2, yWall, 2, wallH, shade(wallC, -0.16));
  for (let y = yWall; y < baseY; y += 6) px(ctx, x0, y, W, 1, shade(wallC, -0.07));
  // stone footing
  px(ctx, x0, baseY - 6, W, 6, '#7b7266');
  for (let x = x0; x < x0 + W; x += 7) px(ctx, x, baseY - 6, 1, 6, shade('#7b7266', -0.18));

  // roof — stepped, overhanging
  for (let i = 0; i < roofH; i++) {
    const t = i / roofH;
    const w = W + 10 - Math.round(t * (W * 0.52));
    const xx = x0 + (W - w) / 2 + 5;
    ctx.fillStyle = i % 4 === 0 ? shade(roofC, -0.14) : (i < 3 ? shade(roofC, 0.18) : roofC);
    ctx.fillRect(Math.round(xx - 5), yWall - i, Math.round(w), 1);
  }
  px(ctx, x0 - 5, yWall, W + 10, 2, shade(roofC, -0.3));

  // door
  const dw = 10, dx = x0 + W / 2 - dw / 2;
  px(ctx, dx, baseY - 18, dw, 18, '#5a3a22');
  px(ctx, dx + 1, baseY - 17, dw - 2, 16, '#6b482c');
  px(ctx, dx + dw - 3, baseY - 10, 1, 1, '#e8c45a');
  px(ctx, dx - 1, baseY - 19, dw + 2, 1, shade(wallC, -0.3));

  // windows
  const winY = yWall + 6;
  for (const wx of [x0 + 5, x0 + W - 13]) {
    if (W < 60) continue;
    px(ctx, wx, winY, 8, 8, '#2b3a4a');
    px(ctx, wx + 1, winY + 1, 6, 6, '#7fb4d0');
    px(ctx, wx + 1, winY + 1, 3, 3, '#a8d4e8');
    px(ctx, wx + 4, winY, 1, 8, '#5a4a3a');
    px(ctx, wx, winY + 4, 8, 1, '#5a4a3a');
  }
  // chimney / sign post
  if (kind === 'forge') { px(ctx, x0 + W - 16, 2, 8, roofH, '#6b5a4a'); px(ctx, x0 + W - 17, 0, 10, 3, '#4a4038'); }

  const canvas = outlined(raw, '#2a2119', 1);
  p = {
    canvas, ax: (W + 12) / 2 + 1, ay: baseY + 1,
    collide: { w: W, h: Math.min(wallH, 26) },
    doorX: 0, doorY: 0,
  };
  propCache.set(key, p);
  return p;
}

export function getFence(variant = 0) {
  const key = `fence:${variant}`;
  let p = propCache.get(key);
  if (p) return p;
  const raw = makeCanvas(TILE, 18);
  const ctx = raw.getContext('2d');
  const wood = TERRAIN.wood[0];
  px(ctx, 2, 4, 3, 14, wood); px(ctx, 11, 4, 3, 14, wood);
  px(ctx, 0, 7, TILE, 2, shade(wood, 0.12));
  px(ctx, 0, 12, TILE, 2, shade(wood, -0.1));
  const canvas = outlined(raw, '#2a2119', 1);
  p = { canvas, ax: TILE / 2 + 1, ay: 18, r: 8, shadowR: 0 };
  propCache.set(key, p);
  return p;
}

export function getSign(variant = 0) {
  const key = `sign:${variant}`;
  let p = propCache.get(key);
  if (p) return p;
  const raw = makeCanvas(20, 22);
  const ctx = raw.getContext('2d');
  px(ctx, 9, 10, 2, 12, '#5a3a22');
  px(ctx, 2, 3, 16, 9, '#8a6a3a');
  px(ctx, 3, 4, 14, 7, '#a8834a');
  for (let i = 0; i < 3; i++) px(ctx, 5, 6 + i * 2, 10 - i * 2, 1, '#6b4526');
  const canvas = outlined(raw, '#2a2119', 1);
  p = { canvas, ax: 11, ay: 22, r: 6, shadowR: 5 };
  propCache.set(key, p);
  return p;
}

export function getChest(type = 'WOODEN', open = false) {
  const key = `chest:${type}:${open}`;
  let p = propCache.get(key);
  if (p) return p;
  const COLORS = { WOODEN: '#7a5533', SILVER: '#a8b0bd', GOLDEN: '#d8a83a', MYTHIC: '#c04aa8' };
  const c = COLORS[type] || COLORS.WOODEN;
  const raw = makeCanvas(22, 22);
  const ctx = raw.getContext('2d');
  const band = shade(c, -0.35), lite = shade(c, 0.2);
  px(ctx, 3, 12, 16, 8, c);
  px(ctx, 3, 12, 16, 2, lite);
  px(ctx, 3, 18, 16, 2, band);
  if (open) {
    px(ctx, 3, 4, 16, 5, shade(c, -0.15));
    px(ctx, 4, 5, 14, 3, band);
    px(ctx, 5, 13, 12, 4, '#e8c45a');
    px(ctx, 6, 14, 3, 2, '#fff3b0');
  } else {
    px(ctx, 3, 6, 16, 7, c);
    px(ctx, 3, 6, 16, 2, lite);
    px(ctx, 10, 10, 3, 5, band);
    px(ctx, 11, 11, 1, 2, '#ffe9a8');
  }
  px(ctx, 3, 12, 16, 1, band);
  const canvas = outlined(raw, '#241a12', 1);
  p = { canvas, ax: 11, ay: 21, r: 8, shadowR: 8 };
  propCache.set(key, p);
  return p;
}

export function getCampfire(frame = 0) {
  const key = `fire:${frame}`;
  let p = propCache.get(key);
  if (p) return p;
  const raw = makeCanvas(20, 22);
  const ctx = raw.getContext('2d');
  // logs
  px(ctx, 3, 15, 14, 3, '#5a3a22');
  px(ctx, 5, 13, 10, 3, '#6b482c');
  const f = frame % 4;
  const h = 8 + (f % 2 ? 1 : 0);
  ellipse(ctx, 10, 14 - h * 0.4, 4 - (f % 2) * 0.4, h * 0.55, '#ff7a34');
  ellipse(ctx, 10 + (f === 1 ? 1 : f === 3 ? -1 : 0), 13 - h * 0.5, 2.4, h * 0.42, '#ffb15a');
  ellipse(ctx, 10, 12 - h * 0.5, 1.2, h * 0.28, '#ffe9a8');
  const canvas = outlined(raw, '#241a12', 1);
  p = { canvas, ax: 10, ay: 20, r: 7, shadowR: 7, light: { r: 70, color: '#ff9a3c' } };
  propCache.set(key, p);
  return p;
}

export function getTorch(frame = 0) {
  const key = `torchp:${frame}`;
  let p = propCache.get(key);
  if (p) return p;
  const raw = makeCanvas(12, 30);
  const ctx = raw.getContext('2d');
  px(ctx, 5, 10, 3, 19, '#5a3a22');
  px(ctx, 5, 10, 1, 19, '#6b482c');
  const f = frame % 4;
  ellipse(ctx, 6.5, 7 - (f % 2), 3, 4.5, '#ff7a34');
  ellipse(ctx, 6.5, 6 - (f % 2), 1.8, 3, '#ffd08a');
  const canvas = outlined(raw, '#241a12', 1);
  p = { canvas, ax: 6, ay: 29, r: 4, shadowR: 4, light: { r: 84, color: '#ffb15a' } };
  propCache.set(key, p);
  return p;
}

export function getOre(kind = 'iron') {
  const key = `ore:${kind}`;
  let p = propCache.get(key);
  if (p) return p;
  const COLORS = { iron: '#b8bcc4', crystal: '#8de8ff', ember: '#ff7a34', void: '#9a5cff' };
  const c = COLORS[kind] || COLORS.iron;
  const raw = makeCanvas(24, 20);
  const ctx = raw.getContext('2d');
  ellipse(ctx, 12, 14, 8, 5.5, TERRAIN.stone[1]);
  ellipse(ctx, 11, 12, 6.4, 4, TERRAIN.stone[0]);
  for (const [x, y] of [[9, 11], [14, 13], [12, 9]]) { px(ctx, x, y, 2, 2, c); px(ctx, x, y, 1, 1, shade(c, 0.35)); }
  const canvas = outlined(raw, '#20242a', 1);
  p = { canvas, ax: 12, ay: 19, r: 8, shadowR: 8 };
  propCache.set(key, p);
  return p;
}

export function getPortalArch(color = '#8de8ff') {
  const key = `portal:${color}`;
  let p = propCache.get(key);
  if (p) return p;
  const raw = makeCanvas(44, 48);
  const ctx = raw.getContext('2d');
  const stone = '#6a6f78';
  for (let i = 0; i < 40; i++) {
    const a = Math.PI * (i / 39);
    const x = 22 - Math.cos(a) * 17, y = 42 - Math.sin(a) * 32;
    px(ctx, x - 2, y - 2, 5, 5, i % 5 === 0 ? shade(stone, -0.2) : stone);
  }
  px(ctx, 2, 40, 8, 8, stone); px(ctx, 34, 40, 8, 8, stone);
  const canvas = outlined(raw, '#20242a', 1);
  p = { canvas, ax: 22, ay: 47, r: 18, shadowR: 14, glow: color };
  propCache.set(key, p);
  return p;
}

export function clearPropCache() { propCache.clear(); tileCache.clear(); }
