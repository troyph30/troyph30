import {
  ASLEEP_DECAY_PER_HOUR,
  AWAKE_DECAY_PER_HOUR,
  DAY,
  DEFAULT_STATS,
  HOUR,
  OFFLINE_DECAY_MULTIPLIER,
  OFFLINE_MAX_EFFECTIVE_HOURS,
  OFFLINE_STAT_FLOOR,
  SAVE_VERSION,
  STAT_KEYS,
} from './constants';
import { STARTING_INVENTORY } from './items';
import type {
  DailyReward,
  LifeStage,
  Mood,
  OfflineReport,
  SaveData,
  StatKey,
  Stats,
} from './types';

export const clamp = (n: number, min = 0, max = 100): number =>
  Math.min(max, Math.max(min, n));

export const round1 = (n: number): number => Math.round(n * 10) / 10;

/** Local calendar date, used for daily-login + streak logic. */
export function localDateKey(ts: number = Date.now()): string {
  const d = new Date(ts);
  const m = `${d.getMonth() + 1}`.padStart(2, '0');
  const day = `${d.getDate()}`.padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

function daysBetweenDateKeys(a: string, b: string): number {
  const [ay, am, ad] = a.split('-').map(Number);
  const [by, bm, bd] = b.split('-').map(Number);
  const ta = Date.UTC(ay, am - 1, ad);
  const tb = Date.UTC(by, bm - 1, bd);
  return Math.round((tb - ta) / DAY);
}

export function createNewPet(name: string, image: string): SaveData {
  const now = Date.now();
  return {
    version: SAVE_VERSION,
    name: name.trim().slice(0, 16) || 'BULL',
    image,
    imageMissing: image.length === 0,
    createdAt: now,
    lastUpdated: now,
    lastLoginDate: localDateKey(now),
    streak: 1,
    stats: { ...DEFAULT_STATS },
    sleeping: false,
    location: 'HOME',
    intelligence: 0,
    xp: 0,
    level: 1,
    coins: 25,
    inventory: { ...STARTING_INVENTORY },
    achievements: {},
    counters: {
      feeds: 0,
      plays: 0,
      cleans: 0,
      sleeps: 0,
      interactions: 0,
      bestMiniGameScore: 0,
      coinsEarned: 0,
      studies: 0,
      socials: 0,
    },
    settings: {
      sound: true,
      music: false,
      reducedMotion: false,
      scanlines: true,
      cutout: true,
      chibi: true,
    },
  };
}

/* ------------------------------------------------------------------ *
 * Progression maths
 * ------------------------------------------------------------------ */

/** XP required to advance from `level` to `level + 1`. */
export function xpForNextLevel(level: number): number {
  return 100 + (level - 1) * 80;
}

export function levelProgress(save: SaveData): { current: number; needed: number; pct: number } {
  const needed = xpForNextLevel(save.level);
  const current = Math.max(0, Math.min(save.xp, needed));
  return { current, needed, pct: (current / needed) * 100 };
}

/** Applies pending XP, returning how many levels were gained. */
export function resolveLevelUps(save: SaveData): number {
  let gained = 0;
  // Guard against runaway loops on corrupted saves.
  while (save.xp >= xpForNextLevel(save.level) && gained < 100) {
    save.xp -= xpForNextLevel(save.level);
    save.level += 1;
    gained += 1;
  }
  return gained;
}

export function ageInDays(save: SaveData, now: number = Date.now()): number {
  return Math.max(0, Math.floor((now - save.createdAt) / DAY));
}

/** Day counter as shown to the player — the day you hatch is DAY 01. */
export function dayNumber(save: SaveData, now: number = Date.now()): number {
  return ageInDays(save, now) + 1;
}

export function lifeStage(save: SaveData): LifeStage {
  if (save.level >= 15) return 'LEGENDARY BULL';
  if (save.level >= 8) return 'BULL';
  if (save.level >= 3) return 'YOUNG BULL';
  return 'BABY BULL';
}

export function stageIndex(stage: LifeStage): number {
  return (['BABY BULL', 'YOUNG BULL', 'BULL', 'LEGENDARY BULL'] as LifeStage[]).indexOf(stage);
}

/** 0..100 overall wellbeing, used for mood + aura intensity. */
export function wellbeing(stats: Stats): number {
  return (stats.hunger + stats.energy + stats.happiness + stats.hygiene) / 4;
}

export function moodOf(save: SaveData): Mood {
  if (save.sleeping) return 'SLEEPY';
  const { hunger, energy, happiness, hygiene } = save.stats;
  const avg = wellbeing(save.stats);

  if (hygiene < 20 || (hunger < 15 && happiness < 25)) return 'SICK';
  if (energy < 18) return 'SLEEPY';
  if (avg < 32 || happiness < 20) return 'SAD';
  if (happiness < 45) return 'BORED';
  if (avg >= 88 && happiness >= 85) return 'ECSTATIC';
  if (avg >= 65) return 'HAPPY';
  return 'NORMAL';
}

export const MOOD_FACE: Record<Mood, string> = {
  ECSTATIC: '★',
  HAPPY: '♥',
  NORMAL: '•',
  BORED: '~',
  SAD: '✗',
  SICK: '☠',
  SLEEPY: 'z',
};

/** Short human explanation of what the bull needs most right now. */
export function needsAttention(save: SaveData): StatKey | null {
  let worst: StatKey | null = null;
  let worstValue = 40; // only flag genuinely low stats
  for (const key of STAT_KEYS) {
    if (save.stats[key] < worstValue) {
      worstValue = save.stats[key];
      worst = key;
    }
  }
  return worst;
}

/* ------------------------------------------------------------------ *
 * Time progression
 * ------------------------------------------------------------------ */

interface ApplyOptions {
  /** Offline ticks are gentler and floored so a pet is never wrecked. */
  offline?: boolean;
}

/**
 * Advances the save to `now`, mutating `stats` and `lastUpdated`.
 * Returns the per-stat delta actually applied.
 */
export function applyElapsed(
  save: SaveData,
  now: number = Date.now(),
  options: ApplyOptions = {},
): Partial<Stats> {
  const rawElapsed = now - save.lastUpdated;
  // Ignore clock skew / negative jumps, but always move the timestamp forward.
  if (!Number.isFinite(rawElapsed) || rawElapsed <= 0) {
    save.lastUpdated = now;
    return {};
  }

  let hours = rawElapsed / HOUR;
  let multiplier = 1;

  if (options.offline) {
    multiplier = OFFLINE_DECAY_MULTIPLIER;
    hours = Math.min(hours, OFFLINE_MAX_EFFECTIVE_HOURS);
  }

  const rates = save.sleeping ? ASLEEP_DECAY_PER_HOUR : AWAKE_DECAY_PER_HOUR;
  const changes: Partial<Stats> = {};

  for (const key of STAT_KEYS) {
    const before = save.stats[key];
    const delta = rates[key] * hours * multiplier;
    let next = clamp(before + delta);
    // Offline decay is floored: a long absence dents the pet, it never kills it.
    if (options.offline && delta < 0 && before > OFFLINE_STAT_FLOOR) {
      next = Math.max(next, OFFLINE_STAT_FLOOR);
    }
    save.stats[key] = round1(next);
    const applied = round1(save.stats[key] - before);
    if (Math.abs(applied) >= 0.1) changes[key] = applied;
  }

  // A sleeping bull wakes itself once fully rested.
  if (save.sleeping && save.stats.energy >= 100) {
    save.sleeping = false;
  }

  save.lastUpdated = now;
  return changes;
}

/** Runs offline progression on load and describes what happened. */
export function catchUpOffline(save: SaveData, now: number = Date.now()): OfflineReport | null {
  const elapsedMs = now - save.lastUpdated;
  const wasSleeping = save.sleeping;
  const changes = applyElapsed(save, now, { offline: true });
  if (elapsedMs < 5 * 60 * 1000) return null; // under 5 minutes isn't worth a report
  return { elapsedMs, changes, wasSleeping };
}

/* ------------------------------------------------------------------ *
 * Daily login + streak
 * ------------------------------------------------------------------ */

export function claimDailyReward(save: SaveData, now: number = Date.now()): DailyReward | null {
  const today = localDateKey(now);
  if (save.lastLoginDate === today) return null;

  const gap = save.lastLoginDate ? daysBetweenDateKeys(save.lastLoginDate, today) : 1;
  const streakReset = gap > 1 || gap < 0;
  save.streak = streakReset ? 1 : save.streak + 1;
  save.lastLoginDate = today;

  // Small streak bonus, capped so it stays balanced.
  const bonus = Math.min(save.streak, 10) * 2;
  const xp = 20 + bonus;
  const coins = 10 + Math.min(save.streak, 10);

  save.xp += xp;
  save.coins += coins;
  save.counters.coinsEarned += coins;

  return { xp, coins, streak: save.streak, streakReset };
}

/* ------------------------------------------------------------------ *
 * Formatting helpers
 * ------------------------------------------------------------------ */

export function formatDuration(ms: number): string {
  const mins = Math.floor(ms / 60000);
  if (mins < 1) return 'a moment';
  if (mins < 60) return `${mins} minute${mins === 1 ? '' : 's'}`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'}`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? '' : 's'}`;
}

export function formatDay(n: number): string {
  return `DAY ${`${n}`.padStart(2, '0')}`;
}
