import type { ItemDef, ItemId } from './types';

export const ITEMS: Record<ItemId, ItemDef> = {
  apple: {
    id: 'apple',
    name: 'APPLE',
    icon: '🍎',
    kind: 'food',
    price: 8,
    effects: { hunger: 20, happiness: 3 },
    xp: 5,
    blurb: 'Crisp and cheap. A bull classic.',
  },
  carrot: {
    id: 'carrot',
    name: 'CARROT',
    icon: '🥕',
    kind: 'food',
    price: 6,
    effects: { hunger: 15, happiness: 2, energy: 3 },
    xp: 5,
    blurb: 'Crunchy. Slightly energising.',
  },
  treat: {
    id: 'treat',
    name: 'TREAT',
    icon: '🍪',
    kind: 'food',
    price: 12,
    effects: { hunger: 12, happiness: 12 },
    xp: 6,
    blurb: 'Not very filling, extremely fun.',
  },
  goldenApple: {
    id: 'goldenApple',
    name: 'GOLDEN APPLE',
    icon: '🌟',
    kind: 'food',
    price: 40,
    effects: { hunger: 45, happiness: 25, energy: 10 },
    xp: 20,
    blurb: 'A legendary snack. Fills everything.',
  },
  energyDrink: {
    id: 'energyDrink',
    name: 'ENERGY DRINK',
    icon: '🥤',
    kind: 'drink',
    price: 18,
    effects: { energy: 35, happiness: 4, hunger: -4 },
    xp: 6,
    blurb: 'Wakes a sleepy bull right up.',
  },
  soap: {
    id: 'soap',
    name: 'SOAP',
    icon: '🧼',
    kind: 'care',
    price: 10,
    effects: { hygiene: 40, happiness: 4 },
    xp: 6,
    blurb: 'Extra bubbles for a deep clean.',
  },
  toyBall: {
    id: 'toyBall',
    name: 'TOY BALL',
    icon: '⚽',
    kind: 'toy',
    price: 15,
    effects: { happiness: 25, energy: -4 },
    xp: 8,
    blurb: 'Instant fun without a mini-game.',
  },
};

export const ITEM_ORDER: ItemId[] = [
  'apple',
  'carrot',
  'treat',
  'goldenApple',
  'energyDrink',
  'soap',
  'toyBall',
];

export const SHOP_ORDER: ItemId[] = ITEM_ORDER;

/** What a brand new bull starts with. */
export const STARTING_INVENTORY: Partial<Record<ItemId, number>> = {
  apple: 3,
  carrot: 2,
  soap: 1,
};

export function isFoodItem(id: ItemId): boolean {
  const kind = ITEMS[id].kind;
  return kind === 'food' || kind === 'drink';
}
