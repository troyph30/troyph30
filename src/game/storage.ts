import { SAVE_KEY, SAVE_VERSION, STAT_KEYS } from './constants';
import { clamp, createNewPet } from './engine';
import { downscaleLossless } from './image';
import { ITEMS } from './items';
import { isLocationId } from './locations';
import type { ItemId, SaveData, Settings } from './types';

export type StorageStatus = 'ok' | 'unavailable' | 'full' | 'corrupt';

export interface LoadResult {
  save: SaveData | null;
  status: StorageStatus;
  message?: string;
}

/** localStorage can throw in private mode / disabled-cookie contexts. */
function getStorage(): Storage | null {
  try {
    const probe = '__tamapet_probe__';
    window.localStorage.setItem(probe, '1');
    window.localStorage.removeItem(probe);
    return window.localStorage;
  } catch {
    return null;
  }
}

export const storageAvailable = (): boolean => getStorage() !== null;

const num = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

const str = (value: unknown, fallback: string): string =>
  typeof value === 'string' ? value : fallback;

const bool = (value: unknown, fallback: boolean): boolean =>
  typeof value === 'boolean' ? value : fallback;

/**
 * Coerces arbitrary parsed JSON into a valid SaveData.
 * Anything missing or nonsensical falls back to a sane default rather than throwing —
 * a half-broken save should still give the player their bull back.
 */
export function normaliseSave(input: unknown): SaveData | null {
  if (!input || typeof input !== 'object') return null;
  const raw = input as Record<string, any>;
  if (typeof raw.name !== 'string') return null;

  const base = createNewPet(raw.name, str(raw.image, ''));
  const now = Date.now();

  const save: SaveData = {
    ...base,
    version: SAVE_VERSION,
    name: raw.name.trim().slice(0, 16) || 'BULL',
    image: str(raw.image, ''),
    imageMissing: bool(raw.imageMissing, str(raw.image, '').length === 0),
    createdAt: num(raw.createdAt, now),
    lastUpdated: num(raw.lastUpdated, now),
    lastLoginDate: str(raw.lastLoginDate, base.lastLoginDate),
    streak: Math.max(1, Math.floor(num(raw.streak, 1))),
    sleeping: bool(raw.sleeping, false),
    // Saves written before the world existed have no location at all.
    location: isLocationId(raw.location) ? raw.location : 'HOME',
    intelligence: Math.max(0, Math.floor(num(raw.intelligence, 0))),
    xp: Math.max(0, Math.floor(num(raw.xp, 0))),
    level: Math.max(1, Math.floor(num(raw.level, 1))),
    coins: Math.max(0, Math.floor(num(raw.coins, 0))),
    stats: { ...base.stats },
    inventory: {},
    achievements: {},
    counters: { ...base.counters },
    settings: { ...base.settings },
  };

  // Timestamps in the future (clock changes) would freeze progression.
  if (save.createdAt > now) save.createdAt = now;
  if (save.lastUpdated > now) save.lastUpdated = now;

  const stats = raw.stats && typeof raw.stats === 'object' ? raw.stats : {};
  for (const key of STAT_KEYS) {
    save.stats[key] = clamp(num(stats[key], base.stats[key]));
  }

  const inv = raw.inventory && typeof raw.inventory === 'object' ? raw.inventory : {};
  for (const key of Object.keys(inv)) {
    if (key in ITEMS) {
      const count = Math.max(0, Math.floor(num(inv[key], 0)));
      if (count > 0) save.inventory[key as ItemId] = Math.min(count, 999);
    }
  }

  const ach = raw.achievements && typeof raw.achievements === 'object' ? raw.achievements : {};
  for (const key of Object.keys(ach)) {
    const ts = num(ach[key], 0);
    if (ts > 0) (save.achievements as Record<string, number>)[key] = ts;
  }

  const counters = raw.counters && typeof raw.counters === 'object' ? raw.counters : {};
  for (const key of Object.keys(save.counters) as (keyof SaveData['counters'])[]) {
    save.counters[key] = Math.max(0, Math.floor(num(counters[key], 0)));
  }

  const settings = raw.settings && typeof raw.settings === 'object' ? raw.settings : {};
  for (const key of Object.keys(save.settings) as (keyof Settings)[]) {
    save.settings[key] = bool(settings[key], base.settings[key]);
  }

  return save;
}

export function loadSave(): LoadResult {
  const storage = getStorage();
  if (!storage) {
    return {
      save: null,
      status: 'unavailable',
      message:
        "Your browser is blocking local storage, so progress can't be saved. You can still play this session.",
    };
  }

  const raw = storage.getItem(SAVE_KEY);
  if (!raw) return { save: null, status: 'ok' };

  try {
    const parsed = JSON.parse(raw);
    const save = normaliseSave(parsed);
    if (!save) throw new Error('invalid shape');
    return { save, status: 'ok' };
  } catch {
    return {
      save: null,
      status: 'corrupt',
      message: 'Your saved pet data was unreadable, so we started fresh. Sorry about that!',
    };
  }
}

export interface WriteResult {
  status: StorageStatus;
  message?: string;
  /** True when the image had to be dropped to fit the save. */
  droppedImage?: boolean;
}

export function writeSave(save: SaveData): WriteResult {
  const storage = getStorage();
  if (!storage) {
    return {
      status: 'unavailable',
      message: "Local storage is unavailable — this session won't be saved.",
    };
  }

  try {
    storage.setItem(SAVE_KEY, JSON.stringify(save));
    return { status: 'ok' };
  } catch {
    // Almost always a quota error. Retry once without the (large) image data.
    try {
      const slim: SaveData = { ...save, image: '', imageMissing: true };
      storage.setItem(SAVE_KEY, JSON.stringify(slim));
      return {
        status: 'full',
        droppedImage: true,
        message:
          'Storage is full, so your pet was saved without its picture. Upload it again from the menu after clearing some space.',
      };
    } catch {
      return {
        status: 'full',
        message: "Storage is full — progress can't be saved right now.",
      };
    }
  }
}

/* ------------------------------------------------------------------ *
 * Fitting the original artwork into storage
 * ------------------------------------------------------------------ */

const PROBE_KEY = '__tamapet_image_probe__';

/** True when a value of this size can actually be written to localStorage. */
function canStore(value: string): boolean {
  const storage = getStorage();
  if (!storage) return false;
  try {
    storage.setItem(PROBE_KEY, value);
    storage.removeItem(PROBE_KEY);
    return true;
  } catch {
    try {
      storage.removeItem(PROBE_KEY);
    } catch {
      /* ignore */
    }
    return false;
  }
}

export interface FittedImage {
  dataUrl: string;
  /** True when the browser could not hold the original and a smaller copy was kept. */
  downscaled: boolean;
  /** True when even the smallest copy would not fit; the pet is saved without art. */
  failed: boolean;
  /** True when localStorage is unavailable — the original is still used in-session. */
  ephemeral: boolean;
}

/**
 * Keeps the ORIGINAL uploaded image whenever it fits in localStorage.
 * Only if the browser rejects it do we fall back to progressively smaller
 * lossless copies, so the pet always shows the player's real artwork.
 */
export async function fitImageForStorage(dataUrl: string): Promise<FittedImage> {
  if (!dataUrl) return { dataUrl: '', downscaled: false, failed: false, ephemeral: false };

  if (!getStorage()) {
    // Nothing can be persisted, but the original is perfect for this session.
    return { dataUrl, downscaled: false, failed: false, ephemeral: true };
  }

  if (canStore(dataUrl)) {
    return { dataUrl, downscaled: false, failed: false, ephemeral: false };
  }

  for (const dimension of [1600, 1024, 768, 512, 320]) {
    try {
      const smaller = await downscaleLossless(dataUrl, dimension);
      if (smaller !== dataUrl && canStore(smaller)) {
        return { dataUrl: smaller, downscaled: true, failed: false, ephemeral: false };
      }
    } catch {
      // Try the next size down.
    }
  }

  return { dataUrl: '', downscaled: false, failed: true, ephemeral: false };
}

export function clearSave(): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.removeItem(SAVE_KEY);
  } catch {
    /* nothing else we can do */
  }
}

/* ------------------------------------------------------------------ *
 * Export / import
 * ------------------------------------------------------------------ */

export function exportSaveFile(save: SaveData): void {
  const blob = new Blob([JSON.stringify(save, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const safeName = save.name.replace(/[^a-z0-9]/gi, '-').toLowerCase() || 'bull';
  link.href = url;
  link.download = `bulltoshi-tamapet-${safeName}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Give the browser a beat to start the download before revoking.
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export async function importSaveFile(file: File): Promise<SaveData> {
  if (file.size > 25 * 1024 * 1024) {
    throw new Error('That file is too large to be a TamaPet save.');
  }
  let text: string;
  try {
    text = await file.text();
  } catch {
    throw new Error("That file couldn't be read.");
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("That doesn't look like a TamaPet save file.");
  }

  const save = normaliseSave(parsed);
  if (!save) throw new Error('That save file is missing pet data.');
  return save;
}
