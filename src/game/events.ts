import {
  DIRTY_LINES,
  HAPPY_LINES,
  HUNGRY_LINES,
  IDLE_LINES,
  SAD_LINES,
  TIRED_LINES,
} from './constants';
import type { ItemId, SaveData, Stats } from './types';

export const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];

/** Chooses an idle line that fits how the bull is currently doing. */
export function idleLine(save: SaveData): string {
  const { hunger, energy, happiness, hygiene } = save.stats;
  if (hunger < 35) return pick(HUNGRY_LINES);
  if (energy < 30) return pick(TIRED_LINES);
  if (hygiene < 35) return pick(DIRTY_LINES);
  if (happiness < 40) return pick(SAD_LINES);
  if (happiness > 85) return pick(HAPPY_LINES);
  return pick(IDLE_LINES);
}

export interface RandomEvent {
  text: string;
  detail: string;
  stats?: Partial<Stats>;
  coins?: number;
  xp?: number;
  item?: ItemId;
}

const EVENT_POOL: RandomEvent[] = [
  {
    text: 'Your Bull found a snack!',
    detail: '+8 HUNGER',
    stats: { hunger: 8 },
  },
  {
    text: 'Your Bull is dancing!',
    detail: '+6 HAPPY',
    stats: { happiness: 6 },
  },
  {
    text: 'Your Bull found a shiny coin!',
    detail: '+10 BULL COINS',
    coins: 10,
  },
  {
    text: 'Your Bull took a power nap.',
    detail: '+7 ENERGY',
    stats: { energy: 7 },
  },
  {
    text: 'Your Bull rolled in fresh hay.',
    detail: '+6 CLEAN',
    stats: { hygiene: 6 },
  },
  {
    text: 'Your Bull practised its charge.',
    detail: '+8 XP',
    xp: 8,
  },
  {
    text: 'A friendly bird dropped an apple.',
    detail: '+1 APPLE',
    item: 'apple',
  },
  {
    text: 'Your Bull stared at a green candle.',
    detail: '+5 HAPPY',
    stats: { happiness: 5 },
  },
  {
    text: 'Your Bull found a lost carrot.',
    detail: '+1 CARROT',
    item: 'carrot',
  },
];

/** Roughly one event every few minutes of active play. */
export const RANDOM_EVENT_CHANCE_PER_TICK = 0.012;

export function rollRandomEvent(): RandomEvent {
  return pick(EVENT_POOL);
}
