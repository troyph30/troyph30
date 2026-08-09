// ============================================================================
//  DIALOGUE — pixel speech boxes for NPCs, signs and the quest board (spec §25).
// ============================================================================

import { escapeHtml } from '../core/util.js';
import { bus, EV } from '../core/events.js';
import { audio } from '../audio/audio.js';
import { open as openPanel } from './panels.js';
import { getQuest } from '../data/quests.js';

let el = null;
let state = null;
let game = null;

export function initDialogue(g) { game = g; }

export function isDialogueOpen() { return !!state; }

function ensureEl() {
  if (el) return el;
  el = document.createElement('div');
  el.id = 'dialogue';
  el.innerHTML = `<div class="who"></div><div class="txt"></div><div class="opts2"></div><div class="cont">E / click to continue</div>`;
  document.getElementById('app').appendChild(el);
  el.addEventListener('click', (e) => {
    if (e.target.closest('button')) return;
    advance();
  });
  return el;
}

/**
 * @param {object} o { who, lines:string[], options:[{label, action}] }
 */
export function say(o) {
  ensureEl();
  state = { ...o, line: 0, chars: 0, done: false };
  el.classList.remove('hidden');
  el.querySelector('.who').textContent = o.who || '';
  render();
  audio.sfx('ui', { gain: 0.4 });
}

export function closeDialogue() {
  state = null;
  if (el) el.classList.add('hidden');
  game?.onDialogueClosed?.();
}

function render() {
  if (!state) return;
  const full = state.lines[state.line] || '';
  const shown = full.slice(0, state.chars);
  el.querySelector('.txt').innerHTML = escapeHtml(shown) + (state.chars < full.length ? '<span style="opacity:.4">▌</span>' : '');
  const optsEl = el.querySelector('.opts2');
  const last = state.line >= state.lines.length - 1;
  const showOpts = last && state.chars >= full.length && state.options?.length;
  optsEl.innerHTML = showOpts
    ? state.options.map((o, i) => `<button data-i="${i}">${escapeHtml(o.label)}</button>`).join('')
    : '';
  if (showOpts) {
    optsEl.querySelectorAll('button').forEach((b) => {
      b.onclick = (e) => {
        e.stopPropagation();
        const opt = state.options[Number(b.dataset.i)];
        audio.sfx('ui');
        closeDialogue();
        opt.action?.();
      };
    });
  }
  el.querySelector('.cont').style.visibility = showOpts ? 'hidden' : 'visible';
}

export function advance() {
  if (!state) return;
  const full = state.lines[state.line] || '';
  if (state.chars < full.length) { state.chars = full.length; render(); return; }
  if (state.line < state.lines.length - 1) { state.line++; state.chars = 0; render(); return; }
  if (state.options?.length) return;      // wait for a choice
  closeDialogue();
}

export function updateDialogue(dt) {
  if (!state) return;
  const full = state.lines[state.line] || '';
  if (state.chars < full.length) {
    state.chars = Math.min(full.length, state.chars + dt * 52);
    if (Math.random() < 0.3) audio.sfx('ui', { gain: 0.08, rate: 1.4 });
    render();
  }
}

// ---------------------------------------------------------------------------
//  NPC conversation builder
// ---------------------------------------------------------------------------
export function talkTo(npc, g) {
  const p = g.player;
  const quests = g.quests;
  bus.emit(EV.NPC_TALK, { id: npc.def.id, npc });

  const options = [];
  const readyQuests = [...quests.active.keys()].filter((id) => {
    const q = getQuest(id);
    return q && q.giver === npc.def.id && quests.isComplete(id);
  });
  const offers = quests.availableFrom(npc.def.id);

  for (const id of readyQuests) {
    const q = getQuest(id);
    options.push({ label: `✔ Turn in: ${q.name}`, action: () => { quests.turnIn(id); talkTo(npc, g); } });
  }
  for (const q of offers.slice(0, 3)) {
    options.push({ label: `📜 ${q.name}`, action: () => {
      say({
        who: npc.name,
        lines: [q.desc, `Rewards: ${q.rewards.xp || 0} XP, ${q.rewards.coins || 0} coins.`],
        options: [
          { label: 'ACCEPT', action: () => { quests.accept(q.id); } },
          { label: 'NOT NOW', action: () => {} },
        ],
      });
    } });
  }

  switch (npc.service) {
    case 'shop': options.push({ label: '🛒 Browse wares', action: () => openPanel('shop') }); break;
    case 'blacksmith': options.push({ label: '🔨 Upgrade gear', action: () => openPanel('blacksmith') }); break;
    case 'quests': options.push({ label: '📜 Quest log', action: () => openPanel('quests') }); break;
    case 'bank': options.push({ label: '🏦 Bank', action: () => openPanel('bank') }); break;
    case 'daily': options.push({ label: '🎁 Daily reward', action: () => openPanel('daily') }); break;
    case 'skills': options.push({ label: '🌟 Skill tree', action: () => openPanel('skills') }); break;
    case 'arena': options.push({ label: '⚔️ Arena', action: () => openPanel('arena') }); break;
    case 'heal':
      options.push({ label: '💚 Rest and heal', action: () => {
        p.stats.hp = p.stats.max.hp;
        p.stats.mana = p.stats.max.mana;
        p.status = {};
        audio.sfx('heal');
        bus.emit(EV.TOAST, { text: 'Fully restored', kind: 'good' });
      } });
      break;
    case 'guild':
      options.push({ label: '👥 Players', action: () => openPanel('social') });
      break;
    case 'mystery':
      options.push({ label: '🌑 Ask about the Shadow Realm', action: () => {
        say({ who: npc.name, lines: ['It is east, past the fire. Bring friends.', 'Or do not. It makes no difference to what waits there.'] });
      } });
      break;
    default: break;
  }
  options.push({ label: 'Goodbye', action: () => {} });

  const line = npc.def.greeting;
  const extra = npc.def.lines?.length ? [npc.def.lines[Math.floor(Math.random() * npc.def.lines.length)]] : [];
  say({ who: `${npc.name} — ${npc.role}`, lines: [line, ...extra], options });
}
