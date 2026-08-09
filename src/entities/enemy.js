// ============================================================================
//  ENEMIES — state-machine AI, elite variants, multi-phase bosses.
// ============================================================================

import { Entity } from './entity.js';
import { getEnemyFrame, E_AX, E_AY, E_STATES } from './enemysprites.js';
import { combat } from '../combat/combat.js';
import { particles } from '../render/particles.js';
import { groundShadow, glow, px } from '../render/pixel.js';
import { drawText } from '../render/font.js';
import { ELEMENTS, withAlpha } from '../render/palette.js';
import { rand } from '../core/rng.js';
import { dirFromVec, dist } from '../core/util.js';
import { scaleEnemy } from '../data/enemies.js';
import { bus, EV } from '../core/events.js';
import { audio } from '../audio/audio.js';
import { settings } from '../core/storage.js';

const AI = { IDLE: 'idle', WANDER: 'wander', CHASE: 'chase', ATTACK: 'attack', FLEE: 'flee', RETURN: 'return' };

/** Sprites are nearest-neighbour scaled, so only clean steps keep pixels square. */
function snapScale(s) { return s < 1.25 ? 1 : s < 1.9 ? 1.5 : Math.round(s); }

export class Enemy extends Entity {
  constructor(def, x, y, level) {
    super({ x, y });
    this.def = level && level !== def.level ? scaleEnemy(def, level) : def;
    this.isEnemy = true;
    this.name = this.def.name;
    this.level = this.def.level;
    this.maxHp = this.def.hp;
    this.hp = this.def.hp;
    this.attack = this.def.attack;
    this.defense = this.def.defense;
    this.speed = this.def.speed;
    this.scale = snapScale(this.def.size || 1);
    this.radius = 8 * this.scale;
    this.isBoss = !!this.def.isBoss;
    this.home = { x, y };
    this.ai = AI.WANDER;
    this.aiTimer = rand.range(0.5, 2);
    this.atkTimer = rand.range(0, 1);
    this.target = null;
    this.wander = { x, y };
    this.status = {};
    this.dead = false;
    this.deathTimer = 0;
    this.elite = false;
    this.phaseIdx = 0;
    this.phase = this.def.phases ? this.def.phases[0] : null;
    this.castTimer = 0;
    this.elementColors = this.def.element ? ELEMENTS[this.def.element] : null;
    this.stats = null;   // enemies use flat fields; combat handles both shapes
  }

  makeElite() {
    this.elite = true;
    this.maxHp = Math.round(this.maxHp * 2.4);
    this.hp = this.maxHp;
    this.attack = Math.round(this.attack * 1.5);
    this.defense = Math.round(this.defense * 1.3);
    this.scale = snapScale(this.scale * 1.18);
    this.level += 2;
    this.name = 'Elite ' + this.name;
    return this;
  }

  get hpPct() { return Math.max(0, this.hp / this.maxHp); }

  // -------------------------------------------------------------------------
  update(dt, ctx) {
    if (this.dead) {
      this.deathTimer += dt;
      this.updateAnim(dt);
      return;
    }

    this.updateStatus(dt, (key, s, dmg) => {
      this.hp -= dmg;
      if (settings.data.damageNumbers) particles.text(this.x, this.y - 26, `${dmg}`, s.color, { scale: 1, life: 0.55 });
      if (this.hp <= 0) combat.kill(this, ctx.player);
    });

    if (this.isBoss) this.updatePhase();

    const player = ctx.player;
    const d = player && !player.dead ? dist(this.x, this.y, player.x, player.y) : Infinity;
    const aggro = this.def.aggro * (this.elite ? 1.3 : 1);

    this.aiTimer -= dt;
    this.atkTimer -= dt;
    if (this.castTimer > 0) this.castTimer -= dt;

    // --- decide
    if (d < aggro && ctx.world.lineOfSight(this.x, this.y, player.x, player.y)) {
      this.target = player;
      const range = (this.def.range || 20) + this.radius;
      this.ai = d <= range ? AI.ATTACK : AI.CHASE;
    } else if (this.target) {
      const homeDist = dist(this.x, this.y, this.home.x, this.home.y);
      this.ai = homeDist > 420 ? AI.RETURN : AI.WANDER;
      this.target = null;
    }

    // --- act
    const stunned = this.stunned;
    let mx = 0, my = 0;
    const speed = this.speed * this.slowFactor * (this.phase?.speed ? this.phase.speed / this.def.speed : 1);

    if (!stunned) {
      switch (this.ai) {
        case AI.CHASE: {
          const dx = this.target.x - this.x, dy = this.target.y - this.y;
          const len = Math.hypot(dx, dy) || 1;
          mx = dx / len; my = dy / len;
          if (this.def.erratic) { mx += Math.sin(ctx.time * 6 + this.x) * 0.5; my += Math.cos(ctx.time * 5 + this.y) * 0.5; }
          break;
        }
        case AI.ATTACK:
          this.faceTowards(this.target.x, this.target.y);
          if (this.atkTimer <= 0 && this.stateLock <= 0) this.doAttack(ctx);
          break;
        case AI.RETURN: {
          const dx = this.home.x - this.x, dy = this.home.y - this.y;
          const len = Math.hypot(dx, dy) || 1;
          mx = dx / len; my = dy / len;
          if (len < 24) { this.ai = AI.WANDER; this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.35); }
          break;
        }
        default: {
          if (this.aiTimer <= 0) {
            this.aiTimer = rand.range(1.4, 3.6);
            if (rand.bool(0.6)) {
              const a = rand.range(0, Math.PI * 2), r = rand.range(20, 70);
              this.wander = { x: this.home.x + Math.cos(a) * r, y: this.home.y + Math.sin(a) * r };
            } else this.wander = { x: this.x, y: this.y };
          }
          const dx = this.wander.x - this.x, dy = this.wander.y - this.y;
          const len = Math.hypot(dx, dy);
          if (len > 4) { mx = dx / len * 0.45; my = dy / len * 0.45; }
          break;
        }
      }
    }

    if (mx || my) {
      ctx.world.moveEntity(this, mx * speed * dt, 0, 6 * this.scale, 4 * this.scale);
      ctx.world.moveEntity(this, 0, my * speed * dt, 6 * this.scale, 4 * this.scale);
      this.dir = dirFromVec(mx, my, this.dir);
      if (this.stateLock <= 0) this.setState('walk');
    } else if (this.stateLock <= 0 && this.state !== 'attack') this.setState('idle');

    if (this.knockX || this.knockY) {
      ctx.world.moveEntity(this, this.knockX * dt, 0, 6 * this.scale, 4 * this.scale);
      ctx.world.moveEntity(this, 0, this.knockY * dt, 6 * this.scale, 4 * this.scale);
    }

    this.updateAnim(dt);
  }

  updatePhase() {
    const phases = this.def.phases;
    if (!phases) return;
    for (let i = phases.length - 1; i >= 0; i--) {
      if (this.hpPct <= phases[i].at || i === 0) {
        if (i !== this.phaseIdx) {
          this.phaseIdx = i;
          this.phase = phases[i];
          particles.burst(this.x, this.y - 14, 'explosion', { element: this.def.element || 'FIRE', count: 40, radius: 70 });
          bus.emit('boss:phase', { boss: this, phase: this.phase, index: i });
          this.iframes = 0.6;
        }
        break;
      }
    }
  }

  doAttack(ctx) {
    const cd = (this.phase?.cooldown ?? this.def.cooldown);
    this.atkTimer = cd * rand.range(0.85, 1.15);
    const mult = (this.phase?.attackMult || 1);
    const move = this.phase?.moves ? rand.pick(this.phase.moves) : (this.def.kind === 'ranged' ? 'shot' : 'swipe');

    this.setState('attack', 0.35);
    audio.sfx('swing', { gain: 0.5 });

    switch (move) {
      case 'shot':
        combat.spawnProjectile(this, {
          x: this.x, y: this.y - 12 * this.scale,
          vx: 0, vy: 0, speed: 130, mult: mult * 0.9, element: this.def.element,
          radius: 12, hostile: true, size: 4,
          ...aimAt(this, ctx.player, 130),
        });
        break;
      case 'roar':
        combat.spawnArea({ x: this.x, y: this.y, r: 70 * this.scale, life: 0.4, mult: mult * 0.7, source: this, hostile: true, knock: 120, element: this.def.element });
        if (settings.data.screenShake) ctx.camera.addShake(5);
        audio.sfx('boom', { gain: 0.6 });
        break;
      case 'charge': {
        const dx = ctx.player.x - this.x, dy = ctx.player.y - this.y;
        const len = Math.hypot(dx, dy) || 1;
        this.knockX = (dx / len) * 320; this.knockY = (dy / len) * 320;
        combat.spawnArea({ x: this.x + dx / len * 40, y: this.y + dy / len * 40, r: 34 * this.scale, life: 0.35, mult: mult * 1.2, source: this, hostile: true, knock: 90 });
        break;
      }
      case 'quake':
        for (let i = 0; i < 6; i++) {
          const a = rand.range(0, Math.PI * 2), r = rand.range(40, 130);
          combat.spawnArea({ x: this.x + Math.cos(a) * r, y: this.y + Math.sin(a) * r * 0.7, r: 30, life: 0.3, mult, source: this, hostile: true, delay: 0.35 + i * 0.12, element: this.def.element });
        }
        if (settings.data.screenShake) ctx.camera.addShake(8);
        break;
      case 'meteors':
        for (let i = 0; i < 5; i++) {
          combat.spawnArea({
            x: ctx.player.x + rand.range(-70, 70), y: ctx.player.y + rand.range(-60, 60),
            r: 30, life: 0.3, mult: mult * 1.1, source: this, hostile: true, element: 'FIRE', delay: 0.6 + i * 0.2,
          });
        }
        break;
      case 'lavawave': case 'sweep':
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          combat.spawnProjectile(this, {
            x: this.x, y: this.y - 10, vx: Math.cos(a) * 110, vy: Math.sin(a) * 90, speed: 110,
            mult: mult * 0.8, element: this.def.element, radius: 12, hostile: true, size: 4,
          });
        }
        break;
      case 'nova':
        combat.spawnArea({ x: this.x, y: this.y, r: 130, life: 0.5, mult: mult * 1.4, source: this, hostile: true, element: this.def.element, delay: 0.8, knock: 140 });
        if (settings.data.screenShake) ctx.camera.addShake(10);
        break;
      case 'rift':
        for (let i = 0; i < 3; i++) {
          combat.spawnArea({
            x: ctx.player.x + rand.range(-40, 40), y: ctx.player.y + rand.range(-40, 40),
            r: 34, life: 0.4, mult, source: this, hostile: true, element: 'VOID', delay: 0.5 + i * 0.25, pull: 70,
          });
        }
        break;
      case 'summon':
        bus.emit('boss:summon', { boss: this, count: 2 + this.phaseIdx });
        break;
      case 'slam':
      case 'swipe':
      default:
        combat.spawnArea({
          x: this.x + (this.dir === 'left' ? -18 : this.dir === 'right' ? 18 : 0),
          y: this.y + (this.dir === 'up' ? -16 : this.dir === 'down' ? 16 : 0),
          r: (this.def.range || 22) * this.scale, life: 0.25, mult, source: this, hostile: true,
          element: this.def.element, knock: 60,
        });
        break;
    }
  }

  onDeath(source) {
    audio.sfx('die');
    particles.burst(this.x, this.y - 10, 'blood', { count: 12, color: this.def.accent || '#a83030' });
    particles.burst(this.x, this.y - 10, 'element', { element: this.def.element || 'PHYSICAL', count: 10 });
  }

  // -------------------------------------------------------------------------
  draw(ctx, cam, dt) {
    const X = Math.round(this.x + cam.drawX), Y = Math.round(this.y + cam.drawY);
    const s = this.scale;
    groundShadow(ctx, X, Y - 1, 9 * s, 4 * s, 0.3);

    if (this.elite || this.isBoss) {
      glow(ctx, X, Y - 14 * s, 26 * s, this.isBoss ? '#ff4d4d' : '#e8c45a', 0.16);
    }
    if (this.elementColors) glow(ctx, X, Y - 12 * s, 16 * s, this.elementColors.main, 0.12);

    const img = getEnemyFrame(this.def, this.dir, this.state, this.frame);
    ctx.save();
    if (this.alpha < 1) ctx.globalAlpha = this.alpha;
    if (this.def.phase) ctx.globalAlpha = 0.72 + Math.sin(performance.now() / 400) * 0.15;
    if (s !== 1) {
      ctx.translate(X, Y);
      ctx.scale(s, s);
      ctx.drawImage(img, -E_AX, -E_AY);
    } else {
      ctx.drawImage(img, X - E_AX, Y - E_AY);
    }
    ctx.restore();

    if (this.hitFlash > 0) {
      ctx.save();
      ctx.globalAlpha = this.hitFlash * 0.8;
      ctx.globalCompositeOperation = 'lighter';
      if (s !== 1) { ctx.translate(X, Y); ctx.scale(s, s); ctx.drawImage(img, -E_AX, -E_AY); }
      else ctx.drawImage(img, X - E_AX, Y - E_AY);
      ctx.restore();
    }

    if (this.status.freeze) { ctx.fillStyle = withAlpha('#d6f4ff', 0.3); ctx.fillRect(X - 10 * s, Y - 28 * s, 20 * s, 28 * s); }
  }

  drawOverlay(ctx, cam) {
    if (this.dead) return;
    if (this.isBoss) return;   // bosses use the top-of-screen bar
    const X = Math.round(this.x + cam.drawX), Y = Math.round(this.y + cam.drawY);
    const showHp = this.hp < this.maxHp || this.inCombat;
    if (showHp) {
      const w = 22 * this.scale;
      const top = Y - 30 * this.scale;
      px(ctx, X - w / 2 - 1, top - 1, w + 2, 5, '#0b0e14');
      px(ctx, X - w / 2, top, w, 3, '#2a1418');
      px(ctx, X - w / 2, top, Math.round(w * this.hpPct), 3, this.elite ? '#e8a83a' : '#e84a5b');
      if (this.elite) drawText(ctx, 'ELITE', X, top - 10, { scale: 1, color: '#e8c45a', align: 'center', outline: '#000' });
    }
    // status icons
    let i = 0;
    for (const [k, s] of Object.entries(this.status)) {
      px(ctx, X - 8 + i * 5, Y - 38 * this.scale, 3, 3, s.color || '#ffffff');
      i++;
    }
  }
}

function aimAt(from, target, speed) {
  const dx = target.x - from.x, dy = (target.y - 12) - (from.y - 12);
  const len = Math.hypot(dx, dy) || 1;
  return { vx: (dx / len) * speed, vy: (dy / len) * speed };
}

export { AI };
