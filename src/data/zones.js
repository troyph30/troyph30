// ============================================================================
//  ZONES — the world map is data, so new areas are additive (spec §13).
// ============================================================================

export const ZONES = {
  bull_village: {
    id: 'bull_village', name: 'Bull Village', short: 'VILLAGE',
    w: 88, h: 64, biome: 'village', foliage: 'forest',
    levelBand: [1, 3], safe: true, pvp: false, music: 'village',
    desc: 'Home of the herd. Shops, quests and a warm fire.',
    exits: [
      { side: 'east', to: 'pixel_forest' },
      { side: 'north', to: 'bulltoshi_arena' },
    ],
    spawns: [],
    spawn: { x: 36, y: 40 },
    ambient: { birds: true, fireflies: false, leaves: true },
    mapPos: { x: 2, y: 2 },
  },
  pixel_forest: {
    id: 'pixel_forest', name: 'Pixel Forest', short: 'FOREST',
    w: 96, h: 80, biome: 'forest', foliage: 'forest',
    levelBand: [1, 5], music: 'forest',
    desc: 'Dense canopy, soft rain, easy prey.',
    exits: [
      { side: 'west', to: 'bull_village' },
      { side: 'east', to: 'bear_valley' },
    ],
    spawns: [
      { id: 'slime', weight: 5, max: 10 },
      { id: 'boar', weight: 3, max: 6 },
      { id: 'wisp', weight: 2, max: 5, nightOnly: true },
    ],
    density: 1.35,
    ambient: { birds: true, fireflies: true, leaves: true },
    mapPos: { x: 3, y: 2 },
  },
  bear_valley: {
    id: 'bear_valley', name: 'Bear Valley', short: 'VALLEY',
    w: 104, h: 88, biome: 'valley', foliage: 'autumn',
    levelBand: [5, 10], music: 'wild',
    desc: 'Open ground, tall grass, and things much larger than you.',
    exits: [
      { side: 'west', to: 'pixel_forest' },
      { side: 'north', to: 'dark_cave' },
      { side: 'east', to: 'volcanic_lands' },
    ],
    spawns: [
      { id: 'bear', weight: 5, max: 9 },
      { id: 'boar', weight: 3, max: 6 },
      { id: 'bandit', weight: 2, max: 5 },
    ],
    boss: { id: 'bear_king', at: { x: 0.5, y: 0.16 }, respawn: 300 },
    density: 0.75,
    ambient: { birds: true, leaves: true },
    mapPos: { x: 4, y: 2 },
  },
  dark_cave: {
    id: 'dark_cave', name: 'Dark Cave', short: 'CAVE',
    w: 88, h: 72, biome: 'cave', foliage: 'dead',
    levelBand: [9, 14], music: 'cave', dark: true,
    desc: 'No sunlight reaches here. Bring a torch.',
    exits: [{ side: 'south', to: 'bear_valley' }, { side: 'north', to: 'frozen_lands' }],
    spawns: [
      { id: 'bat', weight: 5, max: 12 },
      { id: 'golem', weight: 2, max: 4 },
    ],
    density: 0.5,
    ambient: { drips: true },
    mapPos: { x: 4, y: 1 },
  },
  volcanic_lands: {
    id: 'volcanic_lands', name: 'Volcanic Lands', short: 'VOLCANO',
    w: 104, h: 88, biome: 'volcano', foliage: 'ember',
    levelBand: [14, 20], music: 'volcano',
    desc: 'Ash in the air and fire underfoot.',
    exits: [{ side: 'west', to: 'bear_valley' }, { side: 'east', to: 'shadow_realm' }],
    spawns: [
      { id: 'imp', weight: 4, max: 8 },
      { id: 'magma_hound', weight: 3, max: 6 },
    ],
    boss: { id: 'magma_titan', at: { x: 0.82, y: 0.5 }, respawn: 420 },
    density: 0.35,
    ambient: { embers: true },
    mapPos: { x: 5, y: 2 },
  },
  frozen_lands: {
    id: 'frozen_lands', name: 'Frozen Lands', short: 'FROZEN',
    w: 100, h: 84, biome: 'frozen', foliage: 'frost',
    levelBand: [16, 22], music: 'frozen',
    desc: 'White silence. Wolves in the white silence.',
    exits: [{ side: 'south', to: 'dark_cave' }],
    spawns: [
      { id: 'frost_wolf', weight: 4, max: 9 },
      { id: 'ice_revenant', weight: 2, max: 5 },
    ],
    density: 0.65,
    forceWeather: 'SNOW',
    ambient: { snowdrift: true },
    mapPos: { x: 4, y: 0 },
  },
  shadow_realm: {
    id: 'shadow_realm', name: 'Shadow Realm', short: 'SHADOW',
    w: 112, h: 96, biome: 'shadow', foliage: 'shadow',
    levelBand: [22, 32], music: 'shadow', dark: true,
    desc: 'The end of the map. Nothing here wants you.',
    exits: [{ side: 'west', to: 'volcanic_lands' }],
    spawns: [
      { id: 'shade', weight: 4, max: 9 },
      { id: 'void_knight', weight: 2, max: 4 },
    ],
    boss: { id: 'void_sovereign', at: { x: 0.5, y: 0.14 }, respawn: 600 },
    density: 0.6,
    ambient: { voidmotes: true },
    mapPos: { x: 6, y: 2 },
  },
  bulltoshi_arena: {
    id: 'bulltoshi_arena', name: 'Bulltoshi Arena', short: 'ARENA',
    w: 64, h: 56, biome: 'arena', foliage: 'forest',
    levelBand: [1, 40], safe: true, pvp: true, music: 'arena',
    desc: 'Duels only. Blood stays in the sand.',
    exits: [{ side: 'south', to: 'bull_village' }],
    spawns: [],
    spawn: { x: 32, y: 44 },
    ambient: { crowd: true },
    mapPos: { x: 2, y: 1 },
  },
};

export const ZONE_LIST = Object.values(ZONES);
export const START_ZONE = 'bull_village';

export function getZone(id) { return ZONES[id] || ZONES[START_ZONE]; }

/** Opposite edge, for arriving through a portal. */
export const OPPOSITE = { north: 'south', south: 'north', east: 'west', west: 'east' };
