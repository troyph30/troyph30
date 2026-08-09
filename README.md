# BULLTOSHI PIXEL

A real, playable pixel-art RPG/MMORPG-style browser game where **your NFT becomes your character** —
not a picture on a card, but an animated pixel body that walks, fights, wears your gear and carries
your power's aura through a living world.

No build step. No dependencies. No art or audio assets to download — every sprite, tile, particle
and sound is generated procedurally at runtime.

> **This is a game. No real money is involved.** Pixel Coins are a number in your browser's local
> storage — they cannot be bought, sold, cashed out or transferred. There is no payment code, no
> in-app purchase and no token anywhere in this project. Wallet support ships **disabled**
> (`enableWallet: false` in `src/config.js`); when switched on it is read-only address lookup only,
> never a signature and never a transaction.

![Bulltoshi Pixel](assets/preview.png)

---

## Run it

```bash
# any static server works; ES modules need http(s), not file://
python3 -m http.server 8080
# then open http://localhost:8080
```

Pick **PLAY DEMO** to play immediately with a sample collection, or **CREATE CHARACTER** to connect a
browser wallet.

Opening `index.html` by double-clicking will not work — browsers block JavaScript modules on
`file://`. The page tells you so instead of showing a black screen.

### One file, no setup at all

`dist/bulltoshi-pixel.html` is the entire game inlined into a single document. **Download it and
double-click it** — no server, no install, and progress still saves. It is the version to hand to
someone whose machine has neither Python nor Node. Rebuild it with
`node build/build-single-file.mjs` (see [`build/`](build/README.md)).

**A downloaded file cannot update itself.** That is the one thing hosting buys you: at a URL,
everybody gets the newest version by refreshing, with nothing to do. So the file makes one optional
request on the title screen — it reads `version.json` from this repo and, if the copy is stale,
shows a banner with a download link. It fails silently offline and the game stays fully playable.
Bump `version.json` when you publish a change; that is what everyone's copy compares against.

### Sharing it

`.github/workflows/pages.yml` publishes the game to GitHub Pages. It runs on merge to `main` and can
also be triggered by hand from the Actions tab, and it enables Pages for you on the first run.

It is not the only option — the game is a plain static site, so **Netlify, Vercel, Cloudflare Pages,
itch.io or any web host works with no build step**. A `netlify.toml` is included: connect the repo in
Netlify, pick a branch, deploy. That route also publishes straight from a feature branch without
merging, which leaves your github.io address alone.

The link preview needs no per-host setup: `og:image` points at the screenshot in this repo rather
than at the deployed site, so the thumbnail resolves the same wherever the game is hosted. The only
upkeep is if that branch is ever deleted — then point the ref at one that still exists.

**Be aware this is a profile repo**, so the GitHub Pages address is your user-level
`https://<user>.github.io/` — merging puts the game there. If you would rather keep that address for
a profile site, move this project into its own repo and it will publish at
`https://<user>.github.io/<repo>/` instead; nothing in the code assumes a base path.

By default the other players are a local simulation, so friends will not see each other. To make
them real, deploy the server in [`/server`](server/README.md) and set one line in `src/config.js`:

```js
multiplayerUrl: 'wss://your-server.onrender.com',
```

That is the whole change. If the server is unreachable or asleep, the client falls back to the
simulation and says so in chat, so the game never fails to start.

---

## The principle

> This isn't an NFT project with a game. It's a pixel game where your NFT becomes your character.

Concretely, that means the NFT is never displayed as the character. It goes through a conversion
pipeline:

```
NFT metadata
   ↓  nft/traits.js      keyword rules, never per-token
traits  →  Appearance    fur, horns, eyes, hair, outfit, hat, cape, weapon, offhand, boots, markings
   ↓  player/spritegen.js
layered pixel drawing    parametric parts posed per animation frame
   ↓  render/pixel.js
outlined + cached frame  4 directions × 13 animation states, baked lazily
```

"Golden Horns" gives you golden horns. "Laser Eyes" gives you laser eyes that fire during attacks.
"Crown" puts a crown on your head. Anything the mapper cannot recognise falls through to a
deterministic stylised build derived from the token id — so the result is *always* a real animated
character, never a pasted image. The raw NFT only ever appears as a small reference chip inside your
profile and inventory.

Equipping a sword puts that sword in your character's hand. Equipping armour changes the body sprite.
Cosmetics (wings, halo, capes, crowns) show up on the character and affect nothing else.

---

## What's in the vertical slice

| | |
|---|---|
| **Creation** | Name, gender, wallet/demo NFT selection, 9 powers, live preview |
| **Materialization** | Particle assembly sequence on first entry |
| **World** | 8 zones — village, forest, valley, cave, volcano, frozen, shadow realm, PvP arena |
| **Movement** | 8-direction, walk/run, collision with terrain, props, buildings; smooth clamped camera |
| **Combat** | Real-time melee/projectile/AoE/dash/chain/storm/meteor, crits, knockback, i-frames, statuses, screen shake |
| **Powers** | 9 elements, each with 4 abilities + a capstone, unique particles, aura and passive |
| **Skill tree** | 11 nodes per power, ranks, ability unlocks, free respec |
| **Progression** | Levels, XP curve, 7 stats, skill points, titles, 18 achievements |
| **Items** | ~60 items, 6 rarities, 7 equipment slots, upgrading to +10 with risk past +3 |
| **Economy** | Pixel coins, rotating shop stock, blacksmith, bank, loot tables, 4 chest tiers |
| **Quests** | Main chain, side, daily, weekly, boss and exploration quests with a live tracker |
| **Bosses** | 3 multi-phase world bosses (Bear King 10k HP, Magma Titan, Void Sovereign) |
| **Multiplayer** | Real shared world via the included server: presence, chat, bubbles, profiles, friends, party, duels — with a local simulation as fallback |
| **World life** | Local-time day/night, 6 weather types, NPCs, wandering villagers, campfires, torches, gathering |
| **UI** | HUD, minimap with fog of war, world map, inventory, skills, quests, shop, forge, daily, emotes, settings |
| **Platform** | Desktop keyboard + mouse, mobile virtual joystick and touch buttons, localStorage save |

---

## Multiplayer

![Three players in Bull Village](assets/multiplayer.png)

Three separate browsers, one server, one village — each character built from that player's own NFT,
each speech bubble a real message. Deploy [`/server`](server/README.md) and set `multiplayerUrl`.

The server is a presence + chat relay: it owns identity (you cannot send chat under someone else's
name), rate limits, payload caps, per-zone rooms and idle reaping. It does **not** yet resolve
combat or loot — see *Making it authoritative* in the server README for what moves there before
anything of value depends on it.

---

## Architecture

```
/src
  main.js            boot, save detection, creation → game handoff
  game.js            orchestrator: entities, systems, render pipeline
  /core              engine loop, camera, input, event bus, RNG, storage, utils
  /render            palette, pixel primitives, bitmap font, particles
  /world             zone generator, tile/prop bakery, world, day-night, weather
  /player            sprite generator, stats
  /entities          entity base, player, enemy, enemy sprites, NPC, remote player
  /combat            damage maths, hit detection, projectiles, statuses
  /abilities         ability executor, skill tree
  /items /inventory /equipment
  /quests /systems   quests, achievements, daily, loot, shop
  /nft /wallet       trait mapper, provider abstraction, demo collection, wallet
  /multiplayer       transports (mock + websocket), net client
  /chat /ui /audio /data
```

Systems communicate through `core/events.js` rather than importing each other, which is why quests,
achievements, audio and UI all react to gameplay without gameplay knowing they exist.

### Swap points

Three abstractions exist specifically so the prototype can become a product without a rewrite:

- **`NFTProvider`** (`nft/provider.js`) — `DemoNFTProvider` / `WalletNFTProvider`. Point
  `WalletNFTProvider` at an indexer endpoint and NFT discovery becomes live. Nothing else changes.
- **`Transport`** (`multiplayer/net.js`) — `MockTransport` simulates a believable local population;
  `WebSocketTransport` talks to the real server in [`/server`](server/README.md), which is written,
  tested and ready to deploy. Falls back to the simulation automatically when the server is down.
- **`SaveAdapter`** (`core/storage.js`) — `LocalStorageAdapter` today, `RemoteAdapter` ready, with a
  versioned migration chain.

### Security posture

The wallet layer is **off by default** and, when enabled, read-only and non-custodial. It calls
exactly three methods — `eth_requestAccounts`, `eth_accounts`, `eth_chainId` — all of which only
read an address. The game never asks for a seed phrase or private key, never stores one, never
requests a signature and never initiates a transaction, so it has no way to move funds. Wallet addresses are not shown to other
players. Client state is authoritative only because this is a single-player-visible prototype — the
places that must be re-validated server-side (loot, coins, levels, damage) are marked in
`storage.js`, `provider.js` and `net.js`.

---

## Controls

**Desktop** — `WASD`/arrows move · `Shift` run · `Space` attack · `1-4` abilities · `H` potion ·
`E` interact · `I` inventory · `K` skills · `Q` quests · `M` map · `P` players · `C` daily ·
`T` emotes · `Enter` chat · `Esc` close

**Mobile** — virtual joystick, attack / dodge / interact buttons, touch-friendly menus.

---

## Extending

Adding content is data-only in most cases:

- **A power** → one entry in `data/powers.js` (abilities are data; `abilities/abilities.js` already
  knows how to execute each `kind`).
- **An enemy or boss** → one entry in `data/enemies.js` with a loot table and, for bosses, phases.
- **A zone** → one entry in `data/zones.js`; the generator builds terrain, props, spawns and portals.
- **An item** → one `def({...})` in `data/items.js`; `visual` decides how it appears on the body.
- **A quest / achievement / daily reward** → `data/quests.js`.

Nothing above requires touching the engine.
