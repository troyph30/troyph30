// ============================================================================
//  QUESTS, ACHIEVEMENTS, TITLES, DAILY REWARDS
// ============================================================================

// --- quest objective kinds --------------------------------------------------
//  kill:<enemyId> | killAny | collect:<itemId> | reach:<zoneId> | level:<n>
//  boss:<bossId>  | talk:<npcId> | chest | upgrade | equip

export const QUESTS = [
  // ---- MAIN ---------------------------------------------------------------
  {
    id: 'main_1', type: 'MAIN', name: 'First Steps', giver: 'questmaster', minLevel: 1,
    desc: 'Elder Maren wants to see what you can do. Clear out three slimes in the Pixel Forest.',
    objectives: [{ kind: 'kill', target: 'slime', count: 3, label: 'Defeat Pixel Slimes', where: 'Pixel Forest — east gate', zone: 'pixel_forest' }],
    rewards: { xp: 120, coins: 150, items: [{ id: 'p_hp_small', count: 3 }] },
    next: 'main_2',
  },
  {
    id: 'main_2', type: 'MAIN', name: 'Armed and Ready', giver: 'questmaster', minLevel: 2, requires: 'main_1',
    desc: 'A warrior needs a weapon. Equip anything in your weapon slot.',
    objectives: [{ kind: 'equip', target: 'weapon', count: 1, label: 'Equip a weapon' }],
    rewards: { xp: 100, coins: 120, items: [{ id: 'w_iron_sword' }] },
    next: 'main_3',
  },
  {
    id: 'main_3', type: 'MAIN', name: 'Into the Valley', giver: 'questmaster', minLevel: 4, requires: 'main_2',
    desc: 'Scouts have not returned from Bear Valley. Go and see for yourself.',
    objectives: [
      { kind: 'reach', target: 'bear_valley', count: 1, label: 'Reach Bear Valley' },
      { kind: 'kill', target: 'bear', count: 5, label: 'Defeat Valley Bears', where: 'Bear Valley', zone: 'bear_valley' },
    ],
    rewards: { xp: 400, coins: 400, items: [{ id: 'a_leather' }, { id: 'm_silver', count: 2 }] },
    next: 'main_4',
  },
  {
    id: 'main_4', type: 'MAIN', name: 'The Bear King', giver: 'questmaster', minLevel: 8, requires: 'main_3',
    desc: 'The valley will not be safe until its tyrant falls. He waits in the north.',
    objectives: [{ kind: 'boss', target: 'bear_king', count: 1, label: 'Defeat the Bear King', where: 'north of Bear Valley', zone: 'bear_valley' }],
    rewards: { xp: 2000, coins: 1500, items: [{ id: 'm_crystal', count: 3 }], title: 'Boss Slayer' },
    next: 'main_5',
  },
  {
    id: 'main_5', type: 'MAIN', name: 'Deeper Still', giver: 'questmaster', minLevel: 12, requires: 'main_4',
    desc: 'Something is stirring under the mountain. Follow it down.',
    objectives: [
      { kind: 'reach', target: 'dark_cave', count: 1, label: 'Enter the Dark Cave' },
      { kind: 'kill', target: 'golem', count: 3, label: 'Defeat Stone Golems', where: 'Dark Cave', zone: 'dark_cave' },
    ],
    rewards: { xp: 3000, coins: 2200, items: [{ id: 'r_fury' }] },
  },

  // ---- SIDE ---------------------------------------------------------------
  {
    id: 'side_claws', type: 'SIDE', name: 'Bear Hunter', giver: 'blacksmith', minLevel: 5, repeatable: true,
    desc: 'Grum needs claws for a commission. Bring back five.',
    objectives: [{ kind: 'collect', target: 'q_bear_claw', count: 5, label: 'Collect Bear Claws', where: 'drops from Valley Bears', zone: 'bear_valley' }],
    rewards: { xp: 500, coins: 350, items: [{ id: 'm_silver', count: 2 }], title: 'Bear Hunter' },
  },
  {
    id: 'side_locket', type: 'SIDE', name: 'The Lost Locket', giver: 'innkeeper', minLevel: 3,
    desc: 'Bessy lost a locket somewhere in the forest. Bandits are the usual suspects.',
    objectives: [{ kind: 'collect', target: 'q_lost_locket', count: 1, label: 'Recover the Locket', where: 'Road Bandits, Bear Valley', zone: 'bear_valley' }],
    rewards: { xp: 350, coins: 300, items: [{ id: 'r_copper' }] },
  },
  {
    id: 'side_forge', type: 'SIDE', name: 'Proven Steel', giver: 'blacksmith', minLevel: 4,
    desc: 'Grum will not respect you until you have upgraded something yourself.',
    objectives: [{ kind: 'upgrade', count: 1, label: 'Upgrade any equipment' }],
    rewards: { xp: 250, coins: 200, items: [{ id: 'm_iron', count: 4 }] },
  },
  {
    id: 'side_treasure', type: 'SIDE', name: 'Finders Keepers', giver: 'merchant', minLevel: 3, repeatable: true,
    desc: 'Pip will pay for anything you pull out of a chest. No questions.',
    objectives: [{ kind: 'chest', count: 3, label: 'Open world chests', where: 'chests spawn outside the village', zone: 'pixel_forest' }],
    rewards: { xp: 300, coins: 400 },
  },

  // ---- DAILY --------------------------------------------------------------
  {
    id: 'daily_hunt', type: 'DAILY', name: 'Daily Hunt', giver: 'questmaster', minLevel: 1, daily: true,
    desc: 'Thin the local population. Any enemy counts.',
    objectives: [{ kind: 'killAny', count: 12, label: 'Defeat enemies', where: 'anywhere outside the village', zone: 'pixel_forest' }],
    rewards: { xp: 600, coins: 500, items: [{ id: 'p_hp_small', count: 2 }] },
  },
  {
    id: 'daily_gather', type: 'DAILY', name: 'Daily Gathering', giver: 'merchant', minLevel: 2, daily: true,
    desc: 'Harvest what the world offers — trees, rocks, whatever stands still.',
    objectives: [{ kind: 'gather', count: 6, label: 'Gather resources', where: 'ore and trees in the forest', zone: 'pixel_forest' }],
    rewards: { xp: 400, coins: 350, items: [{ id: 'm_iron', count: 2 }] },
  },

  // ---- WEEKLY / BOSS / EXPLORATION ---------------------------------------
  {
    id: 'weekly_slayer', type: 'WEEKLY', name: 'Weekly Slayer', giver: 'guildmaster', minLevel: 6, weekly: true,
    desc: 'A full week of work: one hundred kills.',
    objectives: [{ kind: 'killAny', count: 100, label: 'Defeat enemies', where: 'anywhere outside the village', zone: 'pixel_forest' }],
    rewards: { xp: 5000, coins: 4000, items: [{ id: 'm_crystal', count: 3 }] },
  },
  {
    id: 'boss_titan', type: 'BOSS', name: 'Heart of the Mountain', giver: 'guildmaster', minLevel: 18,
    desc: 'The Magma Titan sleeps in the Volcanic Lands. Wake it. Then end it.',
    objectives: [{ kind: 'boss', target: 'magma_titan', count: 1, label: 'Defeat the Magma Titan', where: 'Volcanic Lands', zone: 'volcanic_lands' }],
    rewards: { xp: 8000, coins: 6000, items: [{ id: 'm_genesis' }], title: 'Titanbreaker' },
  },
  {
    id: 'explore_all', type: 'EXPLORATION', name: 'The Whole Map', giver: 'mystery', minLevel: 5,
    desc: 'See every corner of this world with your own eyes.',
    objectives: [
      { kind: 'reach', target: 'pixel_forest', count: 1, label: 'Pixel Forest' },
      { kind: 'reach', target: 'bear_valley', count: 1, label: 'Bear Valley' },
      { kind: 'reach', target: 'dark_cave', count: 1, label: 'Dark Cave' },
      { kind: 'reach', target: 'volcanic_lands', count: 1, label: 'Volcanic Lands' },
      { kind: 'reach', target: 'frozen_lands', count: 1, label: 'Frozen Lands' },
      { kind: 'reach', target: 'shadow_realm', count: 1, label: 'Shadow Realm' },
    ],
    rewards: { xp: 4000, coins: 3000, title: 'Explorer', items: [{ id: 'c_cape_red' }] },
  },
];

export function getQuest(id) { return QUESTS.find((q) => q.id === id); }

// ---------------------------------------------------------------------------
//  ACHIEVEMENTS
// ---------------------------------------------------------------------------
export const ACHIEVEMENTS = [
  { id: 'first_blood', name: 'First Blood', icon: '🩸', desc: 'Defeat your first enemy.', check: (s) => s.kills >= 1, reward: { coins: 50 } },
  { id: 'bear_hunter', name: 'Bear Hunter', icon: '🐻', desc: 'Defeat 100 bears.', check: (s) => (s.killsBy.bear || 0) >= 100, reward: { coins: 1000, title: 'Bear Hunter' } },
  { id: 'slime_farmer', name: 'Slime Farmer', icon: '🟢', desc: 'Defeat 50 slimes.', check: (s) => (s.killsBy.slime || 0) >= 50, reward: { coins: 300 } },
  { id: 'level_10', name: 'Getting Serious', icon: '🔟', desc: 'Reach level 10.', check: (s) => s.level >= 10, reward: { coins: 500 } },
  { id: 'level_25', name: 'Veteran', icon: '🎖️', desc: 'Reach level 25.', check: (s) => s.level >= 25, reward: { coins: 2000, title: 'Veteran' } },
  { id: 'legend', name: 'Legend', icon: '🏆', desc: 'Reach level 50.', check: (s) => s.level >= 50, reward: { coins: 10000, title: 'Legend' } },
  { id: 'night_walker', name: 'Night Walker', icon: '🌙', desc: 'Explore the world at night.', check: (s) => s.nightExplored, reward: { coins: 200, title: 'Night Walker' } },
  { id: 'boss_slayer', name: 'Boss Slayer', icon: '💀', desc: 'Defeat your first boss.', check: (s) => s.bossKills >= 1, reward: { coins: 1500, title: 'Boss Slayer' } },
  { id: 'raid_leader', name: 'Raid Leader', icon: '👑', desc: 'Defeat all three world bosses.', check: (s) => s.uniqueBossKills >= 3, reward: { coins: 8000, title: 'Raid Leader' } },
  { id: 'collector', name: 'Collector', icon: '🎒', desc: 'Own 40 different items.', check: (s) => s.uniqueItems >= 40, reward: { coins: 1200 } },
  { id: 'plus_five', name: 'Master Smith', icon: '🔨', desc: 'Upgrade an item to +5.', check: (s) => s.maxPlus >= 5, reward: { coins: 1000, title: 'Master Smith' } },
  { id: 'rich', name: 'Pixel Rich', icon: '🪙', desc: 'Hold 10,000 coins at once.', check: (s) => s.maxCoins >= 10000, reward: { title: 'Tycoon' } },
  { id: 'explorer', name: 'Cartographer', icon: '🗺️', desc: 'Visit every zone.', check: (s) => s.zonesVisited >= 8, reward: { coins: 2500, title: 'Explorer' } },
  { id: 'social', name: 'Sociable', icon: '💬', desc: 'Send 10 chat messages.', check: (s) => s.chats >= 10, reward: { coins: 150 } },
  { id: 'chest_hunter', name: 'Treasure Hunter', icon: '🎁', desc: 'Open 25 chests.', check: (s) => s.chests >= 25, reward: { coins: 1500 } },
  { id: 'survivor', name: 'Unkillable', icon: '🛡️', desc: 'Reach level 15 without dying.', check: (s) => s.level >= 15 && s.deaths === 0, reward: { coins: 3000, title: 'Unkillable' } },
  { id: 'daily_7', name: 'Devoted', icon: '📅', desc: 'Claim 7 daily rewards.', check: (s) => s.dailyClaims >= 7, reward: { coins: 2000, title: 'Devoted' } },
  { id: 'quester', name: 'Contractor', icon: '📜', desc: 'Complete 10 quests.', check: (s) => s.questsDone >= 10, reward: { coins: 1500 } },
];

export const TITLES = [
  'Bear Hunter', 'Boss Slayer', 'Explorer', 'Veteran', 'Legend', 'Bull Warrior',
  'Night Walker', 'Master Smith', 'Tycoon', 'Unkillable', 'Devoted', 'Raid Leader',
  'Titanbreaker', 'Newborn',
];

// ---------------------------------------------------------------------------
//  DAILY CHECK-IN — 7 day cycle (spec §27)
// ---------------------------------------------------------------------------
export const DAILY_REWARDS = [
  { day: 1, icon: '🪙', label: '100 Coins',        coins: 100 },
  { day: 2, icon: '🧪', label: 'Health Potions',   items: [{ id: 'p_hp_small', count: 3 }] },
  { day: 3, icon: '🪙', label: '250 Coins',        coins: 250 },
  { day: 4, icon: '💎', label: 'Rare Material',    items: [{ id: 'm_crystal', count: 2 }] },
  { day: 5, icon: '🪙', label: '500 Coins',        coins: 500 },
  { day: 6, icon: '🎁', label: 'Epic Chest',       chest: 'GOLDEN', coins: 300 },
  { day: 7, icon: '👑', label: 'Founders Crown',   items: [{ id: 'c_crown' }], coins: 1000, title: 'Devoted' },
];

// ---------------------------------------------------------------------------
//  CHESTS
// ---------------------------------------------------------------------------
export const CHESTS = {
  WOODEN: { name: 'Wooden Chest', color: '#7a5533', coins: [20, 60], rolls: 1, table: 'common' },
  SILVER: { name: 'Silver Chest', color: '#c3ccd6', coins: [80, 180], rolls: 2, table: 'uncommon' },
  GOLDEN: { name: 'Golden Chest', color: '#e8c45a', coins: [250, 600], rolls: 3, table: 'rare' },
  MYTHIC: { name: 'Mythic Chest', color: '#ff5ad6', coins: [900, 2000], rolls: 4, table: 'mythic' },
};

export const CHEST_TABLES = {
  common: [
    { chance: 0.45, item: 'm_iron' }, { chance: 0.25, item: 'm_wood' },
    { chance: 0.2, item: 'p_hp_small' }, { chance: 0.08, item: 'm_silver' },
    { chance: 0.02, item: 'w_iron_sword' },
  ],
  uncommon: [
    { chance: 0.35, item: 'm_silver' }, { chance: 0.2, item: 'p_hp_large' },
    { chance: 0.2, item: 'm_leather' }, { chance: 0.15, item: 'm_crystal' },
    { chance: 0.07, item: 'b_swift' }, { chance: 0.03, item: 'r_vigor' },
  ],
  rare: [
    { chance: 0.3, item: 'm_crystal' }, { chance: 0.2, item: 'm_ember' },
    { chance: 0.15, item: 'm_frost' }, { chance: 0.14, item: 'p_atk' },
    { chance: 0.1, item: 'r_fortune' }, { chance: 0.07, item: 'a_mage_robe' },
    { chance: 0.04, item: 'c_cape_red' },
  ],
  mythic: [
    { chance: 0.3, item: 'm_void' }, { chance: 0.2, item: 'm_genesis' },
    { chance: 0.16, item: 'r_arcane' }, { chance: 0.14, item: 'w_void_scythe' },
    { chance: 0.1, item: 'a_bulltoshi_plate' }, { chance: 0.06, item: 'c_wings' },
    { chance: 0.04, item: 'w_bulltoshi_blade' },
  ],
};
