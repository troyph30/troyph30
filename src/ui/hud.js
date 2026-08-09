// ============================================================================
//  HUD — portrait, bars, coins, minimap, ability bar, toasts, boss bar.
// ============================================================================
//  DOM is only touched when a value actually changes; the world canvas never
//  waits on layout.
// ============================================================================

import { bus, EV } from '../core/events.js';
import { drawPortrait } from '../player/spritegen.js';
import { getAbility, getPower } from '../data/powers.js';
import { fmt, escapeHtml } from '../core/util.js';
import { ELEMENTS } from '../render/palette.js';
import { xpToNext } from '../player/stats.js';
import { TILE } from '../world/tiles.js';
import { audio } from '../audio/audio.js';

export class HUD {
  constructor() {
    this.el = {};
    this.last = {};
    this.game = null;
    this.abilityEls = [];
    this.toastQueue = [];
  }

  mount(game) {
    this.game = game;
    const $ = (id) => document.getElementById(id);
    this.el = {
      root: $('hud'),
      portrait: $('portrait'),
      name: $('hud-playername'),
      title: $('hud-title'),
      level: $('hud-level'),
      powerChip: $('hud-power-chip'),
      hp: $('bar-hp'), hpTxt: $('txt-hp'),
      mp: $('bar-mp'), mpTxt: $('txt-mp'),
      xp: $('bar-xp'), xpTxt: $('txt-xp'),
      coins: $('hud-coins'),
      zone: $('hud-zone'), time: $('hud-time'), weather: $('hud-weather'),
      minimap: $('minimap'),
      abilityBar: $('ability-bar'),
      toasts: $('toasts'),
      tracker: $('quest-tracker'),
      bossBar: $('boss-bar'), bossName: $('boss-name'), bossPhase: $('boss-phase'),
      bossFill: $('bar-boss'), bossTxt: $('txt-boss'),
      prompt: $('interact-prompt'), promptLabel: $('interact-label'),
      dailyDot: $('daily-dot'),
      menu: $('hud-menu'),
    };
    this.mctx = this.el.minimap.getContext('2d');
    this.mctx.imageSmoothingEnabled = false;

    this.el.menu.addEventListener('click', (e) => {
      const b = e.target.closest('.mbtn');
      if (!b) return;
      audio.sfx('ui');
      bus.emit(EV.OPEN_PANEL, { panel: b.dataset.open });
    });

    this.el.abilityBar.addEventListener('click', (e) => {
      const b = e.target.closest('.abil');
      if (!b) return;
      const idx = Number(b.dataset.idx);
      if (b.dataset.kind === 'potion') this.game.player.usePotion();
      else this.game.castAbility(idx);
    });

    bus.on(EV.TOAST, ({ text, kind }) => this.toast(text, kind));
    bus.on(EV.LEVEL_UP, ({ level, gains }) => {
      this.toast(`LEVEL UP! ${level}`, 'gold');
      this.toast(`+${gains.hp} HP  +${gains.mana} Mana  +1 Skill Point`, 'good');
    });
    bus.on(EV.ACHIEVEMENT, ({ achievement }) => this.toast(`${achievement.icon} ${achievement.name}`, 'gold'));
    bus.on(EV.TITLE_UNLOCK, ({ title }) => this.toast(`New title: ${title}`, 'gold'));
    bus.on(EV.WEATHER_CHANGE, ({ name, icon }) => this.toast(`${icon} ${name}`, ''));
    bus.on(EV.PHASE_CHANGE, ({ label, icon }) => this.toast(`${icon} ${label}`, ''));
    bus.on(EV.ZONE_ENTER, ({ name }) => this.toast(name, ''));
    bus.on('player:abilities', () => this.buildAbilityBar());
    bus.on('player:appearance', () => { this.last.portraitKey = null; });

    this.show();
    this.buildAbilityBar();
    return this;
  }

  show() { this.el.root.classList.remove('hidden'); }
  hide() { this.el.root.classList.add('hidden'); }

  // -------------------------------------------------------------------------
  buildAbilityBar() {
    const p = this.game?.player;
    if (!p) return;
    const bar = this.el.abilityBar;
    bar.innerHTML = '';
    this.abilityEls = [];

    const basic = getAbility(p.basicAttack);
    bar.appendChild(this.abilityEl({
      idx: -1, icon: basic?.icon || '⚔️', key: 'SPC', cost: '', name: basic?.name || 'Attack', kind: 'basic',
    }));

    for (let i = 0; i < 4; i++) {
      const id = p.abilityBar[i];
      const a = id ? getAbility(id) : null;
      bar.appendChild(this.abilityEl({
        idx: i, icon: a?.icon || '·', key: String(i + 1), cost: a ? a.mana : '',
        name: a?.name || 'Locked', locked: !a, kind: 'ability',
      }));
    }
    bar.appendChild(this.abilityEl({ idx: 9, icon: '🧪', key: 'H', cost: '', name: 'Potion', kind: 'potion' }));
  }

  abilityEl({ idx, icon, key, cost, name, locked, kind }) {
    const d = document.createElement('div');
    d.className = 'abil' + (locked ? ' locked' : ' ready');
    d.dataset.idx = idx;
    d.dataset.kind = kind;
    d.title = name;
    d.innerHTML = `<span class="key">${key}</span><span class="ico">${icon}</span>` +
      (cost ? `<span class="cost">${cost}</span>` : '') + '<i class="cd"></i>';
    this.abilityEls.push(d);
    return d;
  }

  // -------------------------------------------------------------------------
  update(dt) {
    const g = this.game;
    const p = g?.player;
    if (!p) return;

    // portrait only re-renders when the look changes
    const pk = p.appearance?.key;
    if (pk !== this.last.portraitKey) {
      this.last.portraitKey = pk;
      drawPortrait(this.el.portrait, p.appearance, { scale: 3 });
    }

    this.set('name', this.el.name, p.name);
    this.set('title', this.el.title, p.title ? `[${p.title}]` : '');
    this.set('level', this.el.level, p.stats.level);

    if (this.last.power !== p.power) {
      this.last.power = p.power;
      const pd = getPower(p.power);
      this.el.powerChip.textContent = `${pd.icon} ${pd.name}`;
      this.el.powerChip.style.background = ELEMENTS[p.power].main;
    }

    const hpPct = Math.max(0, p.stats.hpPct);
    const mpPct = Math.max(0, p.stats.manaPct);
    const xpPct = Math.max(0, Math.min(1, p.stats.xp / xpToNext(p.stats.level)));
    this.bar('hp', this.el.hp, hpPct);
    this.bar('mp', this.el.mp, mpPct);
    this.bar('xp', this.el.xp, xpPct);
    this.set('hpTxt', this.el.hpTxt, `${Math.ceil(Math.max(0, p.stats.hp))}/${p.stats.max.hp}`);
    this.set('mpTxt', this.el.mpTxt, `${Math.ceil(p.stats.mana)}/${p.stats.max.mana}`);
    this.set('xpTxt', this.el.xpTxt, `XP ${Math.floor(p.stats.xp)}/${xpToNext(p.stats.level)}`);
    this.set('coins', this.el.coins, fmt(p.coins));
    this.set('zone', this.el.zone, g.world.zone?.def.name || '');
    this.set('time', this.el.time, `${g.dayNight.phase.icon} ${g.dayNight.clock}`);
    this.set('weather', this.el.weather, g.weather.current.icon);
    this.el.dailyDot.classList.toggle('on', g.daily.canClaim);

    this.updateAbilityBar();
    this.updateTracker();
    this.updateBossBar();
    this.updateMinimap();
    this.updatePrompt();
  }

  set(key, el, value) {
    if (this.last[key] === value) return;
    this.last[key] = value;
    el.textContent = value;
  }
  bar(key, el, pct) {
    const v = Math.round(pct * 1000) / 10;
    if (this.last['bar' + key] === v) return;
    this.last['bar' + key] = v;
    el.style.width = v + '%';
  }

  updateAbilityBar() {
    const p = this.game.player;
    for (const el of this.abilityEls) {
      const idx = Number(el.dataset.idx);
      const cd = el.querySelector('.cd');
      if (el.dataset.kind === 'basic') {
        const t = Math.max(0, p.attackTimer);
        const a = getAbility(p.basicAttack);
        cd.style.transform = `scaleY(${a ? Math.min(1, t / a.cd) : 0})`;
        continue;
      }
      if (el.dataset.kind === 'potion') {
        const has = !!p.inventory.firstPotion();
        el.classList.toggle('locked', !has);
        const n = p.inventory.items.filter((i) => i.id.startsWith('p_hp')).reduce((a, i) => a + (i.count || 1), 0);
        el.title = `Potion (${n})`;
        continue;
      }
      const id = p.abilityBar[idx];
      if (!id) { cd.style.transform = 'scaleY(0)'; continue; }
      const a = getAbility(id);
      const left = p.cooldowns[id] || 0;
      cd.style.transform = `scaleY(${Math.min(1, left / (a.cd || 1))})`;
      const usable = left <= 0 && p.stats.mana >= (a.mana || 0);
      el.classList.toggle('locked', !usable);
    }
  }

  updateTracker() {
    const list = this.game.quests.tracked(3);
    const key = JSON.stringify(list);
    if (key === this.last.tracker) return;
    this.last.tracker = key;
    this.el.tracker.innerHTML = list.map((q) =>
      `<div class="qt"><b>${escapeHtml(q.name)}${q.done ? ' ✔' : ''}</b>${q.lines.map((l) => `<s>${escapeHtml(l).replace(/\n/g, '<br>')}</s>`).join('')}</div>`
    ).join('');
  }

  updateBossBar() {
    const boss = this.game.activeBoss;
    if (!boss || boss.dead) {
      if (!this.el.bossBar.classList.contains('hidden')) this.el.bossBar.classList.add('hidden');
      return;
    }
    this.el.bossBar.classList.remove('hidden');
    this.set('bossName', this.el.bossName, boss.def.name);
    this.set('bossPhase', this.el.bossPhase, boss.phase ? boss.phase.name : '');
    this.bar('boss', this.el.bossFill, boss.hpPct);
    this.set('bossTxt', this.el.bossTxt, `${fmt(Math.max(0, boss.hp))} / ${fmt(boss.maxHp)}`);
  }

  updatePrompt() {
    const t = this.game.interactTarget;
    if (!t) { this.el.prompt.classList.add('hidden'); return; }
    this.el.prompt.classList.remove('hidden');
    this.set('promptLabel', this.el.promptLabel, t.label);
  }

  // -------------------------------------------------------------------------
  updateMinimap() {
    const g = this.game;
    const w = g.world;
    if (!w.zone || !w.mapImage) return;
    const ctx = this.mctx;
    const S = this.el.minimap.width;
    const scale = 2.2;                      // world tiles per minimap pixel step
    const p = g.player;
    const cx = p.x / TILE, cy = p.y / TILE;
    const half = S / (2 * scale);

    ctx.clearRect(0, 0, S, S);
    ctx.fillStyle = '#080b11';
    ctx.fillRect(0, 0, S, S);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, S, S);
    ctx.clip();

    ctx.drawImage(w.mapImage,
      cx - half, cy - half, half * 2, half * 2,
      0, 0, S, S);

    // fog of war
    const mask = w.exploredMask();
    if (mask) {
      ctx.fillStyle = 'rgba(6,8,13,0.72)';
      for (let y = 0; y < half * 2; y++) {
        for (let x = 0; x < half * 2; x++) {
          const tx = Math.floor(cx - half + x), ty = Math.floor(cy - half + y);
          if (tx < 0 || ty < 0 || tx >= w.zone.w || ty >= w.zone.h) { ctx.fillStyle = '#080b11'; ctx.fillRect(x * scale, y * scale, scale, scale); ctx.fillStyle = 'rgba(6,8,13,0.72)'; continue; }
          if (!mask[ty * w.zone.w + tx]) ctx.fillRect(x * scale, y * scale, scale, scale);
        }
      }
    }

    const dot = (wx, wy, color, size = 2) => {
      const x = (wx / TILE - (cx - half)) * scale;
      const y = (wy / TILE - (cy - half)) * scale;
      if (x < -4 || y < -4 || x > S + 4 || y > S + 4) return;
      ctx.fillStyle = color;
      ctx.fillRect(Math.round(x - size / 2), Math.round(y - size / 2), size, size);
    };

    for (const n of g.npcs) if (n.visible) dot(n.x, n.y, '#ffe9a8', 3);
    for (const it of w.zone.interactables) {
      if (it.kind === 'chest' && !it.opened) dot(it.x, it.y, '#e8c45a', 3);
      else if (it.kind === 'board') dot(it.x, it.y, '#8fd0ff', 3);
    }
    for (const e of g.enemies) {
      if (e.dead) continue;
      dot(e.x, e.y, e.isBoss ? '#ff4d4d' : e.elite ? '#e8a83a' : '#e06a6a', e.isBoss ? 5 : 2);
    }
    for (const r of g.remotePlayers) dot(r.x, r.y, '#8fd0ff', 3);
    for (const pt of w.zone.portals) dot(pt.x, pt.y, '#8de8ff', 4);

    // player + facing
    dot(p.x, p.y, '#ffffff', 4);
    ctx.restore();

    // frame + compass
    ctx.strokeStyle = 'rgba(120,140,180,0.35)';
    ctx.strokeRect(0.5, 0.5, S - 1, S - 1);
  }

  // -------------------------------------------------------------------------
  toast(text, kind = '') {
    const d = document.createElement('div');
    d.className = 'toast ' + kind;
    d.textContent = text;
    this.el.toasts.appendChild(d);
    setTimeout(() => d.remove(), 2600);
    while (this.el.toasts.childElementCount > 5) this.el.toasts.removeChild(this.el.toasts.firstChild);
  }
}

export const hud = new HUD();
