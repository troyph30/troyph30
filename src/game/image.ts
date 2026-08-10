import { MAX_IMAGE_DIMENSION, MAX_UPLOAD_BYTES } from './constants';

export const ACCEPTED_TYPES = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];

export interface ProcessedImage {
  /** Data URL, downscaled and re-encoded so it fits in localStorage. */
  dataUrl: string;
  width: number;
  height: number;
  hasTransparency: boolean;
  /** Approximate size of the stored data URL in bytes. */
  bytes: number;
}

export class ImageError extends Error {}

function readFileAsDataURL(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      if (typeof result === 'string') resolve(result);
      else reject(new ImageError("That image couldn't be read."));
    };
    reader.onerror = () => reject(new ImageError("That image couldn't be read."));
    reader.onabort = () => reject(new ImageError('Reading the image was cancelled.'));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () =>
      reject(new ImageError("That image looks corrupted and couldn't be opened."));
    img.src = src;
  });
}

/** True if any pixel is meaningfully transparent (sampled for speed). */
function detectTransparency(ctx: CanvasRenderingContext2D, w: number, h: number): boolean {
  try {
    const data = ctx.getImageData(0, 0, w, h).data;
    // Sample every 4th pixel — plenty to spot a cut-out background.
    for (let i = 3; i < data.length; i += 16) {
      if (data[i] < 250) return true;
    }
  } catch {
    // Tainted canvas shouldn't happen for local files, but never crash on it.
    return false;
  }
  return false;
}

function encode(canvas: HTMLCanvasElement, hasTransparency: boolean): string {
  // WebP keeps alpha and is far smaller than PNG; fall back where unsupported.
  const webp = canvas.toDataURL('image/webp', 0.9);
  if (webp.startsWith('data:image/webp')) return webp;
  return hasTransparency ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.9);
}

/**
 * Validates, decodes and downscales an uploaded NFT image entirely in the browser.
 * The file never leaves the device.
 */
export async function processImageFile(file: File): Promise<ProcessedImage> {
  if (!file) throw new ImageError('No file was selected.');

  const type = (file.type || '').toLowerCase();
  const nameLooksRight = /\.(png|jpe?g|webp)$/i.test(file.name || '');
  if (type && !ACCEPTED_TYPES.includes(type) && !nameLooksRight) {
    throw new ImageError('Unsupported file type. Please use a PNG, JPG or WEBP image.');
  }
  if (!type && !nameLooksRight) {
    throw new ImageError('Unsupported file type. Please use a PNG, JPG or WEBP image.');
  }
  if (file.size === 0) {
    throw new ImageError('That file is empty.');
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new ImageError('That image is over 10MB. Please pick a smaller one.');
  }

  const rawDataUrl = await readFileAsDataURL(file);
  const img = await loadImageElement(rawDataUrl);

  const sw = img.naturalWidth || img.width;
  const sh = img.naturalHeight || img.height;
  if (!sw || !sh) throw new ImageError('That image has no readable dimensions.');

  // Preserve aspect ratio; only ever scale down, never up (tiny pixel art stays crisp).
  const scale = Math.min(1, MAX_IMAGE_DIMENSION / Math.max(sw, sh));
  const dw = Math.max(1, Math.round(sw * scale));
  const dh = Math.max(1, Math.round(sh * scale));

  const canvas = document.createElement('canvas');
  canvas.width = dw;
  canvas.height = dh;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new ImageError("Your browser couldn't process that image.");

  // Nearest-neighbour for upscale-ish pixel art, smooth for photos.
  ctx.imageSmoothingEnabled = scale < 1;
  ctx.imageSmoothingQuality = 'high';
  ctx.clearRect(0, 0, dw, dh);
  ctx.drawImage(img, 0, 0, dw, dh);

  const hasTransparency = detectTransparency(ctx, dw, dh);
  let dataUrl = encode(canvas, hasTransparency);

  // Extremely detailed art can still be heavy — take one more pass down if so.
  if (dataUrl.length > 900_000) {
    const half = document.createElement('canvas');
    half.width = Math.max(1, Math.round(dw * 0.7));
    half.height = Math.max(1, Math.round(dh * 0.7));
    const hctx = half.getContext('2d');
    if (hctx) {
      hctx.imageSmoothingEnabled = true;
      hctx.imageSmoothingQuality = 'high';
      hctx.drawImage(canvas, 0, 0, half.width, half.height);
      dataUrl = encode(half, hasTransparency);
    }
  }

  return {
    dataUrl,
    width: dw,
    height: dh,
    hasTransparency,
    bytes: Math.round((dataUrl.length * 3) / 4),
  };
}
