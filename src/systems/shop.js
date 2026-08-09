// ============================================================================
//  SHOP + BLACKSMITH — rotating stock, buying, selling, upgrading (spec §22/§24).
// ============================================================================

import { ITEMS, getItem, itemStats, upgradeCost, displayName, MAX_PLUS } from '../data/items.js';
import { RARITY } from '../render/palette.js';
import { rand, RNG } from '../core/rng.js';
import { bus, EV } from '../core/events.js';
import { audio } from '../audio/audio.js';
import { todayKey } from '../core/util.js';

const ROTATION_MS = 6 * 60 * 1000;    // stock refreshes every 6 minutes

export class Shop {
  constructor() {
    this.stock = { WEAPONS: [], ARMOR: [], POTIONS: [], MATERIALS: [], COSMETICS: [] };
    this.rolledAt = 0;
    this.seedTick = 0;
  }

  /** Deterministic-per-tick rotation so all clients would see the same stock. */
  roll(playerLevel = 1, force = false) {
    const tick = Math.floor(Date.now() / ROTATION_MS);
    if (!force && tick === this.seedTick && this.rolledAt) return this.stock;
    this.seedTick = tick;
    this.rolledAt = Date.now();
    const rng = new RNG(`shop:${todayKey()}:${tick}`);

    const pool = (pred, n) => {
      const list = Object.values(ITEMS).filter(pred)
        .filter((d) => (d.level || 1) <= playerLevel + 6);
      const picked = [];
      const shuffled = rng.shuffle([...list]);
      for (const d of shuffled) {
        if (picked.length >= n) break;
        // rarer items appear less often
        const p = { COMMON: 1, UNCOMMON: 0.8, RARE: 0.5, EPIC: 0.25, LEGENDARY: 0.08, MYTHIC: 0.02 }[d.rarity] ?? 1;
        if (rng.float() <= p) picked.push({ id: d.id, stockLeft: d.type === 'potion' || d.type === 'material' ? 99 : rng.int(1, 2) });
      }
      return picked;
    };

    this.stock.WEAPONS = pool((d) => d.type === 'weapon', 5);
    this.stock.ARMOR = pool((d) => ['armor', 'helmet', 'boots', 'offhand', 'accessory'].includes(d.type), 6);
    this.stock.POTIONS = pool((d) => d.type === 'potion', 5);
    this.stock.MATERIALS = pool((d) => d.type === 'material' && d.tier <= 3, 4);
    this.stock.COSMETICS = pool((d) => d.type === 'cosmetic', 2);
    return this.stock;
  }

  get nextRotationIn() {
    const ms = ROTATION_MS - (Date.now() % ROTATION_MS);
    const m = Math.floor(ms / 60000), s = Math.floor((ms % 60000) / 1000);
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  }

  priceOf(id) {
    const d = getItem(id);
    return d ? d.price : 0;
  }

  buy(player, id, count = 1) {
    const d = getItem(id);
    if (!d) return false;
    const cost = d.price * count;
    if (player.coins < cost) { bus.emit(EV.TOAST, { text: 'Not enough coins', kind: 'bad' }); audio.sfx('error'); return false; }
    if (player.inventory.full && d.stack === 1) { bus.emit(EV.TOAST, { text: 'Inventory full', kind: 'bad' }); return false; }
    player.spendCoins(cost);
    player.inventory.add(id, count);
    // decrement stock
    for (const list of Object.values(this.stock)) {
      const row = list.find((r) => r.id === id);
      if (row && row.stockLeft < 99) row.stockLeft = Math.max(0, row.stockLeft - count);
    }
    audio.sfx('coin');
    bus.emit(EV.ITEM_BOUGHT, { id, count, cost });
    bus.emit(EV.TOAST, { text: `Bought ${d.name}`, kind: 'good' });
    return true;
  }

  sell(player, inst, count = 1) {
    const d = getItem(inst.id);
    if (!d) return false;
    if (d.type === 'quest') { bus.emit(EV.TOAST, { text: 'Quest items cannot be sold', kind: 'bad' }); return false; }
    const value = Math.round(d.sell * count * (1 + (inst.plus || 0) * 0.5));
    player.inventory.remove(inst, count);
    player.addCoins(value);
    audio.sfx('coin');
    bus.emit(EV.ITEM_SOLD, { id: inst.id, count, value });
    bus.emit(EV.TOAST, { text: `Sold for ${value} 🪙`, kind: 'good' });
    return true;
  }
}

// ---------------------------------------------------------------------------
//  Blacksmith
// ---------------------------------------------------------------------------
export function canUpgrade(player, inst) {
  const d = getItem(inst.id);
  if (!d || !d.upgradable) return { ok: false, why: 'This cannot be upgraded.' };
  if ((inst.plus || 0) >= MAX_PLUS) return { ok: false, why: `Already at maximum (+${MAX_PLUS}).` };
  const cost = upgradeCost(inst);
  if (player.coins < cost.coins) return { ok: false, why: `Needs ${cost.coins} coins.`, cost };
  for (const m of cost.mats) {
    if (!player.inventory.has(m.id, m.count)) {
      return { ok: false, why: `Needs ${m.count}x ${getItem(m.id).name}.`, cost };
    }
  }
  return { ok: true, cost };
}

/**
 * Upgrades an item. Past +3 an attempt can fail: the materials and coins are
 * consumed but the item is never destroyed or downgraded.
 */
export function upgradeItem(player, inst) {
  const check = canUpgrade(player, inst);
  if (!check.ok) { bus.emit(EV.TOAST, { text: check.why, kind: 'bad' }); audio.sfx('error'); return false; }
  const { cost } = check;

  player.spendCoins(cost.coins);
  for (const m of cost.mats) player.inventory.removeById(m.id, m.count);

  const success = rand.float() < cost.chance;
  if (success) {
    inst.plus = (inst.plus || 0) + 1;
    player.onAppearanceChanged?.();
    player.stats.recompute();
    audio.sfx('upgrade');
    bus.emit(EV.ITEM_UPGRADE, { inst, success: true, plus: inst.plus });
    bus.emit(EV.TOAST, { text: `${displayName(inst)} forged!`, kind: 'gold' });
  } else {
    audio.sfx('fail');
    bus.emit(EV.ITEM_UPGRADE, { inst, success: false, plus: inst.plus || 0 });
    bus.emit(EV.TOAST, { text: 'The forging failed — materials lost.', kind: 'bad' });
  }
  return success;
}

/** Human-readable stat preview for the next upgrade level. */
export function upgradePreview(inst) {
  const cur = itemStats(inst);
  const next = itemStats({ ...inst, plus: (inst.plus || 0) + 1 });
  const rows = [];
  for (const k of Object.keys(next)) {
    if (next[k] !== cur[k]) rows.push({ key: k, from: cur[k], to: next[k] });
  }
  return rows;
}

export const shop = new Shop();
export { RARITY, upgradeCost, MAX_PLUS };
