// ============================================================================
//  INVENTORY
// ============================================================================

import { ITEMS, getItem, makeItem, displayName } from '../data/items.js';
import { bus, EV } from '../core/events.js';

export const CATEGORY_OF = {
  weapon: 'WEAPONS', armor: 'ARMOR', helmet: 'HELMETS', boots: 'BOOTS',
  accessory: 'ACCESSORIES', offhand: 'ACCESSORIES', potion: 'POTIONS',
  material: 'MATERIALS', quest: 'QUEST', cosmetic: 'COSMETICS',
};

export class Inventory {
  constructor(capacity = 120) {
    this.items = [];
    this.capacity = capacity;
  }

  get full() { return this.items.length >= this.capacity; }

  add(idOrInst, count = 1, plus = 0) {
    const id = typeof idOrInst === 'string' ? idOrInst : idOrInst.id;
    const def = getItem(id);
    if (!def) return null;

    // stackables merge
    if (def.stack > 1) {
      const existing = this.items.find((i) => i.id === id && (i.count || 1) < def.stack);
      if (existing) {
        existing.count = (existing.count || 1) + count;
        bus.emit(EV.ITEM_GAIN, { id, count, def, inst: existing });
        return existing;
      }
    }
    if (this.full) {
      bus.emit(EV.TOAST, { text: 'Inventory full!', kind: 'bad' });
      return null;
    }
    const inst = typeof idOrInst === 'string' ? makeItem(id, count, plus) : { ...idOrInst };
    this.items.push(inst);
    bus.emit(EV.ITEM_GAIN, { id, count, def, inst });
    return inst;
  }

  remove(inst, count = 1) {
    const i = this.items.indexOf(inst);
    if (i < 0) return false;
    if ((inst.count || 1) > count) { inst.count -= count; return true; }
    this.items.splice(i, 1);
    return true;
  }

  removeById(id, count = 1) {
    let left = count;
    for (let i = this.items.length - 1; i >= 0 && left > 0; i--) {
      const inst = this.items[i];
      if (inst.id !== id) continue;
      const have = inst.count || 1;
      if (have > left) { inst.count = have - left; left = 0; }
      else { left -= have; this.items.splice(i, 1); }
    }
    return left === 0;
  }

  countOf(id) {
    return this.items.reduce((a, i) => a + (i.id === id ? (i.count || 1) : 0), 0);
  }

  has(id, count = 1) { return this.countOf(id) >= count; }

  find(uid) { return this.items.find((i) => i.uid === uid); }

  byCategory(cat) {
    if (!cat || cat === 'ALL') return [...this.items];
    return this.items.filter((i) => CATEGORY_OF[getItem(i.id)?.type] === cat);
  }

  /** Rarity desc, then slot, then name — the order players expect. */
  sort() {
    const R = ['MYTHIC', 'LEGENDARY', 'EPIC', 'RARE', 'UNCOMMON', 'COMMON'];
    this.items.sort((a, b) => {
      const da = getItem(a.id), db = getItem(b.id);
      const ra = R.indexOf(da.rarity), rb = R.indexOf(db.rarity);
      if (ra !== rb) return ra - rb;
      if (da.type !== db.type) return da.type.localeCompare(db.type);
      if ((b.plus || 0) !== (a.plus || 0)) return (b.plus || 0) - (a.plus || 0);
      return da.name.localeCompare(db.name);
    });
    return this;
  }

  get uniqueIds() { return new Set(this.items.map((i) => i.id)).size; }

  /** First usable healing potion — for the quick-use key. */
  firstPotion(kind = 'healPct') {
    return this.items.find((i) => {
      const d = getItem(i.id);
      return d?.type === 'potion' && d.use && d.use[kind] != null;
    });
  }

  toJSON() { return this.items.map((i) => ({ id: i.id, uid: i.uid, count: i.count || 1, plus: i.plus || 0 })); }

  load(arr) {
    this.items = (arr || []).filter((i) => ITEMS[i.id]).map((i) => ({ ...i }));
    return this;
  }
}

export { displayName };
