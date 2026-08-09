// ============================================================================
//  PLAYER — the character the NFT became.
// ============================================================================

import { Entity } from './entity.js';
import { Stats } from '../player/stats.js';
import { Inventory } from '../inventory/inventory.js';
import { Equipment } from '../equipment/equipment.js';
import { Skills } from '../abilities/skilltree.js';
import { castAbility, updateCooldowns, canCast } from '../abilities/abilities.js';
import { getPower, getAbility } from '../data/powers.js';
import { appearanceFromNFT, applyPower, applyEquipment } from '../nft/traits.js';
import { combat } from '../combat/combat.js';
import { particles } from '../render/particles.js';
import { bus, EV } from '../core/events.js';
import { input } from '../core/input.js';
import { dirFromVec, clamp } from '../core/util.js';
import { getItem } from '../data/items.js';
import { audio } from '../audio/audio.js';
import { settings } from '../core/storage.js';

export class Player extends Entity {
  constructor(profile) {
    super({ name: profile.name, x: 0, y: 0 });
    this.isPlayer = true;
    this.gender = profile.gender || 'other';
    this.power = profile.power || 'FIRE';
    this.nft = profile.nft || null;
    this.zoneId = profile.zoneId || 'bull_village';
    this.coins = profile.coins ?? 150;
    this.bank = profile.bank ?? 0;
    this.title = profile.title || '';
    this.titles = new Set(profile.titles || ['Newborn']);
    this.createdAt = profile.createdAt || Date.now();

    this.stats = new Stats(this);
    this.inventory = new Inventory();
    this.equipment = new Equipment(this);
    this.skills = new Skills(this);

    this.cooldowns = {};
    this.abilityBar = [];
    this.baseAppearance = null;
    this.appearance = null;

    this.attackTimer = 0;
    this.dodgeTimer = 0;
    this.blocking = false;
    this.interactTarget = null;
    this.stepTimer = 0;
    this.regenTimer = 0;
    this.autoAttack = false;
    this.deaths = 0;
    this.rooted = 0;

    this.rebuildAppearance();
    this.refreshAbilities();
  }

  // -------------------------------------------------------------------------
  //  Identity / appearance
  // -------------------------------------------------------------------------
  rebuildAppearance() {
    const base = this.nft ? appearanceFromNFT(this.nft) : appearanceFromNFT({ tokenId: this.name, name: this.name });
    if (this.gender === 'female') base.build = 0.94;
    else if (this.gender === 'other') base.build = 0.98;
    applyPower(base, this.power);
    this.baseAppearance = base;
    this.appearance = applyEquipment(base, this.equipment.slots);
    return this.appearance;
  }

  onAppearanceChanged() {
    this.appearance = applyEquipment(this.baseAppearance, this.equipment.slots);
    this.stats.recompute();
    bus.emit('player:appearance', { player: this });
  }

  setPower(power) {
    this.power = power;
    this.rebuildAppearance();
    this.refreshAbilities();
    this.stats.recompute();
  }

  /** Rebuilds the hotbar from level unlocks + skill tree unlocks. */
  refreshAbilities() {
    const unlocked = this.skills.unlockedAbilities();
    const basic = getPower(this.power).basic;
    this.abilityBar = unlocked.filter((id) => id !== basic).slice(0, 4);
    this.basicAttack = basic;
    bus.emit('player:abilities', { bar: this.abilityBar });
  }

  get powerDef() { return getPower(this.power); }

  // -------------------------------------------------------------------------
  //  Progression
  // -------------------------------------------------------------------------
  addXp(amount, mult = 1) {
    const total = Math.round(amount * mult);
    const levels = this.stats.addXp(total);
    bus.emit(EV.XP_GAIN, { amount: total });
    particles.text(this.x, this.y - 40, `+${total} XP`, '#c4ff9e', { scale: 1, life: 1 });
    if (levels.length) {
      this.level = this.stats.level;
      this.setState('levelup', 0.7);
      particles.burst(this.x, this.y - 8, 'levelup');
      const g = this.stats.lastGain || { hp: 0, mana: 0 };
      bus.emit(EV.LEVEL_UP, { level: this.stats.level, gains: g });
      this.refreshAbilities();
    }
    return levels;
  }

  addCoins(n) {
    if (!n) return;
    this.coins = Math.max(0, this.coins + n);
    bus.emit(EV.COIN_GAIN, { amount: n, total: this.coins });
  }

  spendCoins(n) {
    if (this.coins < n) { bus.emit(EV.TOAST, { text: 'Not enough coins', kind: 'bad' }); return false; }
    this.coins -= n;
    bus.emit(EV.COIN_GAIN, { amount: -n, total: this.coins });
    return true;
  }

  unlockTitle(t) {
    if (!t || this.titles.has(t)) return false;
    this.titles.add(t);
    bus.emit(EV.TITLE_UNLOCK, { title: t });
    return true;
  }

  // -------------------------------------------------------------------------
  //  Actions
  // -------------------------------------------------------------------------
  tryAttack(ctx) {
    if (this.stunned || this.attackTimer > 0 || this.stateLock > 0) return false;
    const a = getAbility(this.basicAttack);
    const haste = 1 - Math.min(0.5, this.stats.haste || 0);
    this.attackTimer = (a?.cd || 0.42) * haste;
    return castAbility(this, this.basicAttack, ctx);
  }

  tryAbility(slot, ctx) {
    const id = this.abilityBar[slot];
    if (!id) return false;
    const check = canCast(this, id);
    if (!check.ok) {
      if (check.why === 'Cooling down') audio.sfx('error');
      return false;
    }
    return castAbility(this, id, ctx);
  }

  tryDodge(ctx) {
    if (this.dodgeTimer > 0 || this.stunned || this.stateLock > 0) return false;
    this.dodgeTimer = this.power === 'WIND' ? 0.7 : 1.1;
    this.iframes = 0.42;
    this.setState('dodge', 0.32);
    const dv = this.lastMove.x || this.lastMove.y ? this.lastMove : { x: 0, y: 1 };
    const len = Math.hypot(dv.x, dv.y) || 1;
    const dist = 46;
    const steps = 8;
    for (let i = 1; i <= steps; i++) {
      const nx = this.x + (dv.x / len) * (dist * i / steps);
      const ny = this.y + (dv.y / len) * (dist * i / steps);
      if (ctx.world.isSolidAt(nx, ny + 4)) break;
      this.x = nx; this.y = ny;
    }
    particles.burst(this.x, this.y, 'dust', { count: 8 });
    audio.sfx('dash');
    return true;
  }

  usePotion(kind = 'healPct') {
    const inst = this.inventory.firstPotion(kind);
    if (!inst) { bus.emit(EV.TOAST, { text: 'No potion', kind: 'bad' }); return false; }
    return this.useItem(inst);
  }

  useItem(inst) {
    const d = getItem(inst.id);
    if (!d?.use) return false;
    if (d.use.healPct) {
      const healed = this.stats.heal(this.stats.max.hp * d.use.healPct);
      particles.burst(this.x, this.y - 10, 'heal', { count: 16 });
      particles.text(this.x, this.y - 36, `+${healed}`, '#7ce85a', { scale: 1 });
    }
    if (d.use.manaPct) {
      this.stats.mana = Math.min(this.stats.max.mana, this.stats.mana + this.stats.max.mana * d.use.manaPct);
      particles.burst(this.x, this.y - 10, 'element', { element: 'ICE', count: 12 });
    }
    if (d.use.buff) {
      const b = d.use.buff;
      if (b.atk) this.stats.addBuff('potion_atk', { stat: 'attack', mult: b.atk, dur: b.dur });
      if (b.def) this.stats.addBuff('potion_def', { stat: 'defense', mult: b.def, dur: b.dur });
      if (b.luck) this.stats.addBuff('potion_luck', { stat: 'luck', mult: b.luck, dur: b.dur });
      bus.emit(EV.TOAST, { text: `${d.name} active`, kind: 'good' });
    }
    this.inventory.remove(inst, 1);
    audio.sfx('heal');
    return true;
  }

  onDeath() {
    this.deaths++;
    const lost = Math.floor(this.coins * 0.1);
    this.coins -= lost;
    bus.emit(EV.PLAYER_DIED, { lostCoins: lost });
  }

  respawn(world, zoneId = 'bull_village') {
    this.dead = false;
    this.stats.hp = this.stats.max.hp;
    this.stats.mana = this.stats.max.mana;
    this.status = {};
    this.setState('idle');
    this.stateLock = 0;
    this.iframes = 2;
    this.zoneId = zoneId;
  }

  // -------------------------------------------------------------------------
  //  Update
  // -------------------------------------------------------------------------
  update(dt, ctx) {
    updateCooldowns(this, dt);
    if (this.attackTimer > 0) this.attackTimer -= dt;
    if (this.dodgeTimer > 0) this.dodgeTimer -= dt;
    if (this.rooted > 0) this.rooted -= dt;

    // status damage over time
    this.updateStatus(dt, (key, s, dmg) => {
      this.stats.hp -= dmg;
      if (settings.data.damageNumbers) particles.text(this.x, this.y - 24, `${dmg}`, s.color, { scale: 1, life: 0.6 });
      if (this.stats.hp <= 0) combat.kill(this, null);
    });

    // regen
    this.stats.regen(dt);
    this.regenTimer += dt;
    if (this.regenTimer >= 3) {
      this.regenTimer = 0;
      if (this.power === 'NATURE') this.stats.heal(this.stats.max.hp * 0.01);
      else if (!this.inCombat) this.stats.heal(this.stats.max.hp * 0.02);
    }

    if (this.dead) { this.updateAnim(dt); return; }

    // ---- movement
    const axis = input.axis();
    const blocked = this.stunned || this.stateLock > 0 || this.rooted > 0;
    let mx = blocked ? 0 : axis.x, my = blocked ? 0 : axis.y;
    this.lastMove = (mx || my) ? { x: mx, y: my } : (this.lastMove || { x: 0, y: 1 });

    const running = input.running && (mx || my);
    const speedMult = (running ? 1.55 : 1) * this.slowFactor * (1 + (this.stats.haste || 0));
    const spd = this.stats.moveSpeed * speedMult;

    if (mx || my) {
      // axis() already clamps the vector to length <= 1, so analog sticks keep
      // their magnitude while keyboard diagonals stay normalised.
      ctx.world.moveEntity(this, mx * spd * dt, 0);
      ctx.world.moveEntity(this, 0, my * spd * dt);
      this.dir = dirFromVec(mx, my, this.dir);
      this.setState(running ? 'run' : 'walk');
      this.animSpeed = speedMult;

      this.stepTimer -= dt;
      if (this.stepTimer <= 0) {
        this.stepTimer = running ? 0.22 : 0.34;
        particles.burst(this.x, this.y, 'dust', { count: 2 });
        audio.sfx('step', { gain: 0.5, rate: 0.9 + Math.random() * 0.2 });
      }
    } else if (this.stateLock <= 0) {
      this.setState('idle');
    }

    // knockback displacement
    if (this.knockX || this.knockY) {
      ctx.world.moveEntity(this, this.knockX * dt, 0);
      ctx.world.moveEntity(this, 0, this.knockY * dt);
    }

    this.level = this.stats.level;
    this.updateAnim(dt);
  }

  onStateEnd() { if (!this.dead) this.setState('idle'); }

  // -------------------------------------------------------------------------
  //  Persistence
  // -------------------------------------------------------------------------
  toJSON() {
    return {
      name: this.name, gender: this.gender, power: this.power, nft: this.nft,
      zoneId: this.zoneId, x: this.x, y: this.y,
      coins: this.coins, bank: this.bank,
      title: this.title, titles: [...this.titles],
      createdAt: this.createdAt, deaths: this.deaths,
      stats: this.stats.toJSON(),
      inventory: this.inventory.toJSON(),
      equipment: this.equipment.toJSON(),
      skills: this.skills.toJSON(),
    };
  }

  load(d) {
    if (!d) return this;
    this.name = d.name; this.gender = d.gender; this.power = d.power;
    this.nft = d.nft; this.zoneId = d.zoneId || 'bull_village';
    this.x = d.x || 0; this.y = d.y || 0;
    this.coins = d.coins ?? 150; this.bank = d.bank ?? 0;
    this.title = d.title || '';
    this.titles = new Set(d.titles || ['Newborn']);
    this.createdAt = d.createdAt || Date.now();
    this.deaths = d.deaths || 0;
    this.inventory.load(d.inventory);
    this.equipment.load(d.equipment);
    this.skills.load(d.skills);
    this.stats.load(d.stats);
    this.level = this.stats.level;
    this.rebuildAppearance();
    this.refreshAbilities();
    this.stats.recompute();
    return this;
  }
}
