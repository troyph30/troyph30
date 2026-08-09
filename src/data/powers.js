// ============================================================================
//  POWERS — elemental identity, abilities and skill trees.
// ============================================================================
//  An ability is pure data; combat/abilities.js knows how to execute each
//  `kind`. Adding a new power means adding an entry here and nothing else.
// ============================================================================

import { ELEMENTS } from '../render/palette.js';

/** Status effects an ability can inflict. */
export const STATUS = {
  burn:   { name: 'Burn',   icon: '🔥', dps: 0.10, dur: 4,   color: '#ff7a34' },
  chill:  { name: 'Chill',  icon: '❄️', slow: 0.45, dur: 3,  color: '#77d6ff' },
  freeze: { name: 'Freeze', icon: '🧊', stun: true, dur: 1.2, color: '#d6f4ff' },
  shock:  { name: 'Shock',  icon: '⚡', dps: 0.06, dur: 3, chain: true, color: '#ffe14d' },
  poison: { name: 'Poison', icon: '🌿', dps: 0.08, dur: 6,  color: '#7ddc5a' },
  curse:  { name: 'Curse',  icon: '🌑', amp: 1.25, dur: 5,  color: '#9a5cff' },
  bleed:  { name: 'Bleed',  icon: '🩸', dps: 0.09, dur: 4,  color: '#e84a5b' },
  slowfall:{name: 'Gust',   icon: '💨', slow: 0.3, dur: 2,  color: '#a7f0e0' },
  shatter:{ name: 'Shatter',icon: '💎', defDown: 0.25, dur: 5, color: '#ff8de0' },
  blind:  { name: 'Blind',  icon: '☀️', accDown: 0.4, dur: 3, color: '#ffe9a8' },
  mark:   { name: 'Void Mark', icon: '🌙', amp: 1.35, dur: 4, color: '#6b5cff' },
};

const T = (id, name, icon, x, y, req, effect, desc) => ({ id, name, icon, x, y, req, effect, desc, max: effect?.max || 1 });

/**
 * Shared tree scaffold: 3 stat nodes -> ability -> 2 stat nodes -> capstone.
 * Each power fills in its own ability nodes and flavour.
 */
function buildTree(p) {
  return [
    T(`${p.id}_s1`, `${p.statName} I`, '➕', 1, 0, [], { stat: p.stat, add: 5, max: 3 }, `+5 ${p.stat.toUpperCase()} per rank`),
    T(`${p.id}_s2`, `${p.element} Damage`, p.icon, 1, 1, [`${p.id}_s1`], { elemDmg: 0.10, max: 3 }, `+10% ${p.name} damage per rank`),
    T(`${p.id}_a1`, p.abilities[1].name, p.abilities[1].icon, 0, 2, [`${p.id}_s2`], { unlock: p.abilities[1].id }, p.abilities[1].desc),
    T(`${p.id}_s3`, `${p.statusName} Chance`, '🎯', 2, 2, [`${p.id}_s2`], { statusChance: 0.08, max: 3 }, `+8% ${p.statusName} chance per rank`),
    T(`${p.id}_s4`, 'Vitality', '❤️', 0, 3, [`${p.id}_a1`], { stat: 'hp', add: 20, max: 3 }, '+20 Max HP per rank'),
    T(`${p.id}_a2`, p.abilities[2].name, p.abilities[2].icon, 1, 3, [`${p.id}_a1`, `${p.id}_s3`], { unlock: p.abilities[2].id }, p.abilities[2].desc),
    T(`${p.id}_s5`, 'Focus', '🔵', 2, 3, [`${p.id}_s3`], { stat: 'mana', add: 15, max: 3 }, '+15 Max Mana per rank'),
    T(`${p.id}_s6`, 'Critical Edge', '💥', 0, 4, [`${p.id}_s4`], { crit: 0.03, max: 3 }, '+3% Crit chance per rank'),
    T(`${p.id}_s7`, 'Swiftness', '⚡', 2, 4, [`${p.id}_s5`], { stat: 'speed', add: 3, max: 3 }, '+3 Speed per rank'),
    T(`${p.id}_a3`, p.abilities[3].name, p.abilities[3].icon, 1, 5, [`${p.id}_a2`], { unlock: p.abilities[3].id }, p.abilities[3].desc),
    T(`${p.id}_cap`, p.capstone.name, p.capstone.icon, 1, 6, [`${p.id}_a3`, `${p.id}_s6`, `${p.id}_s7`], p.capstone.effect, p.capstone.desc),
  ];
}

const RAW = [
  {
    id: 'FIRE', name: 'Fire', icon: '🔥', element: 'Fire',
    stat: 'attack', statName: 'Attack', statusName: 'Burn', status: 'burn',
    tagline: 'Aggressive damage-over-time bruiser.',
    passive: { name: 'Burning Touch', desc: 'Attacks have a 25% chance to set the target on fire.' },
    abilities: [
      { id: 'fire_slash', name: 'Fire Slash', icon: '🔥', kind: 'melee', desc: 'A blazing arc that ignites everything it touches.', mana: 0, cd: 0.42, mult: 1.0, arc: 1.5, range: 34, status: 'burn', chance: 0.25 },
      { id: 'fireball',   name: 'Fireball',   icon: '☄️', kind: 'projectile', desc: 'Hurls a slow, heavy ball of flame.', mana: 14, cd: 2.4, mult: 1.9, speed: 118, radius: 20, status: 'burn', chance: 0.9 },
      { id: 'flame_dash', name: 'Flame Dash', icon: '💨', kind: 'dash', desc: 'Blink forward leaving a trail of fire.', mana: 18, cd: 5, mult: 1.2, distance: 92, trail: true, status: 'burn', chance: 0.6, iframes: 0.35 },
      { id: 'inferno',    name: 'Inferno',    icon: '🌋', kind: 'aoe', desc: 'Erupts a ring of fire around you.', mana: 34, cd: 11, mult: 2.6, radius: 62, status: 'burn', chance: 1, shake: 6 },
    ],
    capstone: { name: 'Meteor', icon: '💥', desc: 'Unlocks METEOR — a devastating delayed strike.', effect: { unlock: 'meteor' } },
    extra: [{ id: 'meteor', name: 'Meteor', icon: '💥', kind: 'meteor', desc: 'Calls a meteor onto the nearest enemy.', mana: 55, cd: 20, mult: 4.5, radius: 74, status: 'burn', chance: 1, shake: 12, delay: 0.9 }],
  },
  {
    id: 'LIGHTNING', name: 'Lightning', icon: '⚡', element: 'Storm',
    stat: 'speed', statName: 'Speed', statusName: 'Shock', status: 'shock',
    tagline: 'Fast, chaining bursts. Rewards aggression.',
    passive: { name: 'Static Charge', desc: 'Every 4th hit discharges lightning to a nearby enemy.' },
    abilities: [
      { id: 'volt_strike', name: 'Volt Strike', icon: '⚡', kind: 'melee', desc: 'A crackling fast strike.', mana: 0, cd: 0.34, mult: 0.9, arc: 1.4, range: 32, status: 'shock', chance: 0.2 },
      { id: 'chain_bolt',  name: 'Chain Bolt', icon: '🔗', kind: 'chain', desc: 'A bolt that leaps between up to 4 enemies.', mana: 16, cd: 3, mult: 1.5, chains: 4, range: 120, status: 'shock', chance: 0.8 },
      { id: 'thunder_dash',name: 'Thunder Dash', icon: '💨', kind: 'dash', desc: 'Teleport-dash that shocks anything you pass through.', mana: 16, cd: 4.2, mult: 1.3, distance: 110, status: 'shock', chance: 0.7, iframes: 0.4 },
      { id: 'storm',       name: 'Storm',      icon: '🌩️', kind: 'storm', desc: 'Summons bolts around you for 4 seconds.', mana: 36, cd: 13, mult: 1.4, radius: 90, ticks: 8, status: 'shock', chance: 0.9, shake: 4 },
    ],
    capstone: { name: 'Overload', icon: '🔆', desc: 'Unlocks OVERLOAD — massive discharge, briefly doubles attack speed.', effect: { unlock: 'overload' } },
    extra: [{ id: 'overload', name: 'Overload', icon: '🔆', kind: 'aoe', desc: 'Explosive discharge and a haste surge.', mana: 50, cd: 22, mult: 3.4, radius: 78, status: 'shock', chance: 1, buff: { haste: 0.5, dur: 6 }, shake: 10 }],
  },
  {
    id: 'ICE', name: 'Ice', icon: '❄️', element: 'Frost',
    stat: 'defense', statName: 'Defense', statusName: 'Chill', status: 'chill',
    tagline: 'Control the fight. Slow, freeze, outlast.',
    passive: { name: 'Frostbite', desc: 'Attacks slow enemies by 20% for 2 seconds.' },
    abilities: [
      { id: 'ice_spike',  name: 'Ice Spike',  icon: '❄️', kind: 'melee', desc: 'A jagged frozen strike.', mana: 0, cd: 0.46, mult: 1.05, arc: 1.5, range: 34, status: 'chill', chance: 0.4 },
      { id: 'frost_lance',name: 'Frost Lance',icon: '🧊', kind: 'projectile', desc: 'A piercing lance of ice.', mana: 13, cd: 2.2, mult: 1.7, speed: 165, pierce: 3, radius: 14, status: 'chill', chance: 1 },
      { id: 'ice_shield', name: 'Ice Shield', icon: '🛡️', kind: 'buff', desc: 'Absorbs damage and freezes attackers.', mana: 22, cd: 12, buff: { shield: 0.45, dur: 8, thorns: 'freeze' } },
      { id: 'blizzard',   name: 'Blizzard',   icon: '🌨️', kind: 'storm', desc: 'A freezing storm that locks enemies in place.', mana: 38, cd: 14, mult: 1.2, radius: 96, ticks: 10, status: 'freeze', chance: 0.35, shake: 3 },
    ],
    capstone: { name: 'Absolute Zero', icon: '💠', desc: 'Unlocks ABSOLUTE ZERO — freezes every nearby enemy solid.', effect: { unlock: 'absolute_zero' } },
    extra: [{ id: 'absolute_zero', name: 'Absolute Zero', icon: '💠', kind: 'aoe', desc: 'Freezes everything around you.', mana: 52, cd: 24, mult: 3.0, radius: 100, status: 'freeze', chance: 1, shake: 9 }],
  },
  {
    id: 'SHADOW', name: 'Shadow', icon: '🌑', element: 'Shadow',
    stat: 'luck', statName: 'Luck', statusName: 'Curse', status: 'curse',
    tagline: 'Assassin. Blink in, execute, vanish.',
    passive: { name: 'Backstab', desc: 'Attacks from behind deal +45% damage.' },
    abilities: [
      { id: 'shadow_slash', name: 'Shadow Slash', icon: '🌑', kind: 'melee', desc: 'A silent, wide cut.', mana: 0, cd: 0.38, mult: 1.0, arc: 1.8, range: 36, status: 'curse', chance: 0.15 },
      { id: 'blink',        name: 'Teleport',     icon: '🌀', kind: 'dash', desc: 'Phase through space, untouchable.', mana: 14, cd: 4, mult: 0, distance: 120, iframes: 0.55, blink: true },
      { id: 'dark_orb',     name: 'Dark Orb',     icon: '🔮', kind: 'projectile', desc: 'A homing orb of void energy.', mana: 18, cd: 3.4, mult: 1.8, speed: 105, homing: 0.9, radius: 22, status: 'curse', chance: 0.9 },
      { id: 'void_burst',   name: 'Void Burst',   icon: '💫', kind: 'aoe', desc: 'Detonates the shadows clinging to your enemies.', mana: 36, cd: 12, mult: 2.8, radius: 70, status: 'curse', chance: 1, bonusVsCursed: 1.6, shake: 7 },
    ],
    capstone: { name: 'Eclipse', icon: '🌘', desc: 'Unlocks ECLIPSE — become untargetable and strike everything.', effect: { unlock: 'eclipse' } },
    extra: [{ id: 'eclipse', name: 'Eclipse', icon: '🌘', kind: 'aoe', desc: 'Vanish, then strike every enemy nearby.', mana: 54, cd: 25, mult: 3.6, radius: 110, status: 'curse', chance: 1, buff: { invuln: 1.2 }, shake: 11 }],
  },
  {
    id: 'NATURE', name: 'Nature', icon: '🌿', element: 'Nature',
    stat: 'hp', statName: 'Vitality', statusName: 'Poison', status: 'poison',
    tagline: 'Sustain. Poison, heal, outlast anything.',
    passive: { name: 'Regrowth', desc: 'Regenerate 1% max HP every 3 seconds.' },
    abilities: [
      { id: 'thorn_lash', name: 'Thorn Lash', icon: '🌿', kind: 'melee', desc: 'Whipping vines.', mana: 0, cd: 0.44, mult: 1.0, arc: 1.6, range: 38, status: 'poison', chance: 0.3 },
      { id: 'seed_shot',  name: 'Seed Shot',  icon: '🌱', kind: 'projectile', desc: 'A bursting toxic seed.', mana: 12, cd: 2, mult: 1.6, speed: 140, radius: 24, status: 'poison', chance: 1 },
      { id: 'bloom',      name: 'Bloom',      icon: '🌸', kind: 'heal', desc: 'Heals you and nearby party members.', mana: 24, cd: 9, heal: 0.35, radius: 70 },
      { id: 'entangle',   name: 'Entangle',   icon: '🪢', kind: 'aoe', desc: 'Roots and poisons everything around you.', mana: 30, cd: 11, mult: 1.8, radius: 74, status: 'poison', chance: 1, root: 2 },
    ],
    capstone: { name: "Gaia's Wrath", icon: '🌳', desc: "Unlocks GAIA'S WRATH — an enormous living eruption.", effect: { unlock: 'gaia' } },
    extra: [{ id: 'gaia', name: "Gaia's Wrath", icon: '🌳', kind: 'aoe', desc: 'The earth itself strikes back.', mana: 50, cd: 21, mult: 3.4, radius: 104, status: 'poison', chance: 1, heal: 0.25, shake: 10 }],
  },
  {
    id: 'WIND', name: 'Wind', icon: '💨', element: 'Wind',
    stat: 'speed', statName: 'Speed', statusName: 'Gust', status: 'slowfall',
    tagline: 'Mobility and knockback. Never get cornered.',
    passive: { name: 'Tailwind', desc: '+12% movement speed, and dodges cost no stamina.' },
    abilities: [
      { id: 'gale_cut',  name: 'Gale Cut',  icon: '💨', kind: 'melee', desc: 'A fast cutting wind.', mana: 0, cd: 0.32, mult: 0.85, arc: 1.7, range: 36, knock: 40 },
      { id: 'air_slash', name: 'Air Slash', icon: '🌬️', kind: 'projectile', desc: 'A crescent of compressed air.', mana: 11, cd: 1.8, mult: 1.5, speed: 200, pierce: 4, radius: 16, knock: 30 },
      { id: 'cyclone',   name: 'Cyclone',   icon: '🌀', kind: 'aoe', desc: 'Spin, pulling and flinging enemies away.', mana: 26, cd: 8, mult: 1.9, radius: 66, knock: 90 },
      { id: 'jet_dash',  name: 'Jet Dash',  icon: '🚀', kind: 'dash', desc: 'A long dash that damages along the path.', mana: 14, cd: 3.4, mult: 1.4, distance: 140, iframes: 0.45, knock: 40 },
    ],
    capstone: { name: 'Tempest', icon: '🌪️', desc: 'Unlocks TEMPEST — a roaming vortex that shreds everything.', effect: { unlock: 'tempest' } },
    extra: [{ id: 'tempest', name: 'Tempest', icon: '🌪️', kind: 'storm', desc: 'An enormous vortex.', mana: 48, cd: 20, mult: 1.8, radius: 110, ticks: 12, knock: 60, shake: 8 }],
  },
  {
    id: 'CRYSTAL', name: 'Crystal', icon: '💎', element: 'Crystal',
    stat: 'defense', statName: 'Defense', statusName: 'Shatter', status: 'shatter',
    tagline: 'Armour-breaker. Hard to kill, hits like a truck.',
    passive: { name: 'Hardened', desc: '+15% defense and 10% of damage taken is reflected.' },
    abilities: [
      { id: 'shard_strike', name: 'Shard Strike', icon: '💎', kind: 'melee', desc: 'A heavy crystalline blow.', mana: 0, cd: 0.5, mult: 1.15, arc: 1.4, range: 34, status: 'shatter', chance: 0.3 },
      { id: 'shard_volley', name: 'Shard Volley', icon: '✨', kind: 'volley', desc: 'Fires 5 shards in a spread.', mana: 16, cd: 3, mult: 0.8, count: 5, spread: 0.9, speed: 175, radius: 12, status: 'shatter', chance: 0.5 },
      { id: 'prism_guard',  name: 'Prism Guard',  icon: '🛡️', kind: 'buff', desc: 'Reflects a portion of all damage taken.', mana: 20, cd: 12, buff: { shield: 0.35, reflect: 0.5, dur: 8 } },
      { id: 'crystal_spire',name: 'Crystal Spire',icon: '🔺', kind: 'aoe', desc: 'Spires erupt from the ground.', mana: 32, cd: 11, mult: 2.5, radius: 72, status: 'shatter', chance: 1, shake: 6 },
    ],
    capstone: { name: 'Refraction', icon: '🔷', desc: 'Unlocks REFRACTION — a prison of light and glass.', effect: { unlock: 'refraction' } },
    extra: [{ id: 'refraction', name: 'Refraction', icon: '🔷', kind: 'aoe', desc: 'Shatters everything nearby.', mana: 50, cd: 22, mult: 3.5, radius: 96, status: 'shatter', chance: 1, shake: 10 }],
  },
  {
    id: 'LIGHT', name: 'Light', icon: '☀️', element: 'Light',
    stat: 'hp', statName: 'Vitality', statusName: 'Blind', status: 'blind',
    tagline: 'Support-bruiser. Heal, buff, smite.',
    passive: { name: 'Radiance', desc: 'Killing an enemy restores 4% HP.' },
    abilities: [
      { id: 'holy_strike', name: 'Holy Strike', icon: '☀️', kind: 'melee', desc: 'A radiant blow.', mana: 0, cd: 0.44, mult: 1.05, arc: 1.5, range: 34, status: 'blind', chance: 0.2 },
      { id: 'smite',       name: 'Smite',       icon: '🔆', kind: 'meteor', desc: 'A pillar of light on the nearest foe.', mana: 15, cd: 2.6, mult: 2.0, radius: 34, delay: 0.35, status: 'blind', chance: 0.6 },
      { id: 'sanctuary',   name: 'Sanctuary',   icon: '💛', kind: 'heal', desc: 'Restores HP and grants a shield.', mana: 26, cd: 10, heal: 0.4, radius: 80, buff: { shield: 0.3, dur: 6 } },
      { id: 'dawnbreak',   name: 'Dawnbreak',   icon: '🌅', kind: 'aoe', desc: 'A blinding shockwave of daylight.', mana: 34, cd: 12, mult: 2.6, radius: 84, status: 'blind', chance: 1, shake: 6 },
    ],
    capstone: { name: 'Judgement', icon: '⚖️', desc: 'Unlocks JUDGEMENT — light that punishes the wicked.', effect: { unlock: 'judgement' } },
    extra: [{ id: 'judgement', name: 'Judgement', icon: '⚖️', kind: 'aoe', desc: 'Executes weakened enemies outright.', mana: 52, cd: 23, mult: 3.2, radius: 100, execute: 0.2, heal: 0.2, shake: 10 }],
  },
  {
    id: 'VOID', name: 'Void', icon: '🌙', element: 'Void',
    stat: 'attack', statName: 'Attack', statusName: 'Void Mark', status: 'mark',
    tagline: 'High risk, highest ceiling. Marks and detonates.',
    passive: { name: 'Entropy', desc: 'Marked enemies take 35% more damage from everything.' },
    abilities: [
      { id: 'void_rend',  name: 'Void Rend',  icon: '🌙', kind: 'melee', desc: 'Tears a rift where you strike.', mana: 0, cd: 0.4, mult: 1.05, arc: 1.6, range: 36, status: 'mark', chance: 0.3 },
      { id: 'singularity',name: 'Singularity',icon: '⚫', kind: 'projectile', desc: 'A slow orb that drags enemies inward.', mana: 20, cd: 4, mult: 1.7, speed: 78, radius: 30, pull: 60, status: 'mark', chance: 1 },
      { id: 'rift_step',  name: 'Rift Step',  icon: '🌀', kind: 'dash', desc: 'Step through the void, marking what you pass.', mana: 15, cd: 4, mult: 1.2, distance: 118, iframes: 0.5, blink: true, status: 'mark', chance: 1 },
      { id: 'collapse',   name: 'Collapse',   icon: '💥', kind: 'aoe', desc: 'Detonates every void mark in range.', mana: 34, cd: 12, mult: 2.4, radius: 80, bonusVsMarked: 2.0, shake: 8 },
    ],
    capstone: { name: 'Event Horizon', icon: '🕳️', desc: 'Unlocks EVENT HORIZON — reality gives out.', effect: { unlock: 'event_horizon' } },
    extra: [{ id: 'event_horizon', name: 'Event Horizon', icon: '🕳️', kind: 'aoe', desc: 'Annihilates everything in a huge radius.', mana: 60, cd: 26, mult: 4.2, radius: 120, status: 'mark', chance: 1, pull: 120, shake: 14 }],
  },
];

export const POWERS = {};
export const ABILITIES = {};

for (const p of RAW) {
  const colors = ELEMENTS[p.id];
  const all = [...p.abilities, ...(p.extra || [])];
  for (const a of all) {
    a.power = p.id;
    a.color = colors.main;
    a.colorLight = colors.light;
    ABILITIES[a.id] = a;
  }
  POWERS[p.id] = {
    ...p,
    colors,
    basic: p.abilities[0].id,
    starterAbilities: [p.abilities[0].id],
    tree: buildTree(p),
    allAbilityIds: all.map((a) => a.id),
  };
}

export const POWER_LIST = Object.values(POWERS);

/** Abilities available at a given level even without spending skill points. */
export function autoUnlocksFor(powerId, level) {
  const p = POWERS[powerId];
  if (!p) return [];
  const out = [p.abilities[0].id, p.abilities[1].id];
  if (level >= 5) out.push(p.abilities[2].id);
  if (level >= 12) out.push(p.abilities[3].id);
  return out;
}

export function getPower(id) { return POWERS[id] || POWERS.FIRE; }
export function getAbility(id) { return ABILITIES[id]; }
