// ============================================================================
//  ITEM DATABASE
// ============================================================================
//  Definitions are static; the player owns *instances* ({ id, uid, plus, count })
//  so the same sword can exist at +0 and +7 in different bags.
// ============================================================================

import { RARITY } from '../render/palette.js';

export const SLOTS = ['head', 'body', 'weapon', 'offhand', 'boots', 'acc1', 'acc2'];
export const SLOT_LABEL = {
  head: 'HEAD', body: 'BODY', weapon: 'WEAPON', offhand: 'OFFHAND',
  boots: 'BOOTS', acc1: 'ACC 1', acc2: 'ACC 2',
};
export const CATEGORIES = ['WEAPONS', 'ARMOR', 'HELMETS', 'BOOTS', 'ACCESSORIES', 'POTIONS', 'MATERIALS', 'QUEST', 'COSMETICS'];

export const ITEMS = {};

function def(o) {
  o.stats = o.stats || {};
  o.stack = o.stack ?? (o.type === 'potion' || o.type === 'material' || o.type === 'quest' ? 99 : 1);
  o.price = o.price ?? Math.round(20 * (RARITY[o.rarity]?.mult || 1) * (1 + (o.level || 1) * 0.5));
  o.sell = o.sell ?? Math.max(1, Math.floor(o.price * 0.35));
  o.upgradable = o.upgradable ?? !!o.slot;
  ITEMS[o.id] = o;
  return o;
}

// ---------------------------------------------------------------------------
//  WEAPONS
// ---------------------------------------------------------------------------
def({ id: 'w_stick',      name: 'Training Stick', icon: '🪵', type: 'weapon', slot: 'weapon', rarity: 'COMMON',    level: 1,  stats: { atk: 3 },                 visual: { style: 'sword', color: '#8a6a3a' }, desc: 'It is technically a weapon.' });
def({ id: 'w_iron_sword', name: 'Iron Sword',     icon: '🗡️', type: 'weapon', slot: 'weapon', rarity: 'COMMON',    level: 2,  stats: { atk: 7 },                 visual: { style: 'sword', color: '#c3ccd6' }, desc: 'Village-forged. Reliable.' });
def({ id: 'w_bull_sword', name: 'Bull Sword',     icon: '⚔️', type: 'weapon', slot: 'weapon', rarity: 'UNCOMMON',  level: 5,  stats: { atk: 14, spd: 2 },        visual: { style: 'sword', color: '#d8c07a' }, desc: 'Forged from a fallen bull-knight blade.' });
def({ id: 'w_hunter_bow', name: 'Hunter Bow',     icon: '🏹', type: 'weapon', slot: 'weapon', rarity: 'UNCOMMON',  level: 5,  stats: { atk: 12, spd: 4, luck: 2 }, visual: { style: 'bow', color: '#8a6a3a' }, desc: 'Light, fast, forest-made.' });
def({ id: 'w_war_axe',    name: 'War Axe',        icon: '🪓', type: 'weapon', slot: 'weapon', rarity: 'UNCOMMON',  level: 7,  stats: { atk: 19, spd: -2 },       visual: { style: 'axe', color: '#b0b8c4' }, desc: 'Heavy. Very heavy.' });
def({ id: 'w_frost_spear',name: 'Frost Spear',    icon: '🔱', type: 'weapon', slot: 'weapon', rarity: 'RARE',      level: 10, stats: { atk: 24, spd: 3, pow: 4 }, visual: { style: 'spear', color: '#8fd6ff' }, desc: 'The tip never stops steaming.' });
def({ id: 'w_ember_staff',name: 'Ember Staff',    icon: '🪄', type: 'weapon', slot: 'weapon', rarity: 'RARE',      level: 10, stats: { atk: 18, mana: 30, pow: 8 }, visual: { style: 'staff', color: '#ff9a3c' }, desc: 'Mana flows like heat off stone.' });
def({ id: 'w_shadow_dagger', name: 'Shadow Dagger', icon: '🔪', type: 'weapon', slot: 'weapon', rarity: 'RARE',   level: 12, stats: { atk: 21, spd: 8, luck: 6 }, visual: { style: 'dagger', color: '#9a5cff' }, desc: 'Makes no sound at all.' });
def({ id: 'w_great_hammer', name: 'Bull Crusher', icon: '🔨', type: 'weapon', slot: 'weapon', rarity: 'EPIC',     level: 15, stats: { atk: 38, def: 6, spd: -4 }, visual: { style: 'hammer', color: '#c9a13c' }, desc: 'Swing first. Aim never.' });
def({ id: 'w_void_scythe', name: 'Void Scythe',   icon: '☠️', type: 'weapon', slot: 'weapon', rarity: 'EPIC',     level: 18, stats: { atk: 42, pow: 12, luck: 4 }, visual: { style: 'scythe', color: '#9a5cff' }, desc: 'Harvests more than wheat.' });
def({ id: 'w_bulltoshi_blade', name: 'Bulltoshi Blade', icon: '🌟', type: 'weapon', slot: 'weapon', rarity: 'LEGENDARY', level: 24, stats: { atk: 62, pow: 18, spd: 6, luck: 8 }, visual: { style: 'greatsword', color: '#ffd77a' }, desc: 'The first blade. It remembers every wielder.' });
def({ id: 'w_genesis',    name: 'Genesis Edge',   icon: '💠', type: 'weapon', slot: 'weapon', rarity: 'MYTHIC',   level: 32, stats: { atk: 88, pow: 30, spd: 10, luck: 14 }, visual: { style: 'greatsword', color: '#ff5ad6' }, desc: 'Block zero. Cut anything.' });

// ---------------------------------------------------------------------------
//  BODY
// ---------------------------------------------------------------------------
def({ id: 'a_cloth',      name: 'Cloth Tunic',    icon: '👕', type: 'armor', slot: 'body', rarity: 'COMMON',   level: 1,  stats: { def: 3, hp: 10 },          visual: { style: 'tunic', color: '#5a6f8a' }, desc: 'Soft. Not protective.' });
def({ id: 'a_leather',    name: 'Leather Vest',   icon: '🦺', type: 'armor', slot: 'body', rarity: 'COMMON',   level: 3,  stats: { def: 7, hp: 18 },          visual: { style: 'tunic', color: '#7a5533' }, desc: 'Smells like the tannery.' });
def({ id: 'a_forest',     name: 'Forest Cloak',   icon: '🥋', type: 'armor', slot: 'body', rarity: 'UNCOMMON', level: 6,  stats: { def: 11, hp: 26, spd: 3 }, visual: { style: 'cloak', color: '#3f5f3a' }, desc: 'Woven with living thread.' });
def({ id: 'a_iron_plate', name: 'Iron Plate',     icon: '🛡️', type: 'armor', slot: 'body', rarity: 'UNCOMMON', level: 8,  stats: { def: 18, hp: 34, spd: -3 }, visual: { style: 'armor', color: '#8a93a0' }, desc: 'Heavy enough to matter.' });
def({ id: 'a_mage_robe',  name: 'Arcane Robe',    icon: '🧥', type: 'armor', slot: 'body', rarity: 'RARE',     level: 11, stats: { def: 13, mana: 45, pow: 10 }, visual: { style: 'robe', color: '#4a3f8a' }, desc: 'Stitched with mana-thread.' });
def({ id: 'a_bear_hide',  name: 'Bear Hide Armor',icon: '🐻', type: 'armor', slot: 'body', rarity: 'RARE',     level: 13, stats: { def: 24, hp: 60 },         visual: { style: 'armor', color: '#6b4526' }, desc: 'It was warm once.' });
def({ id: 'a_shadow_mail', name: 'Shadow Mail',   icon: '🕸️', type: 'armor', slot: 'body', rarity: 'EPIC',     level: 18, stats: { def: 32, hp: 70, spd: 5, luck: 6 }, visual: { style: 'armor', color: '#3b3255' }, desc: 'Light drains off it.' });
def({ id: 'a_bulltoshi_plate', name: 'Bulltoshi Plate', icon: '👑', type: 'armor', slot: 'body', rarity: 'LEGENDARY', level: 25, stats: { def: 52, hp: 140, pow: 12 }, visual: { style: 'armor', color: '#d8b45a' }, desc: 'Worn by the first of the herd.' });

// ---------------------------------------------------------------------------
//  HELMETS
// ---------------------------------------------------------------------------
def({ id: 'h_bandana',    name: 'Bandana',        icon: '🎽', type: 'helmet', slot: 'head', rarity: 'COMMON',   level: 1,  stats: { def: 2, spd: 2 },   visual: { style: 'cap', color: '#8a3a3a' }, desc: 'Keeps sweat out of your eyes.' });
def({ id: 'h_iron_helm',  name: 'Iron Helm',      icon: '⛑️', type: 'helmet', slot: 'head', rarity: 'COMMON',   level: 4,  stats: { def: 8, hp: 12 },   visual: { style: 'helm', color: '#8a93a0' }, desc: 'Dented, but honest.' });
def({ id: 'h_hood',       name: 'Traveler Hood',  icon: '🧢', type: 'helmet', slot: 'head', rarity: 'UNCOMMON', level: 6,  stats: { def: 6, spd: 4, luck: 3 }, visual: { style: 'hood', color: '#2b2f38' }, desc: 'Nobody looks twice at a hood.' });
def({ id: 'h_frost_helm', name: 'Frost Helm',     icon: '🪖', type: 'helmet', slot: 'head', rarity: 'RARE',     level: 12, stats: { def: 17, hp: 30, pow: 5 }, visual: { style: 'helm', color: '#9ed4e6' }, desc: 'Cold to the touch. Always.' });
def({ id: 'h_wizard_hat',  name: 'Wizard Hat',    icon: '🎩', type: 'helmet', slot: 'head', rarity: 'RARE',     level: 12, stats: { def: 8, mana: 40, pow: 12 }, visual: { style: 'wizard', color: '#3f3a6b' }, desc: 'Slightly too large. Always has been.' });
def({ id: 'h_bull_crown', name: 'Bull Crown',     icon: '👑', type: 'helmet', slot: 'head', rarity: 'LEGENDARY', level: 22, stats: { def: 28, hp: 80, luck: 12, pow: 10 }, visual: { style: 'crown', color: '#e8c45a' }, desc: 'Heavy is the head.' });

// ---------------------------------------------------------------------------
//  BOOTS
// ---------------------------------------------------------------------------
def({ id: 'b_worn',       name: 'Worn Boots',     icon: '👞', type: 'boots', slot: 'boots', rarity: 'COMMON',   level: 1, stats: { def: 1, spd: 3 },  visual: { color: '#4a3527' }, desc: 'They have seen roads.' });
def({ id: 'b_leather',    name: 'Leather Boots',  icon: '🥾', type: 'boots', slot: 'boots', rarity: 'COMMON',   level: 3, stats: { def: 4, spd: 5 },  visual: { color: '#6b4526' }, desc: 'Comfortable enough.' });
def({ id: 'b_swift',      name: 'Swift Treads',   icon: '👟', type: 'boots', slot: 'boots', rarity: 'UNCOMMON', level: 7, stats: { def: 6, spd: 11 }, visual: { color: '#3f8a6b' }, desc: 'Barely touch the ground.' });
def({ id: 'b_iron_greaves', name: 'Iron Greaves', icon: '🦿', type: 'boots', slot: 'boots', rarity: 'RARE',     level: 12, stats: { def: 16, hp: 24, spd: 2 }, visual: { color: '#8a93a0' }, desc: 'Stomp with authority.' });
def({ id: 'b_void_step',  name: 'Void Steps',     icon: '🌀', type: 'boots', slot: 'boots', rarity: 'EPIC',     level: 19, stats: { def: 18, spd: 18, luck: 6 }, visual: { color: '#6b5cff' }, desc: 'Each step lands slightly elsewhere.' });

// ---------------------------------------------------------------------------
//  OFFHAND
// ---------------------------------------------------------------------------
def({ id: 'o_wood_shield', name: 'Wooden Shield', icon: '🛡️', type: 'offhand', slot: 'offhand', rarity: 'COMMON',   level: 2, stats: { def: 6, hp: 10 },   visual: { style: 'shield', color: '#7a5533' }, desc: 'Better than nothing.' });
def({ id: 'o_iron_shield', name: 'Iron Shield',   icon: '🛡️', type: 'offhand', slot: 'offhand', rarity: 'UNCOMMON', level: 6, stats: { def: 14, hp: 22 },  visual: { style: 'shield', color: '#8a93a0' }, desc: 'A wall you can carry.' });
def({ id: 'o_mana_orb',    name: 'Mana Orb',      icon: '🔮', type: 'offhand', slot: 'offhand', rarity: 'RARE',     level: 10, stats: { mana: 55, pow: 12 }, visual: { style: 'orb', color: '#8de8ff' }, desc: 'Warm, and faintly humming.' });
def({ id: 'o_torch',       name: 'Everburn Torch',icon: '🔦', type: 'offhand', slot: 'offhand', rarity: 'UNCOMMON', level: 5, stats: { def: 4, pow: 6 },   visual: { style: 'torch', color: '#ff9a3c' }, desc: 'Lights the dark. Never goes out.' });
def({ id: 'o_grimoire',    name: 'Bull Grimoire', icon: '📕', type: 'offhand', slot: 'offhand', rarity: 'EPIC',     level: 17, stats: { mana: 80, pow: 22, luck: 4 }, visual: { style: 'book', color: '#8a3a3a' }, desc: 'Some pages write themselves.' });
def({ id: 'o_aegis',       name: 'Aegis of the Herd', icon: '🔰', type: 'offhand', slot: 'offhand', rarity: 'LEGENDARY', level: 23, stats: { def: 40, hp: 120 }, visual: { style: 'shield', color: '#e8c45a' }, desc: 'The herd protects its own.' });

// ---------------------------------------------------------------------------
//  ACCESSORIES
// ---------------------------------------------------------------------------
def({ id: 'r_copper',     name: 'Copper Ring',    icon: '💍', type: 'accessory', slot: 'acc1', rarity: 'COMMON',   level: 2,  stats: { luck: 3 },            visual: {}, desc: 'Turns your finger green.' });
def({ id: 'r_vigor',      name: 'Ring of Vigor',  icon: '💍', type: 'accessory', slot: 'acc1', rarity: 'UNCOMMON', level: 6,  stats: { hp: 40, def: 4 },     visual: {}, desc: 'A steady heartbeat.' });
def({ id: 'r_fury',       name: 'Ring of Fury',   icon: '💢', type: 'accessory', slot: 'acc1', rarity: 'RARE',     level: 11, stats: { atk: 16, spd: 4 },    visual: {}, desc: 'Runs hot.' });
def({ id: 'r_fortune',    name: 'Fortune Charm',  icon: '🍀', type: 'accessory', slot: 'acc1', rarity: 'RARE',     level: 11, stats: { luck: 18 },           visual: {}, desc: 'Loot finds you.' });
def({ id: 'r_arcane',     name: 'Arcane Band',    icon: '🔷', type: 'accessory', slot: 'acc1', rarity: 'EPIC',     level: 16, stats: { mana: 70, pow: 20 },  visual: {}, desc: 'Cold sparks between the stones.' });
def({ id: 'r_horn_amulet', name: 'Horn Amulet',   icon: '🦬', type: 'accessory', slot: 'acc1', rarity: 'EPIC',     level: 18, stats: { atk: 22, hp: 60, pow: 10 }, visual: { horns: true, color: '#e8c45a' }, desc: 'Gilds your horns while worn.' });
def({ id: 'r_genesis_seal', name: 'Genesis Seal', icon: '🔯', type: 'accessory', slot: 'acc1', rarity: 'MYTHIC',   level: 30, stats: { atk: 40, def: 30, hp: 180, mana: 120, luck: 25, pow: 35 }, visual: {}, desc: 'Signed by the first block.' });

// ---------------------------------------------------------------------------
//  COSMETICS — no stats, pure visual identity (spec §39)
// ---------------------------------------------------------------------------
def({ id: 'c_party_hat',  name: 'Party Hat',      icon: '🎉', type: 'cosmetic', slot: 'acc2', rarity: 'UNCOMMON',  level: 1, stats: {}, visual: { hat: 'wizard', color: '#ff5ad6' }, desc: 'Cosmetic. Absolutely no combat value.' });
def({ id: 'c_halo',       name: 'Pixel Halo',     icon: '😇', type: 'cosmetic', slot: 'acc2', rarity: 'EPIC',      level: 1, stats: {}, visual: { hat: 'halo', color: '#ffe9a8' }, desc: 'Cosmetic. You have been good.' });
def({ id: 'c_wings',      name: 'Pixel Wings',    icon: '🕊️', type: 'cosmetic', slot: 'acc2', rarity: 'LEGENDARY', level: 1, stats: {}, visual: { cape: 'wings', color: '#e6e6e0' }, desc: 'Cosmetic. They do not actually fly.' });
def({ id: 'c_cape_red',   name: 'Hero Cape',      icon: '🧣', type: 'cosmetic', slot: 'acc2', rarity: 'RARE',      level: 1, stats: {}, visual: { cape: 'cape', color: '#a8283a' }, desc: 'Cosmetic. Billows heroically.' });
def({ id: 'c_gold_horns', name: 'Golden Horns',   icon: '💛', type: 'cosmetic', slot: 'acc2', rarity: 'EPIC',      level: 1, stats: {}, visual: { horns: true, color: '#e8c45a' }, desc: 'Cosmetic. Pure flex.' });
def({ id: 'c_crown',      name: 'Founders Crown', icon: '👑', type: 'cosmetic', slot: 'acc2', rarity: 'MYTHIC',    level: 1, stats: {}, visual: { hat: 'crown', color: '#ffd77a' }, desc: 'Cosmetic. Day-7 reward.' });

// ---------------------------------------------------------------------------
//  POTIONS
// ---------------------------------------------------------------------------
def({ id: 'p_hp_small',  name: 'Small Health Potion', icon: '🧪', type: 'potion', rarity: 'COMMON',   level: 1, price: 30,  use: { healPct: 0.35 }, desc: 'Restores 35% HP.' });
def({ id: 'p_hp_large',  name: 'Large Health Potion', icon: '🍶', type: 'potion', rarity: 'UNCOMMON', level: 8, price: 90,  use: { healPct: 0.75 }, desc: 'Restores 75% HP.' });
def({ id: 'p_mp_small',  name: 'Mana Draught',        icon: '⚗️', type: 'potion', rarity: 'COMMON',   level: 1, price: 35,  use: { manaPct: 0.5 },  desc: 'Restores 50% Mana.' });
def({ id: 'p_atk',       name: 'Rage Elixir',         icon: '🥤', type: 'potion', rarity: 'RARE',     level: 10, price: 150, use: { buff: { atk: 0.3, dur: 60 } }, desc: '+30% Attack for 60s.' });
def({ id: 'p_def',       name: 'Stoneskin Brew',      icon: '🍵', type: 'potion', rarity: 'RARE',     level: 10, price: 150, use: { buff: { def: 0.4, dur: 60 } }, desc: '+40% Defense for 60s.' });
def({ id: 'p_luck',      name: 'Fortune Tonic',       icon: '🧉', type: 'potion', rarity: 'EPIC',     level: 14, price: 260, use: { buff: { luck: 0.5, dur: 120 } }, desc: '+50% Luck for 120s.' });

// ---------------------------------------------------------------------------
//  MATERIALS — upgrade fuel
// ---------------------------------------------------------------------------
def({ id: 'm_iron',      name: 'Iron Ore',        icon: '🪨', type: 'material', rarity: 'COMMON',    price: 18,  tier: 1, desc: 'Basic upgrade material.' });
def({ id: 'm_leather',   name: 'Tough Hide',      icon: '🟫', type: 'material', rarity: 'COMMON',    price: 16,  tier: 1, desc: 'Basic upgrade material.' });
def({ id: 'm_wood',      name: 'Hard Timber',     icon: '🪵', type: 'material', rarity: 'COMMON',    price: 12,  tier: 1, desc: 'Basic upgrade material.' });
def({ id: 'm_silver',    name: 'Silver Ingot',    icon: '⬜', type: 'material', rarity: 'UNCOMMON',  price: 55,  tier: 2, desc: 'Refined upgrade material.' });
def({ id: 'm_crystal',   name: 'Pixel Crystal',   icon: '💎', type: 'material', rarity: 'RARE',      price: 140, tier: 3, desc: 'Rare upgrade material. Hums faintly.' });
def({ id: 'm_ember',     name: 'Ember Core',      icon: '🔥', type: 'material', rarity: 'RARE',      price: 160, tier: 3, desc: 'Still warm.' });
def({ id: 'm_frost',     name: 'Frost Shard',     icon: '❄️', type: 'material', rarity: 'RARE',      price: 160, tier: 3, desc: 'Never melts.' });
def({ id: 'm_void',      name: 'Void Fragment',   icon: '🌑', type: 'material', rarity: 'EPIC',      price: 420, tier: 4, desc: 'Looks like a hole in the world.' });
def({ id: 'm_genesis',   name: 'Genesis Shard',   icon: '✨', type: 'material', rarity: 'LEGENDARY', price: 1200, tier: 5, desc: 'A piece of the first block.' });

// ---------------------------------------------------------------------------
//  QUEST ITEMS
// ---------------------------------------------------------------------------
def({ id: 'q_bear_claw',  name: 'Bear Claw',      icon: '🐾', type: 'quest', rarity: 'COMMON', price: 0, sell: 0, desc: 'Proof of a difficult afternoon.' });
def({ id: 'q_lost_locket', name: 'Lost Locket',   icon: '📿', type: 'quest', rarity: 'RARE',   price: 0, sell: 0, desc: 'Someone in the village is missing this.' });
def({ id: 'q_cave_key',   name: 'Rusted Cave Key',icon: '🗝️', type: 'quest', rarity: 'UNCOMMON', price: 0, sell: 0, desc: 'Opens something that should stay shut.' });

// ---------------------------------------------------------------------------
//  Helpers
// ---------------------------------------------------------------------------

export function getItem(id) { return ITEMS[id]; }

/** Instance factory. */
let uidc = 0;
export function makeItem(id, count = 1, plus = 0) {
  const d = ITEMS[id];
  if (!d) { console.warn('[items] unknown item', id); return null; }
  return { id, uid: `it${(++uidc).toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`, count, plus };
}

/** Upgrade scaling: each +1 adds 40% of base stat value, rounded up. */
export function itemStats(inst) {
  const d = ITEMS[inst.id];
  if (!d) return {};
  const out = {};
  const mult = 1 + (inst.plus || 0) * 0.4;
  for (const [k, v] of Object.entries(d.stats || {})) out[k] = Math.round(v * mult);
  return out;
}

export function itemPower(inst) {
  const s = itemStats(inst);
  return (s.atk || 0) * 2 + (s.def || 0) * 1.6 + (s.hp || 0) * 0.25 + (s.mana || 0) * 0.15 +
    (s.spd || 0) * 1.2 + (s.luck || 0) * 1.2 + (s.pow || 0) * 1.4;
}

export const MAX_PLUS = 10;

/** Coin + material cost, and success odds, for the next upgrade level. */
export function upgradeCost(inst) {
  const d = ITEMS[inst.id];
  const plus = inst.plus || 0;
  const rMult = RARITY[d.rarity].mult;
  const coins = Math.round((60 + plus * plus * 45) * rMult * (1 + (d.level || 1) * 0.12));
  const tier = plus < 3 ? 1 : plus < 6 ? 2 : plus < 8 ? 3 : 4;
  const matById = { 1: 'm_iron', 2: 'm_silver', 3: 'm_crystal', 4: 'm_void' };
  const mats = [{ id: matById[tier], count: 1 + Math.floor(plus / 2) }];
  const chance = plus < 3 ? 1 : plus < 5 ? 0.85 : plus < 7 ? 0.65 : plus < 9 ? 0.45 : 0.3;
  return { coins, mats, chance, next: plus + 1 };
}

export function displayName(inst) {
  const d = ITEMS[inst.id];
  if (!d) return '???';
  return d.name + ((inst.plus || 0) > 0 ? ` +${inst.plus}` : '');
}

export function itemsByCategory(cat) {
  const map = {
    WEAPONS: (d) => d.type === 'weapon',
    ARMOR: (d) => d.type === 'armor',
    HELMETS: (d) => d.type === 'helmet',
    BOOTS: (d) => d.type === 'boots',
    ACCESSORIES: (d) => d.type === 'accessory' || d.type === 'offhand',
    POTIONS: (d) => d.type === 'potion',
    MATERIALS: (d) => d.type === 'material',
    QUEST: (d) => d.type === 'quest',
    COSMETICS: (d) => d.type === 'cosmetic',
  };
  const f = map[cat] || (() => true);
  return Object.values(ITEMS).filter(f);
}

export { RARITY };
