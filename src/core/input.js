// Unified input: keyboard, mouse/touch picking, virtual joystick and touch buttons.
// Gameplay code only ever reads `input.move`, `input.pressed(...)`, `input.down(...)`.

import { clamp, isTouchDevice } from './util.js';
import { settings } from './storage.js';

const KEYMAP = {
  KeyW: 'up', ArrowUp: 'up',
  KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
  Space: 'attack',
  ShiftLeft: 'dodge', ShiftRight: 'dodge',
  KeyE: 'interact',
  KeyF: 'block',
  KeyI: 'inventory',
  KeyM: 'map',
  KeyQ: 'quests',
  KeyK: 'skills',
  KeyC: 'daily',
  KeyP: 'social',
  KeyT: 'emotes',
  KeyH: 'potion',
  Digit1: 'ability1', Digit2: 'ability2', Digit3: 'ability3', Digit4: 'ability4', Digit5: 'ability5',
  Enter: 'chat',
  Escape: 'escape',
};

class Input {
  constructor() {
    this.held = new Set();          // action names currently down
    this._pressed = new Set();      // edge — cleared each frame
    this._released = new Set();
    this.move = { x: 0, y: 0 };     // -1..1, analog on touch
    this.running = false;
    this.pointer = { x: 0, y: 0, down: false, worldX: 0, worldY: 0 };
    this.clicks = [];               // consumed by the picking layer
    this.touch = isTouchDevice();
    this.enabled = true;
    this._joyId = null;
    this._joyOrigin = { x: 0, y: 0 };
  }

  attach(canvas) {
    this.canvas = canvas;

    addEventListener('keydown', (e) => {
      if (this._typing()) {
        if (e.code === 'Escape') this._fire('escape');
        return;
      }
      const a = KEYMAP[e.code];
      if (!a) return;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (!this.held.has(a)) { this.held.add(a); this._pressed.add(a); }
      this.running = e.shiftKey;
    });

    addEventListener('keyup', (e) => {
      const a = KEYMAP[e.code];
      if (!a) return;
      this.held.delete(a);
      this._released.add(a);
      if (e.code.startsWith('Shift')) this.running = false;
    });

    addEventListener('blur', () => { this.held.clear(); this.move.x = this.move.y = 0; });

    const pos = (e) => {
      const r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    canvas.addEventListener('pointerdown', (e) => {
      const p = pos(e);
      this.pointer.x = p.x; this.pointer.y = p.y; this.pointer.down = true;
      this.clicks.push({ x: p.x, y: p.y, button: e.button });
    });
    canvas.addEventListener('pointermove', (e) => { const p = pos(e); this.pointer.x = p.x; this.pointer.y = p.y; });
    addEventListener('pointerup', () => { this.pointer.down = false; });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    this._attachTouch();
    return this;
  }

  _typing() {
    const el = document.activeElement;
    return el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
  }

  _fire(action) { this._pressed.add(action); }

  _attachTouch() {
    const wrap = document.getElementById('touch-controls');
    const joy = document.getElementById('joystick');
    const knob = document.getElementById('joy-knob');
    if (!wrap || !joy) return;

    const want = settings.data.touchControls;
    const show = want === 'on' || (want === 'auto' && this.touch);
    wrap.classList.toggle('hidden', !show);
    this.touchVisible = show;

    const R = 46;
    const setKnob = (dx, dy) => { knob.style.transform = `translate(${dx}px,${dy}px)`; };

    const start = (e) => {
      const t = e.changedTouches ? e.changedTouches[0] : e;
      this._joyId = t.identifier ?? 'mouse';
      const r = joy.getBoundingClientRect();
      this._joyOrigin = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      move(e);
    };
    const move = (e) => {
      if (this._joyId === null) return;
      const list = e.changedTouches ? [...e.changedTouches] : [e];
      const t = list.find((x) => (x.identifier ?? 'mouse') === this._joyId);
      if (!t) return;
      let dx = t.clientX - this._joyOrigin.x, dy = t.clientY - this._joyOrigin.y;
      const len = Math.hypot(dx, dy) || 1;
      const cl = Math.min(len, R);
      dx = (dx / len) * cl; dy = (dy / len) * cl;
      setKnob(dx, dy);
      this.move.x = clamp(dx / R, -1, 1);
      this.move.y = clamp(dy / R, -1, 1);
      this.running = cl > R * 0.78;
      e.preventDefault();
    };
    const end = (e) => {
      const list = e.changedTouches ? [...e.changedTouches] : [e];
      if (!list.some((x) => (x.identifier ?? 'mouse') === this._joyId)) return;
      this._joyId = null; this.move.x = this.move.y = 0; this.running = false; setKnob(0, 0);
    };

    joy.addEventListener('touchstart', start, { passive: false });
    joy.addEventListener('touchmove', move, { passive: false });
    joy.addEventListener('touchend', end);
    joy.addEventListener('touchcancel', end);
    joy.addEventListener('mousedown', start);
    addEventListener('mousemove', (e) => { if (this._joyId === 'mouse') move(e); });
    addEventListener('mouseup', (e) => { if (this._joyId === 'mouse') end(e); });

    const btn = (id, action) => {
      const el = document.getElementById(id);
      if (!el) return;
      const down = (e) => { e.preventDefault(); if (!this.held.has(action)) { this.held.add(action); this._pressed.add(action); } };
      const up = (e) => { e.preventDefault(); this.held.delete(action); };
      el.addEventListener('touchstart', down, { passive: false });
      el.addEventListener('touchend', up);
      el.addEventListener('mousedown', down);
      el.addEventListener('mouseup', up);
      el.addEventListener('mouseleave', up);
    };
    btn('tb-attack', 'attack');
    btn('tb-dodge', 'dodge');
    btn('tb-interact', 'interact');
  }

  refreshTouchVisibility() { this._attachTouchVisibilityOnly(); }
  _attachTouchVisibilityOnly() {
    const wrap = document.getElementById('touch-controls');
    if (!wrap) return;
    const want = settings.data.touchControls;
    const show = want === 'on' || (want === 'auto' && this.touch);
    wrap.classList.toggle('hidden', !show);
    this.touchVisible = show;
  }

  /** True on the frame the action went down. */
  pressed(a) { return this._pressed.has(a); }
  released(a) { return this._released.has(a); }
  down(a) { return this.held.has(a); }

  /** Movement vector merged from keys + joystick, magnitude <= 1. */
  axis() {
    let x = this.move.x, y = this.move.y;
    if (this.held.has('left')) x -= 1;
    if (this.held.has('right')) x += 1;
    if (this.held.has('up')) y -= 1;
    if (this.held.has('down')) y += 1;
    const len = Math.hypot(x, y);
    if (len > 1) { x /= len; y /= len; }
    return { x, y, len: Math.min(len, 1) };
  }

  endFrame() { this._pressed.clear(); this._released.clear(); this.clicks.length = 0; }
}

export const input = new Input();
