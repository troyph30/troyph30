// Smooth pixel camera: follows the player, clamps to world bounds, shakes on impact.

import { clamp, damp } from './util.js';

export class Camera {
  constructor() {
    this.x = 0; this.y = 0;            // top-left of the view, in world px
    this.tx = 0; this.ty = 0;          // desired
    this.w = 480; this.h = 270;        // view size in world px
    this.zoom = 3;
    this.shake = 0; this.shakeDecay = 6;
    this.ox = 0; this.oy = 0;          // shake offset applied at draw time
    this.bounds = { w: 4096, h: 4096 };
    this.snapNext = true;
  }

  resize(cssW, cssH) {
    // Integer zoom keeps pixels square; view size adapts to the screen shape.
    const target = Math.min(cssW / 400, cssH / 240);
    this.zoom = clamp(Math.max(2, Math.round(target)), 2, 6);
    this.w = Math.ceil(cssW / this.zoom);
    this.h = Math.ceil(cssH / this.zoom);
  }

  setBounds(w, h) { this.bounds.w = w; this.bounds.h = h; }

  follow(target, dt) {
    this.tx = target.x - this.w / 2;
    this.ty = target.y - this.h / 2 - 6;
    const k = this.snapNext ? 1 : damp(9, dt);
    this.x += (this.tx - this.x) * k;
    this.y += (this.ty - this.y) * k;
    this.snapNext = false;
    this._clamp();

    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - this.shakeDecay * dt);
      const s = this.shake;
      this.ox = (Math.random() * 2 - 1) * s;
      this.oy = (Math.random() * 2 - 1) * s;
    } else { this.ox = this.oy = 0; }
  }

  _clamp() {
    if (this.bounds.w <= this.w) this.x = (this.bounds.w - this.w) / 2;
    else this.x = clamp(this.x, 0, this.bounds.w - this.w);
    if (this.bounds.h <= this.h) this.y = (this.bounds.h - this.h) / 2;
    else this.y = clamp(this.y, 0, this.bounds.h - this.h);
  }

  snap(target) { this.snapNext = true; this.x = target.x - this.w / 2; this.y = target.y - this.h / 2 - 6; this._clamp(); }

  addShake(amount) { this.shake = Math.min(14, this.shake + amount); }

  /** Screen (css px, canvas-relative) -> world px. */
  toWorld(sx, sy) {
    return { x: sx / this.zoom + this.x + this.ox, y: sy / this.zoom + this.y + this.oy };
  }
  toScreen(wx, wy) {
    return { x: (wx - this.x - this.ox) * this.zoom, y: (wy - this.y - this.oy) * this.zoom };
  }
  /** Camera-space offset used by every draw call. */
  get drawX() { return Math.round(-this.x + this.ox); }
  get drawY() { return Math.round(-this.y + this.oy); }

  visible(x, y, pad = 40) {
    return x > this.x - pad && x < this.x + this.w + pad && y > this.y - pad && y < this.y + this.h + pad;
  }
}
