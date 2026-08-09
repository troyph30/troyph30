// ============================================================================
//  LOOT — weighted drop tables for enemies, bosses and chests (spec §34/§35).
// ============================================================================

import { rand } from '../core/rng.js';
import { CHESTS, CHEST_TABLES } from '../data/quests.js';
import { getItem } from '../data/items.js';

/**
 * Rolls a drop table. Each row is independent (`chance`), which is what makes a
 * "1% legendary" read the way players expect.
 * @returns {{coins:number, items:{id:string,count:number}[]}}
 */
export function rollLoot(table, { luck = 0, coinMult = 1, rareMult = 1 } = {}) {
  const out = { coins: 0, items: [] };
  if (!table) return out;
  const luckBonus = 1 + Math.min(1.5, luck * 0.012) * rareMult;

  for (const row of table) {
    let chance = row.chance ?? 1;
    // luck only helps the rarer rows
    if (chance <= 0.15) chance *= luckBonus;
    if (rand.float() > chance) continue;
    if (row.coins) out.coins += Math.round(rand.int(row.coins[0], row.coins[1]) * coinMult);
    if (row.item) {
      const def = getItem(row.item);
      if (def) out.items.push({ id: row.item, count: row.count || 1 });
    }
  }
  return out;
}

export function rollChest(type, opts = {}) {
  const def = CHESTS[type] || CHESTS.WOODEN;
  const out = { coins: Math.round(rand.int(def.coins[0], def.coins[1]) * (opts.coinMult || 1)), items: [] };
  const table = CHEST_TABLES[def.table] || CHEST_TABLES.common;
  for (let i = 0; i < def.rolls; i++) {
    const pick = rand.weighted(table.map((r) => ({ ...r, weight: r.chance })));
    if (pick?.item) out.items.push({ id: pick.item, count: pick.count || 1 });
  }
  return out;
}

/** Bonus roll applied on top of a boss table for every extra participant. */
export function coopBonus(table, participants = 1) {
  if (participants <= 1) return { coins: 0, items: [] };
  return rollLoot(table.filter((r) => r.chance < 0.5), { rareMult: 1 + participants * 0.08 });
}
