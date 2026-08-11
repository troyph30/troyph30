/**
 * Turns an uploaded NFT into a chibi 8-bit pet sprite.
 *
 * This is a *display style*, not an edit: the original file stays untouched in
 * the save and can be switched back to at any time (Menu → Settings → 8-Bit
 * Pet). Nothing here writes back to storage.
 *
 * The pipeline is deterministic — same NFT in, same sprite out — and keeps the
 * artwork's own colours:
 *
 *   1. Split the subject into head and body using the rig's head line.
 *   2. Recompose at chibi proportions (big head, small body) on a tiny grid.
 *   3. Sample each cell by *dominant colour*, not average, so pixel art stays
 *      punchy instead of turning to mud.
 *   4. Reduce to a small palette taken from the artwork itself.
 *   5. Add a sprite outline, then draw big black eyes and a small smile.
 */

import type { Box } from './rig';

/** Sprite grid. Small enough to read as 8-bit, big enough to keep horns. */
const COLS = 28;
const ROWS = 30;
/** Upscale factor to the canvas the renderer draws from. */
const SCALE = 9;
/** How many colours the sprite is allowed, before eyes and outline. */
const PALETTE_SIZE = 10;

const HEAD_TOP = 1;
const HEAD_BOTTOM = 18; // exclusive
const HEAD_LEFT = 3;
const HEAD_RIGHT = 25; // exclusive
const BODY_TOP = 18;
const BODY_BOTTOM = 28; // exclusive
const BODY_LEFT = 8;
const BODY_RIGHT = 20; // exclusive

interface RGB {
  r: number;
  g: number;
  b: number;
}

type Cell = RGB | null;

export interface ChibiSprite {
  canvas: HTMLCanvasElement;
  subject: Box;
  headLine: number;
  jawLine: number;
  eyes: [Box, Box];
}

const key4 = (r: number, g: number, b: number) => ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
const dist = (a: RGB, b: RGB) =>
  (a.r - b.r) * (a.r - b.r) + (a.g - b.g) * (a.g - b.g) + (a.b - b.b) * (a.b - b.b);

/**
 * Dominant colour of a source rectangle. Buckets by 4 bits per channel, picks
 * the fullest bucket, then averages the true colours inside it.
 */
function dominant(
  data: Uint8ClampedArray,
  width: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): Cell {
  const counts = new Map<number, { n: number; r: number; g: number; b: number }>();
  let opaque = 0;
  let total = 0;

  for (let y = Math.floor(y0); y < Math.ceil(y1); y++) {
    for (let x = Math.floor(x0); x < Math.ceil(x1); x++) {
      total++;
      const i = (y * width + x) * 4;
      if (data[i + 3] < 128) continue;
      opaque++;
      const k = key4(data[i], data[i + 1], data[i + 2]);
      const entry = counts.get(k);
      if (entry) {
        entry.n++;
        entry.r += data[i];
        entry.g += data[i + 1];
        entry.b += data[i + 2];
      } else {
        counts.set(k, { n: 1, r: data[i], g: data[i + 1], b: data[i + 2] });
      }
    }
  }

  // Mostly empty cells stay empty — that's what keeps the silhouette crisp.
  if (!total || opaque / total < 0.34 || !counts.size) return null;

  let best = { n: 0, r: 0, g: 0, b: 0 };
  for (const entry of counts.values()) if (entry.n > best.n) best = entry;
  return {
    r: Math.round(best.r / best.n),
    g: Math.round(best.g / best.n),
    b: Math.round(best.b / best.n),
  };
}

/** Builds a small palette from the sprite's own colours and snaps every cell to it. */
function quantise(cells: Cell[]): RGB[] {
  const counts = new Map<number, { n: number; c: RGB }>();
  for (const cell of cells) {
    if (!cell) continue;
    const k = key4(cell.r, cell.g, cell.b);
    const entry = counts.get(k);
    if (entry) entry.n++;
    else counts.set(k, { n: 1, c: cell });
  }

  const palette = [...counts.values()]
    .sort((a, b) => b.n - a.n)
    .slice(0, PALETTE_SIZE)
    .map((e) => e.c);
  if (!palette.length) return [];

  for (let i = 0; i < cells.length; i++) {
    const cell = cells[i];
    if (!cell) continue;
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let p = 0; p < palette.length; p++) {
      const d = dist(cell, palette[p]);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = p;
      }
    }
    cells[i] = palette[bestIdx];
  }
  return palette;
}

/**
 * Recomposes the artwork at chibi proportions and returns the finished sprite
 * plus the metadata the animation rig needs (subject box, head line, eyes).
 */
export function buildChibi(
  data: Uint8ClampedArray,
  width: number,
  subject: Box,
  headLine: number,
  detectedEyes: [Box, Box] | null,
): ChibiSprite {
  const cells: Cell[] = new Array(COLS * ROWS).fill(null);
  const at = (x: number, y: number) => y * COLS + x;

  // Head and body source regions. A portrait-style PFP often has no real body,
  // so fall back to the bottom slice of the subject.
  const headH = Math.max(4, Math.min(headLine, subject.y + subject.h) - subject.y);
  const headSrc = { x: subject.x, y: subject.y, w: subject.w, h: headH };
  const bodyTopSrc = subject.y + headH;
  const bodyH = Math.max(2, subject.y + subject.h - bodyTopSrc);
  const bodySrc = {
    x: subject.x + subject.w * 0.16,
    y: bodyTopSrc,
    w: subject.w * 0.68,
    h: bodyH,
  };

  const paint = (
    src: { x: number; y: number; w: number; h: number },
    left: number,
    right: number,
    top: number,
    bottom: number,
  ) => {
    const cw = src.w / (right - left);
    const ch = src.h / (bottom - top);
    for (let gy = top; gy < bottom; gy++) {
      for (let gx = left; gx < right; gx++) {
        const sx = src.x + (gx - left) * cw;
        const sy = src.y + (gy - top) * ch;
        cells[at(gx, gy)] = dominant(data, width, sx, sy, sx + cw, sy + ch);
      }
    }
  };

  paint(headSrc, HEAD_LEFT, HEAD_RIGHT, HEAD_TOP, HEAD_BOTTOM);
  paint(bodySrc, BODY_LEFT, BODY_RIGHT, BODY_TOP, BODY_BOTTOM);

  const palette = quantise(cells);

  // Two stubby feet, in the darkest colour the artwork offers.
  const darkest = palette.reduce(
    (acc, c) => (c.r + c.g + c.b < acc.r + acc.g + acc.b ? c : acc),
    palette[0] ?? { r: 40, g: 36, b: 46 },
  );
  if (palette.length) {
    for (const fx of [BODY_LEFT + 1, BODY_RIGHT - 3]) {
      cells[at(fx, BODY_BOTTOM)] = darkest;
      cells[at(fx + 1, BODY_BOTTOM)] = darkest;
    }
  }

  // Sprite outline: one cell of near-black around the whole silhouette.
  const outline: RGB = {
    r: Math.max(8, Math.round(darkest.r * 0.35)),
    g: Math.max(6, Math.round(darkest.g * 0.35)),
    b: Math.max(10, Math.round(darkest.b * 0.4)),
  };
  const filled = cells.map((c) => c !== null);
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      if (filled[at(x, y)]) continue;
      const touches =
        (x > 0 && filled[at(x - 1, y)]) ||
        (x < COLS - 1 && filled[at(x + 1, y)]) ||
        (y > 0 && filled[at(x, y - 1)]) ||
        (y < ROWS - 1 && filled[at(x, y + 1)]);
      if (touches) cells[at(x, y)] = outline;
    }
  }

  // --- Face -----------------------------------------------------------
  // Big black eyes are the whole point of the chibi look. Keep the original
  // spacing when the rig found real eyes, otherwise use friendly defaults.
  const headCentre = (HEAD_LEFT + HEAD_RIGHT) / 2;
  const headWidth = HEAD_RIGHT - HEAD_LEFT;
  let leftEyeX = Math.round(headCentre - headWidth * 0.22) - 1;
  let rightEyeX = Math.round(headCentre + headWidth * 0.22) - 1;
  let eyeY = Math.round(HEAD_TOP + (HEAD_BOTTOM - HEAD_TOP) * 0.48);

  if (detectedEyes) {
    const [l, r] = detectedEyes;
    const relL = (l.x + l.w / 2 - subject.x) / subject.w;
    const relR = (r.x + r.w / 2 - subject.x) / subject.w;
    const relY = (l.y + l.h / 2 - subject.y) / Math.max(1, headH);
    leftEyeX = Math.round(HEAD_LEFT + relL * headWidth) - 1;
    rightEyeX = Math.round(HEAD_LEFT + relR * headWidth) - 1;
    eyeY = Math.round(HEAD_TOP + Math.min(0.72, Math.max(0.3, relY)) * (HEAD_BOTTOM - HEAD_TOP));
  }

  const EYE_W = 4;
  const EYE_H = 5;
  leftEyeX = Math.max(HEAD_LEFT + 1, Math.min(leftEyeX, headCentre - EYE_W - 1));
  rightEyeX = Math.min(HEAD_RIGHT - EYE_W - 1, Math.max(rightEyeX, headCentre + 1));
  eyeY = Math.max(HEAD_TOP + 2, Math.min(eyeY, HEAD_BOTTOM - EYE_H - 3));

  const black: RGB = { r: 24, g: 20, b: 30 };
  const white: RGB = { r: 250, g: 250, b: 255 };
  const eyeBoxes: Box[] = [];

  for (const ex of [leftEyeX, rightEyeX]) {
    for (let y = eyeY; y < eyeY + EYE_H; y++) {
      for (let x = ex; x < ex + EYE_W; x++) {
        if (x < 0 || x >= COLS || y < 0 || y >= ROWS) continue;
        // Knock the corners off so the eye reads as a soft oval, not a block.
        const corner =
          (x === ex || x === ex + EYE_W - 1) && (y === eyeY || y === eyeY + EYE_H - 1);
        if (corner) continue;
        cells[at(x, y)] = black;
      }
    }
    // Two highlights — a big glint and a small one — is the whole difference
    // between a cute eye and a dead one.
    if (ex + 1 < COLS && eyeY + 1 < ROWS) {
      cells[at(ex + 1, eyeY + 1)] = white;
      if (ex + 2 < COLS) cells[at(ex + 2, eyeY + 1)] = white;
      if (eyeY + 3 < ROWS) cells[at(ex + EYE_W - 2, eyeY + 3)] = white;
    }
    eyeBoxes.push({ x: ex, y: eyeY, w: EYE_W, h: EYE_H });
  }

  // A small closed smile below the eyes. Drawn whether or not there was
  // artwork underneath, so every Bull ends up with a friendly face.
  const mouthY = Math.min(ROWS - 2, eyeY + EYE_H + 1);
  const mouthX = Math.round(headCentre) - 2;
  for (let i = 0; i < 4; i++) {
    const x = mouthX + i;
    const y = i === 0 || i === 3 ? mouthY - 1 : mouthY;
    if (x >= 0 && x < COLS && y >= 0 && y < ROWS) cells[at(x, y)] = black;
  }

  // --- Rasterise ------------------------------------------------------
  const canvas = document.createElement('canvas');
  canvas.width = COLS * SCALE;
  canvas.height = ROWS * SCALE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('no 2d context');
  ctx.imageSmoothingEnabled = false;

  let minX = COLS;
  let minY = ROWS;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const cell = cells[at(x, y)];
      if (!cell) continue;
      ctx.fillStyle = `rgb(${cell.r},${cell.g},${cell.b})`;
      ctx.fillRect(x * SCALE, y * SCALE, SCALE, SCALE);
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }

  if (maxX < 0) {
    minX = 0;
    minY = 0;
    maxX = COLS - 1;
    maxY = ROWS - 1;
  }

  return {
    canvas,
    subject: {
      x: minX * SCALE,
      y: minY * SCALE,
      w: (maxX - minX + 1) * SCALE,
      h: (maxY - minY + 1) * SCALE,
    },
    headLine: HEAD_BOTTOM * SCALE,
    jawLine: (eyeY + EYE_H) * SCALE,
    eyes: [
      { x: eyeBoxes[0].x * SCALE, y: eyeBoxes[0].y * SCALE, w: EYE_W * SCALE, h: EYE_H * SCALE },
      { x: eyeBoxes[1].x * SCALE, y: eyeBoxes[1].y * SCALE, w: EYE_W * SCALE, h: EYE_H * SCALE },
    ],
  };
}
