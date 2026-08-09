// ============================================================================
//  ABILITY FRAMEWORK — one executor per `kind`, so new powers are pure data.
// ============================================================================

import { getAbility } from '../data/powers.js';
import { combat } from '../combat/combat.js';
import { particles } from '../render/particles.js';
import { ELEMENTS } from '../render/palette.js';
import { bus, EV } from '../core/events.js';
import { DIR_VEC } from '../core/util.js';
import { rand } from '../core/rng.js';
import { audio } from '../audio/audio.js';
import { settings } from '../core/storage.js';

export function canCast(caster, id) {
  const a = getAbility(id);
  if (!a) return { ok: false, why: 'Unknown ability' };
  if ((caster.cooldowns[id] || 0) > 0) return { ok: false, why: 'Cooling down' };
  if (caster.stats.mana < (a.mana || 0)) return { ok: false, why: 'Not enough mana' };
  if (caster.stunned) return { ok: false, why: 'Stunned' };
  return { ok: true, ability: a };
}

export function castAbility(caster, id, ctx) {
  const check = canCast(caster, id);
  if (!check.ok) {
    if (check.why === 'Not enough mana') bus.emit(EV.TOAST, { text: 'Not enough mana', kind: 'bad' });
    return false;
  }
  const a = check.ability;
  const el = a.power;

  caster.stats.mana -= a.mana || 0;
  const haste = 1 - Math.min(0.5, caster.stats.haste || 0);
  caster.cooldowns[id] = (a.cd || 0.5) * haste;
  caster.combatTimer = 6;

  const dv = DIR_VEC[caster.dir] || [0, 1];
  const targets = ctx.enemies;

  switch (a.kind) {
    case 'melee':
      caster.setState('attack', 0.28);
      combat.meleeSwing(caster, targets, {
        range: a.range, arc: a.arc, mult: a.mult, element: el,
        status: a.status, chance: a.chance, knock: a.knock,
      });
      break;

    case 'projectile':
      caster.setState('cast', 0.32);
      combat.spawnProjectile(caster, {
        x: caster.x + dv[0] * 10, y: caster.y - 12 + dv[1] * 6,
        vx: dv[0] * a.speed, vy: dv[1] * a.speed, speed: a.speed,
        mult: a.mult, element: el, radius: a.radius, status: a.status, chance: a.chance,
        pierce: a.pierce, homing: a.homing, knock: a.knock, pull: a.pull,
        hostile: caster.isEnemy, size: a.radius > 20 ? 6 : 4,
      });
      audio.sfx('cast');
      break;

    case 'volley': {
      caster.setState('cast', 0.32);
      const baseA = Math.atan2(dv[1], dv[0]);
      for (let i = 0; i < a.count; i++) {
        const off = (i - (a.count - 1) / 2) * (a.spread / a.count);
        const ang = baseA + off;
        combat.spawnProjectile(caster, {
          x: caster.x, y: caster.y - 12,
          vx: Math.cos(ang) * a.speed, vy: Math.sin(ang) * a.speed, speed: a.speed,
          mult: a.mult, element: el, radius: a.radius, status: a.status, chance: a.chance,
          hostile: caster.isEnemy, size: 3,
        });
      }
      audio.sfx('cast');
      break;
    }

    case 'dash': {
      caster.setState('dodge', 0.3);
      const dist = a.distance;
      const steps = 10;
      let placed = { x: caster.x, y: caster.y };
      for (let i = 1; i <= steps; i++) {
        const nx = caster.x + dv[0] * (dist * i / steps);
        const ny = caster.y + dv[1] * (dist * i / steps);
        if (ctx.world.isSolidAt(nx, ny + 4)) break;
        placed = { x: nx, y: ny };
      }
      if (a.blink) particles.burst(caster.x, caster.y - 12, 'teleport', { element: el });
      // damage everything along the path
      if (a.mult) {
        combat.spawnArea({
          x: (caster.x + placed.x) / 2, y: (caster.y + placed.y) / 2,
          r: Math.max(24, Math.hypot(placed.x - caster.x, placed.y - caster.y) / 2 + 14),
          life: 0.12, mult: a.mult, element: el, source: caster,
          status: a.status, chance: a.chance, knock: a.knock, hostile: caster.isEnemy,
        });
      }
      if (a.trail) {
        for (let i = 0; i < 8; i++) {
          const t = i / 8;
          particles.burst(caster.x + (placed.x - caster.x) * t, caster.y - 10 + (placed.y - caster.y) * t, 'element', { element: el, count: 3 });
        }
      }
      caster.x = placed.x; caster.y = placed.y;
      caster.iframes = a.iframes || 0.3;
      if (a.blink) particles.burst(caster.x, caster.y - 12, 'teleport', { element: el });
      audio.sfx('dash');
      break;
    }

    case 'aoe': {
      caster.setState('cast', 0.42);
      const mult = a.mult * (a.bonusVsMarked || a.bonusVsCursed ? 1 : 1);
      combat.spawnArea({
        x: caster.x, y: caster.y, r: a.radius, life: 0.3, mult, element: el,
        source: caster, status: a.status, chance: a.chance, knock: a.knock,
        hostile: caster.isEnemy, pull: a.pull,
        onHit: (t) => {
          if (a.bonusVsMarked && t.status.mark) combat.hit(caster, t, { mult: a.mult * (a.bonusVsMarked - 1), element: el, ignoreIframes: true });
          if (a.bonusVsCursed && t.status.curse) combat.hit(caster, t, { mult: a.mult * (a.bonusVsCursed - 1), element: el, ignoreIframes: true });
          if (a.execute && t.stats && t.stats.hp / t.stats.max.hp < a.execute) {
            combat.hit(caster, t, { amount: Math.ceil(t.stats.hp), ignoreIframes: true, crit: true });
          }
        },
      });
      particles.burst(caster.x, caster.y - 10, 'explosion', { element: el, count: 30, radius: a.radius });
      if (a.heal) {
        const healed = caster.stats.heal(caster.stats.max.hp * a.heal);
        if (healed) particles.text(caster.x, caster.y - 34, `+${healed}`, '#7ce85a', { scale: 1 });
        particles.burst(caster.x, caster.y - 10, 'heal', { count: 14 });
      }
      if (a.buff) applyBuff(caster, a.buff, id);
      if (a.shake && settings.data.screenShake) ctx.camera.addShake(a.shake);
      audio.sfx('boom');
      break;
    }

    case 'chain': {
      caster.setState('cast', 0.3);
      let from = caster;
      const hitIds = new Set();
      let remaining = a.chains;
      const links = [];
      while (remaining-- > 0) {
        let best = null, bd = a.range * a.range;
        for (const t of targets) {
          if (t.dead || hitIds.has(t.id)) continue;
          const d = (t.x - from.x) ** 2 + (t.y - from.y) ** 2;
          if (d < bd) { bd = d; best = t; }
        }
        if (!best) break;
        hitIds.add(best.id);
        combat.hit(caster, best, { mult: a.mult, element: el, status: a.status, chance: a.chance });
        links.push([from.x, from.y - 12, best.x, best.y - 12]);
        from = best;
      }
      for (const [x0, y0, x1, y1] of links) drawBolt(x0, y0, x1, y1, el);
      audio.sfx('zap');
      break;
    }

    case 'storm': {
      caster.setState('cast', 0.42);
      const ticks = a.ticks || 6;
      for (let i = 0; i < ticks; i++) {
        const ang = rand.range(0, Math.PI * 2), r = rand.range(0, a.radius);
        combat.spawnArea({
          x: caster.x + Math.cos(ang) * r, y: caster.y + Math.sin(ang) * r * 0.7,
          r: 26, life: 0.2, mult: a.mult, element: el, source: caster,
          status: a.status, chance: a.chance, knock: a.knock, hostile: caster.isEnemy,
          delay: (i / ticks) * 3.2, telegraph: 0.3,
        });
      }
      if (a.shake && settings.data.screenShake) ctx.camera.addShake(a.shake);
      audio.sfx('storm');
      break;
    }

    case 'meteor': {
      caster.setState('cast', 0.42);
      let best = null, bd = 1e9;
      for (const t of targets) {
        if (t.dead) continue;
        const d = (t.x - caster.x) ** 2 + (t.y - caster.y) ** 2;
        if (d < bd) { bd = d; best = t; }
      }
      const tx = best ? best.x : caster.x + (DIR_VEC[caster.dir]?.[0] || 0) * 70;
      const ty = best ? best.y : caster.y + (DIR_VEC[caster.dir]?.[1] || 0) * 70;
      combat.spawnArea({
        x: tx, y: ty, r: a.radius, life: 0.3, mult: a.mult, element: el, source: caster,
        status: a.status, chance: a.chance, hostile: caster.isEnemy,
        delay: a.delay || 0.6,
        onHit: () => { if (a.shake && settings.data.screenShake) ctx.camera.addShake(a.shake); },
      });
      audio.sfx('cast');
      break;
    }

    case 'heal': {
      caster.setState('cast', 0.42);
      const healed = caster.stats.heal(caster.stats.max.hp * a.heal);
      particles.burst(caster.x, caster.y - 10, 'heal', { count: 20 });
      if (healed) particles.text(caster.x, caster.y - 34, `+${healed}`, '#7ce85a', { scale: 2, pop: 1 });
      if (a.buff) applyBuff(caster, a.buff, id);
      // party members inside the radius get it too
      for (const m of ctx.party || []) {
        if (m === caster || !m.stats) continue;
        if (Math.hypot(m.x - caster.x, m.y - caster.y) > a.radius) continue;
        m.stats.heal(m.stats.max.hp * a.heal);
        particles.burst(m.x, m.y - 10, 'heal', { count: 10 });
      }
      audio.sfx('heal');
      break;
    }

    case 'buff': {
      caster.setState('cast', 0.4);
      applyBuff(caster, a.buff, id);
      particles.burst(caster.x, caster.y - 10, 'element', { element: el, count: 20 });
      audio.sfx('buff');
      break;
    }

    default:
      console.warn('[abilities] unhandled kind', a.kind);
      return false;
  }

  bus.emit(EV.ABILITY_CAST, { caster, ability: a });
  return true;
}

function applyBuff(caster, buff, id) {
  if (buff.shield) {
    caster.stats.shield = (caster.stats.shield || 0) + caster.stats.max.hp * buff.shield;
    caster.shieldUntil = performance.now() / 1000 + (buff.dur || 8);
  }
  if (buff.haste) caster.stats.addBuff(`${id}_haste`, { haste: buff.haste, dur: buff.dur || 6 });
  if (buff.atk) caster.stats.addBuff(`${id}_atk`, { stat: 'attack', mult: buff.atk, dur: buff.dur || 30 });
  if (buff.def) caster.stats.addBuff(`${id}_def`, { stat: 'defense', mult: buff.def, dur: buff.dur || 30 });
  if (buff.invuln) caster.iframes = Math.max(caster.iframes, buff.invuln);
  if (buff.reflect) caster.reflect = { amount: buff.reflect, until: performance.now() / 1000 + (buff.dur || 8) };
  if (buff.thorns) caster.thorns = { status: buff.thorns, until: performance.now() / 1000 + (buff.dur || 8) };
}

/** Lightning arcs are drawn as short-lived particles so they need no extra system. */
function drawBolt(x0, y0, x1, y1, element) {
  const el = ELEMENTS[element] || ELEMENTS.LIGHTNING;
  const steps = Math.max(4, Math.floor(Math.hypot(x1 - x0, y1 - y0) / 7));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    particles.spawn({
      x: x0 + (x1 - x0) * t + rand.range(-4, 4),
      y: y0 + (y1 - y0) * t + rand.range(-4, 4),
      vx: 0, vy: 0, life: rand.range(0.08, 0.18), size: 2,
      color: el.light, color2: el.main, glow: 1.6, shrink: false,
    });
  }
}

export function updateCooldowns(caster, dt) {
  for (const k of Object.keys(caster.cooldowns)) {
    if (caster.cooldowns[k] > 0) {
      caster.cooldowns[k] = Math.max(0, caster.cooldowns[k] - dt);
    }
  }
  if (caster.shieldUntil && performance.now() / 1000 > caster.shieldUntil) {
    caster.stats.shield = 0; caster.shieldUntil = 0;
  }
}
