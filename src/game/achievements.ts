import { lifeStage } from './engine';
import type { AchievementDef, AchievementId, SaveData } from './types';

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'firstFeed',
    name: 'FIRST FEED',
    hint: 'Feed your bull for the first time.',
    icon: '🍎',
    check: (s) => s.counters.feeds >= 1,
  },
  {
    id: 'firstPlay',
    name: 'FIRST PLAY',
    hint: 'Play with your bull.',
    icon: '🎮',
    check: (s) => s.counters.plays >= 1,
  },
  {
    id: 'firstClean',
    name: 'FIRST CLEAN',
    hint: 'Give your bull a wash.',
    icon: '🫧',
    check: (s) => s.counters.cleans >= 1,
  },
  {
    id: 'firstSleep',
    name: 'FIRST SLEEP',
    hint: 'Let your bull rest.',
    icon: '🌙',
    check: (s) => s.counters.sleeps >= 1,
  },
  {
    id: 'level5',
    name: 'LEVEL 5',
    hint: 'Reach level 5.',
    icon: '⭐',
    check: (s) => s.level >= 5,
  },
  {
    id: 'level10',
    name: 'LEVEL 10',
    hint: 'Reach level 10.',
    icon: '🌟',
    check: (s) => s.level >= 10,
  },
  {
    id: 'streak7',
    name: '7 DAY STREAK',
    hint: 'Visit 7 days in a row.',
    icon: '🔥',
    check: (s) => s.streak >= 7,
  },
  {
    id: 'streak30',
    name: '30 DAY STREAK',
    hint: 'Visit 30 days in a row.',
    icon: '🏆',
    check: (s) => s.streak >= 30,
  },
  {
    id: 'interactions100',
    name: '100 INTERACTIONS',
    hint: 'Care for your bull 100 times.',
    icon: '💯',
    check: (s) => s.counters.interactions >= 100,
  },
  {
    id: 'legendary',
    name: 'LEGENDARY BULL',
    hint: 'Raise your bull to its final stage.',
    icon: '👑',
    check: (s) => lifeStage(s) === 'LEGENDARY BULL',
  },
  {
    id: 'coinHoarder',
    name: 'COIN HOARDER',
    hint: 'Earn 500 Bull Coins in total.',
    icon: '🪙',
    check: (s) => s.counters.coinsEarned >= 500,
  },
  {
    id: 'arcadeAce',
    name: 'ARCADE ACE',
    hint: 'Score 25+ in Coin Rush.',
    icon: '🕹️',
    check: (s) => s.counters.bestMiniGameScore >= 25,
  },
];

export const ACHIEVEMENT_MAP: Record<AchievementId, AchievementDef> = ACHIEVEMENTS.reduce(
  (acc, a) => {
    acc[a.id] = a;
    return acc;
  },
  {} as Record<AchievementId, AchievementDef>,
);

/**
 * Unlocks any newly satisfied achievements (mutating `save`)
 * and returns the ones that just fired, so the UI can celebrate.
 */
export function evaluateAchievements(save: SaveData): AchievementDef[] {
  const unlocked: AchievementDef[] = [];
  for (const def of ACHIEVEMENTS) {
    if (save.achievements[def.id]) continue;
    let passed = false;
    try {
      passed = def.check(save);
    } catch {
      passed = false;
    }
    if (passed) {
      save.achievements[def.id] = Date.now();
      unlocked.push(def);
    }
  }
  return unlocked;
}
