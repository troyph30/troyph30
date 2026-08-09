// ============================================================================
//  DAY / NIGHT — driven by the player's LOCAL device clock (spec §14).
// ============================================================================

import { bus, EV } from '../core/events.js';
import { mix } from '../render/palette.js';

export const PHASES = [
  { id: 'MORNING',   label: 'Morning',   from: 6,  to: 12, tint: '#ffd9a8', alpha: 0.14, light: 0.92, sky: '#f4c88a', icon: '🌅' },
  { id: 'AFTERNOON', label: 'Afternoon', from: 12, to: 18, tint: '#fff4d0', alpha: 0.05, light: 1.00, sky: '#8fd0ff', icon: '☀️' },
  { id: 'EVENING',   label: 'Evening',   from: 18, to: 22, tint: '#ff9a5c', alpha: 0.26, light: 0.72, sky: '#e8794a', icon: '🌇' },
  { id: 'NIGHT',     label: 'Night',     from: 22, to: 6,  tint: '#2b3f7a', alpha: 0.56, light: 0.40, sky: '#141a33', icon: '🌙' },
];

export class DayNight {
  constructor() {
    this.phase = PHASES[1];
    this.prevPhaseId = null;
    this.hourFloat = 12;
    this.tint = '#ffffff';
    this.alpha = 0;
    this.light = 1;
    this.override = null;      // debug / event override
    this.update(0);
  }

  /** Continuous 0..24 hour value from the device clock. */
  _now() {
    if (this.override != null) return this.override;
    const d = new Date();
    return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
  }

  phaseAt(h) {
    for (const p of PHASES) {
      if (p.from < p.to) { if (h >= p.from && h < p.to) return p; }
      else if (h >= p.from || h < p.to) return p;
    }
    return PHASES[1];
  }

  update() {
    const h = this._now();
    this.hourFloat = h;
    const p = this.phaseAt(h);

    // blend across the last/first 45 minutes of a phase so transitions are smooth
    const next = this.phaseAt((h + 0.75) % 24);
    let t = 0;
    if (next !== p) {
      const end = p.to <= p.from ? p.to + 24 : p.to;
      const hh = h < p.from ? h + 24 : h;
      t = Math.min(1, Math.max(0, (hh - (end - 0.75)) / 0.75));
    }
    this.tint = t > 0 ? mix(p.tint, next.tint, t) : p.tint;
    this.alpha = t > 0 ? p.alpha + (next.alpha - p.alpha) * t : p.alpha;
    this.light = t > 0 ? p.light + (next.light - p.light) * t : p.light;
    this.sky = t > 0 ? mix(p.sky, next.sky, t) : p.sky;

    if (p.id !== this.prevPhaseId) {
      const prev = this.prevPhaseId;
      this.prevPhaseId = p.id;
      this.phase = p;
      if (prev) bus.emit(EV.PHASE_CHANGE, { phase: p.id, label: p.label, icon: p.icon });
    }
    this.phase = p;
    return this;
  }

  get isNight() { return this.phase.id === 'NIGHT'; }
  get isDark() { return this.phase.id === 'NIGHT' || this.phase.id === 'EVENING'; }
  get clock() {
    const h = Math.floor(this.hourFloat);
    const m = Math.floor((this.hourFloat - h) * 60);
    return `${h < 10 ? '0' : ''}${h}:${m < 10 ? '0' : ''}${m}`;
  }

  /** Time-gated world events (spec §45). */
  activeEvents() {
    const out = [];
    if (this.phase.id === 'NIGHT') out.push({ id: 'night_bears', name: 'NIGHT PROWL', desc: 'Night creatures roam. +25% XP.', xpMult: 1.25 });
    if (this.phase.id === 'MORNING') out.push({ id: 'sunrise', name: 'SUNRISE BLESSING', desc: 'Dawn favours the herd. +20% coins.', coinMult: 1.2 });
    if (this.phase.id === 'EVENING') out.push({ id: 'goldenhour', name: 'GOLDEN HOUR', desc: 'Rare loot is slightly more common.', luckMult: 1.15 });
    return out;
  }
}

export const dayNight = new DayNight();
