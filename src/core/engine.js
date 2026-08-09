// Fixed-timestep game loop + canvas surface management.

export class Engine {
  constructor(canvas, { fixed = 1 / 60, maxSub = 5 } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
    this.ctx.imageSmoothingEnabled = false;
    this.fixed = fixed;
    this.maxSub = maxSub;
    this.acc = 0;
    this.last = 0;
    this.running = false;
    this.time = 0;
    this.frame = 0;
    this.fps = 0;
    this._fpsAcc = 0; this._fpsCount = 0;
    this.onUpdate = () => {};
    this.onRender = () => {};
    this.dpr = 1;
    this._onResize = () => this.resize();
  }

  resize() {
    const cssW = this.canvas.clientWidth || window.innerWidth;
    const cssH = this.canvas.clientHeight || window.innerHeight;
    // Cap DPR: on a phone the pixel-art upscale gains nothing above 2.
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.floor(cssW * this.dpr), h = Math.floor(cssH * this.dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w; this.canvas.height = h;
      this.ctx.imageSmoothingEnabled = false;
    }
    this.cssW = cssW; this.cssH = cssH;
    this.onResize?.(cssW, cssH);
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    addEventListener('resize', this._onResize);
    addEventListener('orientationchange', this._onResize);
    this.resize();
    const loop = (t) => {
      if (!this.running) return;
      requestAnimationFrame(loop);
      let dt = (t - this.last) / 1000;
      this.last = t;
      if (dt > 0.25) dt = 0.25;          // tab was backgrounded — don't fast-forward
      this.acc += dt;
      let steps = 0;
      while (this.acc >= this.fixed && steps < this.maxSub) {
        this.onUpdate(this.fixed);
        this.acc -= this.fixed;
        this.time += this.fixed;
        steps++;
      }
      if (steps === this.maxSub) this.acc = 0;
      this.frame++;
      this._fpsAcc += dt; this._fpsCount++;
      if (this._fpsAcc >= 0.5) { this.fps = Math.round(this._fpsCount / this._fpsAcc); this._fpsAcc = 0; this._fpsCount = 0; }
      this.onRender(this.ctx, dt);
    };
    requestAnimationFrame(loop);
  }

  stop() {
    this.running = false;
    removeEventListener('resize', this._onResize);
    removeEventListener('orientationchange', this._onResize);
  }
}

/** Offscreen pixel canvas helper used everywhere sprites are baked. */
export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d');
  x.imageSmoothingEnabled = false;
  return c;
}
