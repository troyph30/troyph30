// ============================================================================
//  PARTICLE SYSTEM — pooled, pixel-shaped, element aware (spec §42).
// ============================================================================

import { rand } from '../core/rng.js';
import { ELEMENTS, withAlpha, shade } from './palette.js';
import { drawText } from './font.js';
import { px } from './pixel.js';

const MAX = 900;
const MAX_TEXT = 90;

class Particle {
  constructor() { this.dead = true; }
  init(o) {
    this.x = o.x; this.y = o.y;
    this.vx = o.vx || 0; this.vy = o.vy || 0;
    this.g = o.g || 0;
    this.drag = o.drag ?? 0;
    this.life = this.max = o.life || 0.6;
    this.size = o.size || 2;
    this.color = o.color || '#ffffff';
    this.color2 = o.color2 || null;
    this.shape = o.shape || 'square';   // square | streak | ring | spark | leaf
    this.fade = o.fade ?? true;
    this.shrink = o.shrink ?? true;
    this.glow = o.glow || 0;
    this.rot = o.rot || 0;
    this.spin = o.spin || 0;
    this.follow = o.follow || null;
    this.target = o.target || null;
    this.dead = false;
    return this;
  }
  update(dt) {
    this.life -= dt;
    if (this.life <= 0) { this.dead = true; return; }
    if (this.target) {
      // coin/loot fly-to behaviour
      const dx = this.target.x - this.x, dy = this.target.y - this.y;
      const d = Math.hypot(dx, dy) || 1;
      const k = 460 * dt;
      this.vx += (dx / d) * k; this.vy += (dy / d) * k;
      this.vx *= 0.86; this.vy *= 0.86;
    }
    this.vy += this.g * dt;
    if (this.drag) { const f = 1 - this.drag * dt; this.vx *= f; this.vy *= f; }
    this.x += this.vx * dt; this.y += this.vy * dt;
    this.rot += this.spin * dt;
  }
  draw(ctx, ox, oy) {
    const t = this.life / this.max;
    const a = this.fade ? Math.min(1, t * 1.6) : 1;
    const s = Math.max(1, Math.round(this.shrink ? this.size * (0.35 + t * 0.65) : this.size));
    const X = Math.round(this.x + ox), Y = Math.round(this.y + oy);
    const col = this.color2 && t < 0.5 ? this.color2 : this.color;

    if (this.glow) {
      ctx.fillStyle = withAlpha(col, a * 0.16 * this.glow);
      ctx.fillRect(X - s * 2, Y - s * 2, s * 4, s * 4);
    }
    ctx.fillStyle = a >= 1 ? col : withAlpha(col, a);
    switch (this.shape) {
      case 'streak': {
        const len = Math.max(2, s * 3);
        const dx = Math.sign(this.vx), dy = Math.sign(this.vy);
        for (let i = 0; i < len; i++) ctx.fillRect(X - dx * i, Y - dy * i, s, s);
        break;
      }
      case 'ring': {
        const r = s * 2;
        for (let i = 0; i < 10; i++) {
          const ang = (i / 10) * Math.PI * 2 + this.rot;
          ctx.fillRect(X + Math.round(Math.cos(ang) * r), Y + Math.round(Math.sin(ang) * r * 0.6), 1, 1);
        }
        break;
      }
      case 'spark':
        ctx.fillRect(X, Y - s, 1, s * 2);
        ctx.fillRect(X - s, Y, s * 2, 1);
        break;
      case 'leaf':
        ctx.fillRect(X, Y, s + 1, s);
        ctx.fillRect(X + 1, Y - 1, s - 1, 1);
        break;
      default:
        ctx.fillRect(X - (s >> 1), Y - (s >> 1), s, s);
    }
  }
}

class FloatText {
  constructor() { this.dead = true; }
  init(o) {
    this.x = o.x; this.y = o.y;
    this.vy = o.vy ?? -34;
    this.vx = o.vx ?? 0;
    this.text = o.text;
    this.color = o.color || '#ffffff';
    this.outline = o.outline || '#000000';
    this.life = this.max = o.life || 1;
    this.scale = o.scale || 1;
    this.pop = o.pop || 0;
    this.dead = false;
    return this;
  }
  update(dt) {
    this.life -= dt;
    if (this.life <= 0) { this.dead = true; return; }
    this.y += this.vy * dt;
    this.x += this.vx * dt;
    this.vy += 40 * dt;
    this.vx *= 0.94;
  }
  draw(ctx, ox, oy) {
    const t = this.life / this.max;
    const a = Math.min(1, t * 2.4);
    const popScale = this.pop && t > 0.8 ? 1 + (t - 0.8) * 3 : 1;
    ctx.globalAlpha = a;
    drawText(ctx, this.text, this.x + ox, this.y + oy, {
      scale: Math.max(1, Math.round(this.scale * popScale)),
      color: this.color, align: 'center', outline: this.outline,
    });
    ctx.globalAlpha = 1;
  }
}

class ParticleSystem {
  constructor() {
    this.pool = Array.from({ length: MAX }, () => new Particle());
    this.textPool = Array.from({ length: MAX_TEXT }, () => new FloatText());
    this.active = [];
    this.texts = [];
  }

  _get() {
    for (let i = 0; i < this.pool.length; i++) if (this.pool[i].dead) return this.pool[i];
    // pool exhausted — recycle the oldest
    return this.active.length ? this.active[0] : this.pool[0];
  }

  spawn(o) {
    const p = this._get();
    p.init(o);
    if (!this.active.includes(p)) this.active.push(p);
    return p;
  }

  text(x, y, text, color = '#ffffff', opts = {}) {
    const t = this.textPool.find((q) => q.dead) || this.texts[0] || this.textPool[0];
    t.init({ x, y, text, color, ...opts });
    if (!this.texts.includes(t)) this.texts.push(t);
    return t;
  }

  damage(x, y, amount, { crit = false, color = null, miss = false } = {}) {
    if (miss) { this.text(x, y, 'MISS', '#b9c3d6', { scale: 1, life: 0.8 }); return; }
    this.text(x, y, crit ? `${amount}!` : `${amount}`,
      color || (crit ? '#ffd76a' : '#ffffff'),
      { scale: crit ? 2 : 1, life: crit ? 1.1 : 0.85, pop: crit ? 1 : 0, vx: rand.range(-14, 14), vy: crit ? -52 : -38 });
    if (crit) this.burst(x, y, 'crit');
  }

  // -------------------------------------------------------------------------
  //  Effects
  // -------------------------------------------------------------------------
  burst(x, y, kind, opts = {}) {
    const n = opts.count;
    const el = ELEMENTS[opts.element] || null;
    switch (kind) {
      case 'hit':
        for (let i = 0; i < (n || 7); i++) this.spawn({
          x, y, vx: rand.range(-70, 70), vy: rand.range(-80, 20), g: 190, life: rand.range(0.2, 0.4),
          size: rand.int(1, 3), color: opts.color || '#ffe9c4', drag: 2,
        });
        break;
      case 'crit':
        for (let i = 0; i < (n || 14); i++) this.spawn({
          x, y, vx: rand.range(-140, 140), vy: rand.range(-140, 40), g: 220, life: rand.range(0.3, 0.6),
          size: rand.int(2, 4), color: '#ffd76a', color2: '#fff6d0', glow: 1, drag: 1.6,
        });
        this.spawn({ x, y, vx: 0, vy: 0, life: 0.3, size: 6, color: '#fff6d0', shape: 'ring', spin: 8, glow: 1 });
        break;
      case 'blood':
        for (let i = 0; i < (n || 8); i++) this.spawn({
          x, y, vx: rand.range(-60, 60), vy: rand.range(-70, 10), g: 260, life: rand.range(0.25, 0.5),
          size: rand.int(1, 2), color: opts.color || '#a83030',
        });
        break;
      case 'element': {
        const c = el || ELEMENTS.PHYSICAL;
        for (let i = 0; i < (n || 12); i++) this.spawn({
          x, y, vx: rand.range(-90, 90), vy: rand.range(-110, 30), g: opts.element === 'FIRE' ? -60 : 120,
          life: rand.range(0.3, 0.7), size: rand.int(1, 3), color: c.main, color2: c.light, glow: 1, drag: 1.4,
          shape: opts.element === 'LIGHTNING' ? 'spark' : opts.element === 'NATURE' ? 'leaf' : 'square',
        });
        break;
      }
      case 'explosion': {
        const c = el || ELEMENTS.FIRE;
        for (let i = 0; i < (n || 34); i++) {
          const a = rand.range(0, Math.PI * 2), sp = rand.range(40, 210);
          this.spawn({
            x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.65, g: 40, drag: 2.2,
            life: rand.range(0.35, 0.85), size: rand.int(2, 5), color: c.main, color2: c.light, glow: 1.4,
          });
        }
        this.spawn({ x, y, vx: 0, vy: 0, life: 0.4, size: (opts.radius || 40) / 3, color: c.light, shape: 'ring', spin: 4, glow: 2 });
        break;
      }
      case 'levelup':
        for (let i = 0; i < (n || 42); i++) {
          const a = rand.range(0, Math.PI * 2);
          this.spawn({
            x: x + Math.cos(a) * 22, y: y + rand.range(-4, 10),
            vx: Math.cos(a) * 14, vy: rand.range(-110, -50), g: -14,
            life: rand.range(0.7, 1.4), size: rand.int(2, 4),
            color: '#ffe9a8', color2: '#ffffff', glow: 1.6,
          });
        }
        break;
      case 'teleport':
        for (let i = 0; i < (n || 20); i++) {
          const a = rand.range(0, Math.PI * 2), r = rand.range(2, 16);
          this.spawn({
            x: x + Math.cos(a) * r, y: y + Math.sin(a) * r * 0.6 - 8,
            vx: Math.cos(a) * 30, vy: -rand.range(20, 70), life: rand.range(0.25, 0.6),
            size: rand.int(1, 3), color: (el || ELEMENTS.SHADOW).main, glow: 1.4,
          });
        }
        break;
      case 'coin':
        for (let i = 0; i < (n || 5); i++) this.spawn({
          x, y, vx: rand.range(-40, 40), vy: rand.range(-90, -40), g: 240, life: rand.range(0.5, 0.9),
          size: 3, color: '#e8c45a', color2: '#fff3b0', glow: 0.8, target: opts.target,
        });
        break;
      case 'heal':
        for (let i = 0; i < (n || 12); i++) this.spawn({
          x: x + rand.range(-9, 9), y: y + rand.range(-2, 8), vx: rand.range(-8, 8), vy: -rand.range(24, 60),
          life: rand.range(0.5, 1), size: rand.int(2, 3), color: '#7ce85a', color2: '#d0ffc4', glow: 1,
        });
        break;
      case 'poison':
        for (let i = 0; i < (n || 6); i++) this.spawn({
          x: x + rand.range(-7, 7), y: y + rand.range(-4, 4), vx: rand.range(-10, 10), vy: -rand.range(10, 34),
          life: rand.range(0.4, 0.8), size: 2, color: '#7ddc5a', glow: 0.6,
        });
        break;
      case 'dust':
        for (let i = 0; i < (n || 5); i++) this.spawn({
          x: x + rand.range(-4, 4), y, vx: rand.range(-26, 26), vy: -rand.range(4, 20), g: 60,
          life: rand.range(0.2, 0.42), size: rand.int(1, 2), color: opts.color || '#c9bda0', fade: true,
        });
        break;
      case 'pickup':
        for (let i = 0; i < (n || 8); i++) this.spawn({
          x, y, vx: rand.range(-30, 30), vy: -rand.range(20, 60), g: 90, life: rand.range(0.3, 0.6),
          size: 2, color: opts.color || '#ffffff', glow: 0.6,
        });
        break;
      case 'materialize':
        for (let i = 0; i < (n || 60); i++) {
          const a = rand.range(0, Math.PI * 2), r = rand.range(30, 90);
          this.spawn({
            x: x + Math.cos(a) * r, y: y + Math.sin(a) * r * 0.7,
            vx: -Math.cos(a) * r * 1.5, vy: -Math.sin(a) * r * 1.1,
            life: rand.range(0.6, 1.1), size: rand.int(1, 3),
            color: opts.color || '#ffe9a8', glow: 1.4, shrink: false,
          });
        }
        break;
      default:
        for (let i = 0; i < (n || 6); i++) this.spawn({
          x, y, vx: rand.range(-50, 50), vy: rand.range(-50, 50), life: 0.4, size: 2, color: '#ffffff',
        });
    }
  }

  /** Continuous character aura — subtle out of combat, stronger in it (spec §5). */
  aura(x, y, element, intensity = 1, dt = 1 / 60) {
    const c = ELEMENTS[element];
    if (!c) return;
    // rate-limited so a crowded village does not flood the pool
    if (Math.random() > intensity * 0.42) return;
    switch (element) {
      case 'FIRE':
        this.spawn({ x: x + rand.range(-6, 6), y: y - rand.range(0, 14), vx: rand.range(-6, 6), vy: -rand.range(18, 42), g: -22, life: rand.range(0.3, 0.6), size: rand.int(1, 3), color: c.main, color2: c.light, glow: 1 });
        break;
      case 'ICE':
        this.spawn({ x: x + rand.range(-9, 9), y: y - rand.range(2, 18), vx: rand.range(-8, 8), vy: rand.range(6, 20), life: rand.range(0.6, 1.1), size: rand.int(1, 2), color: c.light, glow: 0.6 });
        break;
      case 'LIGHTNING':
        if (Math.random() < 0.4) this.spawn({ x: x + rand.range(-9, 9), y: y - rand.range(2, 18), vx: 0, vy: 0, life: 0.12, size: 2, color: c.main, shape: 'spark', glow: 1.4 });
        break;
      case 'SHADOW': case 'VOID':
        this.spawn({ x: x + rand.range(-8, 8), y: y - rand.range(0, 16), vx: rand.range(-5, 5), vy: -rand.range(4, 16), life: rand.range(0.4, 0.9), size: rand.int(1, 3), color: c.dark, color2: c.main, glow: 0.8 });
        break;
      case 'NATURE':
        this.spawn({ x: x + rand.range(-10, 10), y: y - rand.range(2, 16), vx: rand.range(-14, 14), vy: rand.range(4, 16), life: rand.range(0.8, 1.4), size: 2, color: c.main, shape: 'leaf', spin: 3, glow: 0.4 });
        break;
      case 'WIND':
        this.spawn({ x: x - 12, y: y - rand.range(2, 16), vx: rand.range(30, 70), vy: rand.range(-6, 6), life: rand.range(0.3, 0.6), size: 1, color: c.light, shape: 'streak', glow: 0.4 });
        break;
      case 'CRYSTAL':
        this.spawn({ x: x + rand.range(-9, 9), y: y - rand.range(2, 18), vx: 0, vy: -rand.range(6, 18), life: rand.range(0.5, 1), size: 2, color: c.main, color2: c.light, glow: 1 });
        break;
      case 'LIGHT':
        this.spawn({ x: x + rand.range(-9, 9), y: y - rand.range(0, 18), vx: rand.range(-4, 4), vy: -rand.range(8, 22), life: rand.range(0.5, 1), size: rand.int(1, 2), color: c.light, glow: 1.4 });
        break;
      default: break;
    }
  }

  update(dt) {
    for (let i = this.active.length - 1; i >= 0; i--) {
      const p = this.active[i];
      p.update(dt);
      if (p.dead) this.active.splice(i, 1);
    }
    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.update(dt);
      if (t.dead) this.texts.splice(i, 1);
    }
  }

  draw(ctx, ox, oy) { for (const p of this.active) p.draw(ctx, ox, oy); }
  drawTexts(ctx, ox, oy) { for (const t of this.texts) t.draw(ctx, ox, oy); }
  clear() { for (const p of this.active) p.dead = true; this.active.length = 0; this.texts.length = 0; }
  get count() { return this.active.length; }
}

export const particles = new ParticleSystem();
export { px, shade };
