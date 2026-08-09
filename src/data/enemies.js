// ============================================================================
//  ENEMIES + LOOT TABLES
// ============================================================================

export const ENEMIES = {};

function def(o) {
  o.hp = o.hp ?? 30;
  o.speed = o.speed ?? 26;
  o.attack = o.attack ?? 6;
  o.defense = o.defense ?? 2;
  o.xp = o.xp ?? Math.round(o.hp * 0.5 + o.attack * 2);
  o.coins = o.coins ?? [Math.max(1, Math.round(o.level * 1.5)), Math.round(o.level * 4 + 6)];
  o.aggro = o.aggro ?? 96;
  o.range = o.range ?? 20;
  o.cooldown = o.cooldown ?? 1.4;
  o.size = o.size ?? 1;
  o.kind = o.kind ?? 'melee';
  ENEMIES[o.id] = o;
  return o;
}

// --- Pixel Forest -----------------------------------------------------------
def({
  id: 'slime', name: 'Pixel Slime', level: 1, hp: 28, attack: 5, defense: 1, speed: 20, xp: 12,
  body: 'blob', color: '#6fae5a', accent: '#8fd07a', element: 'NATURE', tag: 'forest',
  loot: [
    { chance: 0.62, coins: [3, 9] },
    { chance: 0.30, item: 'm_wood' },
    { chance: 0.10, item: 'm_leather' },
    { chance: 0.04, item: 'p_hp_small' },
    { chance: 0.01, item: 'w_iron_sword' },
  ],
});
def({
  id: 'boar', name: 'Wild Boar', level: 3, hp: 52, attack: 9, defense: 3, speed: 40, xp: 22,
  body: 'quad', color: '#7a5533', accent: '#3a2a1c', tag: 'forest', charge: true,
  loot: [
    { chance: 0.6, coins: [5, 14] },
    { chance: 0.3, item: 'm_leather' },
    { chance: 0.08, item: 'b_leather' },
    { chance: 0.02, item: 'm_silver' },
  ],
});
def({
  id: 'wisp', name: 'Forest Wisp', level: 4, hp: 34, attack: 12, defense: 1, speed: 34, xp: 26,
  body: 'wisp', color: '#9de8b0', accent: '#e8fff0', element: 'NATURE', tag: 'forest',
  kind: 'ranged', range: 110, cooldown: 2.0, night: true,
  loot: [
    { chance: 0.5, coins: [6, 16] },
    { chance: 0.28, item: 'm_wood' },
    { chance: 0.14, item: 'p_mp_small' },
    { chance: 0.06, item: 'o_torch' },
  ],
});

// --- Bear Valley ------------------------------------------------------------
def({
  id: 'bear', name: 'Valley Bear', level: 6, hp: 110, attack: 16, defense: 7, speed: 32, xp: 55, size: 1.5,
  body: 'quad', color: '#5f4530', accent: '#33241a', tag: 'bear',
  loot: [
    { chance: 0.60, coins: [12, 30] },
    { chance: 0.25, item: 'm_leather' },
    { chance: 0.10, item: 'm_silver' },
    { chance: 0.22, item: 'q_bear_claw' },
    { chance: 0.04, item: 'a_bear_hide' },
    { chance: 0.01, item: 'w_bull_sword' },
  ],
});
def({
  id: 'bandit', name: 'Road Bandit', level: 8, hp: 96, attack: 20, defense: 6, speed: 46, xp: 62,
  body: 'humanoid', color: '#4a4f5e', accent: '#8a3a3a', tag: 'bear',
  loot: [
    { chance: 0.7, coins: [20, 48] },
    { chance: 0.16, item: 'p_hp_small' },
    { chance: 0.10, item: 'm_silver' },
    { chance: 0.05, item: 'w_hunter_bow' },
    { chance: 0.02, item: 'r_copper' },
  ],
});

// --- Dark Cave --------------------------------------------------------------
def({
  id: 'bat', name: 'Cave Bat', level: 9, hp: 70, attack: 18, defense: 4, speed: 62, xp: 58,
  body: 'wisp', color: '#4a3f5e', accent: '#221c33', tag: 'cave', erratic: true,
  loot: [
    { chance: 0.55, coins: [14, 34] },
    { chance: 0.3, item: 'm_iron' },
    { chance: 0.1, item: 'm_crystal' },
    { chance: 0.05, item: 'q_cave_key' },
  ],
});
def({
  id: 'golem', name: 'Stone Golem', level: 12, hp: 260, attack: 26, defense: 18, speed: 18, xp: 130, size: 1.5,
  body: 'golem', color: '#6a6f78', accent: '#3a3f47', tag: 'cave',
  loot: [
    { chance: 0.6, coins: [40, 90] },
    { chance: 0.4, item: 'm_iron' },
    { chance: 0.2, item: 'm_crystal' },
    { chance: 0.08, item: 'a_iron_plate' },
    { chance: 0.03, item: 'b_iron_greaves' },
  ],
});

// --- Volcanic Lands ---------------------------------------------------------
def({
  id: 'imp', name: 'Ember Imp', level: 14, hp: 130, attack: 30, defense: 8, speed: 54, xp: 140,
  body: 'humanoid', color: '#c2452a', accent: '#ffb15a', element: 'FIRE', tag: 'volcano',
  kind: 'ranged', range: 120, cooldown: 1.8,
  loot: [
    { chance: 0.6, coins: [45, 100] },
    { chance: 0.3, item: 'm_ember' },
    { chance: 0.1, item: 'p_hp_large' },
    { chance: 0.05, item: 'w_ember_staff' },
  ],
});
def({
  id: 'magma_hound', name: 'Magma Hound', level: 16, hp: 210, attack: 38, defense: 12, speed: 66, xp: 180,
  body: 'quad', color: '#8a2f1c', accent: '#ff7a34', element: 'FIRE', tag: 'volcano', charge: true,
  loot: [
    { chance: 0.6, coins: [60, 130] },
    { chance: 0.35, item: 'm_ember' },
    { chance: 0.08, item: 'm_void' },
    { chance: 0.04, item: 'w_great_hammer' },
  ],
});

// --- Frozen Lands -----------------------------------------------------------
def({
  id: 'frost_wolf', name: 'Frost Wolf', level: 17, hp: 200, attack: 36, defense: 14, speed: 70, xp: 185,
  body: 'quad', color: '#8fa8bd', accent: '#dff0ff', element: 'ICE', tag: 'frozen', pack: true,
  loot: [
    { chance: 0.6, coins: [60, 130] },
    { chance: 0.35, item: 'm_frost' },
    { chance: 0.1, item: 'h_frost_helm' },
    { chance: 0.04, item: 'w_frost_spear' },
  ],
});
def({
  id: 'ice_revenant', name: 'Ice Revenant', level: 19, hp: 280, attack: 44, defense: 20, speed: 34, xp: 240, size: 1.5,
  body: 'humanoid', color: '#6d8b96', accent: '#c2dae1', element: 'ICE', tag: 'frozen',
  loot: [
    { chance: 0.6, coins: [80, 170] },
    { chance: 0.35, item: 'm_frost' },
    { chance: 0.12, item: 'm_void' },
    { chance: 0.05, item: 'a_shadow_mail' },
  ],
});

// --- Shadow Realm -----------------------------------------------------------
def({
  id: 'shade', name: 'Shade', level: 22, hp: 300, attack: 52, defense: 18, speed: 58, xp: 320,
  body: 'wisp', color: '#3b3255', accent: '#9a5cff', element: 'SHADOW', tag: 'shadow', phase: true,
  loot: [
    { chance: 0.6, coins: [110, 240] },
    { chance: 0.3, item: 'm_void' },
    { chance: 0.1, item: 'w_shadow_dagger' },
    { chance: 0.05, item: 'b_void_step' },
    { chance: 0.01, item: 'w_void_scythe' },
  ],
});
def({
  id: 'void_knight', name: 'Void Knight', level: 26, hp: 520, attack: 70, defense: 34, speed: 40, xp: 520, size: 1.5,
  body: 'humanoid', color: '#2b2540', accent: '#6b5cff', element: 'VOID', tag: 'shadow',
  loot: [
    { chance: 0.7, coins: [200, 420] },
    { chance: 0.4, item: 'm_void' },
    { chance: 0.12, item: 'o_grimoire' },
    { chance: 0.06, item: 'm_genesis' },
    { chance: 0.02, item: 'w_bulltoshi_blade' },
  ],
});

// ---------------------------------------------------------------------------
//  BOSSES — multi-phase, co-op ready (spec §33)
// ---------------------------------------------------------------------------
export const BOSSES = {};
function boss(o) {
  o.isBoss = true;
  o.size = o.size ?? 2.2;
  o.aggro = 260;
  ENEMIES[o.id] = o;
  BOSSES[o.id] = o;
  return o;
}

boss({
  id: 'bear_king', name: 'BEAR KING', title: 'Tyrant of the Valley', level: 12,
  hp: 10000, attack: 34, defense: 16, speed: 30, xp: 2400, coins: [800, 1500],
  body: 'quad', color: '#4a3524', accent: '#e8c45a', tag: 'bear', zone: 'bear_valley',
  range: 42, cooldown: 2.2,
  phases: [
    { at: 1.00, name: 'I — The Challenge', speed: 30, cooldown: 2.2, moves: ['swipe', 'roar'] },
    { at: 0.65, name: 'II — Enraged',      speed: 44, cooldown: 1.5, moves: ['swipe', 'charge', 'roar'], attackMult: 1.25 },
    { at: 0.30, name: 'III — Last Stand',  speed: 54, cooldown: 1.1, moves: ['swipe', 'charge', 'quake', 'summon'], attackMult: 1.5 },
  ],
  loot: [
    { chance: 1.0, coins: [800, 1500] },
    { chance: 1.0, item: 'm_crystal', count: 3 },
    { chance: 0.6, item: 'a_bear_hide' },
    { chance: 0.35, item: 'w_great_hammer' },
    { chance: 0.2, item: 'r_horn_amulet' },
    { chance: 0.08, item: 'c_cape_red' },
    { chance: 0.03, item: 'w_bulltoshi_blade' },
  ],
});

boss({
  id: 'magma_titan', name: 'MAGMA TITAN', title: 'Heart of the Mountain', level: 20,
  hp: 24000, attack: 62, defense: 30, speed: 26, xp: 6000, coins: [2000, 3600],
  body: 'golem', color: '#7a2a18', accent: '#ff7a34', element: 'FIRE', tag: 'volcano', zone: 'volcanic',
  range: 52, cooldown: 2.4,
  phases: [
    { at: 1.00, name: 'I — Awakening', speed: 22, cooldown: 2.4, moves: ['slam', 'lavawave'] },
    { at: 0.60, name: 'II — Eruption', speed: 32, cooldown: 1.7, moves: ['slam', 'lavawave', 'meteors'], attackMult: 1.3 },
    { at: 0.25, name: 'III — Meltdown', speed: 40, cooldown: 1.2, moves: ['slam', 'meteors', 'quake', 'summon'], attackMult: 1.6 },
  ],
  loot: [
    { chance: 1.0, coins: [2000, 3600] },
    { chance: 1.0, item: 'm_ember', count: 5 },
    { chance: 0.5, item: 'm_void', count: 2 },
    { chance: 0.3, item: 'a_bulltoshi_plate' },
    { chance: 0.2, item: 'o_aegis' },
    { chance: 0.08, item: 'c_wings' },
  ],
});

boss({
  id: 'void_sovereign', name: 'VOID SOVEREIGN', title: 'The Unmade', level: 30,
  hp: 60000, attack: 96, defense: 44, speed: 38, xp: 18000, coins: [6000, 11000],
  body: 'humanoid', color: '#1e1a2b', accent: '#6b5cff', element: 'VOID', tag: 'shadow', zone: 'shadow_realm',
  range: 60, cooldown: 2.0, size: 2.6,
  phases: [
    { at: 1.00, name: 'I — Silence',   speed: 34, cooldown: 2.0, moves: ['rift', 'sweep'] },
    { at: 0.70, name: 'II — Unmaking', speed: 46, cooldown: 1.5, moves: ['rift', 'sweep', 'nova'], attackMult: 1.25 },
    { at: 0.40, name: 'III — Collapse', speed: 56, cooldown: 1.1, moves: ['rift', 'nova', 'summon', 'quake'], attackMult: 1.5 },
    { at: 0.15, name: 'IV — Horizon',  speed: 66, cooldown: 0.85, moves: ['nova', 'rift', 'quake', 'summon'], attackMult: 1.9 },
  ],
  loot: [
    { chance: 1.0, coins: [6000, 11000] },
    { chance: 1.0, item: 'm_genesis', count: 3 },
    { chance: 0.5, item: 'r_genesis_seal' },
    { chance: 0.35, item: 'w_genesis' },
    { chance: 0.15, item: 'c_crown' },
  ],
});

export function getEnemy(id) { return ENEMIES[id]; }

/** Scales a base definition to a zone's level band. */
export function scaleEnemy(base, level) {
  const d = Math.max(0, level - base.level);
  const m = 1 + d * 0.14;
  return {
    ...base,
    level,
    hp: Math.round(base.hp * m),
    attack: Math.round(base.attack * (1 + d * 0.11)),
    defense: Math.round(base.defense * (1 + d * 0.09)),
    xp: Math.round(base.xp * (1 + d * 0.16)),
  };
}
