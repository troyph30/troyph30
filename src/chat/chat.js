// ============================================================================
//  CHAT — world / area / party channels, log panel and in-world bubbles.
// ============================================================================

import { bus, EV } from '../core/events.js';
import { cleanText, escapeHtml, hhmm } from '../core/util.js';
import { drawPortrait } from '../player/spritegen.js';
import { audio } from '../audio/audio.js';

const CHANNELS = ['WORLD', 'AREA', 'PARTY', 'SYSTEM'];
const MAX_LINES = 220;

export class Chat {
  constructor() {
    this.messages = [];
    this.channel = 'WORLD';
    this.collapsed = false;
    this.el = {};
    this.game = null;
    this.avatarCache = new Map();
    this.blocked = new Set();
    this.unread = 0;
  }

  mount(game) {
    this.game = game;
    this.el.root = document.getElementById('chat');
    this.el.log = document.getElementById('chat-log');
    this.el.form = document.getElementById('chat-form');
    this.el.input = document.getElementById('chat-input');
    this.el.tabs = document.getElementById('chat-tabs');
    this.el.open = document.getElementById('chat-open');

    this.el.form.addEventListener('submit', (e) => {
      e.preventDefault();
      this.submit();
    });
    this.el.input.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { this.el.input.blur(); this.el.input.value = ''; }
      e.stopPropagation();
    });
    this.el.tabs.addEventListener('click', (e) => {
      const b = e.target.closest('.ctab');
      if (!b) return;
      if (b.id === 'chat-collapse') { this.toggleCollapse(); return; }
      this.setChannel(b.dataset.ch);
    });
    this.el.open.addEventListener('click', () => { this.show(); });

    bus.on(EV.CHAT, (m) => this.receive(m));
    bus.on(EV.TOAST, ({ text, kind }) => { if (kind === 'system') this.system(text); });

    this.system('Welcome to BULLTOSHI PIXEL. Press ENTER to chat.');
    bus.on(EV.NET_STATE, ({ connected, mode, fallback, players }) => {
      if (!connected) { this.system('Disconnected from the server — other players are simulated for now.'); return; }
      if (mode === 'ws') this.system(`Connected to the live server${players ? ` — ${players} player(s) online` : ''}.`);
      else if (fallback) this.system('Server unreachable — playing with simulated players.');
    });
    return this;
  }

  show() {
    this.el.root.classList.remove('hidden');
    this.el.open.classList.add('hidden');
    this.collapsed = false;
    this.el.root.classList.remove('collapsed');
  }
  hide() {
    this.el.root.classList.add('hidden');
    this.el.open.classList.remove('hidden');
  }
  toggleCollapse() {
    this.collapsed = !this.collapsed;
    this.el.root.classList.toggle('collapsed', this.collapsed);
    document.getElementById('chat-collapse').textContent = this.collapsed ? '▴' : '▾';
  }

  focus() {
    this.show();
    this.el.input.focus();
  }
  get focused() { return document.activeElement === this.el.input; }

  setChannel(ch) {
    if (!CHANNELS.includes(ch)) return;
    this.channel = ch;
    for (const b of this.el.tabs.querySelectorAll('.ctab')) {
      b.classList.toggle('active', b.dataset.ch === ch);
    }
    this.render();
  }

  submit() {
    const raw = this.el.input.value;
    const text = cleanText(raw, 140);
    this.el.input.value = '';
    this.el.input.blur();
    if (!text) return;

    if (text.startsWith('/')) { this.command(text); return; }

    const player = this.game.player;
    const msg = {
      id: 'local', name: player.name, channel: this.channel === 'SYSTEM' ? 'WORLD' : this.channel,
      text, ts: Date.now(), self: true,
    };
    this.push(msg);
    player.say(text);
    this.game.net.chat(msg.channel, text, player);
    bus.emit(EV.CHAT, { ...msg, remote: false });
  }

  command(text) {
    const [cmd, ...rest] = text.slice(1).split(' ');
    const arg = rest.join(' ');
    switch (cmd.toLowerCase()) {
      case 'help':
        this.system('Commands: /w <name> <msg>, /party, /leave, /who, /time, /emote <name>, /clear');
        break;
      case 'w': case 'whisper': {
        const [who, ...m] = rest;
        if (!who || !m.length) { this.system('Usage: /w <name> <message>'); break; }
        this.push({ id: 'local', name: `to ${who}`, channel: 'PARTY', text: m.join(' '), ts: Date.now(), self: true, whisper: true });
        this.system(`Whisper sent to ${who}.`);
        break;
      }
      case 'who': {
        const list = this.game.remotePlayers.map((r) => `${r.name} (${r.level})`).join(', ');
        this.system(list ? `Nearby: ${list}` : 'Nobody else is in this zone.');
        break;
      }
      case 'party':
        this.system(`Party: ${this.game.party.length ? this.game.party.map((p) => p.name).join(', ') : 'empty — click a player to invite.'}`);
        break;
      case 'leave':
        this.game.party.length = 0;
        this.system('You left the party.');
        break;
      case 'time':
        this.system(`Local time ${this.game.dayNight.clock} — ${this.game.dayNight.phase.label}. Weather: ${this.game.weather.current.name}.`);
        break;
      case 'emote':
        this.game.doEmote(arg || 'wave');
        break;
      case 'clear':
        this.messages.length = 0; this.render();
        break;
      default:
        this.system(`Unknown command: /${cmd}`);
    }
  }

  system(text) {
    this.push({ id: 'system', name: 'SYSTEM', channel: 'SYSTEM', text, ts: Date.now(), system: true });
  }

  receive(m) {
    if (m.self || !m.remote) return;      // local messages are pushed directly
    if (this.blocked.has(m.id)) return;
    this.push(m);
    // make the speaker's character say it out loud in the world
    const rp = this.game?.remotePlayers.find((r) => r.pid === m.id);
    if (rp) rp.say(m.text);
    audio.sfx('ui', { gain: 0.35 });
  }

  push(m) {
    this.messages.push(m);
    if (this.messages.length > MAX_LINES) this.messages.shift();
    if (this.channel === m.channel || this.channel === 'SYSTEM') this.appendLine(m);
    else this.render();
  }

  avatarFor(m) {
    if (m.system) return null;
    let c = this.avatarCache.get(m.id);
    if (c) return c;
    let app = null;
    if (m.self) app = this.game?.player?.appearance;
    else {
      const rp = this.game?.remotePlayers.find((r) => r.pid === m.id);
      app = rp?.appearance || this.game?.net.remotes.get(m.id)?.appearance;
    }
    if (!app) return null;
    c = document.createElement('canvas');
    c.width = 16; c.height = 16;
    drawPortrait(c, app, { scale: 1 });
    this.avatarCache.set(m.id, c);
    return c;
  }

  appendLine(m) {
    const log = this.el.log;
    const atBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 24;
    const div = document.createElement('div');
    div.className = `ln ch-${m.channel}`;
    const time = hhmm(new Date(m.ts));
    const who = m.system ? '' : `<span class="who ${m.self ? 'me' : ''}">${escapeHtml(m.name)}:</span> `;
    div.innerHTML = `<span class="ts">${time}</span>${who}<span class="tx">${escapeHtml(m.text)}</span>`;
    const av = this.avatarFor(m);
    if (av) div.insertBefore(av, div.childNodes[1]);
    log.appendChild(div);
    while (log.childElementCount > MAX_LINES) log.removeChild(log.firstChild);
    if (atBottom) log.scrollTop = log.scrollHeight;
  }

  render() {
    const log = this.el.log;
    log.innerHTML = '';
    const list = this.channel === 'SYSTEM'
      ? this.messages
      : this.messages.filter((m) => m.channel === this.channel || m.system);
    for (const m of list.slice(-80)) this.appendLine(m);
    log.scrollTop = log.scrollHeight;
  }

  block(id) { this.blocked.add(id); this.system('Player blocked. You will not see their messages.'); }
  unblock(id) { this.blocked.delete(id); }

  toJSON() { return { blocked: [...this.blocked] }; }
  load(d) { this.blocked = new Set(d?.blocked || []); return this; }
}

export const chat = new Chat();
