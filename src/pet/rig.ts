/**
 * Turns a flat uploaded NFT into something that can be animated as a character.
 *
 * A PNG/JPG has no bones, so the rig is derived by *analysing* the artwork once:
 * where the subject is, where its head ends, where its eyes are, and what the
 * background is. The source pixels are never edited — the rig only records
 * measurements plus an optional display-time background mask, and the original
 * data URL in the save is left completely untouched.
 */

import { buildChibi } from './chibi';

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PetRig {
  /** Display-resolution copy of the artwork used as the draw source. */
  source: HTMLCanvasElement;
  width: number;
  height: number;
  /** Bounding box of the visible subject inside `source`. */
  subject: Box;
  /** Y coordinate (in source pixels) where the head is judged to end. */
  headLine: number;
  /** Y coordinate where the jaw begins — used for chewing. */
  jawLine: number;
  /** Detected eye boxes, or null when detection wasn't confident. */
  eyes: [Box, Box] | null;
  /** Colour to paint an eyelid with, sampled from just above each eye. */
  lidColor: string;
  /** Darker line drawn across a closed lid. */
  lidShadow: string;
  /** True when the source is small pixel art (draw without smoothing). */
  pixelArt: boolean;
  /** True when a solid background was masked out for display. */
  cutout: boolean;
  /** True when the artwork arrived with an opaque background. */
  opaqueBackground: boolean;
  /** True when the pet is the chibi sprite rather than the original artwork. */
  chibi: boolean;
}

const MAX_RENDER_SIZE = 384;
const ALPHA_THRESHOLD = 24;

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('image decode failed'));
    img.src = src;
  });
}

function colorDistance(
  data: Uint8ClampedArray,
  a: number,
  r: number,
  g: number,
  b: number,
): number {
  return Math.abs(data[a] - r) + Math.abs(data[a + 1] - g) + Math.abs(data[a + 2] - b);
}

/**
 * Flood-fills the background from the four corners so the pet can stand in the
 * device screen instead of inside a coloured rectangle. Connectivity-based, so
 * a colour that also appears inside the character is safe.
 */
function removeBackground(data: Uint8ClampedArray, w: number, h: number): number {
  const seen = new Uint8Array(w * h);
  const stack: number[] = [];
  const corners = [0, w - 1, (h - 1) * w, h * w - 1];

  for (const start of corners) {
    if (seen[start]) continue;
    const si = start * 4;
    if (data[si + 3] < ALPHA_THRESHOLD) continue;
    const r = data[si];
    const g = data[si + 1];
    const b = data[si + 2];
    // Tolerance covers JPEG noise and gentle gradients without eating detail.
    const tolerance = 60;

    stack.push(start);
    seen[start] = 1;
    while (stack.length) {
      const p = stack.pop() as number;
      const idx = p * 4;
      if (data[idx + 3] < ALPHA_THRESHOLD) continue;
      if (colorDistance(data, idx, r, g, b) > tolerance) continue;
      data[idx + 3] = 0;

      const x = p % w;
      const y = (p / w) | 0;
      if (x > 0 && !seen[p - 1]) { seen[p - 1] = 1; stack.push(p - 1); }
      if (x < w - 1 && !seen[p + 1]) { seen[p + 1] = 1; stack.push(p + 1); }
      if (y > 0 && !seen[p - w]) { seen[p - w] = 1; stack.push(p - w); }
      if (y < h - 1 && !seen[p + w]) { seen[p + w] = 1; stack.push(p + w); }
    }
  }

  let cleared = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] === 0) cleared++;
  return cleared / (w * h);
}

function subjectBounds(data: Uint8ClampedArray, w: number, h: number): Box {
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] >= ALPHA_THRESHOLD) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return { x: 0, y: 0, w, h };
  return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
}

interface Blob {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  count: number;
}

/**
 * Finds the eyes by looking for a symmetric pair of regions that *contrast
 * with the face around them* — in either direction. Dark eyes on light fur and
 * bright eyes on a dark head both qualify, which a simple "find dark pixels"
 * pass gets wrong half the time.
 *
 * Deliberately conservative: if the pair isn't convincing we return null and
 * the pet simply doesn't blink, rather than risk painting over the artwork.
 */
function findEyes(data: Uint8ClampedArray, w: number, subject: Box): [Box, Box] | null {
  // Search the middle of the face: below horns/hats, above the muzzle.
  const x0 = Math.floor(subject.x + subject.w * 0.08);
  const x1 = Math.ceil(subject.x + subject.w * 0.92);
  const y0 = Math.floor(subject.y + subject.h * 0.16);
  const y1 = Math.ceil(subject.y + subject.h * 0.62);
  const regionW = x1 - x0;
  const regionH = y1 - y0;
  if (regionW < 8 || regionH < 8) return null;

  // The face's dominant colour is the baseline everything is compared against.
  const histogram = new Map<number, number>();
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = (y * w + x) * 4;
      if (data[i + 3] < 200) continue;
      const key = ((data[i] >> 3) << 10) | ((data[i + 1] >> 3) << 5) | (data[i + 2] >> 3);
      histogram.set(key, (histogram.get(key) ?? 0) + 1);
    }
  }
  if (!histogram.size) return null;
  let dominantKey = 0;
  let dominantCount = 0;
  for (const [key, count] of histogram) {
    if (count > dominantCount) {
      dominantCount = count;
      dominantKey = key;
    }
  }
  const domR = ((dominantKey >> 10) & 31) << 3;
  const domG = ((dominantKey >> 5) & 31) << 3;
  const domB = (dominantKey & 31) << 3;
  const CONTRAST = 120; // sum of channel differences

  const isCandidate = (i: number) =>
    data[i + 3] >= 200 &&
    Math.abs(data[i] - domR) + Math.abs(data[i + 1] - domG) + Math.abs(data[i + 2] - domB) >
      CONTRAST;

  const visited = new Uint8Array(regionW * regionH);
  const blobs: (Blob & { r: number; g: number; b: number })[] = [];
  const stack: number[] = [];
  const subjectArea = subject.w * subject.h;

  for (let ry = 0; ry < regionH; ry++) {
    for (let rx = 0; rx < regionW; rx++) {
      const key = ry * regionW + rx;
      if (visited[key]) continue;
      visited[key] = 1;
      if (!isCandidate(((ry + y0) * w + (rx + x0)) * 4)) continue;

      const blob = { minX: rx, maxX: rx, minY: ry, maxY: ry, count: 0, r: 0, g: 0, b: 0 };
      stack.push(key);
      while (stack.length) {
        const p = stack.pop() as number;
        const px = p % regionW;
        const py = (p / regionW) | 0;
        const pi = ((py + y0) * w + (px + x0)) * 4;
        if (!isCandidate(pi)) continue;

        blob.count++;
        blob.r += data[pi];
        blob.g += data[pi + 1];
        blob.b += data[pi + 2];
        if (px < blob.minX) blob.minX = px;
        if (px > blob.maxX) blob.maxX = px;
        if (py < blob.minY) blob.minY = py;
        if (py > blob.maxY) blob.maxY = py;

        if (px > 0 && !visited[p - 1]) { visited[p - 1] = 1; stack.push(p - 1); }
        if (px < regionW - 1 && !visited[p + 1]) { visited[p + 1] = 1; stack.push(p + 1); }
        if (py > 0 && !visited[p - regionW]) { visited[p - regionW] = 1; stack.push(p - regionW); }
        if (py < regionH - 1 && !visited[p + regionW]) {
          visited[p + regionW] = 1;
          stack.push(p + regionW);
        }
      }

      const bw = blob.maxX - blob.minX + 1;
      const bh = blob.maxY - blob.minY + 1;
      const area = bw * bh;
      const fill = blob.count / area;
      const ratio = bw / bh;
      // An eye is small, solid, roughly as wide as it is tall, and doesn't run
      // off the edge of the search window (that would be a horn or a hat).
      const touchesEdge = blob.minX === 0 || blob.maxX === regionW - 1 || blob.minY === 0;
      if (
        !touchesEdge &&
        area > subjectArea * 0.0004 &&
        area < subjectArea * 0.04 &&
        fill > 0.55 &&
        ratio > 0.3 &&
        ratio < 3.6
      ) {
        blob.r = Math.round(blob.r / blob.count);
        blob.g = Math.round(blob.g / blob.count);
        blob.b = Math.round(blob.b / blob.count);
        blobs.push(blob);
      }
      if (blobs.length > 80) return null; // busy artwork — don't guess
    }
  }

  const centerX = subject.x + subject.w / 2;
  // Eyes usually sit a little above the middle of a portrait.
  const idealY = subject.y + subject.h * 0.36;
  let best: [Box, Box] | null = null;
  let bestScore = Infinity;

  for (let a = 0; a < blobs.length; a++) {
    for (let b = a + 1; b < blobs.length; b++) {
      const A = blobs[a];
      const B = blobs[b];
      const ax = x0 + (A.minX + A.maxX) / 2;
      const bx = x0 + (B.minX + B.maxX) / 2;
      const ay = y0 + (A.minY + A.maxY) / 2;
      const by = y0 + (B.minY + B.maxY) / 2;
      if ((ax - centerX) * (bx - centerX) >= 0) continue; // must straddle the centre

      const areaA = (A.maxX - A.minX + 1) * (A.maxY - A.minY + 1);
      const areaB = (B.maxX - B.minX + 1) * (B.maxY - B.minY + 1);
      const areaRatio = Math.max(areaA, areaB) / Math.min(areaA, areaB);
      const yGap = Math.abs(ay - by) / subject.h;
      const symmetry = Math.abs(Math.abs(ax - centerX) - Math.abs(bx - centerX)) / subject.w;
      const gap = Math.abs(ax - bx) / subject.w;
      // A pair of eyes is the same colour as itself.
      const colorGap =
        (Math.abs(A.r - B.r) + Math.abs(A.g - B.g) + Math.abs(A.b - B.b)) / 3;

      if (areaRatio > 2.2 || yGap > 0.05 || symmetry > 0.09) continue;
      if (gap < 0.1 || gap > 0.75) continue;
      if (colorGap > 45) continue;

      const heightPenalty = Math.abs((ay + by) / 2 - idealY) / subject.h;
      const score = yGap * 4 + symmetry * 3 + (areaRatio - 1) + heightPenalty * 2.5;
      if (score < bestScore) {
        bestScore = score;
        const left = ax < bx ? A : B;
        const right = ax < bx ? B : A;
        best = [
          {
            x: x0 + left.minX,
            y: y0 + left.minY,
            w: left.maxX - left.minX + 1,
            h: left.maxY - left.minY + 1,
          },
          {
            x: x0 + right.minX,
            y: y0 + right.minY,
            w: right.maxX - right.minX + 1,
            h: right.maxY - right.minY + 1,
          },
        ];
      }
    }
  }

  return best;
}

/** Average colour just above an eye — what an eyelid should look like. */
function sampleLidColor(
  data: Uint8ClampedArray,
  w: number,
  h: number,
  eyes: [Box, Box],
): { fill: string; shadow: string } {
  let r = 0;
  let g = 0;
  let b = 0;
  let n = 0;
  for (const eye of eyes) {
    const bandTop = Math.max(0, eye.y - Math.max(2, Math.round(eye.h * 0.9)));
    for (let y = bandTop; y < eye.y; y++) {
      for (let x = eye.x; x < eye.x + eye.w; x++) {
        if (x < 0 || x >= w || y < 0 || y >= h) continue;
        const i = (y * w + x) * 4;
        if (data[i + 3] < 200) continue;
        r += data[i];
        g += data[i + 1];
        b += data[i + 2];
        n++;
      }
    }
  }
  if (!n) return { fill: 'rgb(190,150,120)', shadow: 'rgba(0,0,0,0.45)' };
  r = Math.round(r / n);
  g = Math.round(g / n);
  b = Math.round(b / n);
  return {
    fill: `rgb(${r},${g},${b})`,
    shadow: `rgba(${Math.round(r * 0.45)},${Math.round(g * 0.45)},${Math.round(b * 0.45)},0.85)`,
  };
}

const cache = new Map<string, PetRig>();
const cacheKey = (dataUrl: string, cutout: boolean, chibi: boolean) =>
  `${cutout ? 'cut' : 'raw'}:${chibi ? 'chibi' : 'full'}:${dataUrl.length}:${dataUrl.slice(-64)}`;

/**
 * Builds (and caches) the rig for an image. Runs once per image, not per frame.
 */
export async function buildRig(
  dataUrl: string,
  allowCutout: boolean,
  chibi = false,
): Promise<PetRig> {
  const key = cacheKey(dataUrl, allowCutout, chibi);
  const cached = cache.get(key);
  if (cached) return cached;

  const img = await loadImage(dataUrl);
  const sw = img.naturalWidth || img.width;
  const sh = img.naturalHeight || img.height;
  if (!sw || !sh) throw new Error('image has no dimensions');

  const pixelArt = Math.max(sw, sh) <= 192;
  const scale = Math.min(1, MAX_RENDER_SIZE / Math.max(sw, sh));
  const width = Math.max(1, Math.round(sw * scale));
  const height = Math.max(1, Math.round(sh * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('no 2d context');
  ctx.imageSmoothingEnabled = !pixelArt && scale < 1;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, width, height);

  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;

  const cornerAlpha = [
    data[3],
    data[(width - 1) * 4 + 3],
    data[(height - 1) * width * 4 + 3],
    data[(height * width - 1) * 4 + 3],
  ];
  const opaqueBackground = cornerAlpha.every((a) => a > 200);

  let cutout = false;
  if (allowCutout || chibi) {
    const snapshot = new Uint8ClampedArray(data);
    const clearedRatio = removeBackground(data, width, height);
    // Keep the mask only if it removed something *and* left a real subject
    // behind. A wide image can be 90% background and still be fine, so the
    // test that matters is how much character survived.
    const remaining = 1 - clearedRatio;
    if (clearedRatio > 0.03 && remaining > 0.04) {
      // The chibi sprite is always built from the cut-out silhouette, but the
      // original view only loses its background if the player asked for it.
      cutout = allowCutout;
      if (!allowCutout && !chibi) data.set(snapshot);
    } else {
      data.set(snapshot);
    }
  }
  ctx.putImageData(imageData, 0, 0);

  const subject = subjectBounds(data, width, height);
  const eyes = findEyes(data, width, subject);
  const lid = eyes
    ? sampleLidColor(data, width, height, eyes)
    : { fill: 'rgb(190,150,120)', shadow: 'rgba(0,0,0,0.45)' };

  // With eyes located the head is measured from them; otherwise fall back to
  // the usual proportions of a portrait-style PFP.
  const eyeMidY = eyes ? (eyes[0].y + eyes[0].h / 2 + eyes[1].y + eyes[1].h / 2) / 2 : 0;
  const eyeH = eyes ? (eyes[0].h + eyes[1].h) / 2 : 0;
  const headLine = eyes
    ? Math.min(subject.y + subject.h * 0.86, eyeMidY + eyeH * 6)
    : subject.y + subject.h * 0.62;
  const jawLine = eyes
    ? Math.min(headLine - 1, eyeMidY + eyeH * 2.4)
    : subject.y + subject.h * 0.5;

  let rig: PetRig = {
    source: canvas,
    width,
    height,
    subject,
    headLine,
    jawLine,
    eyes,
    lidColor: lid.fill,
    lidShadow: lid.shadow,
    pixelArt,
    cutout,
    opaqueBackground,
    chibi: false,
  };

  if (chibi) {
    // Recompose as an 8-bit pet. Everything the renderer animates — source,
    // subject, head line, eyes — is replaced with the sprite's own geometry.
    const sprite = buildChibi(data, width, subject, headLine, eyes);
    rig = {
      ...rig,
      source: sprite.canvas,
      width: sprite.canvas.width,
      height: sprite.canvas.height,
      subject: sprite.subject,
      headLine: sprite.headLine,
      jawLine: sprite.jawLine,
      eyes: sprite.eyes,
      // Lids are painted in the eye-white so a blink reads as closed lids.
      lidColor: 'rgb(236,232,244)',
      lidShadow: 'rgba(24,20,30,0.9)',
      pixelArt: true,
      cutout: true,
      chibi: true,
    };
  }

  if (cache.size > 8) cache.clear();
  cache.set(key, rig);
  return rig;
}
