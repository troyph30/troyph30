import type { Stats } from './types';

export const SAVE_KEY = 'bulltoshi-tamapet:save:v1';
export const SAVE_VERSION = 1;

export const MAX_NAME_LENGTH = 16;
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10MB recommended maximum
export const MAX_IMAGE_DIMENSION = 512; // uploaded art is downscaled to fit localStorage

export const HOUR = 60 * 60 * 1000;
export const DAY = 24 * HOUR;

/** Stat change per hour while the pet is awake (negative = decays). */
export const AWAKE_DECAY_PER_HOUR: Stats = {
  hunger: -4.5,
  energy: -3.2,
  happiness: -3.6,
  hygiene: -2.6,
};

/** Stat change per hour while the pet sleeps — energy recovers, everything else slows down. */
export const ASLEEP_DECAY_PER_HOUR: Stats = {
  hunger: -1.6,
  energy: 14,
  happiness: -0.6,
  hygiene: -0.8,
};

/**
 * Offline progression is deliberately gentle:
 * decay runs at a reduced rate and is capped, so a pet is never
 * "dead" or unrecoverable just because someone went on holiday.
 */
export const OFFLINE_DECAY_MULTIPLIER = 0.55;
export const OFFLINE_MAX_EFFECTIVE_HOURS = 16;
/** Stats never fall below this from offline decay alone. */
export const OFFLINE_STAT_FLOOR = 12;

export const STAT_KEYS = ['hunger', 'energy', 'happiness', 'hygiene'] as const;

export const STAT_LABELS: Record<keyof Stats, string> = {
  hunger: 'HUNGER',
  energy: 'ENERGY',
  happiness: 'HAPPY',
  hygiene: 'CLEAN',
};

export const STAT_ICONS: Record<keyof Stats, string> = {
  hunger: '🍎',
  energy: '⚡',
  happiness: '★',
  hygiene: '✦',
};

export const DEFAULT_STATS: Stats = {
  hunger: 80,
  energy: 85,
  happiness: 90,
  hygiene: 95,
};

/** XP awarded by each interaction. */
export const XP = {
  feed: 5,
  play: 10,
  clean: 5,
  sleep: 3,
  dailyLogin: 20,
} as const;

export const COINS = {
  feed: 1,
  play: 2,
  clean: 1,
  dailyLogin: 10,
} as const;

/** Energy the pet spends on a play session. */
export const PLAY_ENERGY_COST = 8;
export const MINIGAME_DURATION_MS = 20000;

export const DAILY_LOGIN_XP = XP.dailyLogin;
export const DAILY_LOGIN_COINS = COINS.dailyLogin;

/** Free fallback food so a broke player is never stuck with a starving pet. */
export const FREE_SNACK = {
  name: 'HAY BALE',
  icon: '🌾',
  hunger: 10,
  happiness: 1,
} as const;

export const IDLE_LINES = [
  'gm',
  'feed me',
  'wen play?',
  "i'm sleepy",
  'wagmi',
  'bullish',
  'need snacks',
  'lfbull',
  'moo.',
  'stay strong',
  'we early',
  'hodl me',
] as const;

export const HUNGRY_LINES = ['feed me', 'so hungry...', 'snacks?', 'moo... food?'] as const;
export const TIRED_LINES = ["i'm sleepy", 'nap time?', 'zzz...', 'so tired'] as const;
export const DIRTY_LINES = ['i need a bath', 'kinda smelly', 'clean me?'] as const;
export const SAD_LINES = ['play with me?', 'feeling down', 'miss you', 'bored...'] as const;
export const HAPPY_LINES = ['wagmi', 'bullish', 'best day', 'lfbull', 'moo!'] as const;
