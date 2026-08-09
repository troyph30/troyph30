// ============================================================================
//  BASE ENTITY — animation state machine + the shared "living character" chrome
//  (shadow, aura, name tag, health bar, speech bubble).
// ============================================================================

import { drawCharacter, STATES } from '../player/spritegen.js';
import { groundShadow, glow, pixelBox, px } from '../render/pixel.js';
import { drawText, textWidth, wrapText } from '../render/font.js';
import { elementOf, withAlpha, RARITY } from '../render/palette.js';
import { particles } from '../render/particles.js';
import { dirFromVec } from '../core/util.js';

export class Entity {
  constructor(opts = {}) {
    this.id = opts.id || 'e' + Math.random().toString(36).slice(2, 9);
    this.x = opts.x || 0;
    this.y = opts.y || 0;
    this.vx = 0; this.vy = 0;
    this.dir = opts.dir || 'down';
    this.state = 'idle';
    this.frame = 0;
    this.frameTime = 0;
    this.stateLock = 0;
    this.appearance = opts.appearance || null;
    this.name = opts.name || '';
    this.title = opts.title || '';
    this.level = opts.level || 1;
    this.dead = false;
    this.hitFlash = 0;
    this.knockX = 0; this.knockY = 0;
    this.bubble = null;
    this.status = {};
    this.iframes = 0;
    this.alpha = 1;
    this.radius = opts.radius || 7;
    this.combatTimer = 0;
    this.emote = null;
  }

  get element() { return elementOf(this.appearance?.aura); }
  get inCombat() { return this.combatTimer > 0; }

  setState(name, lockSeconds = 0) {
    if (this.stateLock > 0 && lockSeconds <= 0) return false;
    if (this.state !== name) {
      this.state = name;
      this.frame = 0;
      this.frameTime = 0;
    }
    if (lockSeconds > 0) this.stateLock = lockSeconds;
    return true;
  }

  say(text, seconds = 4.5) {
    this.bubble = { text: String(text).slice(0, 120), until: performance.now() / 1000 + seconds };
  }

  faceTowards(x, y) { this.dir = dirFromVec(x - this.x, y - this.y, this.dir); }

  applyKnockback(fromX, fromY, force) {
    const dx = this.x - fromX, dy = this.y - fromY;
    const d = Math.hypot(dx, dy) || 1;
    this.knockX += (dx / d) * force;
    this.knockY += (dy / d) * force;
  }

  updateAnim(dt) {
    const S = STATES[this.state] || STATES.idle;
    const speedMult = this.state === 'walk' || this.state === 'run' ? (this.animSpeed || 1) : 1;
    this.frameTime += dt * S.fps * speedMult;
    while (this.frameTime >= 1) {
      this.frameTime -= 1;
      this.frame++;
      if (this.frame >= S.frames) {
        if (S.loop) this.frame = 0;
        else { this.frame = S.frames - 1; }
      }
    }
    if (this.stateLock > 0) {
      this.stateLock -= dt;
      if (this.stateLock <= 0) { this.stateLock = 0; this.onStateEnd?.(); }
    }
    if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt * 4);
    if (this.iframes > 0) this.iframes = Math.max(0, this.iframes - dt);
    if (this.combatTimer > 0) this.combatTimer = Math.max(0, this.combatTimer - dt);
    // knockback decay
    if (this.knockX || this.knockY) {
      const f = Math.max(0, 1 - dt * 9);
      this.knockX *= f; this.knockY *= f;
      if (Math.abs(this.knockX) < 0.5) this.knockX = 0;
      if (Math.abs(this.knockY) < 0.5) this.knockY = 0;
    }
    if (this.bubble && performance.now() / 1000 > this.bubble.until) this.bubble = null;
  }

  updateStatus(dt, onTick) {
    const now = performance.now() / 1000;
    for (const [key, s] of Object.entries(this.status)) {
      if (now > s.until) { delete this.status[key]; continue; }
      if (s.dps) {
        s.acc = (s.acc || 0) + dt;
        if (s.acc >= 0.5) {
          s.acc -= 0.5;
          onTick?.(key, s, Math.max(1, Math.round(s.dps * 0.5)));
        }
      }
      if (key === 'poison' && Math.random() < dt * 4) particles.burst(this.x, this.y - 10, 'poison', { count: 1 });
      if (key === 'burn' && Math.random() < dt * 8) particles.aura(this.x, this.y - 6, 'FIRE', 1);
      if (key === 'freeze' && Math.random() < dt * 4) particles.aura(this.x, this.y - 6, 'ICE', 1);
    }
  }

  get slowFactor() {
    let f = 1;
    for (const [k, s] of Object.entries(this.status)) {
      if (s.slow) f *= 1 - s.slow;
      if (s.stun) f = 0;
    }
    return f;
  }
  get stunned() { return Object.values(this.status).some((s) => s.stun) || this.rooted > 0; }

  // -------------------------------------------------------------------------
  //  Rendering
  // -------------------------------------------------------------------------
  drawShadow(ctx, X, Y) {
    groundShadow(ctx, X, Y - 1, 7 * (this.scale || 1), 3 * (this.scale || 1), 0.3);
  }

  drawAura(ctx, X, Y, dt) {
    const power = this.appearance?.aura;
    if (!power || power === 'PHYSICAL') return;
    const el = this.element;
    const intensity = this.inCombat ? 1 : 0.32;
    glow(ctx, X, Y - 12, 18 + (this.inCombat ? 6 : 0), el.main, 0.10 + (this.inCombat ? 0.10 : 0));
    particles.aura(this.x, this.y - 4, power, intensity, dt);
  }

  draw(ctx, cam, dt = 0) {
    if (!this.appearance) return;
    const X = Math.round(this.x + cam.drawX);
    const Y = Math.round(this.y + cam.drawY);
    this.drawShadow(ctx, X, Y);
    this.drawAura(ctx, X, Y, dt);

    const scale = this.scale || 1;
    if (scale !== 1) {
      ctx.save();
      ctx.translate(X, Y);
      ctx.scale(scale, scale);
      drawCharacter(ctx, this.appearance, 0, 0, this.dir, this.state, this.frame,
        { alpha: this.alpha, flash: this.hitFlash, flashColor: '#ffffff' });
      ctx.restore();
    } else {
      drawCharacter(ctx, this.appearance, X, Y, this.dir, this.state, this.frame,
        { alpha: this.alpha, flash: this.hitFlash, flashColor: '#ffffff' });
    }

    if (this.status.freeze) {
      ctx.fillStyle = withAlpha('#d6f4ff', 0.35);
      ctx.fillRect(X - 8, Y - 26, 16, 26);
    }
  }

  /** Name plate + level + title, drawn above everything else. */
  drawNameplate(ctx, cam, opts = {}) {
    if (!this.name) return;
    const X = Math.round(this.x + cam.drawX);
    let Y = Math.round(this.y + cam.drawY) - 34 - (opts.offset || 0);

    if (this.title) {
      drawText(ctx, `[${this.title}]`, X, Y - 8, { scale: 1, color: '#e8c45a', align: 'center', outline: '#000000' });
      Y -= 1;
    }
    const label = opts.showLevel === false ? this.name : `${this.name}`;
    drawText(ctx, label, X, Y, { scale: 1, color: opts.color || '#ffffff', align: 'center', outline: '#000000' });
    if (opts.showLevel !== false) {
      drawText(ctx, `LV${this.level}`, X, Y + 8, { scale: 1, color: '#93a0bb', align: 'center', outline: '#000000' });
    }
  }

  drawHealthBar(ctx, cam, pct, opts = {}) {
    const w = opts.w || 24;
    const X = Math.round(this.x + cam.drawX) - w / 2;
    const Y = Math.round(this.y + cam.drawY) - (opts.offset || 40);
    px(ctx, X - 1, Y - 1, w + 2, 5, '#0b0e14');
    px(ctx, X, Y, w, 3, '#2a1418');
    px(ctx, X, Y, Math.max(0, Math.round(w * pct)), 3, opts.color || '#e84a5b');
    px(ctx, X, Y, Math.max(0, Math.round(w * pct)), 1, opts.light || '#ff8d97');
  }

  /** Pixel speech bubble with a tail (spec §10). */
  drawBubble(ctx, cam) {
    if (!this.bubble) return;
    const lines = wrapText(this.bubble.text, 22);
    const lh = 9;
    const w = Math.max(...lines.map((l) => textWidth(l, 1))) + 8;
    const h = lines.length * lh + 5;
    const X = Math.round(this.x + cam.drawX);
    const Y = Math.round(this.y + cam.drawY) - 48 - h;
    const left = X - w / 2;

    const t = performance.now() / 1000;
    const fadeIn = Math.min(1, (this.bubble.until - t) / 0.4);
    ctx.globalAlpha = Math.max(0.15, Math.min(1, fadeIn * 4));
    pixelBox(ctx, left, Y, w, h, 'rgba(12,16,24,0.92)', '#e8ecf5');
    // tail
    px(ctx, X - 2, Y + h, 4, 2, 'rgba(12,16,24,0.92)');
    px(ctx, X - 1, Y + h + 2, 2, 2, 'rgba(12,16,24,0.92)');
    px(ctx, X - 3, Y + h, 1, 1, '#e8ecf5');
    px(ctx, X + 2, Y + h, 1, 1, '#e8ecf5');
    lines.forEach((l, i) => {
      drawText(ctx, l, X, Y + 3 + i * lh, { scale: 1, color: '#e8ecf5', align: 'center', shadow: null });
    });
    ctx.globalAlpha = 1;
  }

  drawEmote(ctx, cam) {
    if (!this.emote || performance.now() / 1000 > this.emote.until) { this.emote = null; return; }
    const X = Math.round(this.x + cam.drawX);
    const Y = Math.round(this.y + cam.drawY) - 44;
    const bob = Math.sin(performance.now() / 160) * 2;
    ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(this.emote.icon, X, Y + bob);
    ctx.textAlign = 'left';
  }
}

export { RARITY };
