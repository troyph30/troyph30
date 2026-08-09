// ============================================================================
//  SKILL TREE — spend points, unlock abilities and passive bonuses (spec §18).
// ============================================================================

import { getPower, autoUnlocksFor } from '../data/powers.js';
import { bus, EV } from '../core/events.js';

export class Skills {
  constructor(owner) {
    this.owner = owner;
    this.ranks = {};     // nodeId -> rank
  }

  get tree() { return getPower(this.owner.power).tree; }

  node(id) { return this.tree.find((n) => n.id === id); }
  rank(id) { return this.ranks[id] || 0; }
  maxed(id) { return this.rank(id) >= (this.node(id)?.max || 1); }

  /** A node is available once every prerequisite has at least one rank. */
  available(id) {
    const n = this.node(id);
    if (!n) return false;
    if (this.maxed(id)) return false;
    return (n.req || []).every((r) => this.rank(r) > 0);
  }

  canLearn(id) {
    return this.available(id) && this.owner.stats.skillPoints > 0;
  }

  learn(id) {
    if (!this.canLearn(id)) return false;
    const n = this.node(id);
    this.ranks[id] = this.rank(id) + 1;
    this.owner.stats.skillPoints--;
    this.owner.stats.recompute();
    if (n.effect?.unlock) this.owner.refreshAbilities?.();
    bus.emit(EV.SKILL_LEARN, { id, name: n.name, rank: this.ranks[id] });
    bus.emit(EV.TOAST, { text: `${n.name} ${this.ranks[id] > 1 ? `Rank ${this.ranks[id]}` : 'learned'}!`, kind: 'good' });
    return true;
  }

  reset() {
    let spent = 0;
    for (const r of Object.values(this.ranks)) spent += r;
    this.ranks = {};
    this.owner.stats.skillPoints += spent;
    this.owner.stats.recompute();
    this.owner.refreshAbilities?.();
    return spent;
  }

  get spent() { return Object.values(this.ranks).reduce((a, b) => a + b, 0); }

  /** Aggregated passive bonuses consumed by Stats.recompute(). */
  bonuses() {
    const out = { hp: 0, mana: 0, attack: 0, defense: 0, speed: 0, luck: 0, power: 0, elemDmg: 0, crit: 0, statusChance: 0 };
    const KEY = { hp: 'hp', mana: 'mana', attack: 'attack', defense: 'defense', speed: 'speed', luck: 'luck', power: 'power' };
    for (const [id, rank] of Object.entries(this.ranks)) {
      const n = this.node(id);
      if (!n || !n.effect) continue;
      const e = n.effect;
      if (e.stat && e.add) { const k = KEY[e.stat] || e.stat; if (out[k] != null) out[k] += e.add * rank; }
      if (e.elemDmg) out.elemDmg += e.elemDmg * rank;
      if (e.crit) out.crit += e.crit * rank;
      if (e.statusChance) out.statusChance += e.statusChance * rank;
    }
    return out;
  }

  /** Abilities the player currently has: level unlocks + tree unlocks. */
  unlockedAbilities() {
    const ids = new Set(autoUnlocksFor(this.owner.power, this.owner.stats.level));
    for (const [id, rank] of Object.entries(this.ranks)) {
      if (!rank) continue;
      const n = this.node(id);
      if (n?.effect?.unlock) ids.add(n.effect.unlock);
    }
    return [...ids];
  }

  toJSON() { return { ranks: { ...this.ranks } }; }
  load(d) { this.ranks = d?.ranks ? { ...d.ranks } : {}; return this; }
}
