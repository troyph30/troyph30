// ============================================================================
//  DAILY CHECK-IN — 7 day cycle on the player's local calendar (spec §27).
// ============================================================================

import { DAILY_REWARDS } from '../data/quests.js';
import { rollChest } from './loot.js';
import { bus, EV } from '../core/events.js';
import { todayKey, daysBetweenKeys, msUntilMidnight, pad2 } from '../core/util.js';

export class DailyCheckin {
  constructor(player) {
    this.player = player;
    this.lastClaim = null;   // 'YYYY-MM-DD'
    this.streak = 0;
    this.totalClaims = 0;
  }

  /** Day index (0..6) that would be claimed right now. */
  get currentDay() {
    if (!this.lastClaim) return 0;
    const gap = daysBetweenKeys(this.lastClaim, todayKey());
    if (gap === 0) return (this.streak - 1) % 7;          // already claimed today
    if (gap === 1) return this.streak % 7;                // continuing the streak
    return 0;                                             // streak broken
  }

  get canClaim() { return this.lastClaim !== todayKey(); }

  get streakBroken() {
    if (!this.lastClaim) return false;
    return daysBetweenKeys(this.lastClaim, todayKey()) > 1;
  }

  claim() {
    if (!this.canClaim) {
      bus.emit(EV.TOAST, { text: 'Already claimed today', kind: 'bad' });
      return null;
    }
    const gap = this.lastClaim ? daysBetweenKeys(this.lastClaim, todayKey()) : 1;
    if (gap > 1 || !this.lastClaim) this.streak = 0;

    const dayIdx = this.streak % 7;
    const reward = DAILY_REWARDS[dayIdx];

    if (reward.coins) this.player.addCoins(reward.coins);
    for (const it of reward.items || []) this.player.inventory.add(it.id, it.count || 1);
    if (reward.chest) {
      const loot = rollChest(reward.chest);
      this.player.addCoins(loot.coins);
      for (const it of loot.items) this.player.inventory.add(it.id, it.count || 1);
    }
    if (reward.title) this.player.unlockTitle(reward.title);

    this.lastClaim = todayKey();
    this.streak++;
    this.totalClaims++;

    bus.emit(EV.DAILY_CLAIM, { day: dayIdx + 1, reward, streak: this.streak });
    bus.emit(EV.TOAST, { text: `Day ${dayIdx + 1} claimed — ${reward.label}`, kind: 'gold' });
    return reward;
  }

  /** Days already claimed inside the current 7-day cycle. */
  claimedDays() {
    const claimedInCycle = this.canClaim ? this.streak % 7 : ((this.streak - 1) % 7) + 1;
    return claimedInCycle;
  }

  get resetIn() {
    const ms = msUntilMidnight();
    const h = Math.floor(ms / 3600000);
    const m = Math.floor((ms % 3600000) / 60000);
    const s = Math.floor((ms % 60000) / 1000);
    return `${pad2(h)}:${pad2(m)}:${pad2(s)}`;
  }

  toJSON() { return { lastClaim: this.lastClaim, streak: this.streak, totalClaims: this.totalClaims }; }
  load(d) {
    if (!d) return this;
    this.lastClaim = d.lastClaim || null;
    this.streak = d.streak || 0;
    this.totalClaims = d.totalClaims || 0;
    return this;
  }
}
