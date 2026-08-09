# Bulltoshi Pixel — realtime server

The piece that makes other players *real*. Without it the game still runs: the client falls back to
a local simulation, and everyone plays a believable but private world. With it, the people in your
village are actually other people.

~340 lines, one dependency (`ws`), no database.

---

## Run it locally

```bash
cd server
npm install
npm start            # listens on :8090
```

Then point the client at it — one line in `src/config.js`:

```js
multiplayerUrl: 'ws://localhost:8090',
```

Open the game in two different browsers (or a normal window and a private one — they need separate
`localStorage`) and you will see each other walk and talk.

Check it is alive at `http://localhost:8090/health`.

---

## Deploy it

Any host that runs a Node process and allows WebSockets works. The server reads `PORT` from the
environment, which is what every platform below sets for you.

### Render (free tier, simplest)

1. Push this repo to GitHub.
2. Render → **New → Blueprint** → pick the repo. It reads `server/render.yaml`.
3. Copy the service URL, e.g. `https://bulltoshi-pixel-server.onrender.com`.
4. In `src/config.js` set:
   ```js
   multiplayerUrl: 'wss://bulltoshi-pixel-server.onrender.com',
   ```
   Note **`wss://`**, not `https://` and not `ws://`.

The free instance sleeps after ~15 minutes idle and takes ~30–50s to wake. That is handled: while it
is asleep the client falls back to the local simulation instead of hanging, and says so in chat.

### Railway / Fly.io / a VPS

A `Dockerfile` is included. Root directory `server`, start command `npm start`, expose the port from
`$PORT`.

---

## Configuration

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `8090` | Set automatically by most hosts |
| `MAX_PLAYERS` | `200` | Connections are refused above this with `server_full` |

---

## Protocol

JSON frames, `{ t: type, d: payload }`, matching `WebSocketTransport` in
`src/multiplayer/net.js` — the client needed no protocol changes to talk to it.

**Client → server**

| `t` | Meaning |
|---|---|
| `hello` | Identity + first position. Sent once on connect. |
| `state` | Position/facing/animation, ~8x per second. |
| `chat` | `{ channel, text }`. `WORLD` reaches everyone, `AREA` only the same zone. |
| `emote` | `{ icon }`, shown above the character. |
| `ping` | Answered with `pong`. |

**Server → client**

| `t` | Meaning |
|---|---|
| `welcome` | Your assigned id and the current headcount. |
| `join` | Someone appeared in your zone (carries their NFT so you can build their character). |
| `state` | Someone in your zone moved. |
| `leave` | Someone left your zone or disconnected. |
| `chat` | A message, with the sender's name filled in **by the server**. |

Players only receive traffic from their own zone, so a busy village costs nothing to someone
questing in the Shadow Realm.

---

## What it enforces

This is a relay, not a simulation — but a relay still has to be defensive:

- **Identity.** Your name and id come from your connection, never from your message. A client that
  sends `{ name: 'SOMEONE_ELSE' }` is relabelled with its own name. Verified in the test suite.
- **Rate limits.** ~10 state frames/sec and 8 chat messages per 10s per connection; excess is
  dropped, and chat spam gets a private warning rather than a disconnect.
- **Payload cap.** 16 KB per frame; a normal state frame is ~300 bytes.
- **Sanitising.** Control characters stripped, names capped at 14 chars, messages at 140, NFT
  metadata reduced to the appearance fields only.
- **Zone validation.** Unknown zone names are ignored rather than creating phantom rooms.
- **Idle reaping.** Connections silent for 90s are closed, so suspended phone tabs do not linger.
- **Capacity.** Refuses connections past `MAX_PLAYERS` instead of degrading for everyone.

---

## Making it authoritative

Today combat, loot, XP and coins are still resolved by each client, and the server relays the
result. That is fine for playing with friends; it is **not** fine the moment anything has value,
because a modified client can claim anything.

To close that, move these to the server, in this order:

1. **Combat resolution** — the server owns enemy HP and decides whether a swing connects.
2. **Loot and currency** — drops roll here, not on the client.
3. **XP and levels** — derived from server-side kills.
4. **Saves** — swap `LocalStorageAdapter` for `RemoteAdapter` (`src/core/storage.js`) so progress
   lives with the server that validated it.
5. **Identity** — a wallet signature challenge, so an account is provably its owner's.

The client already routes every one of these through a seam (`combat.js`, `loot.js`, `SaveAdapter`,
`NFTProvider`), so this is additive work rather than a rewrite.
