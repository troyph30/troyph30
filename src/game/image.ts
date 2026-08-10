import { MAX_UPLOAD_BYTES } from './constants';

export const ACCEPTED_TYPES = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];

export interface ProcessedImage {
  /**
   * The uploaded file itself, base64-encoded — byte-for-byte identical to what
   * the player picked. The NFT artwork is never re-encoded, resized, recoloured
   * or redrawn: this exact string is what gets stored and displayed.
   */
  dataUrl: string;
  width: number;
  height: number;
  hasTransparency: boolean;
  /** Size of the original file in bytes. */
  bytes: number;
  type: string;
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

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () =>
      reject(new ImageError("That image looks corrupted and couldn't be opened."));
    img.src = src;
  });
}

/**
 * Inspects the decoded image for transparency without touching the original.
 * The canvas here is a throwaway used only for reading pixels.
 */
function detectTransparency(img: HTMLImageElement): boolean {
  try {
    const w = Math.min(img.naturalWidth, 256);
    const h = Math.min(img.naturalHeight, 256);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return false;
    ctx.drawImage(img, 0, 0, w, h);
    const data = ctx.getImageData(0, 0, w, h).data;
    for (let i = 3; i < data.length; i += 16) {
      if (data[i] < 250) return true;
    }
  } catch {
    return false;
  }
  return false;
}

/**
 * Validates and decodes an uploaded NFT image entirely in the browser.
 *
 * The returned `dataUrl` is the untouched original file. Decoding happens only
 * to confirm the file is a real image and to read its dimensions/transparency —
 * the artwork itself is passed straight through.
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

  const dataUrl = await readFileAsDataURL(file);
  const img = await loadImageElement(dataUrl);

  const width = img.naturalWidth || img.width;
  const height = img.naturalHeight || img.height;
  if (!width || !height) throw new ImageError('That image has no readable dimensions.');

  return {
    dataUrl,
    width,
    height,
    hasTransparency: detectTransparency(img),
    bytes: file.size,
    type: type || 'image/*',
  };
}

/**
 * Last-resort copy used only when a browser refuses to store the original
 * (localStorage quota). Lossless PNG, aspect ratio preserved, never upscaled —
 * so the artwork stays the artwork even in the fallback.
 */
export async function downscaleLossless(dataUrl: string, maxDimension: number): Promise<string> {
  const img = await loadImageElement(dataUrl);
  const sw = img.naturalWidth || img.width;
  const sh = img.naturalHeight || img.height;
  const scale = Math.min(1, maxDimension / Math.max(sw, sh));
  if (scale >= 1) return dataUrl;

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(sw * scale));
  canvas.height = Math.max(1, Math.round(sh * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) return dataUrl;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/png');
}
