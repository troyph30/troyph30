// ============================================================================
//  WEATHER — dynamic, drawn in screen space over the world (spec §15).
// ============================================================================

import { bus, EV } from '../core/events.js';
import { rand } from '../core/rng.js';
import { withAlpha } from '../render/palette.js';

export const WEATHER = {
  CLEAR: { id: 'CLEAR', name: 'Clear', icon: '☀️', weight: 42, dur: [120, 300] },
  RAIN:  { id: 'RAIN',  name: 'Rain',  icon: '🌧️', weight: 18, dur: [90, 200], darken: 0.16, tint: '#3a4a5e' },
  STORM: { id: 'STORM', name: 'Storm', icon: '⛈️', weight: 7,  dur: [60, 120], darken: 0.3,  tint: '#2a3242', lightning: true },
  SNOW:  { id: 'SNOW',  name: 'Snow',  icon: '❄️', weight: 12, dur: [120, 260], darken: 0.08, tint: '#9db4c8' },
  FOG:   { id: 'FOG',   name: 'Fog',   icon: '🌫️', weight: 12, dur: [80, 180], darken: 0.12, tint: '#8a94a8' },
  WIND:  { id: 'WIND',  name: 'Wind',  icon: '🌪️', weight: 9,  dur: [70, 160], darken: 0.04 },
};

const BIOME_WEIGHTS = {
  frozen: { SNOW: 60, FOG: 20, CLEAR: 15, WIND: 5, RAIN: 0, STORM: 0 },
  volcano: { CLEAR: 55, WIND: 25, FOG: 12, STORM: 8, RAIN: 0, SNOW: 0 },
  cave: { CLEAR: 100 },
  shadow: { FOG: 45, STORM: 20, CLEAR: 25, WIND: 10, RAIN: 0, SNOW: 0 },
  village: { CLEAR: 55, RAIN: 20, FOG: 10, WIND: 10, STORM: 5, SNOW: 0 },
};

export class Weather {
  constructor() {
    this.current = WEATHER.CLEAR;
    this.timer = 60;
    this.parts = [];
    this.flash = 0;
    this.nextBolt = rand.range(6, 16);
    this.wind = 0.35;
    this.intensity = 1;
    this.enabled = true;
  }

  setZone(zone) {
    this.zoneBiome = zone?.biome || 'forest';
    if (zone?.def?.forceWeather) this.set(zone.def.forceWeather);
    else if (this.zoneBiome === 'cave') this.set('CLEAR');
    else this.roll();
  }

  roll() {
    const table = BIOME_WEIGHTS[this.zoneBiome] || null;
    const entries = Object.values(WEATHER).map((w) => ({
      w, weight: table ? (table[w.id] ?? 0) : w.weight,
    })).filter((e) => e.weight > 0);
    const picked = rand.weighted(entries).w;
    this.set(picked.id);
  }

  set(id) {
    const w = WEATHER[id] || WEATHER.CLEAR;
    if (this.current?.id === w.id && this.parts.length) return;
    this.current = w;
    this.timer = rand.range(w.dur[0], w.dur[1]);
    this.parts.length = 0;
    this.wind = rand.range(-0.7, 0.9);
    this.intensity = rand.range(0.75, 1.25);
    bus.emit(EV.WEATHER_CHANGE, { weather: w.id, name: w.name, icon: w.icon });
  }

  update(dt, viewW, viewH) {
    if (!this.enabled) return;
    this.timer -= dt;
    if (this.timer <= 0) this.roll();

    const id = this.current.id;
    const want = id === 'RAIN' ? 150 : id === 'STORM' ? 260 : id === 'SNOW' ? 130 : id === 'WIND' ? 40 : id === 'FOG' ? 26 : 0;
    const target = Math.round(want * this.intensity);

    while (this.parts.length < target) this.parts.push(this._spawn(viewW, viewH, true));
    while (this.parts.length > target) this.parts.pop();

    for (const p of this.parts) {
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.wob) p.x += Math.sin((p.y + p.seed * 40) * 0.05) * p.wob * dt * 30;
      if (p.y > viewH + 20 || p.x < -60 || p.x > viewW + 60) Object.assign(p, this._spawn(viewW, viewH, false));
    }

    if (this.current.lightning) {
      this.nextBolt -= dt;
      if (this.nextBolt <= 0) { this.flash = 1; this.nextBolt = rand.range(4, 14); bus.emit('world:thunder', {}); }
    }
    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 3.2);
  }

  _spawn(viewW, viewH, anywhere) {
    const id = this.current.id;
    const seed = Math.random();
    if (id === 'SNOW') {
      return { x: rand.range(-30, viewW + 30), y: anywhere ? rand.range(0, viewH) : rand.range(-30, -4), vx: this.wind * 16, vy: rand.range(16, 34), len: 0, size: rand.int(1, 2), wob: rand.range(0.4, 1.1), seed, a: rand.range(0.55, 1) };
    }
    if (id === 'FOG') {
      return { x: rand.range(-60, viewW + 60), y: anywhere ? rand.range(0, viewH) : rand.range(0, viewH), vx: this.wind * 9 + 4, vy: rand.range(-2, 2), len: 0, size: rand.int(26, 70), seed, a: rand.range(0.05, 0.13), fog: true };
    }
    if (id === 'WIND') {
      return { x: rand.range(-60, viewW), y: anywhere ? rand.range(0, viewH) : rand.range(0, viewH), vx: 120 + rand.range(0, 90), vy: rand.range(-8, 8), len: rand.int(6, 16), size: 1, seed, a: rand.range(0.12, 0.3), streak: true };
    }
    // rain / storm
    const fast = id === 'STORM';
    return {
      x: rand.range(-40, viewW + 40), y: anywhere ? rand.range(0, viewH) : rand.range(-40, -6),
      vx: this.wind * (fast ? 90 : 42), vy: rand.range(fast ? 330 : 210, fast ? 460 : 300),
      len: rand.int(fast ? 7 : 5, fast ? 14 : 10), size: 1, seed, a: rand.range(0.22, 0.5),
    };
  }

  /** Drawn in screen space (after the world, before the HUD). */
  draw(ctx, viewW, viewH) {
    if (!this.enabled) return;
    const id = this.current.id;
    if (id === 'CLEAR' && this.flash <= 0) return;

    if (id === 'FOG') {
      for (const p of this.parts) {
        ctx.fillStyle = `rgba(190,205,220,${p.a})`;
        ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, Math.round(p.size * 0.42));
      }
    } else if (id === 'SNOW') {
      for (const p of this.parts) {
        ctx.fillStyle = `rgba(255,255,255,${p.a})`;
        ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
      }
    } else if (id === 'WIND') {
      for (const p of this.parts) {
        ctx.fillStyle = `rgba(230,240,250,${p.a})`;
        ctx.fillRect(Math.round(p.x), Math.round(p.y), p.len, 1);
      }
    } else {
      // rain streaks, angled with the wind — matches the reference frame
      for (const p of this.parts) {
        ctx.fillStyle = `rgba(190,215,235,${p.a})`;
        const dx = Math.sign(p.vx) * Math.max(1, Math.round(Math.abs(p.vx) / 60));
        for (let i = 0; i < p.len; i++) {
          ctx.fillRect(Math.round(p.x + i * dx * 0.4), Math.round(p.y + i), 1, 1);
        }
      }
    }

    if (this.flash > 0) {
      ctx.fillStyle = `rgba(220,235,255,${this.flash * 0.42})`;
      ctx.fillRect(0, 0, viewW, viewH);
    }
  }

  /** Colour grade applied together with the day/night tint. */
  get overlay() {
    const w = this.current;
    if (!w.darken) return null;
    return { color: w.tint || '#000000', alpha: w.darken };
  }

  get spawnModifier() {
    switch (this.current.id) {
      case 'STORM': return { rate: 1.25, tag: 'LIGHTNING' };
      case 'SNOW': return { rate: 0.9, tag: 'ICE' };
      case 'FOG': return { rate: 1.15, tag: 'SHADOW' };
      default: return { rate: 1, tag: null };
    }
  }
}

export const weather = new Weather();
export { withAlpha };
