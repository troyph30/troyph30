// ============================================================================
//  STATS + PROGRESSION
// ============================================================================

import { getPower } from '../data/powers.js';
import { itemStats } from '../data/items.js';

export const BASE = { hp: 100, mana: 60, attack: 10, defense: 5, speed: 30, luck: 5, power: 10 };
export const PER_LEVEL = { hp: 14, mana: 7, attack: 2.2, defense: 1.6, speed: 0.55, luck: 0.35, power: 1.2 };

export const STAT_META = {
  hp:      { label: 'HP',      icon: '❤️' },
  mana:    { label: 'Mana',    icon: '🔵' },
  attack:  { label: 'Attack',  icon: '⚔️' },
  defense: { label: 'Defense', icon: '🛡️' },
  speed:   { label: 'Speed',   icon: '⚡' },
  luck:    { label: 'Luck',    icon: '🍀' },
  power:   { label: 'Power',   icon: '🔥' },
};

/** XP needed to go from `level` to `level+1`. */
export function xpToNext(level) {
  return Math.floor(60 * Math.pow(level, 1.55) + 40 * level);
}

export function totalXpFor(level) {
  let t = 0;
  for (let i = 1; i < level; i++) t += xpToNext(i);
  return t;
}

/** Short item stat keys -> full stat names. */
const KEYMAP = { atk: 'attack', def: 'defense', spd: 'speed', pow: 'power', hp: 'hp', mana: 'mana', luck: 'luck' };

export class Stats {
  constructor(owner) {
    this.owner = owner;
    this.level = 1;
    this.xp = 0;
    this.skillPoints = 0;
    this.buffs = [];              // { id, stat, mult|add, until }
    this.recompute();
    this.hp = this.max.hp;
    this.mana = this.max.mana;
  }

  /** Recomputes derived stats from level + power + gear + skills + buffs. */
  recompute() {
    const o = this.owner || {};
    const lvl = this.level;
    const base = {};
    for (const k of Object.keys(BASE)) base[k] = BASE[k] + PER_LEVEL[k] * (lvl - 1);

    // elemental identity nudges the power's primary stat
    const power = getPower(o.power || 'FIRE');
    const prim = power.stat === 'hp' ? 'hp' : power.stat === 'mana' ? 'mana' : power.stat;
    if (base[prim] != null) base[prim] *= 1.12;

    // equipment
    const gear = { hp: 0, mana: 0, attack: 0, defense: 0, speed: 0, luck: 0, power: 0 };
    const eq = o.equipment?.slots || {};
    for (const inst of Object.values(eq)) {
      if (!inst) continue;
      const s = itemStats(inst);
      for (const [k, v] of Object.entries(s)) {
        const key = KEYMAP[k] || k;
        if (gear[key] != null) gear[key] += v;
      }
    }

    // skill tree
    const skills = o.skills?.bonuses?.() || {};
    const elemDmg = skills.elemDmg || 0;
    const critBonus = skills.crit || 0;
    const statusBonus = skills.statusChance || 0;

    const out = {};
    for (const k of Object.keys(BASE)) {
      out[k] = base[k] + (gear[k] || 0) + (skills[k] || 0);
    }

    // passives
    switch (o.power) {
      case 'CRYSTAL': out.defense *= 1.15; break;
      case 'WIND': out.speed *= 1.12; break;
      default: break;
    }

    // timed buffs
    const now = performance.now() / 1000;
    this.buffs = this.buffs.filter((b) => b.until > now);
    for (const b of this.buffs) {
      const key = KEYMAP[b.stat] || b.stat;
      if (out[key] == null) continue;
      if (b.mult) out[key] *= 1 + b.mult;
      if (b.add) out[key] += b.add;
    }

    for (const k of Object.keys(out)) out[k] = Math.max(1, Math.round(out[k]));

    this.max = { hp: out.hp, mana: out.mana };
    this.attack = out.attack;
    this.defense = out.defense;
    this.speed = out.speed;
    this.luck = out.luck;
    this.power = out.power;
    this.elemDmg = elemDmg;
    this.critChance = Math.min(0.6, 0.05 + this.luck * 0.004 + critBonus);
    this.critMult = 1.75 + this.luck * 0.004;
    this.statusBonus = statusBonus;
    this.dodgeChance = Math.min(0.35, this.speed * 0.0018);
    this.haste = this.buffs.reduce((a, b) => a + (b.haste || 0), 0);
    this.shield = this.shield || 0;

    if (this.hp != null) this.hp = Math.min(this.hp, this.max.hp);
    if (this.mana != null) this.mana = Math.min(this.mana, this.max.mana);
    return this;
  }

  get moveSpeed() { return 48 + this.speed * 0.62; }
  get hpPct() { return this.max.hp ? this.hp / this.max.hp : 0; }
  get manaPct() { return this.max.mana ? this.mana / this.max.mana : 0; }
  get xpPct() { return this.xp / xpToNext(this.level); }

  addBuff(id, opts) {
    const now = performance.now() / 1000;
    this.buffs = this.buffs.filter((b) => b.id !== id);
    this.buffs.push({ id, until: now + (opts.dur || 10), ...opts });
    this.recompute();
  }

  heal(amount) {
    const before = this.hp;
    this.hp = Math.min(this.max.hp, this.hp + amount);
    return Math.round(this.hp - before);
  }

  spendMana(n) {
    if (this.mana < n) return false;
    this.mana -= n;
    return true;
  }

  regen(dt) {
    // slow out-of-combat style regeneration; combat pauses HP regen elsewhere
    this.mana = Math.min(this.max.mana, this.mana + this.max.mana * 0.045 * dt);
  }

  /** @returns {number[]} levels gained */
  addXp(amount) {
    this.xp += amount;
    const gained = [];
    while (this.xp >= xpToNext(this.level)) {
      this.xp -= xpToNext(this.level);
      this.level++;
      this.skillPoints++;
      gained.push(this.level);
    }
    if (gained.length) {
      const beforeHp = this.max.hp, beforeMp = this.max.mana;
      this.recompute();
      this.hp = this.max.hp;
      this.mana = this.max.mana;
      this.lastGain = { hp: this.max.hp - beforeHp, mana: this.max.mana - beforeMp };
    }
    return gained;
  }

  toJSON() {
    return {
      level: this.level, xp: this.xp, skillPoints: this.skillPoints,
      hp: Math.round(this.hp), mana: Math.round(this.mana),
    };
  }

  load(d) {
    if (!d) return this;
    this.level = d.level || 1;
    this.xp = d.xp || 0;
    this.skillPoints = d.skillPoints || 0;
    this.recompute();
    this.hp = Math.min(this.max.hp, d.hp ?? this.max.hp);
    this.mana = Math.min(this.max.mana, d.mana ?? this.max.mana);
    return this;
  }
}
