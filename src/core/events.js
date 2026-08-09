// Tiny event bus. Systems talk through this instead of importing each other,
// which is what keeps quests/achievements/audio/UI decoupled.

class EventBus {
  constructor() { this.map = new Map(); this.any = []; }

  on(type, fn) {
    if (!this.map.has(type)) this.map.set(type, new Set());
    this.map.get(type).add(fn);
    return () => this.off(type, fn);
  }

  once(type, fn) {
    const off = this.on(type, (p) => { off(); fn(p); });
    return off;
  }

  off(type, fn) {
    const s = this.map.get(type);
    if (s) s.delete(fn);
  }

  /** Listener for every event — quests + achievements use this. */
  onAny(fn) { this.any.push(fn); return () => { this.any = this.any.filter((f) => f !== fn); }; }

  emit(type, payload = {}) {
    const s = this.map.get(type);
    if (s) for (const fn of [...s]) { try { fn(payload, type); } catch (e) { console.error('[bus]', type, e); } }
    for (const fn of this.any) { try { fn(type, payload); } catch (e) { console.error('[bus:any]', type, e); } }
  }

  clear() { this.map.clear(); this.any.length = 0; }
}

export const bus = new EventBus();

/** Canonical event names — keeps typo bugs out of quest/achievement wiring. */
export const EV = {
  ENEMY_KILLED: 'enemy:killed',
  BOSS_KILLED: 'boss:killed',
  DAMAGE_DEALT: 'combat:damageDealt',
  DAMAGE_TAKEN: 'combat:damageTaken',
  PLAYER_DIED: 'player:died',
  LEVEL_UP: 'player:levelUp',
  XP_GAIN: 'player:xp',
  COIN_GAIN: 'player:coins',
  ITEM_GAIN: 'item:gain',
  ITEM_EQUIP: 'item:equip',
  ITEM_UPGRADE: 'item:upgrade',
  ITEM_SOLD: 'item:sold',
  ITEM_BOUGHT: 'item:bought',
  CHEST_OPENED: 'world:chestOpened',
  ZONE_ENTER: 'world:zoneEnter',
  NPC_TALK: 'npc:talk',
  QUEST_ACCEPT: 'quest:accept',
  QUEST_PROGRESS: 'quest:progress',
  QUEST_COMPLETE: 'quest:complete',
  ACHIEVEMENT: 'achievement:unlock',
  TITLE_UNLOCK: 'title:unlock',
  CHAT: 'chat:message',
  EMOTE: 'player:emote',
  DAILY_CLAIM: 'daily:claim',
  SKILL_LEARN: 'skill:learn',
  ABILITY_CAST: 'ability:cast',
  WEATHER_CHANGE: 'world:weather',
  PHASE_CHANGE: 'world:phase',
  GATHER: 'world:gather',
  SAVE: 'game:save',
  TOAST: 'ui:toast',
  OPEN_PANEL: 'ui:openPanel',
  NET_STATE: 'net:state',
};
