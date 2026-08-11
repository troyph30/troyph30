/**
 * Core type definitions for Bulltoshi TamaPet.
 * Everything here is serialisable — the whole save file is one `SaveData`.
 */

export type StatKey = 'hunger' | 'energy' | 'happiness' | 'hygiene';

export type Stats = Record<StatKey, number>;

export type Mood = 'ECSTATIC' | 'HAPPY' | 'NORMAL' | 'BORED' | 'SAD' | 'SICK' | 'SLEEPY';

export type LifeStage = 'BABY BULL' | 'YOUNG BULL' | 'BULL' | 'LEGENDARY BULL';

export type ItemId =
  | 'apple'
  | 'carrot'
  | 'treat'
  | 'goldenApple'
  | 'energyDrink'
  | 'soap'
  | 'toyBall';

export type ItemKind = 'food' | 'drink' | 'care' | 'toy';

export interface ItemDef {
  id: ItemId;
  name: string;
  icon: string;
  kind: ItemKind;
  price: number;
  /** Stat deltas applied on use. */
  effects: Partial<Stats>;
  xp: number;
  blurb: string;
}

export type AchievementId =
  | 'firstFeed'
  | 'firstPlay'
  | 'firstClean'
  | 'firstSleep'
  | 'level5'
  | 'level10'
  | 'streak7'
  | 'streak30'
  | 'interactions100'
  | 'legendary'
  | 'coinHoarder'
  | 'arcadeAce';

export interface AchievementDef {
  id: AchievementId;
  name: string;
  hint: string;
  icon: string;
  /** Returns true when the achievement should unlock. */
  check: (s: SaveData) => boolean;
}

export interface Settings {
  sound: boolean;
  music: boolean;
  reducedMotion: boolean;
  scanlines: boolean;
  /** Mask a solid NFT background so the pet stands inside the screen. */
  cutout: boolean;
  /** Show the Bull as a chibi 8-bit sprite instead of the original artwork. */
  chibi: boolean;
}

export interface Counters {
  feeds: number;
  plays: number;
  cleans: number;
  sleeps: number;
  interactions: number;
  bestMiniGameScore: number;
  coinsEarned: number;
}

/** The pet's transient reaction — drives the sprite animation layer. */
export type PetAction = 'idle' | 'eat' | 'play' | 'clean' | 'sleep' | 'happy' | 'sad' | 'levelup';

export interface SaveData {
  /** Save schema version, for future migrations. */
  version: number;
  name: string;
  /** Data URL of the (downscaled) uploaded image. May be empty if storage was full. */
  image: string;
  imageMissing: boolean;
  createdAt: number;
  lastUpdated: number;
  /** Local date string (YYYY-MM-DD) of the last claimed daily bonus. */
  lastLoginDate: string;
  streak: number;
  stats: Stats;
  sleeping: boolean;
  xp: number;
  level: number;
  coins: number;
  inventory: Partial<Record<ItemId, number>>;
  achievements: Partial<Record<AchievementId, number>>;
  counters: Counters;
  settings: Settings;
}

export interface OfflineReport {
  /** Milliseconds the pet spent unattended. */
  elapsedMs: number;
  changes: Partial<Stats>;
  wasSleeping: boolean;
}

export interface DailyReward {
  xp: number;
  coins: number;
  streak: number;
  /** True when the streak was broken and restarted at 1. */
  streakReset: boolean;
}
