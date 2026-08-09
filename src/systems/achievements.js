// ============================================================================
//  ACHIEVEMENTS + TITLES + lifetime counters (spec §28/§29).
// ============================================================================

import { ACHIEVEMENTS } from '../data/quests.js';
import { bus, EV } from '../core/events.js';

export class AchievementTracker {
  constructor(player) {
    this.player = player;
    this.unlocked = new Set();
    this.counters = {
      kills: 0, killsBy: {}, bossKills: 0, uniqueBossKills: 0, bossIds: [],
      deaths: 0, chests: 0, chats: 0, questsDone: 0, dailyClaims: 0,
      maxPlus: 0, maxCoins: 0, zonesVisited: 0, zoneIds: [],
      nightExplored: false, gathered: 0, upgrades: 0, distance: 0,
    };
    this._wire();
  }

  _wire() {
    bus.on(EV.ENEMY_KILLED, ({ enemy }) => {
      this.counters.kills++;
      const id = enemy.def?.id;
      if (id) this.counters.killsBy[id] = (this.counters.killsBy[id] || 0) + 1;
      this.check();
    });
    bus.on(EV.BOSS_KILLED, ({ enemy }) => {
      this.counters.bossKills++;
      const id = enemy.def?.id;
      if (id && !this.counters.bossIds.includes(id)) {
        this.counters.bossIds.push(id);
        this.counters.uniqueBossKills = this.counters.bossIds.length;
      }
      this.check();
    });
    bus.on(EV.PLAYER_DIED, () => { this.counters.deaths++; this.check(); });
    bus.on(EV.CHEST_OPENED, () => { this.counters.chests++; this.check(); });
    bus.on(EV.QUEST_COMPLETE, () => { this.counters.questsDone++; this.check(); });
    bus.on(EV.DAILY_CLAIM, () => { this.counters.dailyClaims++; this.check(); });
    bus.on(EV.GATHER, () => { this.counters.gathered++; });
    bus.on(EV.LEVEL_UP, () => this.check());
    bus.on(EV.COIN_GAIN, ({ total }) => {
      this.counters.maxCoins = Math.max(this.counters.maxCoins, total || 0);
      this.check();
    });
    bus.on(EV.ITEM_UPGRADE, ({ success, plus }) => {
      if (success) { this.counters.upgrades++; this.counters.maxPlus = Math.max(this.counters.maxPlus, plus || 0); this.check(); }
    });
    bus.on(EV.CHAT, ({ remote }) => { if (!remote) { this.counters.chats++; this.check(); } });
    bus.on(EV.ZONE_ENTER, ({ zone }) => {
      if (!this.counters.zoneIds.includes(zone)) {
        this.counters.zoneIds.push(zone);
        this.counters.zonesVisited = this.counters.zoneIds.length;
      }
      this.check();
    });
  }

  markNight() { if (!this.counters.nightExplored) { this.counters.nightExplored = true; this.check(); } }

  /** Snapshot passed to each achievement's predicate. */
  get snapshot() {
    return {
      ...this.counters,
      level: this.player.stats.level,
      uniqueItems: this.player.inventory.uniqueIds,
      coins: this.player.coins,
    };
  }

  check() {
    const snap = this.snapshot;
    for (const a of ACHIEVEMENTS) {
      if (this.unlocked.has(a.id)) continue;
      let ok = false;
      try { ok = a.check(snap); } catch { ok = false; }
      if (!ok) continue;
      this.unlocked.add(a.id);
      if (a.reward?.coins) this.player.addCoins(a.reward.coins);
      if (a.reward?.title) this.player.unlockTitle(a.reward.title);
      bus.emit(EV.ACHIEVEMENT, { achievement: a });
    }
  }

  list() {
    return ACHIEVEMENTS.map((a) => ({ ...a, unlocked: this.unlocked.has(a.id) }));
  }
  get progress() { return `${this.unlocked.size}/${ACHIEVEMENTS.length}`; }

  toJSON() { return { unlocked: [...this.unlocked], counters: this.counters }; }
  load(d) {
    if (!d) return this;
    this.unlocked = new Set(d.unlocked || []);
    Object.assign(this.counters, d.counters || {});
    this.counters.killsBy = this.counters.killsBy || {};
    this.counters.bossIds = this.counters.bossIds || [];
    this.counters.zoneIds = this.counters.zoneIds || [];
    return this;
  }
}
