// ============================================================================
//  BULLTOSHI PIXEL — realtime server
// ============================================================================
//  A presence + chat relay. Clients connect over WebSocket, publish their own
//  position a few times a second, and receive everyone else who shares their
//  zone. Speaks exactly the protocol WebSocketTransport already expects, so the
//  client needed no protocol work to use it.
//
//  Scope, stated honestly: this relays player state, it does not simulate the
//  world. Combat, loot and levels still resolve on each client, so this is not
//  yet an authoritative server — see "Making it authoritative" in the README for
//  what has to move here before anything of value depends on it.
//
//  What it does enforce: identity (a client cannot claim another connection's
//  id), payload size, message rate, name/text sanitising and a room cap.
// ============================================================================

import { createServer } from 'node:http';
import { WebSocketServer } from 'ws';

const PORT = process.env.PORT || 8090;
const MAX_PLAYERS = Number(process.env.MAX_PLAYERS || 200);
const MAX_PAYLOAD = 16 * 1024;          // a state frame is ~300 bytes
const STATE_HZ = 10;                    // per-client inbound state budget
const CHAT_PER_10S = 8;
const IDLE_TIMEOUT_MS = 90_000;

const VALID_ZONES = new Set([
  'bull_village', 'pixel_forest', 'bear_valley', 'dark_cave',
  'volcanic_lands', 'frozen_lands', 'shadow_realm', 'bulltoshi_arena',
]);
const CHANNELS = new Set(['WORLD', 'AREA', 'PARTY']);

// ---------------------------------------------------------------------------
//  helpers
// ---------------------------------------------------------------------------
const clean = (v, max) => String(v ?? '')
  .replace(/[\x00-\x1f\x7f]/g, '')
  .slice(0, max)
  .trim();

const num = (v, lo, hi, dflt = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : dflt;
};

let seq = 0;
const newId = () => `p${(++seq).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** @type {Map<string, {ws:WebSocket, id:string, snap:object, lastSeen:number, budget:object}>} */
const players = new Map();

function publicSnapshot(p) {
  const s = p.snap;
  return {
    id: p.id, name: s.name, level: s.level, title: s.title, power: s.power,
    nft: s.nft, zone: s.zone, x: s.x, y: s.y, dir: s.dir, state: s.state, hpPct: s.hpPct,
  };
}

function send(p, t, d) {
  if (p.ws.readyState !== 1) return;
  try { p.ws.send(JSON.stringify({ t, d })); } catch { /* socket is going away */ }
}

/** Broadcast to everyone except the origin, optionally limited to one zone. */
function broadcast(t, d, { except = null, zone = null } = {}) {
  for (const p of players.values()) {
    if (except && p.id === except) continue;
    if (zone && p.snap.zone !== zone) continue;
    send(p, t, d);
  }
}

// ---------------------------------------------------------------------------
//  http surface (health check + a human-readable status page)
// ---------------------------------------------------------------------------
const http = createServer((req, res) => {
  // Read-only status, so it is safe (and useful) to allow cross-origin reads:
  // the game page and any uptime dashboard live on a different host.
  const CORS = { 'access-control-allow-origin': '*' };
  if (req.method === 'OPTIONS') { res.writeHead(204, CORS); res.end(); return; }
  if (req.url === '/health') {
    res.writeHead(200, { 'content-type': 'application/json', ...CORS });
    res.end(JSON.stringify({ ok: true, players: players.size, uptime: process.uptime() }));
    return;
  }
  const byZone = {};
  for (const p of players.values()) byZone[p.snap.zone] = (byZone[p.snap.zone] || 0) + 1;
  res.writeHead(200, { 'content-type': 'application/json', ...CORS });
  res.end(JSON.stringify({
    service: 'bulltoshi-pixel realtime',
    players: players.size,
    capacity: MAX_PLAYERS,
    zones: byZone,
    uptime: Math.round(process.uptime()),
  }, null, 2));
});

const wss = new WebSocketServer({ server: http, maxPayload: MAX_PAYLOAD });

wss.on('connection', (ws, req) => {
  if (players.size >= MAX_PLAYERS) {
    try { ws.send(JSON.stringify({ t: 'error', d: { reason: 'server_full' } })); } catch { /* ignore */ }
    ws.close(1013, 'server full');
    return;
  }

  const id = newId();
  const player = {
    ws, id, joined: false, lastSeen: Date.now(),
    snap: {
      name: 'BULL', level: 1, title: '', power: 'FIRE', nft: null,
      zone: 'bull_village', x: 0, y: 0, dir: 'down', state: 'idle', hpPct: 1,
    },
    budget: { states: 0, chats: [], windowStart: Date.now() },
  };
  players.set(id, player);

  ws.on('message', (raw) => {
    player.lastSeen = Date.now();
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    if (!msg || typeof msg.t !== 'string') return;
    const d = msg.d || {};

    switch (msg.t) {
      case 'hello': {
        applyIdentity(player, d);
        player.joined = true;
        // the newcomer learns about everyone already here...
        for (const other of players.values()) {
          if (other.id === id || !other.joined) continue;
          send(player, 'join', publicSnapshot(other));
        }
        // ...and everyone here learns about the newcomer
        broadcast('join', publicSnapshot(player), { except: id });
        send(player, 'welcome', { id, players: players.size });
        break;
      }

      case 'state': {
        // rate limit: silently drop anything above the budget
        const now = Date.now();
        if (now - player.budget.windowStart > 1000) {
          player.budget.windowStart = now;
          player.budget.states = 0;
        }
        if (++player.budget.states > STATE_HZ + 4) return;

        const prevZone = player.snap.zone;
        applyState(player, d);
        if (!player.joined) { player.joined = true; broadcast('join', publicSnapshot(player), { except: id }); }

        if (player.snap.zone !== prevZone) {
          // zone change: leave the old room, announce into the new one
          broadcast('leave', { id }, { except: id, zone: prevZone });
          broadcast('join', publicSnapshot(player), { except: id, zone: player.snap.zone });
        }
        broadcast('state', publicSnapshot(player), { except: id, zone: player.snap.zone });
        break;
      }

      case 'chat': {
        const now = Date.now();
        player.budget.chats = player.budget.chats.filter((t) => now - t < 10_000);
        if (player.budget.chats.length >= CHAT_PER_10S) {
          send(player, 'chat', { id: 'system', name: 'SYSTEM', channel: 'WORLD', text: 'You are sending messages too quickly.', ts: now });
          return;
        }
        player.budget.chats.push(now);

        const text = clean(d.text, 140);
        if (!text) return;
        const channel = CHANNELS.has(d.channel) ? d.channel : 'WORLD';
        // The name always comes from the connection, never from the message, so
        // nobody can put words in another player's mouth.
        const out = { id, name: player.snap.name, channel, text, ts: now };
        if (channel === 'AREA') broadcast('chat', out, { except: id, zone: player.snap.zone });
        else broadcast('chat', out, { except: id });
        break;
      }

      case 'emote': {
        broadcast('state', { ...publicSnapshot(player), emote: clean(d.icon, 8) },
          { except: id, zone: player.snap.zone });
        break;
      }

      case 'ping':
        send(player, 'pong', { t: Date.now() });
        break;

      default:
        break;
    }
  });

  const drop = () => {
    if (!players.has(id)) return;
    players.delete(id);
    broadcast('leave', { id });
  };
  ws.on('close', drop);
  ws.on('error', drop);
});

function applyIdentity(p, d) {
  p.snap.name = clean(d.name, 14) || 'BULL';
  p.snap.level = num(d.level, 1, 999, 1);
  p.snap.title = clean(d.title, 24);
  p.snap.power = clean(d.power, 12).toUpperCase() || 'FIRE';
  // NFT is echoed to other clients so they can build the character; keep it
  // small and strip anything that is not part of the appearance contract.
  p.snap.nft = sanitiseNft(d.nft);
  applyState(p, d);
}

function applyState(p, d) {
  if (d.zone && VALID_ZONES.has(d.zone)) p.snap.zone = d.zone;
  p.snap.x = num(d.x, -10_000, 10_000, p.snap.x);
  p.snap.y = num(d.y, -10_000, 10_000, p.snap.y);
  p.snap.dir = ['up', 'down', 'left', 'right'].includes(d.dir) ? d.dir : p.snap.dir;
  p.snap.state = clean(d.state, 12) || p.snap.state;
  p.snap.hpPct = num(d.hpPct, 0, 1, p.snap.hpPct);
  if (d.level != null) p.snap.level = num(d.level, 1, 999, p.snap.level);
  if (d.title != null) p.snap.title = clean(d.title, 24);
}

function sanitiseNft(nft) {
  if (!nft || typeof nft !== 'object') return null;
  const attrs = Array.isArray(nft.attributes) ? nft.attributes.slice(0, 24).map((a) => ({
    trait_type: clean(a?.trait_type, 32),
    value: clean(a?.value, 48),
  })).filter((a) => a.trait_type && a.value) : [];
  return {
    tokenId: clean(nft.tokenId, 32),
    name: clean(nft.name, 48),
    collection: clean(nft.collection, 48),
    attributes: attrs,
  };
}

// drop connections that stopped talking (mobile tab suspended, network gone)
setInterval(() => {
  const now = Date.now();
  for (const p of players.values()) {
    if (now - p.lastSeen > IDLE_TIMEOUT_MS) {
      try { p.ws.close(1000, 'idle'); } catch { /* ignore */ }
      players.delete(p.id);
      broadcast('leave', { id: p.id });
    }
  }
}, 15_000);

http.listen(PORT, () => {
  console.log(`[bulltoshi] realtime server listening on :${PORT}`);
});

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    console.log('[bulltoshi] shutting down');
    for (const p of players.values()) { try { p.ws.close(1001, 'server restarting'); } catch { /* ignore */ } }
    http.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 2000);
  });
}
