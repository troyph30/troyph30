// ============================================================================
//  COMBAT SYSTEM — damage maths, hit detection, projectiles, status effects.
// ============================================================================

import { rand } from '../core/rng.js';
import { bus, EV } from '../core/events.js';
import { particles } from '../render/particles.js';
import { STATUS } from '../data/powers.js';
import { ELEMENTS, withAlpha } from '../render/palette.js';
import { px, glow, ellipse } from '../render/pixel.js';
import { settings } from '../core/storage.js';
import { audio } from '../audio/audio.js';

const DIR_ANGLE = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 };

export class CombatSystem {
  constructor() {
    this.projectiles = [];
    this.areas = [];        // lingering AoE / telegraphs
    this.slashes = [];      // melee arc visuals
    this.game = null;
  }

  bind(game) { this.game = game; return this; }

  // -------------------------------------------------------------------------
  //  Damage
  // -------------------------------------------------------------------------

  /**
   * @returns {{amount:number, crit:boolean, dodged:boolean}}
   */
  computeDamage(source, target, { mult = 1, element = null, ignoreDef = 0, canCrit = true } = {}) {
    const sAtk = source.stats ? source.stats.attack : (source.attack || 5);
    const sElem = source.stats ? source.stats.elemDmg : 0;
    const sCrit = source.stats ? source.stats.critChance : 0.05;
    const sCritM = source.stats ? source.stats.critMult : 1.6;
    const tDef = (target.stats ? target.stats.defense : (target.defense || 0)) * (1 - ignoreDef);

    // dodge
    const tDodge = target.stats ? target.stats.dodgeChance : (target.dodgeChance || 0);
    if (rand.float() < tDodge * 0.5) return { amount: 0, crit: false, dodged: true };

    let raw = sAtk * mult * (1 + sElem) * rand.range(0.93, 1.09);

    // defence-down / amplify statuses on the target
    for (const [k, s] of Object.entries(target.status || {})) {
      if (s.amp) raw *= s.amp;
      if (s.defDown) raw *= 1 + s.defDown * 0.5;
    }

    const mitig = 100 / (100 + Math.max(0, tDef) * 2.1);
    let amount = raw * mitig;

    const crit = canCrit && rand.float() < sCrit;
    if (crit) amount *= sCritM;

    // backstab passive
    if (source.power === 'SHADOW' && target.dir && this._isBehind(source, target)) amount *= 1.45;

    return { amount: Math.max(1, Math.round(amount)), crit, dodged: false };
  }

  _isBehind(source, target) {
    const dx = source.x - target.x, dy = source.y - target.y;
    switch (target.dir) {
      case 'up': return dy > 0;
      case 'down': return dy < 0;
      case 'left': return dx > 0;
      case 'right': return dx < 0;
      default: return false;
    }
  }

  /** Applies a resolved hit to a target and fires all downstream events. */
  hit(source, target, opts = {}) {
    if (!target || target.dead) return null;
    if (target.iframes > 0 && !opts.ignoreIframes) return null;

    const res = opts.amount != null
      ? { amount: opts.amount, crit: !!opts.crit, dodged: false }
      : this.computeDamage(source, target, opts);

    if (res.dodged) {
      particles.damage(target.x, target.y - 26, 0, { miss: true });
      return res;
    }

    // shields absorb first
    if (target.stats?.shield > 0) {
      const absorbed = Math.min(target.stats.shield, res.amount);
      target.stats.shield -= absorbed;
      res.amount -= absorbed;
      particles.burst(target.x, target.y - 12, 'element', { element: 'CRYSTAL', count: 4 });
      if (res.amount <= 0) return res;
    }

    if (target.stats) target.stats.hp -= res.amount;
    else target.hp -= res.amount;

    target.hitFlash = 1;
    target.combatTimer = 6;
    if (source) source.combatTimer = 6;
    if (target.setState) target.setState('hurt', 0.18);

    const el = opts.element ? ELEMENTS[opts.element] : null;
    if (settings.data.damageNumbers) {
      particles.damage(target.x, target.y - 28, res.amount, { crit: res.crit, color: el ? el.light : null });
    }
    particles.burst(target.x, target.y - 12, res.crit ? 'crit' : 'hit', { color: el ? el.light : '#ffe9c4' });
    if (opts.element) particles.burst(target.x, target.y - 12, 'element', { element: opts.element, count: 6 });

    if (opts.knock) target.applyKnockback?.(source?.x ?? target.x, source?.y ?? target.y, opts.knock);
    if (opts.status && rand.float() < (opts.chance ?? 1) + (source?.stats?.statusBonus || 0)) {
      this.applyStatus(target, opts.status, source);
    }

    if (res.crit && settings.data.screenShake) this.game?.camera.addShake(3);
    audio.sfx(res.crit ? 'crit' : 'hit');

    const hpNow = target.stats ? target.stats.hp : target.hp;
    bus.emit(EV.DAMAGE_DEALT, { source, target, amount: res.amount, crit: res.crit });
    if (hpNow <= 0) this.kill(target, source);
    return res;
  }

  applyStatus(target, key, source) {
    const def = STATUS[key];
    if (!def) return;
    const now = performance.now() / 1000;
    const power = source?.stats ? source.stats.attack : (source?.attack || 10);
    target.status[key] = {
      until: now + def.dur,
      dps: def.dps ? def.dps * power : 0,
      slow: def.slow, stun: def.stun, amp: def.amp, defDown: def.defDown,
      color: def.color, icon: def.icon, src: source?.id,
    };
  }

  kill(target, source) {
    if (target.dead) return;
    target.dead = true;
    target.setState?.('death', 1.2);
    target.onDeath?.(source);
    // The player's own death is announced by Player.onDeath -> PLAYER_DIED.
    // Only actual enemies feed the kill/loot/quest pipeline.
    if (target.isPlayer) return;
    if (target.isBoss) {
      this.game?.camera.addShake(12);
      particles.burst(target.x, target.y - 16, 'explosion', { element: target.def?.element || 'FIRE', count: 60, radius: 90 });
      bus.emit(EV.BOSS_KILLED, { enemy: target, source });
    } else if (target.isEnemy) {
      bus.emit(EV.ENEMY_KILLED, { enemy: target, source });
    }
  }

  // -------------------------------------------------------------------------
  //  Melee
  // -------------------------------------------------------------------------

  /** Cone hit test in front of the attacker. */
  meleeSwing(source, targets, { range = 34, arc = 1.5, mult = 1, element = null, status = null, chance = 0, knock = 0 } = {}) {
    const base = DIR_ANGLE[source.dir] ?? 0;
    const hits = [];
    for (const t of targets) {
      if (t.dead || t === source) continue;
      const dx = t.x - source.x, dy = t.y - source.y;
      const d = Math.hypot(dx, dy);
      if (d > range + (t.radius || 8)) continue;
      let a = Math.atan2(dy, dx) - base;
      while (a > Math.PI) a -= Math.PI * 2;
      while (a < -Math.PI) a += Math.PI * 2;
      if (Math.abs(a) > arc / 2) continue;
      hits.push(t);
    }
    for (const t of hits) this.hit(source, t, { mult, element, status, chance, knock });

    this.slashes.push({
      x: source.x, y: source.y - 12, dir: source.dir, angle: base, arc, range,
      life: 0.18, max: 0.18, color: element ? ELEMENTS[element].main : '#ffffff',
      light: element ? ELEMENTS[element].light : '#ffffff',
    });
    audio.sfx('swing');
    return hits;
  }

  // -------------------------------------------------------------------------
  //  Projectiles
  // -------------------------------------------------------------------------
  spawnProjectile(source, opts) {
    const p = {
      source, x: opts.x ?? source.x, y: opts.y ?? (source.y - 12),
      vx: opts.vx || 0, vy: opts.vy || 0,
      speed: opts.speed || 140,
      life: opts.life || 2.2,
      radius: opts.radius || 14,
      mult: opts.mult || 1,
      element: opts.element || null,
      status: opts.status || null,
      chance: opts.chance || 0,
      pierce: opts.pierce || 0,
      homing: opts.homing || 0,
      pull: opts.pull || 0,
      knock: opts.knock || 0,
      hostile: opts.hostile || false,
      hitList: new Set(),
      trail: opts.trail !== false,
      explode: opts.explode !== false,
      size: opts.size || 4,
      shape: opts.shape || 'orb',
    };
    this.projectiles.push(p);
    return p;
  }

  spawnArea(opts) {
    this.areas.push({
      x: opts.x, y: opts.y, r: opts.r || 40, life: opts.life || 0.4, max: opts.life || 0.4,
      mult: opts.mult || 1, element: opts.element, status: opts.status, chance: opts.chance || 0,
      source: opts.source, hostile: opts.hostile || false, ticks: opts.ticks || 1,
      tickTimer: 0, hitOnce: opts.hitOnce !== false, hitList: new Set(),
      knock: opts.knock || 0, telegraph: opts.telegraph || 0, delay: opts.delay || 0,
      pull: opts.pull || 0, onHit: opts.onHit || null, color: opts.color || null,
    });
  }

  update(dt, { player, enemies, remotes }) {
    const allTargets = enemies;

    // ---- projectiles
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      const targets = p.hostile ? [player] : allTargets;

      if (p.homing) {
        let best = null, bd = 1e9;
        for (const t of targets) {
          if (!t || t.dead || p.hitList.has(t.id)) continue;
          const d = (t.x - p.x) ** 2 + (t.y - p.y) ** 2;
          if (d < bd) { bd = d; best = t; }
        }
        if (best) {
          const dx = best.x - p.x, dy = (best.y - 12) - p.y;
          const d = Math.hypot(dx, dy) || 1;
          p.vx += (dx / d) * p.homing * 420 * dt;
          p.vy += (dy / d) * p.homing * 420 * dt;
          const sp = Math.hypot(p.vx, p.vy) || 1;
          p.vx = (p.vx / sp) * p.speed; p.vy = (p.vy / sp) * p.speed;
        }
      }

      p.x += p.vx * dt; p.y += p.vy * dt;

      if (p.trail && Math.random() < 0.7) {
        const el = p.element ? ELEMENTS[p.element] : ELEMENTS.PHYSICAL;
        particles.spawn({
          x: p.x, y: p.y, vx: rand.range(-8, 8), vy: rand.range(-8, 8),
          life: rand.range(0.15, 0.35), size: rand.int(1, 3), color: el.main, color2: el.light, glow: 1,
        });
      }

      let done = p.life <= 0;
      if (this.game?.world.isSolidAt(p.x, p.y)) done = true;

      if (!done) {
        for (const t of targets) {
          if (!t || t.dead || p.hitList.has(t.id)) continue;
          if (t === p.source) continue;
          const d = Math.hypot(t.x - p.x, (t.y - 12) - p.y);
          if (d > p.radius + (t.radius || 8)) continue;
          p.hitList.add(t.id);
          this.hit(p.source, t, { mult: p.mult, element: p.element, status: p.status, chance: p.chance, knock: p.knock });
          if (p.pierce > 0) p.pierce--;
          else { done = true; break; }
        }
      }

      if (done) {
        if (p.explode) {
          particles.burst(p.x, p.y, 'explosion', { element: p.element, count: 16, radius: p.radius });
          if (p.radius > 18) {
            this.spawnArea({
              x: p.x, y: p.y, r: p.radius, life: 0.15, mult: p.mult * 0.5, element: p.element,
              source: p.source, hostile: p.hostile, status: p.status, chance: p.chance * 0.5, knock: p.knock,
            });
          }
        }
        this.projectiles.splice(i, 1);
      }
    }

    // ---- areas
    for (let i = this.areas.length - 1; i >= 0; i--) {
      const a = this.areas[i];
      if (a.delay > 0) { a.delay -= dt; continue; }
      a.life -= dt;
      const targets = a.hostile ? [player] : allTargets;
      a.tickTimer -= dt;
      const shouldTick = a.hitOnce ? a.hitList.size === 0 || false : a.tickTimer <= 0;

      if (a.hitOnce) {
        for (const t of targets) {
          if (!t || t.dead || a.hitList.has(t.id)) continue;
          if (Math.hypot(t.x - a.x, t.y - a.y) > a.r + (t.radius || 8)) continue;
          a.hitList.add(t.id);
          this.hit(a.source, t, { mult: a.mult, element: a.element, status: a.status, chance: a.chance, knock: a.knock });
          a.onHit?.(t);
        }
      } else if (shouldTick) {
        a.tickTimer = (a.max / Math.max(1, a.ticks));
        for (const t of targets) {
          if (!t || t.dead) continue;
          if (Math.hypot(t.x - a.x, t.y - a.y) > a.r + (t.radius || 8)) continue;
          this.hit(a.source, t, { mult: a.mult, element: a.element, status: a.status, chance: a.chance, knock: a.knock, ignoreIframes: true });
          a.onHit?.(t);
        }
      }

      if (a.pull) {
        for (const t of targets) {
          if (!t || t.dead) continue;
          const dx = a.x - t.x, dy = a.y - t.y;
          const d = Math.hypot(dx, dy) || 1;
          if (d < a.r * 2) { t.knockX -= (dx / d) * a.pull * dt * -1; t.knockY -= (dy / d) * a.pull * dt * -1; }
        }
      }

      if (a.life <= 0) this.areas.splice(i, 1);
    }

    // ---- melee arcs
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      const s = this.slashes[i];
      s.life -= dt;
      if (s.life <= 0) this.slashes.splice(i, 1);
    }
  }

  draw(ctx, cam) {
    // areas (under characters)
    for (const a of this.areas) {
      if (a.delay > 0) {
        // telegraph ring
        const X = a.x + cam.drawX, Y = a.y + cam.drawY;
        const el = a.element ? ELEMENTS[a.element] : ELEMENTS.PHYSICAL;
        ctx.strokeStyle = withAlpha(el.main, 0.55);
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(X, Y, a.r, a.r * 0.6, 0, 0, Math.PI * 2); ctx.stroke();
        ellipse(ctx, X, Y, a.r * (1 - a.delay / 0.9), a.r * 0.6 * (1 - a.delay / 0.9), withAlpha(el.main, 0.16));
        continue;
      }
      const t = a.life / a.max;
      const X = a.x + cam.drawX, Y = a.y + cam.drawY;
      const el = a.element ? ELEMENTS[a.element] : ELEMENTS.PHYSICAL;
      glow(ctx, X, Y, a.r * (1.1 - t * 0.2), a.color || el.main, 0.3 * t);
      ctx.strokeStyle = withAlpha(el.light, 0.5 * t);
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(X, Y, a.r * (1.05 - t * 0.15), a.r * 0.6 * (1.05 - t * 0.15), 0, 0, Math.PI * 2); ctx.stroke();
    }

    // melee arcs
    for (const s of this.slashes) {
      const t = s.life / s.max;
      const X = s.x + cam.drawX, Y = s.y + cam.drawY;
      const steps = 9;
      for (let i = 0; i <= steps; i++) {
        const a = s.angle - s.arc / 2 + (s.arc * i) / steps;
        const r = s.range * (0.55 + (1 - t) * 0.5);
        const x = X + Math.cos(a) * r, y = Y + Math.sin(a) * r * 0.7;
        px(ctx, x, y, 3, 3, withAlpha(i % 2 ? s.light : s.color, t));
      }
    }

    // projectiles
    for (const p of this.projectiles) {
      const el = p.element ? ELEMENTS[p.element] : ELEMENTS.PHYSICAL;
      const X = Math.round(p.x + cam.drawX), Y = Math.round(p.y + cam.drawY);
      glow(ctx, X, Y, p.size * 3, el.main, 0.4);
      px(ctx, X - p.size / 2, Y - p.size / 2, p.size, p.size, el.main);
      px(ctx, X - p.size / 4, Y - p.size / 4, Math.max(1, p.size / 2), Math.max(1, p.size / 2), el.light);
    }
  }

  clear() { this.projectiles.length = 0; this.areas.length = 0; this.slashes.length = 0; }
}

export const combat = new CombatSystem();
