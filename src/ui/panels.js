// ============================================================================
//  PANELS — every full-screen UI surface in the game.
// ============================================================================

import { bus, EV } from '../core/events.js';
import { escapeHtml, fmt, shortAddr } from '../core/util.js';
import { getItem, itemStats, displayName, SLOTS, SLOT_LABEL, MAX_PLUS } from '../data/items.js';
import { RARITY } from '../render/palette.js';
import { getPower, getAbility, STATUS } from '../data/powers.js';
import { QUESTS, getQuest, DAILY_REWARDS, ACHIEVEMENTS } from '../data/quests.js';
import { ZONE_LIST, getZone } from '../data/zones.js';
import { shop, canUpgrade, upgradeItem, upgradePreview, upgradeCost } from '../systems/shop.js';
import { drawCharacterCard, drawPortrait } from '../player/spritegen.js';
import { STAT_META, xpToNext } from '../player/stats.js';
import { audio } from '../audio/audio.js';
import { settings } from '../core/storage.js';
import { describeAppearance } from '../nft/traits.js';
import { TILE } from '../world/tiles.js';

let game = null;
let current = null;

const root = () => document.getElementById('modal-root');

export function initPanels(g) {
  game = g;
  bus.on(EV.OPEN_PANEL, ({ panel, data }) => open(panel, data));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && current) { close(); }
  });
}

export function isOpen() { return !!current; }
export function currentPanel() { return current; }

export function close() {
  root().innerHTML = '';
  current = null;
  game?.onPanelClosed?.();
  audio.sfx('uiBack');
}

export function open(panel, data) {
  if (current === panel && panel !== 'profile') { close(); return; }
  root().innerHTML = '';
  current = panel;
  const builder = PANELS[panel];
  if (!builder) { current = null; return; }
  const modal = document.createElement('div');
  modal.className = 'modal';
  modal.addEventListener('mousedown', (e) => { if (e.target === modal) close(); });
  modal.innerHTML = `<div class="win"></div>`;
  root().appendChild(modal);
  const win = modal.querySelector('.win');
  builder(win, data);
  win.addEventListener('click', (e) => {
    if (e.target.closest('.win-x')) close();
  });
  audio.sfx('ui');
}

function head(win, title, extra = '') {
  const h = document.createElement('div');
  h.className = 'win-head';
  h.innerHTML = `<h3>${title}</h3>${extra}<button class="win-x">✕</button>`;
  win.appendChild(h);
  const body = document.createElement('div');
  body.className = 'win-body';
  win.appendChild(body);
  return body;
}

const rarityClass = (id) => `r-${getItem(id)?.rarity || 'COMMON'}`;
const rarityText = (id) => `c-${getItem(id)?.rarity || 'COMMON'}`;

function itemCell(inst, opts = {}) {
  const d = getItem(inst.id);
  if (!d) return '';
  const count = (inst.count || 1) > 1 ? `<span class="cnt">${inst.count}</span>` : '';
  const plus = (inst.plus || 0) > 0 ? `<span class="plus">+${inst.plus}</span>` : '';
  return `<div class="slot ${rarityClass(inst.id)} ${opts.sel ? 'sel' : ''}" data-uid="${inst.uid}" title="${escapeHtml(d.name)}">
    <span>${d.icon}</span>${count}${plus}</div>`;
}

function itemInfoHtml(inst, { player, showValue = true } = {}) {
  if (!inst) return `<div class="iteminfo"><span class="muted">Select an item.</span></div>`;
  const d = getItem(inst.id);
  const st = itemStats(inst);
  const rows = Object.entries(st).map(([k, v]) => {
    const label = { atk: 'Attack', def: 'Defense', hp: 'Max HP', mana: 'Max Mana', spd: 'Speed', luck: 'Luck', pow: 'Power' }[k] || k;
    return `<div class="stat">+${v} ${label}</div>`;
  }).join('');
  const req = d.level > 1 ? `<div class="muted">Requires level ${d.level}</div>` : '';
  const use = d.use ? `<div class="stat">${escapeHtml(d.desc)}</div>` : '';
  return `<div class="iteminfo">
    <h4 class="${rarityText(inst.id)}">${d.icon} ${escapeHtml(displayName(inst))}</h4>
    <div class="muted">${RARITY[d.rarity].name} · ${d.type}${d.slot ? ' · ' + SLOT_LABEL[d.slot === 'acc1' ? 'acc1' : d.slot] : ''}</div>
    ${rows}${use}${req}
    ${showValue ? `<div class="muted">Sells for ${Math.round(d.sell * (1 + (inst.plus || 0) * 0.5))} 🪙</div>` : ''}
    <div class="flav">${escapeHtml(d.desc || '')}</div>
  </div>`;
}

// ===========================================================================
//  INVENTORY / CHARACTER
// ===========================================================================
function panelInventory(win) {
  const p = game.player;
  const body = head(win, 'CHARACTER', `<span class="muted">🪙 <b id="inv-coins">${fmt(p.coins)}</b></span>`);
  let selected = null;
  let filter = 'ALL';

  body.innerHTML = `
    <div class="two-col">
      <div>
        <div class="profile-hero">
          <canvas id="inv-card" width="96" height="112"></canvas>
          <div>
            <div style="font-weight:700;letter-spacing:1px">${escapeHtml(p.name)}</div>
            <div class="muted">${p.title ? '[' + escapeHtml(p.title) + '] ' : ''}Level ${p.stats.level}</div>
            <div class="muted">${getPower(p.power).icon} ${getPower(p.power).name}</div>
            <div class="muted">Gear score ${p.equipment.gearScore}</div>
          </div>
        </div>
        <div class="tabs"><span class="tab on">EQUIPMENT</span></div>
        <div class="equip-grid" id="equip-grid"></div>
        <div class="statlist" id="statlist" style="margin-top:8px"></div>
        ${p.nft ? `<div class="nft-ref"><canvas id="nft-thumb" width="40" height="40"></canvas>
          <div><b>NFT</b><br>${escapeHtml(p.nft.name || p.nft.tokenId)}<br>
          <span class="muted">${escapeHtml(p.nft.collection || '')}</span></div></div>` : ''}
      </div>
      <div>
        <div class="tabs" id="inv-tabs">
          ${['ALL', 'WEAPONS', 'ARMOR', 'HELMETS', 'BOOTS', 'ACCESSORIES', 'POTIONS', 'MATERIALS', 'QUEST', 'COSMETICS']
      .map((c) => `<button class="tab ${c === 'ALL' ? 'on' : ''}" data-cat="${c}">${c}</button>`).join('')}
        </div>
        <div class="slots" id="inv-slots" style="max-height:230px;overflow:auto"></div>
        <div id="inv-info" style="margin-top:8px"></div>
        <div class="rowbtns" id="inv-actions"></div>
      </div>
    </div>`;

  drawCharacterCard(body.querySelector('#inv-card'), p.appearance, { scale: 3 });
  if (p.nft) drawPortrait(body.querySelector('#nft-thumb'), p.appearance, { scale: 2 });

  const equipGrid = body.querySelector('#equip-grid');
  const slotsEl = body.querySelector('#inv-slots');
  const infoEl = body.querySelector('#inv-info');
  const actionsEl = body.querySelector('#inv-actions');
  const statsEl = body.querySelector('#statlist');

  function renderEquip() {
    equipGrid.innerHTML = SLOTS.map((s) => {
      const inst = p.equipment.slots[s];
      const cls = inst ? rarityClass(inst.id) : '';
      return `<div class="slot eq-slot ${cls} ${!inst ? 'empty' : ''}" data-slot="${s}">
        <small>${SLOT_LABEL[s]}</small>
        <span>${inst ? getItem(inst.id).icon : '·'}</span>
        ${inst && inst.plus ? `<span class="plus">+${inst.plus}</span>` : ''}</div>`;
    }).join('');
  }

  function renderStats() {
    const s = p.stats;
    const rows = [
      ['HP', `${Math.ceil(s.hp)}/${s.max.hp}`], ['Mana', `${Math.ceil(s.mana)}/${s.max.mana}`],
      ['Attack', s.attack], ['Defense', s.defense], ['Speed', s.speed], ['Luck', s.luck], ['Power', s.power],
      ['Crit', `${Math.round(s.critChance * 100)}%`], ['XP', `${Math.floor(s.xp)}/${xpToNext(s.level)}`],
      ['Skill pts', s.skillPoints],
    ];
    statsEl.innerHTML = rows.map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('');
  }

  function renderBag() {
    const list = p.inventory.byCategory(filter);
    slotsEl.innerHTML = list.length
      ? list.map((i) => itemCell(i, { sel: selected && i.uid === selected.uid })).join('')
      : '<span class="muted">Nothing here yet.</span>';
  }

  function renderInfo() {
    infoEl.innerHTML = itemInfoHtml(selected, { player: p });
    actionsEl.innerHTML = '';
    if (!selected) return;
    const d = getItem(selected.id);
    const mk = (label, fn, disabled) => {
      const b = document.createElement('button');
      b.textContent = label;
      b.disabled = !!disabled;
      b.onclick = () => { fn(); audio.sfx('ui'); };
      actionsEl.appendChild(b);
    };
    if (d.slot) mk('EQUIP', () => { p.equipment.equip(selected, p.inventory, p.stats.level); selected = null; refresh(); });
    if (d.use) mk('USE', () => { p.useItem(selected); selected = null; refresh(); });
    if (d.type !== 'quest') mk('SELL', () => { shop.sell(p, selected, 1); selected = null; refresh(); });
    if (d.upgradable) mk('UPGRADE', () => { open('blacksmith', { inst: selected }); });
    mk('SORT BAG', () => { p.inventory.sort(); refresh(); });
  }

  function refresh() {
    renderEquip(); renderBag(); renderInfo(); renderStats();
    const c = win.querySelector('#inv-coins');
    if (c) c.textContent = fmt(p.coins);
  }

  slotsEl.addEventListener('click', (e) => {
    const cell = e.target.closest('.slot');
    if (!cell) return;
    selected = p.inventory.find(cell.dataset.uid);
    refresh();
    audio.sfx('ui');
  });
  equipGrid.addEventListener('click', (e) => {
    const cell = e.target.closest('.eq-slot');
    if (!cell) return;
    const slot = cell.dataset.slot;
    if (p.equipment.slots[slot]) { p.equipment.unequip(slot, p.inventory); refresh(); audio.sfx('ui'); }
  });
  body.querySelector('#inv-tabs').addEventListener('click', (e) => {
    const b = e.target.closest('.tab');
    if (!b) return;
    filter = b.dataset.cat;
    for (const t of body.querySelectorAll('#inv-tabs .tab')) t.classList.toggle('on', t === b);
    renderBag();
  });

  refresh();
}

// ===========================================================================
//  SKILL TREE
// ===========================================================================
function panelSkills(win) {
  const p = game.player;
  const power = getPower(p.power);
  const body = head(win, `${power.icon} ${power.name.toUpperCase()} TREE`,
    `<span class="muted">Points: <b id="sp">${p.stats.skillPoints}</b></span>`);

  body.innerHTML = `
    <div class="two-col">
      <div>
        <div class="muted" style="margin-bottom:6px">${escapeHtml(power.tagline)}</div>
        <div class="tree" id="tree"><svg id="tree-links"></svg></div>
      </div>
      <div>
        <div class="iteminfo" id="node-info"><span class="muted">Select a node.</span></div>
        <div class="rowbtns"><button id="learn-btn" disabled>LEARN</button><button id="reset-btn">RESET TREE</button></div>
        <h4 style="margin:10px 0 4px;font-size:12px;letter-spacing:2px;color:var(--gold)">PASSIVE</h4>
        <div class="kv"><b>${escapeHtml(power.passive.name)}</b><br>${escapeHtml(power.passive.desc)}</div>
        <h4 style="margin:10px 0 4px;font-size:12px;letter-spacing:2px;color:var(--gold)">ABILITIES</h4>
        <div class="kv" id="abil-list"></div>
      </div>
    </div>`;

  const tree = body.querySelector('#tree');
  const svg = body.querySelector('#tree-links');
  let sel = null;

  const COLW = 74, ROWH = 62;
  function render() {
    const spEl = win.querySelector('#sp');
    if (spEl) spEl.textContent = p.stats.skillPoints;
    tree.querySelectorAll('.node').forEach((n) => n.remove());
    const pos = {};
    for (const n of power.tree) {
      const rank = p.skills.rank(n.id);
      const state = rank > 0 ? 'owned' : p.skills.available(n.id) ? 'avail' : '';
      const x = 10 + n.x * COLW, y = 6 + n.y * ROWH;
      pos[n.id] = { x: x + 28, y: y + 22 };
      const el = document.createElement('div');
      el.className = `node ${state} ${sel === n.id ? 'sel' : ''}`;
      el.style.left = x + 'px';
      el.style.top = y + 'px';
      el.dataset.id = n.id;
      el.innerHTML = `<div class="box">${n.icon}</div><div class="rk">${rank}/${n.max}</div>`;
      tree.appendChild(el);
    }
    tree.style.height = (6 + 7 * ROWH) + 'px';
    svg.setAttribute('width', '100%');
    svg.setAttribute('height', tree.style.height);
    svg.innerHTML = power.tree.flatMap((n) => (n.req || []).map((r) => {
      const a = pos[r], b = pos[n.id];
      if (!a || !b) return '';
      const owned = p.skills.rank(r) > 0;
      return `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${owned ? '#5ee08a' : '#2f3a52'}" stroke-width="2"/>`;
    })).join('');

    body.querySelector('#abil-list').innerHTML = p.skills.unlockedAbilities().map((id) => {
      const a = getAbility(id);
      return `<div>${a.icon} <b>${escapeHtml(a.name)}</b> — ${escapeHtml(a.desc)}</div>`;
    }).join('');
  }

  function selectNode(id) {
    sel = id;
    const n = power.tree.find((x) => x.id === id);
    const rank = p.skills.rank(id);
    body.querySelector('#node-info').innerHTML = `
      <h4>${n.icon} ${escapeHtml(n.name)}</h4>
      <div class="muted">Rank ${rank}/${n.max}</div>
      <div class="stat">${escapeHtml(n.desc)}</div>
      ${n.req?.length ? `<div class="muted">Requires: ${n.req.map((r) => escapeHtml(power.tree.find((t) => t.id === r)?.name || r)).join(', ')}</div>` : ''}`;
    const btn = body.querySelector('#learn-btn');
    btn.disabled = !p.skills.canLearn(id);
    btn.textContent = rank >= n.max ? 'MAXED' : p.stats.skillPoints > 0 ? 'LEARN (1 PT)' : 'NO POINTS';
    render();
  }

  tree.addEventListener('click', (e) => {
    const n = e.target.closest('.node');
    if (!n) return;
    selectNode(n.dataset.id);
    audio.sfx('ui');
  });
  body.querySelector('#learn-btn').onclick = () => {
    if (sel && p.skills.learn(sel)) selectNode(sel);
  };
  body.querySelector('#reset-btn').onclick = () => {
    const n = p.skills.reset();
    bus.emit(EV.TOAST, { text: `Refunded ${n} skill points`, kind: 'good' });
    sel = null;
    body.querySelector('#node-info').innerHTML = '<span class="muted">Select a node.</span>';
    render();
  };

  render();
}

// ===========================================================================
//  QUESTS
// ===========================================================================
function panelQuests(win) {
  const p = game.player;
  const q = game.quests;
  const body = head(win, 'QUEST LOG');
  let tab = 'ACTIVE';

  function render() {
    const active = [...q.active.values()].map((e) => getQuest(e.id)).filter(Boolean);
    const available = QUESTS.filter((x) =>
      !q.active.has(x.id) && (!q.completed.has(x.id) || x.repeatable) &&
      (!x.requires || q.completed.has(x.requires)) && (x.minLevel || 1) <= p.stats.level);
    const done = [...q.completed].map((id) => getQuest(id)).filter(Boolean);
    const list = tab === 'ACTIVE' ? active : tab === 'AVAILABLE' ? available : done;

    body.innerHTML = `
      <div class="tabs" id="q-tabs">
        ${['ACTIVE', 'AVAILABLE', 'COMPLETED'].map((t) =>
      `<button class="tab ${t === tab ? 'on' : ''}" data-t="${t}">${t} (${t === 'ACTIVE' ? active.length : t === 'AVAILABLE' ? available.length : done.length})</button>`).join('')}
      </div>
      <div class="list">${list.length ? list.map((quest) => questRow(quest, tab)).join('') : '<span class="muted">Nothing here.</span>'}</div>`;

    body.querySelector('#q-tabs').addEventListener('click', (e) => {
      const b = e.target.closest('.tab');
      if (!b) return;
      tab = b.dataset.t; render();
    });
    body.querySelectorAll('[data-accept]').forEach((b) => {
      b.onclick = () => { q.accept(b.dataset.accept); render(); };
    });
    body.querySelectorAll('[data-turnin]').forEach((b) => {
      b.onclick = () => { q.turnIn(b.dataset.turnin); render(); };
    });
    body.querySelectorAll('[data-travel]').forEach((b) => {
      b.onclick = () => { close(); game.travelTo(b.dataset.travel, `Traveling to ${getZone(b.dataset.travel).name}`); };
    });
    body.querySelectorAll('[data-abandon]').forEach((b) => {
      b.onclick = () => { q.abandon(b.dataset.abandon); render(); };
    });
  }

  function questRow(quest, mode) {
    const prog = q.progressOf(quest.id);
    const objectives = quest.objectives.map((o, i) =>
      `<div class="sub">${escapeHtml(o.label)} — ${mode === 'ACTIVE' ? (prog[i] || 0) : 0}/${o.count}</div>`).join('');
    const r = quest.rewards || {};
    const rewards = [r.xp ? `${r.xp} XP` : '', r.coins ? `${r.coins} 🪙` : '',
      ...(r.items || []).map((i) => `${getItem(i.id)?.icon || ''} ${getItem(i.id)?.name}${i.count > 1 ? ` x${i.count}` : ''}`),
      r.title ? `Title: ${r.title}` : ''].filter(Boolean).join(' · ');
    const ready = mode === 'ACTIVE' && q.isComplete(quest.id);
    const dest = mode === 'ACTIVE' ? q.destinationOf(quest.id) : null;
    const btn = mode === 'ACTIVE'
      ? (ready ? `<button data-turnin="${quest.id}">TURN IN</button>`
        : `${dest ? `<button data-travel="${dest}">TRAVEL</button>` : ''}<button data-abandon="${quest.id}">ABANDON</button>`)
      : mode === 'AVAILABLE' ? `<button data-accept="${quest.id}">ACCEPT</button>` : '';
    return `<div class="row ${ready ? 'claim' : ''} ${mode === 'COMPLETED' ? 'done' : ''}">
      <span class="ico">${quest.type === 'MAIN' ? '⭐' : quest.type === 'DAILY' ? '📅' : quest.type === 'BOSS' ? '💀' : quest.type === 'WEEKLY' ? '🗓️' : '📜'}</span>
      <div class="mid">
        <div class="nm">${escapeHtml(quest.name)} <span class="muted">[${quest.type}]</span></div>
        <div class="sub">${escapeHtml(quest.desc)}</div>
        ${objectives}
        <div class="sub" style="color:var(--gold)">${rewards}</div>
      </div>${btn}</div>`;
  }

  render();
}

// ===========================================================================
//  MAP
// ===========================================================================
function panelMap(win) {
  const w = game.world;
  const body = head(win, 'WORLD MAP', `<span class="muted">${Math.round(w.exploredPct() * 100)}% explored</span>`);
  body.innerHTML = `
    <div class="two-col">
      <div>
        <div class="muted" style="margin-bottom:6px">ZONES</div>
        <div class="list" id="zone-list"></div>
      </div>
      <div>
        <div class="muted" style="margin-bottom:6px">${escapeHtml(w.zone.def.name)}</div>
        <canvas id="zone-map" style="width:100%;image-rendering:pixelated;border:2px solid var(--edge);background:#080b11"></canvas>
        <div class="kv" style="margin-top:6px">
          <div>⬤ You &nbsp; <span style="color:#ffe9a8">⬤</span> NPC &nbsp;
          <span style="color:#e06a6a">⬤</span> Enemy &nbsp;
          <span style="color:#e8c45a">⬤</span> Chest &nbsp;
          <span style="color:#8de8ff">⬤</span> Portal</div>
        </div>
      </div>
    </div>`;

  const visited = game.achievements.counters.zoneIds;
  body.querySelector('#zone-list').innerHTML = ZONE_LIST.map((z) => {
    const known = visited.includes(z.id);
    const here = z.id === w.zone.id;
    const pct = Math.round((w.exploredPct(z.id) || 0) * 100);
    return `<div class="row ${here ? 'claim' : ''} ${known ? '' : 'done'}">
      <span class="ico">${z.safe ? '🏠' : z.pvp ? '⚔️' : z.dark ? '🕳️' : '🌲'}</span>
      <div class="mid"><div class="nm">${known ? escapeHtml(z.name) : '???'}</div>
      <div class="sub">${known ? escapeHtml(z.desc) : 'Undiscovered'} · Lv ${z.levelBand[0]}-${z.levelBand[1]}</div></div>
      <span class="price">${known ? pct + '%' : ''}</span></div>`;
  }).join('');

  // zone map with fog
  const cv = body.querySelector('#zone-map');
  cv.width = w.zone.w; cv.height = w.zone.h;
  const ctx = cv.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(w.mapImage, 0, 0);
  const mask = w.exploredMask();
  if (mask) {
    const img = ctx.getImageData(0, 0, cv.width, cv.height);
    for (let i = 0; i < mask.length; i++) {
      if (!mask[i]) {
        img.data[i * 4] = 8; img.data[i * 4 + 1] = 11; img.data[i * 4 + 2] = 17;
      }
    }
    ctx.putImageData(img, 0, 0);
  }
  const dot = (x, y, c, s = 2) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x / TILE) - s / 2, Math.round(y / TILE) - s / 2, s, s); };
  for (const n of game.npcs) dot(n.x, n.y, '#ffe9a8', 2);
  for (const it of w.zone.interactables) if (it.kind === 'chest' && !it.opened) dot(it.x, it.y, '#e8c45a', 2);
  for (const e of game.enemies) if (!e.dead) dot(e.x, e.y, e.isBoss ? '#ff4d4d' : '#e06a6a', e.isBoss ? 4 : 2);
  for (const pt of w.zone.portals) dot(pt.x, pt.y, '#8de8ff', 3);
  dot(game.player.x, game.player.y, '#ffffff', 3);
}

// ===========================================================================
//  SOCIAL / PLAYERS
// ===========================================================================
function panelSocial(win) {
  const body = head(win, 'PLAYERS');
  const remotes = game.remotePlayers;
  const all = [...game.net.remotes.values()];

  body.innerHTML = `
    <div class="tabs"><span class="tab on">IN THIS ZONE (${remotes.length})</span>
      <span class="tab">ONLINE (${all.length})</span></div>
    <div class="list" id="plist"></div>
    <h4 style="margin:12px 0 4px;font-size:12px;letter-spacing:2px;color:var(--gold)">PARTY (${game.party.length}/4)</h4>
    <div class="list" id="party"></div>
    <h4 style="margin:12px 0 4px;font-size:12px;letter-spacing:2px;color:var(--gold)">FRIENDS (${game.social.friends.length})</h4>
    <div class="list" id="friends"></div>
    <div class="note">Guilds are coming: the architecture is in place, the doors are not open yet.</div>`;

  body.querySelector('#plist').innerHTML = all.length ? all.map((r) => `
    <div class="row">
      <span class="ico">${getPower(r.power).icon}</span>
      <div class="mid"><div class="nm">${escapeHtml(r.name)} ${r.title ? `<span class="muted">[${escapeHtml(r.title)}]</span>` : ''}</div>
      <div class="sub">Lv ${r.level} · ${escapeHtml(getZone(r.zone).name)}</div></div>
      <button data-profile="${r.id}">VIEW</button>
    </div>`).join('') : '<span class="muted">Nobody online.</span>';

  body.querySelector('#party').innerHTML = game.party.length
    ? game.party.map((m) => `<div class="row"><span class="ico">🤝</span>
        <div class="mid"><div class="nm">${escapeHtml(m.name)}</div><div class="sub">Lv ${m.level}</div></div>
        <button data-kick="${m.pid}">REMOVE</button></div>`).join('')
    : '<span class="muted">No party. Click a player in the world to invite them.</span>';

  body.querySelector('#friends').innerHTML = game.social.friends.length
    ? game.social.friends.map((f) => `<div class="row"><span class="ico">⭐</span>
        <div class="mid"><div class="nm">${escapeHtml(f.name)}</div><div class="sub">Lv ${f.level}</div></div>
        <button data-unfriend="${f.id}">REMOVE</button></div>`).join('')
    : '<span class="muted">No friends yet.</span>';

  body.querySelectorAll('[data-profile]').forEach((b) => {
    b.onclick = () => open('profile', { id: b.dataset.profile });
  });
  body.querySelectorAll('[data-kick]').forEach((b) => {
    b.onclick = () => { game.leaveParty(b.dataset.kick); panelSocial(win.parentElement ? win : win); open('social'); };
  });
  body.querySelectorAll('[data-unfriend]').forEach((b) => {
    b.onclick = () => { game.social.friends = game.social.friends.filter((f) => f.id !== b.dataset.unfriend); open('social'); };
  });
}

// ===========================================================================
//  PROFILE (own or another player) — spec §12
// ===========================================================================
function panelProfile(win, data) {
  const isSelf = !data || data.self;
  const p = game.player;
  const r = isSelf ? null : (game.net.remotes.get(data.id) || game.remotePlayers.find((x) => x.pid === data.id));
  if (!isSelf && !r) { close(); return; }

  const name = isSelf ? p.name : r.name;
  const level = isSelf ? p.stats.level : r.level;
  const title = isSelf ? p.title : r.title;
  const power = getPower(isSelf ? p.power : r.power);
  const app = isSelf ? p.appearance : (r.appearance || r.buildAppearance?.());
  const nft = isSelf ? p.nft : r.nft;

  const body = head(win, 'PLAYER PROFILE');
  body.innerHTML = `
    <div class="two-col">
      <div>
        <div class="profile-hero">
          <canvas id="pf-card" width="96" height="112"></canvas>
          <div>
            <div style="font-weight:700;letter-spacing:1px;font-size:15px">${escapeHtml(name)}</div>
            ${title ? `<div style="color:var(--gold);font-size:11px">[${escapeHtml(title)}]</div>` : ''}
            <div class="muted">Level ${level}</div>
            <div class="muted">${power.icon} ${power.name}</div>
          </div>
        </div>
        ${nft ? `<div class="nft-ref"><canvas id="pf-nft" width="40" height="40"></canvas>
          <div><b>${escapeHtml(nft.name || '#' + nft.tokenId)}</b><br>
          <span class="muted">${escapeHtml(nft.collection || 'NFT')}</span><br>
          <span class="muted">${escapeHtml(describeAppearance(app))}</span></div></div>` : ''}
        <div class="note">Wallet addresses are never shown publicly.</div>
      </div>
      <div id="pf-right"></div>
    </div>`;

  drawCharacterCard(body.querySelector('#pf-card'), app, { scale: 3 });
  if (nft) drawPortrait(body.querySelector('#pf-nft'), app, { scale: 2 });

  const right = body.querySelector('#pf-right');
  if (isSelf) {
    const s = p.stats;
    right.innerHTML = `
      <div class="statlist">
        ${Object.keys(STAT_META).map((k) => {
      const v = k === 'hp' ? `${Math.ceil(s.hp)}/${s.max.hp}` : k === 'mana' ? `${Math.ceil(s.mana)}/${s.max.mana}` : s[k];
      return `<div><span>${STAT_META[k].icon} ${STAT_META[k].label}</span><b>${v}</b></div>`;
    }).join('')}
      </div>
      <h4 style="margin:10px 0 4px;font-size:12px;letter-spacing:2px;color:var(--gold)">TITLE</h4>
      <select id="title-sel" style="width:100%;padding:6px;background:#0b1019;color:var(--ink);border:2px solid var(--edge);font:inherit">
        <option value="">— none —</option>
        ${[...p.titles].map((t) => `<option ${t === p.title ? 'selected' : ''}>${escapeHtml(t)}</option>`).join('')}
      </select>
      <h4 style="margin:10px 0 4px;font-size:12px;letter-spacing:2px;color:var(--gold)">ACHIEVEMENTS ${game.achievements.progress}</h4>
      <div class="list" style="max-height:190px;overflow:auto">
        ${game.achievements.list().map((a) => `<div class="ach ${a.unlocked ? 'on' : ''}">
          <span class="g">${a.unlocked ? a.icon : '🔒'}</span>
          <div><div class="nm">${escapeHtml(a.name)}</div><div class="ds">${escapeHtml(a.desc)}</div></div></div>`).join('')}
      </div>`;
    right.querySelector('#title-sel').onchange = (e) => { p.title = e.target.value; };
  } else {
    const inParty = game.party.some((m) => m.pid === r.id || m.pid === r.pid);
    right.innerHTML = `
      <div class="statlist">
        <div><span>❤️ HP</span><b>${Math.round((r.hpPct ?? 1) * 100)}%</b></div>
        <div><span>⚔️ Attack</span><b>~${Math.round(level * 3.2)}</b></div>
        <div><span>🛡️ Defense</span><b>~${Math.round(level * 2.1)}</b></div>
        <div><span>📍 Zone</span><b>${escapeHtml(getZone(r.zone || r.zoneId).name)}</b></div>
      </div>
      <div class="rowbtns" style="margin-top:10px">
        <button id="pf-friend">ADD FRIEND</button>
        <button id="pf-party">${inParty ? 'LEAVE PARTY' : 'INVITE TO PARTY'}</button>
        <button id="pf-whisper">WHISPER</button>
        <button id="pf-duel">CHALLENGE</button>
        <button id="pf-report">REPORT</button>
        <button id="pf-block">BLOCK</button>
      </div>
      <div class="note">Duels only resolve inside Bulltoshi Arena.</div>`;

    const id = r.id || r.pid;
    right.querySelector('#pf-friend').onclick = () => { game.addFriend({ id, name: r.name, level }); close(); };
    right.querySelector('#pf-party').onclick = () => { inParty ? game.leaveParty(id) : game.inviteParty(id); close(); };
    right.querySelector('#pf-whisper').onclick = () => { close(); game.chat.focus(); game.chat.el.input.value = `/w ${r.name} `; };
    right.querySelector('#pf-duel').onclick = () => { game.challengeDuel(id); close(); };
    right.querySelector('#pf-report').onclick = () => { bus.emit(EV.TOAST, { text: 'Report submitted. Thank you.', kind: 'good' }); close(); };
    right.querySelector('#pf-block').onclick = () => { game.chat.block(id); close(); };
  }
}

// ===========================================================================
//  DAILY CHECK-IN
// ===========================================================================
function panelDaily(win) {
  const d = game.daily;
  const body = head(win, 'DAILY CHECK-IN', `<span class="muted">Streak: <b>${d.streak}</b></span>`);
  const claimedInCycle = d.canClaim ? d.streak % 7 : ((d.streak - 1) % 7) + 1;

  body.innerHTML = `
    <div class="daygrid">
      ${DAILY_REWARDS.map((r, i) => {
    const claimed = i < claimedInCycle;
    const today = d.canClaim && i === (d.streak % 7);
    return `<div class="day ${claimed ? 'claimed' : ''} ${today ? 'today' : ''}">
          <div class="d">DAY ${r.day}</div><span class="g">${r.icon}</span><div class="l">${escapeHtml(r.label)}</div></div>`;
  }).join('')}
    </div>
    <div class="center" style="margin-top:12px">
      <button class="pbtn primary" id="claim-btn" ${d.canClaim ? '' : 'disabled'}>${d.canClaim ? 'CLAIM TODAY' : 'CLAIMED'}</button>
      <div class="muted" style="margin-top:8px">Next reset in <b id="reset-timer">${d.resetIn}</b></div>
      ${d.streakBroken ? '<div class="muted" style="color:var(--hp);margin-top:6px">Streak broken — starting over at Day 1.</div>' : ''}
    </div>`;

  const btn = body.querySelector('#claim-btn');
  btn.onclick = () => { if (d.claim()) open('daily'); };
  const timer = setInterval(() => {
    const el = body.querySelector('#reset-timer');
    if (!el || !document.body.contains(el)) { clearInterval(timer); return; }
    el.textContent = d.resetIn;
  }, 1000);
}

// ===========================================================================
//  SHOP
// ===========================================================================
function panelShop(win) {
  const p = game.player;
  shop.roll(p.stats.level);
  const body = head(win, '🛒 PIP’S GENERAL STORE',
    `<span class="muted">🪙 <b id="shop-coins">${fmt(p.coins)}</b> · restock ${shop.nextRotationIn}</span>`);
  let tab = 'WEAPONS';
  let mode = 'BUY';

  function render() {
    const cats = ['WEAPONS', 'ARMOR', 'POTIONS', 'MATERIALS', 'COSMETICS'];
    body.innerHTML = `
      <div class="tabs">
        <button class="tab ${mode === 'BUY' ? 'on' : ''}" data-mode="BUY">BUY</button>
        <button class="tab ${mode === 'SELL' ? 'on' : ''}" data-mode="SELL">SELL</button>
      </div>
      ${mode === 'BUY' ? `<div class="tabs" id="shop-tabs">${cats.map((c) =>
      `<button class="tab ${c === tab ? 'on' : ''}" data-cat="${c}">${c}</button>`).join('')}</div>` : ''}
      <div class="list" id="shop-list" style="max-height:340px;overflow:auto"></div>`;

    const list = body.querySelector('#shop-list');
    if (mode === 'BUY') {
      const rows = shop.stock[tab] || [];
      list.innerHTML = rows.length ? rows.map((r) => {
        const d = getItem(r.id);
        const afford = p.coins >= d.price;
        const st = Object.entries(d.stats || {}).map(([k, v]) => `+${v} ${k}`).join(' ');
        return `<div class="row ${r.stockLeft <= 0 ? 'done' : ''}">
          <span class="ico ${rarityText(r.id)}">${d.icon}</span>
          <div class="mid"><div class="nm ${rarityText(r.id)}">${escapeHtml(d.name)}</div>
            <div class="sub">${RARITY[d.rarity].name}${st ? ' · ' + st : ''}${d.level > 1 ? ' · Lv' + d.level : ''}</div></div>
          <span class="price">${d.price} 🪙</span>
          <button data-buy="${r.id}" ${afford && r.stockLeft > 0 ? '' : 'disabled'}>BUY</button></div>`;
      }).join('') : '<span class="muted">Sold out — check back after the restock.</span>';
    } else {
      const items = p.inventory.items.filter((i) => getItem(i.id).type !== 'quest');
      list.innerHTML = items.length ? items.map((i) => {
        const d = getItem(i.id);
        const value = Math.round(d.sell * (1 + (i.plus || 0) * 0.5));
        return `<div class="row"><span class="ico ${rarityText(i.id)}">${d.icon}</span>
          <div class="mid"><div class="nm ${rarityText(i.id)}">${escapeHtml(displayName(i))}</div>
          <div class="sub">${RARITY[d.rarity].name}${(i.count || 1) > 1 ? ' · x' + i.count : ''}</div></div>
          <span class="price">${value} 🪙</span>
          <button data-sell="${i.uid}">SELL</button></div>`;
      }).join('') : '<span class="muted">Nothing to sell.</span>';
    }

    body.querySelectorAll('[data-mode]').forEach((b) => { b.onclick = () => { mode = b.dataset.mode; render(); }; });
    body.querySelectorAll('#shop-tabs .tab').forEach((b) => { b.onclick = () => { tab = b.dataset.cat; render(); }; });
    body.querySelectorAll('[data-buy]').forEach((b) => {
      b.onclick = () => { shop.buy(p, b.dataset.buy); render(); };
    });
    body.querySelectorAll('[data-sell]').forEach((b) => {
      b.onclick = () => { const inst = p.inventory.find(b.dataset.sell); if (inst) shop.sell(p, inst, inst.count || 1); render(); };
    });
  }
  render();
}

// ===========================================================================
//  BLACKSMITH
// ===========================================================================
function panelBlacksmith(win, data) {
  const p = game.player;
  const body = head(win, '🔨 GRUM’S FORGE', `<span class="muted">🪙 <b>${fmt(p.coins)}</b></span>`);
  let sel = data?.inst || p.equipment.slots.weapon || null;

  function render() {
    const candidates = [
      ...Object.values(p.equipment.slots).filter(Boolean),
      ...p.inventory.items.filter((i) => getItem(i.id)?.upgradable),
    ];
    const check = sel ? canUpgrade(p, sel) : null;
    const cost = sel ? upgradeCost(sel) : null;
    const preview = sel ? upgradePreview(sel) : [];

    body.innerHTML = `
      <div class="two-col">
        <div>
          <div class="muted" style="margin-bottom:6px">UPGRADABLE GEAR</div>
          <div class="slots" style="max-height:280px;overflow:auto" id="smith-items">
            ${candidates.map((i) => itemCell(i, { sel: sel && i.uid === sel.uid })).join('') || '<span class="muted">No upgradable gear.</span>'}
          </div>
        </div>
        <div>
          ${itemInfoHtml(sel, { player: p, showValue: false })}
          ${sel ? `
            <div class="iteminfo" style="margin-top:6px">
              <h4>UPGRADE TO +${(sel.plus || 0) + 1}</h4>
              ${preview.map((r) => `<div class="stat">${r.key.toUpperCase()} ${r.from} → ${r.to}</div>`).join('')}
              <div class="muted">Cost: ${cost.coins} 🪙 ${cost.mats.map((m) => `· ${m.count}x ${getItem(m.id).icon} ${getItem(m.id).name} (have ${p.inventory.countOf(m.id)})`).join(' ')}</div>
              <div class="muted">Success chance: <b style="color:${cost.chance >= 0.8 ? 'var(--unc)' : cost.chance >= 0.5 ? 'var(--leg)' : 'var(--hp)'}">${Math.round(cost.chance * 100)}%</b></div>
              ${(sel.plus || 0) >= MAX_PLUS ? '<div class="muted">Maximum level reached.</div>' : ''}
            </div>
            <div class="rowbtns">
              <button id="do-upgrade" ${check.ok ? '' : 'disabled'}>FORGE</button>
              <button id="do-x5" ${check.ok ? '' : 'disabled'}>FORGE x5</button>
            </div>
            ${check.ok ? '' : `<div class="muted" style="color:var(--hp)">${escapeHtml(check.why)}</div>`}
            <div class="note">Failures consume materials but never destroy or downgrade your gear.</div>
          ` : ''}
        </div>
      </div>`;

    body.querySelector('#smith-items')?.addEventListener('click', (e) => {
      const c = e.target.closest('.slot');
      if (!c) return;
      sel = candidates.find((i) => i.uid === c.dataset.uid);
      render();
    });
    const up = body.querySelector('#do-upgrade');
    if (up) up.onclick = () => { upgradeItem(p, sel); render(); };
    const x5 = body.querySelector('#do-x5');
    if (x5) x5.onclick = () => {
      for (let i = 0; i < 5; i++) {
        if (!canUpgrade(p, sel).ok) break;
        if (upgradeItem(p, sel)) break;   // stop on the first success
      }
      render();
    };
  }
  render();
}

// ===========================================================================
//  BANK
// ===========================================================================
function panelBank(win) {
  const p = game.player;
  const body = head(win, '🏦 VILLAGE BANK');
  function render() {
    body.innerHTML = `
      <div class="center">
        <div class="kv" style="font-size:14px;margin-bottom:10px">
          <div>Carried: <b style="color:var(--gold)">${fmt(p.coins)} 🪙</b></div>
          <div>Stored: <b style="color:var(--gold)">${fmt(p.bank)} 🪙</b></div>
        </div>
        <div class="rowbtns" style="justify-content:center">
          <button data-dep="100">DEPOSIT 100</button>
          <button data-dep="1000">DEPOSIT 1000</button>
          <button data-dep="all">DEPOSIT ALL</button>
        </div>
        <div class="rowbtns" style="justify-content:center">
          <button data-wd="100">WITHDRAW 100</button>
          <button data-wd="1000">WITHDRAW 1000</button>
          <button data-wd="all">WITHDRAW ALL</button>
        </div>
        <div class="note">Stored coins are safe when you fall in battle (you drop 10% of what you carry).</div>
      </div>`;
    body.querySelectorAll('[data-dep]').forEach((b) => b.onclick = () => {
      const n = b.dataset.dep === 'all' ? p.coins : Math.min(p.coins, Number(b.dataset.dep));
      if (n > 0) { p.addCoins(-n); p.bank += n; audio.sfx('coin'); }
      render();
    });
    body.querySelectorAll('[data-wd]').forEach((b) => b.onclick = () => {
      const n = b.dataset.wd === 'all' ? p.bank : Math.min(p.bank, Number(b.dataset.wd));
      if (n > 0) { p.bank -= n; p.addCoins(n); audio.sfx('coin'); }
      render();
    });
  }
  render();
}

// ===========================================================================
//  EMOTES
// ===========================================================================
export const EMOTES = [
  { id: 'wave', name: 'Wave', icon: '👋', anim: 'wave' },
  { id: 'laugh', name: 'Laugh', icon: '😂', anim: 'wave' },
  { id: 'dance', name: 'Dance', icon: '💃', anim: 'dance' },
  { id: 'sit', name: 'Sit', icon: '🪑', anim: 'sit' },
  { id: 'angry', name: 'Angry', icon: '😠', anim: 'attack' },
  { id: 'celebrate', name: 'Celebrate', icon: '🎉', anim: 'victory' },
  { id: 'cry', name: 'Cry', icon: '😢', anim: 'hurt' },
  { id: 'think', name: 'Think', icon: '🤔', anim: 'idle' },
  { id: 'salute', name: 'Salute', icon: '🫡', anim: 'wave' },
  { id: 'flex', name: 'Flex', icon: '💪', anim: 'victory' },
  { id: 'heart', name: 'Love', icon: '❤️', anim: 'wave' },
  { id: 'sleep', name: 'Sleep', icon: '😴', anim: 'sit' },
];

function panelEmotes(win) {
  const body = head(win, 'EMOTES');
  body.innerHTML = `<div class="emote-grid">${EMOTES.map((e) =>
    `<button class="emote" data-e="${e.id}"><span class="g">${e.icon}</span>${e.name}</button>`).join('')}</div>
    <div class="note">Emotes are visible to everyone nearby.</div>`;
  body.querySelectorAll('[data-e]').forEach((b) => {
    b.onclick = () => { game.doEmote(b.dataset.e); close(); };
  });
}

// ===========================================================================
//  SETTINGS
// ===========================================================================
function panelSettings(win) {
  const body = head(win, 'SETTINGS');
  const s = settings.data;
  const toggle = (key, label) => `<div class="toggle"><span>${label}</span>
    <button data-t="${key}" class="${s[key] ? 'on' : ''}">${s[key] ? 'ON' : 'OFF'}</button></div>`;

  body.innerHTML = `
    ${toggle('music', 'Music')}
    ${toggle('sfx', 'Sound effects')}
    <div class="toggle"><span>Volume</span>
      <input id="vol" type="range" min="0" max="1" step="0.05" value="${s.volume}"></div>
    ${toggle('damageNumbers', 'Damage numbers')}
    ${toggle('screenShake', 'Screen shake')}
    ${toggle('showOtherPlayers', 'Show other players')}
    ${toggle('showFps', 'Show FPS')}
    <div class="toggle"><span>Touch controls</span>
      <button id="touch-mode">${s.touchControls.toUpperCase()}</button></div>
    <h4 style="margin:12px 0 4px;font-size:12px;letter-spacing:2px;color:var(--gold)">CONTROLS</h4>
    <div class="kv">
      <div>WASD / Arrows — move · Shift — run</div>
      <div>Space — attack · 1-4 — abilities · H — potion</div>
      <div>E — interact · I — inventory · K — skills · Q — quests</div>
      <div>M — map · P — players · C — daily · T — emotes · Enter — chat</div>
    </div>
    <h4 style="margin:12px 0 4px;font-size:12px;letter-spacing:2px;color:var(--gold)">ACCOUNT</h4>
    <div class="kv">
      <div>This is a game — <b>no real money is involved</b>. Pixel Coins cannot be bought or cashed out.</div>
      ${game.walletAddress ? `<div>Wallet: <b>${shortAddr(game.walletAddress)}</b> <span class="muted">(never shown to other players)</span></div>` : ''}
      <div>Multiplayer: <b>${game.net.mode === 'mock' ? 'Local simulation' : 'Live server'}</b></div>
      <div>Saved: <b>${new Date(game.lastSaveAt || Date.now()).toLocaleTimeString()}</b></div>
    </div>
    <div class="rowbtns">
      <button id="save-now">SAVE NOW</button>
      <button id="export-save">EXPORT SAVE</button>
      <button id="wipe" style="border-color:var(--hp);color:var(--hp)">DELETE CHARACTER</button>
    </div>
    <div class="note">We never ask for a seed phrase or private key. Your wallet is only ever read, never spent from.</div>`;

  body.querySelectorAll('[data-t]').forEach((b) => {
    b.onclick = () => {
      const k = b.dataset.t;
      const v = !settings.data[k];
      settings.set(k, v);
      b.classList.toggle('on', v);
      b.textContent = v ? 'ON' : 'OFF';
      if (k === 'music') audio.setMusic(v);
      if (k === 'sfx') audio.setSfx(v);
    };
  });
  body.querySelector('#vol').oninput = (e) => audio.setVolume(Number(e.target.value));
  body.querySelector('#touch-mode').onclick = (e) => {
    const order = ['auto', 'on', 'off'];
    const next = order[(order.indexOf(settings.data.touchControls) + 1) % 3];
    settings.set('touchControls', next);
    e.target.textContent = next.toUpperCase();
    game.input.refreshTouchVisibility();
  };
  body.querySelector('#save-now').onclick = () => { game.save(true); bus.emit(EV.TOAST, { text: 'Saved', kind: 'good' }); };
  body.querySelector('#export-save').onclick = () => {
    const blob = new Blob([JSON.stringify(game.serialize(), null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `bulltoshi-${game.player.name}.json`;
    a.click();
  };
  body.querySelector('#wipe').onclick = () => {
    if (!confirm('Delete this character permanently? This cannot be undone.')) return;
    game.wipe();
  };
}

// ===========================================================================
//  ARENA / DUEL
// ===========================================================================
function panelArena(win) {
  const body = head(win, '⚔️ BULLTOSHI ARENA');
  const here = game.remotePlayers;
  body.innerHTML = `
    <div class="kv" style="margin-bottom:8px">Duels are consensual and stay inside this arena. Nothing is lost on defeat.</div>
    <div class="tabs"><span class="tab on">1v1</span><span class="tab">2v2</span></div>
    <div class="list">${here.length ? here.map((r) => `
      <div class="row"><span class="ico">${getPower(r.power).icon}</span>
        <div class="mid"><div class="nm">${escapeHtml(r.name)}</div><div class="sub">Level ${r.level}</div></div>
        <button data-duel="${r.pid}">CHALLENGE</button></div>`).join('')
      : '<span class="muted">No challengers in the arena right now.</span>'}</div>
    <div class="note">Ranked ladders and 2v2 queues arrive with the live server.</div>`;
  body.querySelectorAll('[data-duel]').forEach((b) => {
    b.onclick = () => { game.challengeDuel(b.dataset.duel); close(); };
  });
}

// ===========================================================================
//  DEATH
// ===========================================================================
function panelDeath(win, data) {
  const body = head(win, '💀 YOU FELL');
  body.innerHTML = `
    <div class="center">
      <p class="muted">You dropped <b style="color:var(--gold)">${data?.lost || 0} 🪙</b> carrying coins.</p>
      <p class="muted">Coins kept in the bank are always safe.</p>
      <button class="pbtn primary" id="respawn">RESPAWN IN BULL VILLAGE</button>
    </div>`;
  body.querySelector('#respawn').onclick = () => { close(); game.respawnPlayer(); };
}

const PANELS = {
  inventory: panelInventory,
  skills: panelSkills,
  quests: panelQuests,
  map: panelMap,
  social: panelSocial,
  profile: panelProfile,
  daily: panelDaily,
  shop: panelShop,
  blacksmith: panelBlacksmith,
  bank: panelBank,
  emotes: panelEmotes,
  settings: panelSettings,
  arena: panelArena,
  death: panelDeath,
};

export { PANELS };
