// ============================================================================
//  NETWORKING
// ============================================================================
//  The game talks to `net` (a NetClient). NetClient talks to a Transport.
//
//    NetClient  ->  Transport  ->  [ MockTransport | WebSocketTransport ]
//
//  MockTransport runs a believable local population so every multiplayer system
//  (presence, chat, bubbles, profiles, parties) is exercised with no backend.
//  Swapping in WebSocketTransport changes nothing above this file.
//
//  SECURITY NOTE: with a real server, positions/damage/loot must be validated
//  server-side. Nothing here should ever be treated as authoritative.
// ============================================================================

import { bus, EV } from '../core/events.js';
import { RNG, rand } from '../core/rng.js';
import { BOT_NAMES, randomBotNFT } from '../nft/demo.js';
import { appearanceFromNFT, applyPower } from '../nft/traits.js';
import { POWER_LIST } from '../data/powers.js';
import { TITLES } from '../data/quests.js';
import { cleanText, uid } from '../core/util.js';
import { TILE } from '../world/tiles.js';

export class Transport {
  constructor() { this.handlers = new Map(); }
  on(type, fn) {
    if (!this.handlers.has(type)) this.handlers.set(type, new Set());
    this.handlers.get(type).add(fn);
    return () => this.handlers.get(type).delete(fn);
  }
  emit(type, payload) {
    const s = this.handlers.get(type);
    if (s) for (const fn of s) fn(payload);
  }
  async connect() { throw new Error('not implemented'); }
  send() {}
  update() {}
  close() {}
}

// ---------------------------------------------------------------------------
//  Mock transport — locally simulated players
// ---------------------------------------------------------------------------
const CHATTER = [
  'anyone doing the bear boss?', 'yeah come to forest', 'selling rare sword',
  'lf party for cave', 'gm', 'this weather is brutal', 'wts frost shard 200c',
  'where is the blacksmith', 'north of the fountain', 'just hit lvl {lvl} lets go',
  'that mythic chest was empty smh', 'the shadow realm is no joke',
  'anyone seen the mystery npc at night?', 'my nft finally has horns lol',
  'wtb pixel crystal paying well', 'bear king phase 3 is rough',
  'nice cape', 'ty', 'first legendary drop!!', 'brb daily reward',
  'arena in 5?', 'inv me', 'ez', 'gg', 'who else is grinding tonight',
];

export class MockTransport extends Transport {
  constructor({ count = 10 } = {}) {
    super();
    this.count = count;
    this.bots = [];
    this.time = 0;
    this.world = null;
    this.localZone = 'bull_village';
  }

  async connect(local) {
    const rng = new RNG('bots-' + (local?.name || 'x'));
    const names = rng.shuffle([...BOT_NAMES]).slice(0, this.count);
    this.bots = names.map((name, i) => {
      const nft = randomBotNFT(rng, i);
      const power = rng.pick(POWER_LIST).id;
      const app = applyPower(appearanceFromNFT(nft), power);
      const lvl = rng.int(3, 45);
      return {
        id: 'bot_' + name.toLowerCase(),
        name,
        level: lvl,
        title: rng.bool(0.45) ? rng.pick(TITLES) : '',
        power, nft, appearance: app,
        zone: rng.pick(['bull_village', 'bull_village', 'pixel_forest', 'bear_valley', 'bulltoshi_arena']),
        x: 0, y: 0, dir: 'down', state: 'idle', hpPct: 1,
        _tx: 0, _ty: 0, _think: rng.range(0, 3), _chat: rng.range(8, 60),
        _speed: rng.range(26, 42), _placed: false, _fight: 0,
      };
    });
    this.emit('open', { id: 'local', mode: 'mock' });
    for (const b of this.bots) this.emit('join', this._snap(b));
    return true;
  }

  bindWorld(world) { this.world = world; }

  _snap(b) {
    return {
      id: b.id, name: b.name, level: b.level, title: b.title, power: b.power,
      nft: b.nft, appearance: b.appearance, zone: b.zone,
      x: b.x, y: b.y, dir: b.dir, state: b.state, hpPct: b.hpPct,
    };
  }

  send(type, payload) {
    if (type === 'state') {
      this.localZone = payload.zone;
      this.localPos = payload;
    } else if (type === 'chat') {
      // a couple of bots occasionally react to what the player says
      if (Math.random() < 0.45) {
        const here = this.bots.filter((b) => b.zone === this.localZone);
        if (here.length) {
          const b = rand.pick(here);
          setTimeout(() => {
            const reply = rand.pick(['gg', 'lol', 'fr', 'nice', 'agreed', 'wp', 'o7', '+1', 'same']);
            this.emit('chat', { id: b.id, name: b.name, channel: payload.channel, text: reply, ts: Date.now() });
            b._say = reply;
          }, rand.range(700, 2600));
        }
      }
    }
  }

  update(dt) {
    if (!this.world?.zone) return;
    this.time += dt;
    const z = this.world.zone;

    for (const b of this.bots) {
      // place bots that just became relevant to the current zone
      if (b.zone === z.id && !b._placed) {
        const p = this.world.randomSpawnPoint(rand, null, 0) || this.world.randomWalkable(rand);
        b.x = p.x; b.y = p.y;
        b._tx = b.x; b._ty = b.y;
        b._placed = true;
        this.emit('join', this._snap(b));
      }
      if (b.zone !== z.id) { b._placed = false; continue; }

      b._think -= dt;
      if (b._think <= 0) {
        b._think = rand.range(1.5, 5);
        const roll = Math.random();
        if (roll < 0.12) {
          // wander to another zone occasionally
          const dests = ['bull_village', 'pixel_forest', 'bear_valley', 'bulltoshi_arena'];
          b.zone = rand.pick(dests);
          if (b.zone !== z.id) { this.emit('leave', { id: b.id }); b._placed = false; continue; }
        } else if (roll < 0.22) {
          b._fight = rand.range(1.5, 4);
        } else {
          const a = rand.range(0, Math.PI * 2), r = rand.range(40, 220);
          b._tx = Math.max(TILE * 2, Math.min(z.pxW - TILE * 2, b.x + Math.cos(a) * r));
          b._ty = Math.max(TILE * 2, Math.min(z.pxH - TILE * 2, b.y + Math.sin(a) * r));
        }
      }

      if (b._fight > 0) {
        b._fight -= dt;
        b.state = Math.floor(this.time * 3) % 2 ? 'attack' : 'idle';
        b.hpPct = Math.max(0.35, b.hpPct - dt * 0.05);
      } else {
        b.hpPct = Math.min(1, b.hpPct + dt * 0.08);
        const dx = b._tx - b.x, dy = b._ty - b.y;
        const len = Math.hypot(dx, dy);
        if (len > 5) {
          const nx = b.x + (dx / len) * b._speed * dt;
          const ny = b.y + (dy / len) * b._speed * dt;
          if (!this.world.isSolidAt(nx, b.y + 4)) b.x = nx;
          else b._tx = b.x;
          if (!this.world.isSolidAt(b.x, ny + 4)) b.y = ny;
          else b._ty = b.y;
          b.dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
          b.state = 'walk';
        } else b.state = 'idle';
      }

      b._chat -= dt;
      if (b._chat <= 0) {
        b._chat = rand.range(20, 90);
        if (Math.random() < 0.7) {
          const text = rand.pick(CHATTER).replace('{lvl}', String(b.level));
          this.emit('chat', { id: b.id, name: b.name, channel: Math.random() < 0.7 ? 'WORLD' : 'AREA', text, ts: Date.now() });
          this.emit('state', { ...this._snap(b), say: text });
          continue;
        }
      }
      this.emit('state', this._snap(b));
    }
  }

  close() { this.bots.length = 0; }
}

// ---------------------------------------------------------------------------
//  WebSocket transport — drop-in for a real realtime server
// ---------------------------------------------------------------------------
export class WebSocketTransport extends Transport {
  constructor(url) { super(); this.url = url; this.ws = null; this.queue = []; }

  async connect(local) {
    return new Promise((resolve, reject) => {
      try { this.ws = new WebSocket(this.url); } catch (e) { reject(e); return; }
      this.ws.onopen = () => {
        this.send('hello', local);
        for (const m of this.queue) this.ws.send(m);
        this.queue.length = 0;
        this.emit('open', { mode: 'ws' });
        resolve(true);
      };
      this.ws.onerror = (e) => { this.emit('error', e); reject(e); };
      this.ws.onclose = () => this.emit('close', {});
      this.ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          this.emit(msg.t, msg.d);
        } catch { /* ignore malformed frames */ }
      };
    });
  }

  send(type, payload) {
    const raw = JSON.stringify({ t: type, d: payload });
    if (this.ws && this.ws.readyState === 1) this.ws.send(raw);
    else if (this.queue.length < 40) this.queue.push(raw);
  }

  close() { this.ws?.close(); }
}

// ---------------------------------------------------------------------------
//  NetClient
// ---------------------------------------------------------------------------
export class NetClient {
  constructor() {
    this.transport = null;
    this.mode = 'offline';
    this.remotes = new Map();      // id -> snapshot
    this.onJoin = null;
    this.onLeave = null;
    this.onState = null;
    this.sendTimer = 0;
    this.sendRate = 1 / 8;
    this.connected = false;
    this.localId = uid('me');
  }

  /** Wires a transport's events into this client. Called for every transport we
   *  install, including the fallback — omitting it there is what silently
   *  produced an empty, disconnected world when the server was asleep. */
  _bind(transport) {
    transport.on('join', (s) => { this.remotes.set(s.id, s); this.onJoin?.(s); });
    transport.on('leave', (s) => { this.remotes.delete(s.id); this.onLeave?.(s.id); });
    transport.on('state', (s) => { this.remotes.set(s.id, { ...(this.remotes.get(s.id) || {}), ...s }); this.onState?.(s); });
    transport.on('chat', (m) => {
      bus.emit(EV.CHAT, {
        id: m.id, name: cleanText(m.name, 24), channel: m.channel || 'WORLD',
        text: cleanText(m.text, 140), ts: m.ts || Date.now(), remote: true,
      });
    });
    transport.on('welcome', (d) => {
      if (transport !== this.transport) return;
      this.serverId = d?.id || null;
      bus.emit(EV.NET_STATE, { connected: true, mode: this.mode, players: d?.players });
    });
    transport.on('error', (d) => console.warn('[net] server error', d));
    transport.on('close', () => {
      // A transport we have already replaced must not report on the live one.
      if (transport !== this.transport) return;
      this.connected = false;
      bus.emit(EV.NET_STATE, { connected: false, mode: this.mode });
    });
  }

  async connect({ mode = 'mock', url = null, local = {}, botCount = 10 } = {}) {
    this.disconnect();
    const useWs = mode === 'ws' && !!url;
    const transport = useWs ? new WebSocketTransport(url) : new MockTransport({ count: botCount });
    this.transport = transport;
    this.mode = useWs ? 'ws' : 'mock';
    this._bind(transport);

    try {
      await transport.connect(local);
      this.connected = true;
      bus.emit(EV.NET_STATE, { connected: true, mode: this.mode });
      return true;
    } catch (e) {
      if (!useWs) throw e;
      console.warn('[net] server unreachable, falling back to the local simulation', e);
      // Detach the dead socket first, so its close event cannot clobber the
      // state of the transport that replaces it.
      try { transport.close(); } catch { /* already gone */ }
      const fallback = new MockTransport({ count: botCount });
      this.transport = fallback;
      this.mode = 'mock';
      this._bind(fallback);
      await fallback.connect(local);
      this.connected = true;
      bus.emit(EV.NET_STATE, { connected: true, mode: 'mock', fallback: true });
      return true;
    }
  }

  bindWorld(world) { this.transport?.bindWorld?.(world); }

  disconnect() {
    this.transport?.close();
    this.transport = null;
    this.remotes.clear();
    this.connected = false;
  }

  update(dt, localState) {
    if (!this.transport) return;
    this.transport.update?.(dt);
    this.sendTimer -= dt;
    if (this.sendTimer <= 0 && localState) {
      this.sendTimer = this.sendRate;
      this.transport.send('state', localState);
    }
  }

  chat(channel, text, local) {
    this.transport?.send('chat', { channel, text, name: local.name, id: this.localId, ts: Date.now() });
  }

  emote(icon, local) {
    this.transport?.send('emote', { icon, id: this.localId, name: local.name });
  }

  /** Snapshots for players currently in the given zone. */
  inZone(zoneId) {
    const out = [];
    for (const s of this.remotes.values()) if (s.zone === zoneId) out.push(s);
    return out;
  }
}

export const net = new NetClient();
