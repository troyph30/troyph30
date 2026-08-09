// ============================================================================
//  QUEST LOG — objectives advance from bus events, so no system needs to know
//  that quests exist (spec §26).
// ============================================================================

import { QUESTS, getQuest } from '../data/quests.js';
import { bus, EV } from '../core/events.js';
import { todayKey, daysBetweenKeys } from '../core/util.js';

export class QuestLog {
  constructor(player) {
    this.player = player;
    this.active = new Map();     // id -> { id, progress:number[], startedAt }
    this.completed = new Set();
    this.completedCount = 0;
    this.dailyReset = todayKey();
    this._wire();
  }

  _wire() {
    bus.on(EV.ENEMY_KILLED, ({ enemy }) => {
      this.advance('kill', enemy.def?.id);
      this.advance('killAny', null);
    });
    bus.on(EV.BOSS_KILLED, ({ enemy }) => {
      this.advance('boss', enemy.def?.id);
      this.advance('killAny', null);
    });
    bus.on(EV.ITEM_GAIN, ({ id, count }) => this.advance('collect', id, count));
    bus.on(EV.ZONE_ENTER, ({ zone }) => this.advance('reach', zone));
    bus.on(EV.CHEST_OPENED, () => this.advance('chest', null));
    bus.on(EV.ITEM_UPGRADE, ({ success }) => { if (success) this.advance('upgrade', null); });
    bus.on(EV.ITEM_EQUIP, ({ slot, inst }) => { if (inst) this.advance('equip', slot); });
    bus.on(EV.GATHER, () => this.advance('gather', null));
    bus.on(EV.NPC_TALK, ({ id }) => this.advance('talk', id));
  }

  /** Quests the player can pick up right now. */
  availableFrom(npcId) {
    return QUESTS.filter((q) => {
      if (q.giver !== npcId) return false;
      if (this.active.has(q.id)) return false;
      if (this.completed.has(q.id) && !q.repeatable && !q.daily && !q.weekly) return false;
      if (q.daily && this.completed.has(q.id)) return false;
      if (q.requires && !this.completed.has(q.requires)) return false;
      if ((q.minLevel || 1) > this.player.stats.level) return false;
      return true;
    });
  }

  accept(id) {
    const q = getQuest(id);
    if (!q || this.active.has(id)) return false;
    this.active.set(id, { id, progress: q.objectives.map(() => 0), startedAt: Date.now() });
    bus.emit(EV.QUEST_ACCEPT, { quest: q });
    bus.emit(EV.TOAST, { text: `Quest accepted: ${q.name}`, kind: 'gold' });
    // objectives that are already satisfied (e.g. "reach a zone you are in")
    this.advance('reach', this.player.zoneId, 0);
    return true;
  }

  abandon(id) {
    this.active.delete(id);
    return true;
  }

  advance(kind, target, amount = 1) {
    let changed = false;
    for (const entry of this.active.values()) {
      const q = getQuest(entry.id);
      if (!q) continue;
      q.objectives.forEach((o, i) => {
        if (o.kind !== kind) return;
        if (o.target && target && o.target !== target) return;
        if (o.target && !target) return;
        if (entry.progress[i] >= o.count) return;
        entry.progress[i] = Math.min(o.count, entry.progress[i] + amount);
        changed = true;
        bus.emit(EV.QUEST_PROGRESS, { quest: q, index: i, value: entry.progress[i] });
      });
      if (this.isComplete(entry.id)) bus.emit('quest:ready', { quest: q });
    }
    return changed;
  }

  isComplete(id) {
    const entry = this.active.get(id);
    const q = getQuest(id);
    if (!entry || !q) return false;
    return q.objectives.every((o, i) => entry.progress[i] >= o.count);
  }

  /** Hands in a finished quest. Collect-objectives consume their items. */
  turnIn(id) {
    if (!this.isComplete(id)) return false;
    const q = getQuest(id);
    const entry = this.active.get(id);

    q.objectives.forEach((o) => {
      if (o.kind === 'collect') this.player.inventory.removeById(o.target, o.count);
    });

    const r = q.rewards || {};
    if (r.xp) this.player.addXp(r.xp);
    if (r.coins) this.player.addCoins(r.coins);
    for (const it of r.items || []) this.player.inventory.add(it.id, it.count || 1);
    if (r.title) this.player.unlockTitle(r.title);

    this.active.delete(id);
    this.completed.add(id);
    this.completedCount++;
    bus.emit(EV.QUEST_COMPLETE, { quest: q, rewards: r });
    bus.emit(EV.TOAST, { text: `Quest complete: ${q.name}`, kind: 'gold' });

    if (q.next && !this.completed.has(q.next)) {
      const nq = getQuest(q.next);
      if (nq && (nq.minLevel || 1) <= this.player.stats.level) {
        bus.emit(EV.TOAST, { text: `New quest available: ${nq.name}`, kind: 'good' });
      }
    }
    return true;
  }

  /** Daily/weekly quests become repeatable again on a new local calendar day. */
  checkResets() {
    const today = todayKey();
    if (today === this.dailyReset) return;
    const days = daysBetweenKeys(this.dailyReset, today);
    this.dailyReset = today;
    for (const q of QUESTS) {
      if (q.daily) { this.completed.delete(q.id); this.active.delete(q.id); }
      if (q.weekly && days >= 7) { this.completed.delete(q.id); this.active.delete(q.id); }
    }
    bus.emit(EV.TOAST, { text: 'Daily quests have reset', kind: 'good' });
  }

  /** For the HUD tracker: up to 3 active quests with readable progress. */
  tracked(limit = 3) {
    const out = [];
    for (const entry of this.active.values()) {
      const q = getQuest(entry.id);
      if (!q) continue;
      out.push({
        id: q.id, name: q.name, type: q.type,
        lines: q.objectives.map((o, i) => {
          const done = entry.progress[i] >= o.count;
          const line = `${o.label} ${entry.progress[i]}/${o.count}`;
          // point unfinished objectives at where they actually happen
          return !done && o.where ? `${line}\n↳ ${o.where}` : line;
        }),
        done: this.isComplete(q.id),
      });
      if (out.length >= limit) break;
    }
    return out;
  }

  progressOf(id) { return this.active.get(id)?.progress || []; }

  /** Zone of the first unfinished objective, for quest travel. */
  destinationOf(id) {
    const entry = this.active.get(id);
    const q = getQuest(id);
    if (!entry || !q) return null;
    for (let i = 0; i < q.objectives.length; i++) {
      const o = q.objectives[i];
      if (entry.progress[i] >= o.count) continue;
      const zone = o.zone || (o.kind === 'reach' ? o.target : null);
      if (zone) return zone;
    }
    return null;
  }

  toJSON() {
    return {
      active: [...this.active.values()],
      completed: [...this.completed],
      completedCount: this.completedCount,
      dailyReset: this.dailyReset,
    };
  }

  load(d) {
    if (!d) return this;
    this.active = new Map((d.active || []).filter((e) => getQuest(e.id)).map((e) => [e.id, e]));
    this.completed = new Set(d.completed || []);
    this.completedCount = d.completedCount || this.completed.size;
    this.dailyReset = d.dailyReset || todayKey();
    this.checkResets();
    return this;
  }
}
