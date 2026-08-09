// ============================================================================
//  EQUIPMENT — gear that visibly changes the character (spec §20).
// ============================================================================

import { SLOTS, getItem, itemStats, displayName } from '../data/items.js';
import { bus, EV } from '../core/events.js';

export class Equipment {
  constructor(owner) {
    this.owner = owner;
    this.slots = { head: null, body: null, weapon: null, offhand: null, boots: null, acc1: null, acc2: null };
  }

  slotFor(inst) {
    const d = getItem(inst.id);
    if (!d || !d.slot) return null;
    if (d.slot === 'acc1') {
      // accessories take either ring slot; cosmetics prefer the cosmetic slot
      if (d.type === 'cosmetic') return 'acc2';
      return this.slots.acc1 ? (this.slots.acc2 ? 'acc1' : 'acc2') : 'acc1';
    }
    return d.slot;
  }

  canEquip(inst, playerLevel) {
    const d = getItem(inst.id);
    if (!d || !d.slot) return { ok: false, why: 'This cannot be equipped.' };
    if ((d.level || 1) > playerLevel) return { ok: false, why: `Requires level ${d.level}.` };
    return { ok: true };
  }

  /** Swaps with whatever is in the slot; the old item returns to the bag. */
  equip(inst, inventory, playerLevel = 99) {
    const check = this.canEquip(inst, playerLevel);
    if (!check.ok) { bus.emit(EV.TOAST, { text: check.why, kind: 'bad' }); return false; }
    const slot = this.slotFor(inst);
    if (!slot) return false;
    const prev = this.slots[slot];
    inventory.remove(inst, inst.count || 1);
    this.slots[slot] = inst;
    if (prev) inventory.add(prev);
    bus.emit(EV.ITEM_EQUIP, { slot, inst, def: getItem(inst.id) });
    this.owner?.onAppearanceChanged?.();
    return true;
  }

  unequip(slot, inventory) {
    const inst = this.slots[slot];
    if (!inst) return false;
    if (inventory.full) { bus.emit(EV.TOAST, { text: 'Inventory full!', kind: 'bad' }); return false; }
    this.slots[slot] = null;
    inventory.add(inst);
    bus.emit(EV.ITEM_EQUIP, { slot, inst: null });
    this.owner?.onAppearanceChanged?.();
    return true;
  }

  /** Total stat contribution, for the character sheet. */
  totals() {
    const out = { atk: 0, def: 0, hp: 0, mana: 0, spd: 0, luck: 0, pow: 0 };
    for (const inst of Object.values(this.slots)) {
      if (!inst) continue;
      for (const [k, v] of Object.entries(itemStats(inst))) out[k] = (out[k] || 0) + v;
    }
    return out;
  }

  get gearScore() {
    let s = 0;
    for (const inst of Object.values(this.slots)) {
      if (!inst) continue;
      const st = itemStats(inst);
      s += (st.atk || 0) * 2 + (st.def || 0) * 1.6 + (st.hp || 0) * 0.25 +
        (st.mana || 0) * 0.15 + (st.spd || 0) * 1.2 + (st.luck || 0) * 1.2 + (st.pow || 0) * 1.4;
    }
    return Math.round(s);
  }

  /** Visual overrides consumed by the sprite generator. */
  visuals() {
    const out = {};
    for (const [slot, inst] of Object.entries(this.slots)) {
      if (!inst) continue;
      const d = getItem(inst.id);
      out[slot] = { ...(d.visual || {}), plus: inst.plus || 0, rarity: d.rarity };
    }
    return out;
  }

  describe(slot) {
    const inst = this.slots[slot];
    return inst ? displayName(inst) : '—';
  }

  toJSON() {
    const o = {};
    for (const s of SLOTS) o[s] = this.slots[s] ? { ...this.slots[s] } : null;
    return o;
  }

  load(d) {
    if (!d) return this;
    for (const s of SLOTS) this.slots[s] = d[s] && getItem(d[s].id) ? { ...d[s] } : null;
    return this;
  }
}
