# 🐂 Bulltoshi TamaPet

**"Your Bull. Your Pet. Your Journey."**

Turn your Bulltoshi into a virtual pet. Upload your Bull. Give it a name. Raise it.

A free, offline-friendly, retro virtual-pet game that runs entirely in the browser.

> **No wallet. No accounts. No backend. No tokens. Nothing to sign.**
> Your NFT image is read, resized and stored **on your device only** — it is never uploaded anywhere.

---

## Quick start

```bash
npm install     # install dependencies
npm run dev     # http://localhost:5173
npm run build   # production build -> dist/
npm run preview # serve the production build locally
```

No environment variables. No API keys. No paid services. `dist/` is a plain static site.

---

## Folder structure

```
.
├── index.html                  # App shell + <title> + meta
├── package.json
├── vite.config.ts
├── tsconfig.json / tsconfig.app.json / tsconfig.node.json
├── vercel.json                 # Vercel static-SPA config
├── netlify.toml                # Netlify static-SPA config
├── public/
│   ├── favicon.svg             # Original pixel-bull icon
│   └── fonts/
│       ├── press-start-2p-latin.woff2   # Self-hosted pixel font (OFL 1.1)
│       └── OFL.txt                      # Font licence
└── src/
    ├── main.tsx                # React entry + ErrorBoundary
    ├── App.tsx                 # Screen flow, modals, global settings
    ├── audio/
    │   └── sound.ts            # Web Audio synth: all SFX + music loop
    ├── game/                   # Pure, testable game logic (no React)
    │   ├── types.ts            # SaveData, Stats, Mood, LifeStage, items…
    │   ├── constants.ts        # Decay rates, XP/coin tables, copy strings
    │   ├── engine.ts           # Time progression, moods, levels, streaks
    │   ├── storage.ts          # localStorage load/save/repair, export/import
    │   ├── image.ts            # Client-side image validation + downscaling
    │   ├── items.ts            # Inventory / shop item definitions
    │   ├── achievements.ts     # Achievement definitions + unlock checks
    │   ├── locations.ts        # The world map: home / school / park, and where things stand
    │   └── events.ts           # Random events + idle chatter lines
    ├── pet/                    # The living-pet animation system
    │   ├── rig.ts              # One-time artwork analysis (subject, head, eyes, cutout)
    │   ├── chibi.ts            # Rebuilds the NFT as a chibi 8-bit sprite
    │   ├── animation.ts        # State machine + per-frame Pose maths
    │   └── PetRenderer.tsx     # Canvas renderer that deforms the artwork
    ├── hooks/
    │   └── useGame.ts          # The one place game state is mutated
    ├── components/
    │   ├── DeviceShell.tsx     # The physical case every screen renders inside
    │   ├── Room.tsx            # Pastel pixel scenes: bedroom, kitchen, bathroom, playroom, school, park
    │   ├── BathScene.tsx       # The tub, shower, water and foam for CLEAN
    │   ├── Icon.tsx            # Hand-plotted 12x12 pixel icon set (no emoji)
    │   ├── BootScreen.tsx      # Power-on self test
    │   ├── Landing.tsx         # The unit, powered on and empty
    │   ├── UploadScreen.tsx    # Drag & drop / file picker + preview
    │   ├── NameScreen.tsx      # Naming step
    │   ├── Device.tsx          # The handheld: HUD, stage, stats, buttons
    │   ├── PetStage.tsx        # Pet rendering, animations, particles
    │   ├── StatBars.tsx        # Segmented stat meters
    │   ├── MiniGame.tsx        # "Coin Rush" mini-game
    │   ├── MenuModal.tsx       # Status / rename / inventory / shop / …
    │   ├── Modal.tsx           # Accessible modal with focus trap
    │   ├── Toasts.tsx, Logo.tsx, ErrorBoundary.tsx
    └── styles/
        └── global.css          # Whole design system (no CSS framework)
```

---

## What's in the game

| System | Details |
| --- | --- |
| **Stats** | Hunger, Energy, Happiness, Hygiene (0–100), drifting in real time |
| **Actions** | Feed (free hay or inventory food), Play (mini-game), Clean, Sleep/Wake |
| **World** | Travel between Home, School and Park — the scene, the walking range and the keys all change |
| **School** | STUDY replaces FEED: Intelligence + XP up, Energy down twice as fast. A teacher bull watches from her desk |
| **Park** | Wide grass to roam, a higher PLAY jump, and friend bulls that wander in for 30 seconds |
| **Moods** | Ecstatic, Happy, Normal, Bored, Sad, Sick, Sleepy — derived from stats |
| **Life stages** | Baby Bull → Young Bull → Bull → Legendary Bull (size + aura change, art never does) |
| **Progression** | XP, levels, Bull Coins, 12 achievements, daily bonus, day streak |
| **Mini-game** | Coin Rush: tap coins and gems, dodge bombs, 20 seconds |
| **Inventory** | Apple, Carrot, Treat, Golden Apple, Energy Drink, Soap, Toy Ball + shop |
| **Animation** | 12-state character rig: idle behaviours, blinking, chewing, hops, stretches, moping, shivering |
| **Life** | Idle speech bubbles, random events, dirt overlay, night mode, particles |
| **Offline** | Stats progress while you're away — gently, and floored so a pet is never lost |
| **Backup** | Export / import your pet as a JSON file |

**Bull Coins are an in-game currency only.** They are not crypto, cannot be bought, and have no
value outside this game.

---

## Where game state is stored

Everything lives in **one `localStorage` key**: `bulltoshi-tamapet:save:v1`.

The save is a single JSON object (`SaveData` in `src/game/types.ts`) holding the pet name, the
image data URL, creation time, `lastUpdated` timestamp, the four stats, sleeping flag, current
location, intelligence, XP, level, coins, inventory, achievements, counters, streak/last-login
date, and settings.

- **Writes:** every player action saves immediately; passive stat drift is throttled to one write
  per 15s, plus a write when the tab is hidden or closed (`visibilitychange` / `pagehide`).
- **Offline progression:** on load, `catchUpOffline()` compares `lastUpdated` to now and applies
  decay at **55% rate**, capped at **16 effective hours** and floored at **12** per stat. A month
  away leaves a hungry, sad bull — never a dead one. Sleeping pets recover energy while away.
- **Robustness:** unreadable JSON is discarded with a friendly message; partially-invalid saves are
  repaired field-by-field (`normaliseSave`) rather than thrown away; future-dated timestamps are
  clamped; a save written before the world existed simply comes back home with 0 intelligence. If `localStorage` is unavailable (private mode, blocked cookies) the game still runs for
  the session and says so. If the quota is full, the save is retried without the image, and the
  player is told.
- **Reset** requires a confirmation screen. **Export/Import** (Menu → Settings) writes/reads a
  `bulltoshi-tamapet-<name>.json` file so a browser-data wipe doesn't cost you your bull.

There is no database, no account, no server call, and no analytics anywhere in this app.

---

## How image upload works

**The uploaded NFT image is the character. It is never redrawn, reinterpreted, regenerated or
substituted.**

1. The file is picked or dropped — **`<input type="file">` only, no network involved**.
2. Type and size are validated (PNG/JPG/WEBP, ≤10MB, non-empty).
3. `FileReader` → data URL. The image is decoded once **only to verify it opens and to read its
   dimensions and transparency** — a throwaway canvas is used for that inspection and its output is
   discarded.
4. That original data URL — byte-for-byte the file you chose — is what gets stored in the save and
   rendered as the pet. No resizing, no re-encoding, no filtering, no colour changes.
5. The only exception is storage capacity: before saving, the app test-writes the image to
   `localStorage`. If (and only if) the browser rejects it, progressively smaller **lossless PNG**
   copies (1600 → 1024 → 768 → 512 → 320px, aspect preserved) are tried, and the player is told a
   smaller copy was kept. If nothing fits, the pet is saved without art and says so.

At display time the pet is rendered with `object-fit: contain` inside a square stage, so **portrait,
landscape, tiny and huge images all fit without distortion**. Images with an opaque background get a
frame drawn *around* them with `outline`/`box-shadow` (never affecting the image box); transparent
PNGs are shown as-is. Small pixel-art sources get `image-rendering: pixelated` so they stay crisp
instead of blurry.

All "pet mode" life — bobbing, chomping, jumping, sleeping, moping, dirt, aura, particles, night
mode — is CSS transforms and separate overlay layers. **No CSS filter ever recolours, dims or
desaturates the artwork itself.**

You can swap the picture later in **Menu → Settings → Change Picture**.

---

## The pet and its world

Two display systems sit on top of the same save:

**8-Bit Pet (`src/pet/chibi.ts`, on by default).** Your NFT is recomposed as a chibi pixel sprite:
the subject is split at the head line and rebuilt at chibi proportions on a 28×30 grid, each cell
sampled by *dominant colour* (not average, which turns pixel art to mud), reduced to a 10-colour
palette taken from your own artwork, outlined, then given big black eyes with highlights and a
small smile. Horns, hats, markings and colour scheme survive; the detail does not — that's the
point. It is **a display style, not an edit**: the original file stays byte-identical in the save,
and Menu → Settings → 8-Bit Pet switches back to the untouched artwork at any time.

**Scenes (`src/components/Room.tsx`).** The Bull lives in a pastel pixel world drawn as SVG on a
64×54 grid with `crispEdges`. At home the scene follows what it's doing — kitchen to eat, bathroom
to wash, playroom to play, bedroom otherwise, with night falling over the whole room when it
sleeps. The bath is a full scene: the shower swings in, the tub fills, foam builds, the Bull
scrubs and shakes off, then it all drains.

**Placement (`src/game/locations.ts`).** The grid is stretched to fill the stage exactly
(`preserveAspectRatio="none"`), so a point in the artwork always lands on the same stage
percentage:

```
x% = svgX / 64 * 100          y% = (54 - svgY) / 54 * 100
```

That one rule is what lets the Bull stand on the rug, climb onto the mattress, meet a friend on
the grass, or hold a book beside a desk on every screen size — the stage's aspect ratio only
varies between about 1.17 and 1.29 against the 1.185 the grid is drawn at, so the stretch stays
under 9% and the pixel art still reads as square.

Each location declares where the Bull stands, how far it may wander, and (at home) where the bed
is. Travelling fades the screen down, swaps the scene at the darkest point and fades back up. Idle
wandering picks a new spot inside the location's bounds every few seconds — every 3–7s in the park,
every 8–16s in a classroom — and the Bull walks there over 1.6s.

**Sleeping.** Press SLEEP at home and the Bull walks to the bed over 0.5s, tips onto its side,
shrinks into the mattress and has a purple blanket drawn over its legs; the Zs drift up from over
its body. Waking walks it back to the middle of the rug, standing. Asleep anywhere without a bed,
it just curls up where it stands.

**Other characters.** The teacher is a static pixel bull with glasses, drawn straight into the
classroom art. Park friends are the same sprite in a random coat, spawned by the heartbeat with a
5% chance per second and gone after 30 seconds — they live in React state only and are never
saved. While one is around, PLAY becomes FRIEND: both bulls bounce together and Happiness jumps 26
points instead of opening the mini-game.

The schoolbook the Bull carries is drawn **over** the stage as its own sprite, tracking the Bull's
walk. As with everything else here, the uploaded artwork is never altered.

---

## Design

The interface is **one physical object**, not a set of pages. Every screen — empty unit, cartridge
load, naming, the game itself — renders inside the same `DeviceShell`, and the case never changes
size between them, so it reads as something you're holding.

Three rules keep it coherent:

1. **The case is plastic.** Flat colour, mechanical bevels, hard inner corners, a moulding seam, four
   bezel screws, a drilled speaker grille, a silkscreened brand plate. No floating cards, no glass,
   no decorative gradients — the only gradients left are physical lighting (bezel, LED, backlight
   falloff).
2. **The screen is a window into a room.** The LCD shows a pastel pixel world; the HUD and meters
   float over it on a soft bar so the room stays readable underneath. (The device shipped
   monochrome first — the colour world replaced it once the pet moved into rooms.)
3. **Colour on the case is printed.** Silkscreen inks in small amounts: a vermillion accent, brass
   for currency and XP, and one muted chip under each key so the four actions are distinguishable
   without turning the deck into a rainbow.

**No emoji anywhere.** All icons are hand-plotted 12×12 pixel grids in `Icon.tsx`, rendered as
run-length SVG rects that inherit `currentColor`. Emoji render differently on every platform and
make a bespoke device look like a web page.

Typography is the pixel face for all chrome and a monospace for prose, kept small and dense. Body
copy sits at 10–11px rather than the oversized text a landing page would use — this is an
instrument panel, not a pitch.

---

## How the pet animates

A flat PNG has no bones, so the pet is **rigged at runtime** rather than simply moved around.

**1. Analysis (`src/pet/rig.ts`, once per image).** The artwork is decoded to a working canvas and
measured: the subject's bounding box, where the head ends, where the jaw starts, and — via a
symmetric-contrast search — where the eyes are. It also flood-fills the background from the four
corners so the pet can stand *in* the device screen instead of inside a coloured rectangle.
Connectivity-based, so a colour that also appears inside the character is safe, and the mask is
discarded unless a real subject survives it.

**2. State machine (`src/pet/animation.ts`).** Twelve states — IDLE, FEED, EAT, PLAY, SLEEP, WAKE,
CLEAN, HAPPY, SAD, HUNGRY, SICK, LEVEL_UP. Actions queue (FEED → EAT → HAPPY) and always fall back
to the state implied by the pet's stats, so it can't get stuck.

Resting states layer an **idle behaviour** on top, picked from a weighted registry
(`IDLE_BEHAVIOURS`): settle, look around, double-take, sniff, ear-flick, weight-shift, head-tilt,
stretch, hop, shake-off, yawn, droop, perk-up. Each is a single object with a weight, a duration
range, an optional `when` gate (yawning only when tired) and an `apply(pose, ctx)` function — so
**adding a new behaviour is one entry in that array**, with no changes anywhere else. Resting states
also carry a tempo: a hungry bull fidgets every 1.4s, a sad one every 4s.

The goal is the illusion, not the mechanism, so the motion is deliberately restrained: amplitudes
are small, timing is asymmetric (lids close faster than they open, inhale is quicker than exhale),
pauses are real, and a layer of value noise means nothing is ever perfectly periodic or perfectly
still. Blinks vary in length and depth, occasionally doubling, and slow down when energy is low.

**3. Rendering (`src/pet/PetRenderer.tsx`).** Each frame the artwork is cut into 26 horizontal
bands, and **every band gets its own offset and scale**, so the character genuinely deforms:

| Motion | How it's produced |
| --- | --- |
| Breathing | Chest bands expand; a monotonic y-map keeps bands flush (no seams) |
| Head turn / look | Bands above the head line shift sideways, weighted toward the crown |
| Chewing | The jaw band stretches downwards in a 4-cycle rhythm while the head bobs |
| Lean / mope | Progressive horizontal shear that increases toward the top |
| Hop, squash & stretch | Body scale inverted against vertical offset |
| Shake-off (clean) | A travelling sine wave down the body, phase-shifted per band |
| Blink | Eyelids painted over the detected eye boxes in a colour sampled from just above them |
| Shiver (sick) | High-frequency per-band jitter |

Whole-image translate/rotate/scale is used **only as secondary motion** on top of that.

**The uploaded artwork is never modified.** The rig reads pixels; it never writes back to the save,
and no CSS filter recolours the image. Mood and night-time are conveyed by the screen *around* the
pet. Turn off **Menu → Settings → Cut Out Background** to see the file exactly as uploaded, frame
and all.

**Performance.** The rig runs once per image and is cached. The loop is capped at 40fps, uses ~26
`drawImage` calls per frame on a ≤384px source, and stops entirely when the tab is hidden, when the
mini-game covers the pet, or when Reduced Motion is on (a single static frame is drawn instead).
Measured 59–60fps on emulated iPhone SE, Pixel 7 and desktop.

**Honest limitations.**

- A flat image can't be separated into true limbs. There is no arm, leg or ear layer — the rig gives
  the head, jaw and body independent movement, and everything else moves as part of the body.
- Eye detection is heuristic. It looks for a symmetric pair of similarly-coloured regions that
  contrast with the face, sits them in the middle band of the head, and requires matching size,
  height and colour. It works on all six test artworks, but on very busy or asymmetric art it will
  **decline rather than guess** — then the pet simply doesn't blink and everything else still works.
- Background cut-out needs a reasonably flat background. Photographic or gradient backgrounds are
  kept as-is (with a frame) rather than half-erased.
- If any of this fails, the renderer falls back to the original `<img>` with the CSS animations that
  preceded this system, so the pet is never lost.

---

## How sound works

All audio is **generated at runtime with the Web Audio API** — there are no audio files in this
repo, and nothing copyrighted is used.

- `src/audio/sound.ts` holds a small synth: each effect (`click`, `feed`, `eat`, `clean`, `bubble`,
  `sleep`, `wake`, `levelup`, `coin`, `error`, `notify`, `boot`, …) is a list of oscillator tones
  with frequency glides and gain envelopes.
- The `AudioContext` is created **lazily and only after a real user gesture** (`sound.unlock()` is
  wired to the first `pointerdown`/`keydown`), so autoplay policies are never violated and no
  console warnings appear. If audio is unavailable entirely, every call is a no-op and the game
  plays on.
- The mini-game uses `playPitched()` so the blip rises with your combo.
- **Music** is an optional sparse four-bar loop scheduled against the audio clock (not `setInterval`
  timing) so it doesn't drift. **Sound effects default ON, music defaults OFF.**
- Toggle sound from the device footer, and both from **Menu → Settings**. Preferences persist.

---

## Accessibility & responsiveness

- Mobile-first layout; the device fills a phone screen and centres on desktop/tablet. No horizontal
  scrolling at 320px. Safe-area insets are respected on notched phones.
- All controls are real `<button>`s with ≥44px touch targets, visible focus rings, and labels.
- Stat meters use `role="meter"` with `aria-valuenow`, and low stats are flagged with colour **and**
  text, never colour alone.
- Modals trap focus, close on Escape, and restore focus on exit.
- `prefers-reduced-motion` is honoured, plus an in-game Reduced Motion toggle and a Scanlines
  toggle.

---

## Deploying

### Vercel

1. Push this repo to GitHub.
2. **Vercel → Add New → Project → Import** the repo.
3. Framework preset: **Vite** (auto-detected). Build command `npm run build`, output directory
   `dist`. `vercel.json` already sets this plus SPA rewrites and asset caching.
4. Deploy. No environment variables are needed.

Or from the CLI:

```bash
npm i -g vercel
vercel        # preview deploy
vercel --prod # production deploy
```

### Netlify

1. **Netlify → Add new site → Import an existing project** and pick the repo.
2. `netlify.toml` sets build command `npm run build`, publish directory `dist`, and the SPA
   redirect. Deploy.

Or from the CLI:

```bash
npm i -g netlify-cli
npm run build
netlify deploy --prod --dir=dist
```

Any other static host (GitHub Pages, Cloudflare Pages, S3) works too — just serve `dist/` and route
unknown paths to `index.html`.

---

## Adding optional Solana wallet verification later

The game is deliberately built so that wallet code is **additive and removable**. Nothing in
`src/game/` or `src/hooks/useGame.ts` knows what a wallet is, and the pet's appearance comes from
the uploaded image, not from any API. A placeholder button already lives in **Menu → Settings →
Bulltoshi Ownership**.

If you ever want it:

1. Install the wallet adapter:
   ```bash
   npm i @solana/wallet-adapter-react @solana/wallet-adapter-react-ui \
         @solana/wallet-adapter-wallets @solana/web3.js
   ```
2. Wrap `<App />` in `ConnectionProvider` / `WalletProvider` / `WalletModalProvider` in
   `src/main.tsx`. Keep the providers optional — the app must still render if they're removed.
3. Replace the disabled button in `MenuModal.tsx` with a `<WalletMultiButton />`, still inside
   Settings so it can never block play.
4. Verify ownership **read-only**: after connect, fetch the wallet's token accounts
   (`getParsedTokenAccountsByOwner`) or ask an indexer (Helius/Metaplex DAS) whether it holds a mint
   from the Bulltoshi collection, then store a `verified: true` flag in the save and show a badge.
5. If you want proof of control rather than just a connection, use `signMessage` with a plain,
   human-readable string — a wallet **signature**, never a transaction.

Non-negotiables to keep: never gate gameplay behind a wallet, never request a transaction or
approval, never ask for a seed phrase, and keep the connect step opt-in and inside Settings.

---

## Tech

React 18 + Vite 5 + TypeScript (strict). No CSS framework, no state library, no backend, no
tracking — three runtime dependencies in total (`react`, `react-dom`, and the Vite React plugin at
build time).

## Credits & legal

Original game, artwork, UI and sound. **Not affiliated with, endorsed by, or derived from any
existing virtual-pet brand** — no third-party logos, characters, sprites or sound effects are used.
The pixel typeface is *Press Start 2P* by CodeMan38, self-hosted under the
[SIL Open Font License 1.1](public/fonts/OFL.txt).
