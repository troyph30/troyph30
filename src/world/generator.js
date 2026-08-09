// ============================================================================
//  ZONE GENERATOR
// ============================================================================
//  Deterministic per-zone terrain, props, collision and spawn points. The output
//  is consumed by World; nothing here knows about the player.
// ============================================================================

import { TILE } from './tiles.js';
import { RNG, makeNoise2D } from '../core/rng.js';
import { getZone, OPPOSITE } from '../data/zones.js';
import { NPCS, VILLAGERS } from '../data/npcs.js';
import { hashStr } from '../core/util.js';

export const TILE_TYPES = [
  'grass', 'grassdark', 'lush', 'dirt', 'path', 'sand', 'stone', 'stonedark',
  'cave', 'snow', 'ice', 'ash', 'void', 'planks', 'water', 'lava',
];
export const T = {};
TILE_TYPES.forEach((n, i) => { T[n] = i; });

const SOLID = new Set([T.water, T.lava]);

/** How far inside the map a traveller lands after stepping through a portal. */
export const ARRIVAL_INSET = 7;

/** Tile a player arrives on when entering from `side`. Shared with game.js so
 *  the generator can guarantee that exact spot is standable. */
export function arrivalTile(side, W, H) {
  const cx = Math.floor(W / 2), cy = Math.floor(H / 2);
  switch (side) {
    case 'west': return { x: ARRIVAL_INSET, y: cy };
    case 'east': return { x: W - 1 - ARRIVAL_INSET, y: cy };
    case 'north': return { x: cx, y: ARRIVAL_INSET };
    case 'south': return { x: cx, y: H - 1 - ARRIVAL_INSET };
    default: return { x: cx, y: cy };
  }
}
export const HAZARD = { [T.lava]: 12 };

const BIOME_BASE = {
  village: { base: T.grass, alt: [T.grassdark, T.lush], road: T.path, foliage: 'forest' },
  forest:  { base: T.grass, alt: [T.grassdark, T.lush, T.dirt], road: T.dirt, foliage: 'forest' },
  valley:  { base: T.grassdark, alt: [T.grass, T.dirt, T.sand], road: T.dirt, foliage: 'autumn' },
  cave:    { base: T.cave, alt: [T.stonedark, T.stone], road: T.stone, foliage: 'dead' },
  volcano: { base: T.ash, alt: [T.stonedark, T.stone], road: T.stone, foliage: 'ember' },
  frozen:  { base: T.snow, alt: [T.ice, T.snow], road: T.ice, foliage: 'frost' },
  shadow:  { base: T.void, alt: [T.stonedark, T.void], road: T.stonedark, foliage: 'shadow' },
  arena:   { base: T.sand, alt: [T.dirt, T.sand], road: T.stone, foliage: 'forest' },
};

/**
 * @typedef {{type:string,x:number,y:number,r:number,solid:boolean,sprite:object,
 *            interact?:object, sway?:number}} Prop
 */

export function generateZone(zoneId) {
  const zd = getZone(zoneId);
  const seed = `bulltoshi:${zoneId}`;
  const rng = new RNG(seed);
  const noise = makeNoise2D(hashStr(seed));
  const W = zd.w, H = zd.h;
  const biome = BIOME_BASE[zd.biome] || BIOME_BASE.forest;

  const tiles = new Uint8Array(W * H);
  const solid = new Uint8Array(W * H);
  const props = [];
  const interactables = [];
  const spawnPoints = [];
  const portals = [];

  const at = (x, y) => y * W + x;
  const set = (x, y, t) => { if (x >= 0 && y >= 0 && x < W && y < H) tiles[at(x, y)] = t; };
  const get = (x, y) => (x >= 0 && y >= 0 && x < W && y < H ? tiles[at(x, y)] : biome.base);

  // ---- terrain ------------------------------------------------------------
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const n = noise(x * 0.08, y * 0.08);
      const n2 = noise(x * 0.22 + 40, y * 0.22 - 20);
      let t = biome.base;
      if (n > 0.30) t = biome.alt[0];
      else if (n < -0.34) t = biome.alt[1] ?? biome.base;
      if (n2 > 0.58 && biome.alt[2] != null) t = biome.alt[2];
      tiles[at(x, y)] = t;
    }
  }

  // water / lava bodies
  if (zd.biome === 'forest' || zd.biome === 'valley' || zd.biome === 'village') {
    carveBlob(tiles, W, H, rng, T.water, zd.biome === 'village' ? 1 : 2, 5, 9);
  }
  if (zd.biome === 'volcano') carveBlob(tiles, W, H, rng, T.lava, 5, 4, 8);
  if (zd.biome === 'frozen') carveBlob(tiles, W, H, rng, T.ice, 4, 5, 10);
  if (zd.biome === 'shadow') carveBlob(tiles, W, H, rng, T.stonedark, 5, 6, 12);

  // ---- cave walls: solid border mass with carved caverns -------------------
  if (zd.biome === 'cave') {
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const n = noise(x * 0.11, y * 0.11);
      const edge = Math.min(x, y, W - 1 - x, H - 1 - y);
      if (n > 0.28 || edge < 3) { solid[at(x, y)] = 1; tiles[at(x, y)] = T.stonedark; }
    }
    // guarantee the middle is walkable
    floodClear(solid, tiles, W, H, Math.floor(W / 2), Math.floor(H / 2), T.cave);
  }

  // ---- roads --------------------------------------------------------------
  const cx = Math.floor(W / 2), cy = Math.floor(H / 2);
  if (zd.biome !== 'cave') {
    drawRoad(set, cx, 4, cx, H - 5, biome.road, 3);
    drawRoad(set, 4, cy, W - 5, cy, biome.road, 3);
  }

  // ---- structural content -------------------------------------------------
  if (zoneId === 'bull_village') buildVillage({ zd, W, H, set, get, props, interactables, rng, solid, at });
  else if (zoneId === 'bulltoshi_arena') buildArena({ zd, W, H, set, props, interactables, rng, solid, at });
  else scatterWilds({ zd, W, H, tiles, solid, at, props, interactables, rng, noise, biome });

  // ---- map borders (impassable frame) --------------------------------------
  for (let x = 0; x < W; x++) { solid[at(x, 0)] = 1; solid[at(x, H - 1)] = 1; }
  for (let y = 0; y < H; y++) { solid[at(0, y)] = 1; solid[at(W - 1, y)] = 1; }

  // ---- portals ------------------------------------------------------------
  //  Every portal needs two guaranteed-clear spots: the doorway itself, and the
  //  place a traveller lands after using it. Both are recorded here and carved
  //  out AFTER props become collision — carving first let trees fill it back in,
  //  which is exactly how a player ends up walled in on arrival.
  const mustBeClear = [];
  for (const ex of zd.exits || []) {
    const p = { to: ex.to, side: ex.side, w: 4 * TILE, h: 4 * TILE };
    if (ex.side === 'east') { p.x = (W - 2) * TILE; p.y = cy * TILE; }
    else if (ex.side === 'west') { p.x = 2 * TILE; p.y = cy * TILE; }
    else if (ex.side === 'north') { p.x = cx * TILE; p.y = 2 * TILE; }
    else { p.x = cx * TILE; p.y = (H - 2) * TILE; }
    portals.push(p);
    props.push({ type: 'portal', x: p.x, y: p.y + 8, r: 16, solid: false, variant: ex.to });

    // Arriving THROUGH this zone's portal on side S lands at arrivalTile(S):
    // game.js enters with fromSide = OPPOSITE[departing portal's side], which
    // is this side. Getting this backwards carved the wrong end of the map.
    const doorway = { x: Math.floor(p.x / TILE), y: Math.floor(p.y / TILE) };
    const landing = arrivalTile(ex.side, W, H);
    mustBeClear.push({ ...doorway, r: 3 }, { ...landing, r: 4 });
    // and a walkable corridor joining them, so you can always get back out
    const steps = Math.max(Math.abs(landing.x - doorway.x), Math.abs(landing.y - doorway.y));
    for (let i = 0; i <= steps; i++) {
      const t = steps ? i / steps : 0;
      mustBeClear.push({
        x: Math.round(doorway.x + (landing.x - doorway.x) * t),
        y: Math.round(doorway.y + (landing.y - doorway.y) * t),
        r: 2,
      });
    }
  }

  // Keep all four landings clear regardless of which exits exist — quest travel
  // can drop a player in on any side, and an empty clearing costs nothing.
  for (const side of ['west', 'east', 'north', 'south']) {
    mustBeClear.push({ ...arrivalTile(side, W, H), r: 4 });
  }

  // Also protect the zone's authored spawn point, for the same reason.
  if (zd.spawn) mustBeClear.push({ x: zd.spawn.x, y: zd.spawn.y, r: 4 });

  // drop props standing in any protected spot before they can become collision
  const blocksClearing = (p) => mustBeClear.some((c) => {
    const pr = (p.cr ?? p.r * 0.6) / TILE;
    return Math.hypot(p.x / TILE - c.x, p.y / TILE - c.y) < c.r + pr;
  });
  for (let i = props.length - 1; i >= 0; i--) {
    const pr = props[i];
    if (pr.solid && pr.type !== 'building' && blocksClearing(pr)) props.splice(i, 1);
  }

  // ---- solid from terrain --------------------------------------------------
  for (let i = 0; i < tiles.length; i++) if (SOLID.has(tiles[i])) solid[i] = 1;
  // props contribute collision
  for (const p of props) if (p.solid) markSolidCircle(solid, W, H, p.x, p.y, p.cr ?? p.r * 0.6);

  // ---- carve the protected spots LAST, so nothing can re-block them ---------
  for (const c of mustBeClear) {
    for (let dy = -c.r; dy <= c.r; dy++) {
      for (let dx = -c.r; dx <= c.r; dx++) {
        if (dx * dx + dy * dy > c.r * c.r) continue;
        const X = c.x + dx, Y = c.y + dy;
        if (X < 1 || Y < 1 || X >= W - 1 || Y >= H - 1) continue;
        solid[at(X, Y)] = 0;
        if (SOLID.has(tiles[at(X, Y)])) set(X, Y, biome.road);
      }
    }
  }

  // ---- spawn points --------------------------------------------------------
  if (zd.spawns?.length) {
    for (let i = 0; i < 220; i++) {
      const x = rng.int(4, W - 5), y = rng.int(4, H - 5);
      if (solid[at(x, y)]) continue;
      const d = Math.hypot(x - cx, y - cy);
      if (d < 8) continue;
      spawnPoints.push({ x: x * TILE + 8, y: y * TILE + 8 });
    }
  }

  // ---- boss arena ----------------------------------------------------------
  let bossSpot = null;
  if (zd.boss) {
    const bx = Math.floor(W * zd.boss.at.x), by = Math.floor(H * zd.boss.at.y);
    for (let dy = -6; dy <= 6; dy++) for (let dx = -6; dx <= 6; dx++) {
      if (dx * dx + dy * dy > 42) continue;
      const X = bx + dx, Y = by + dy;
      if (X < 1 || Y < 1 || X >= W - 1 || Y >= H - 1) continue;
      solid[at(X, Y)] = 0;
      set(X, Y, zd.biome === 'volcano' ? T.stone : zd.biome === 'shadow' ? T.stonedark : T.dirt);
    }
    bossSpot = { x: bx * TILE + 8, y: by * TILE + 8, id: zd.boss.id, respawn: zd.boss.respawn };
    // ring of markers
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      props.push({
        type: zd.biome === 'shadow' ? 'crystal' : 'rock',
        x: bossSpot.x + Math.cos(a) * 96, y: bossSpot.y + Math.sin(a) * 84,
        r: 8, solid: false, variant: i % 3, size: 0.8,
      });
    }
  }

  // ---- chests --------------------------------------------------------------
  const chestCount = zd.safe ? 1 : 4 + Math.floor(rng.float() * 3);
  for (let i = 0; i < chestCount; i++) {
    for (let tryN = 0; tryN < 60; tryN++) {
      const x = rng.int(3, W - 4), y = rng.int(3, H - 4);
      if (solid[at(x, y)]) continue;
      const roll = rng.float();
      const type = roll > 0.93 ? 'MYTHIC' : roll > 0.75 ? 'GOLDEN' : roll > 0.4 ? 'SILVER' : 'WOODEN';
      interactables.push({
        kind: 'chest', chestType: type, x: x * TILE + 8, y: y * TILE + 8,
        r: 18, opened: false, id: `${zoneId}_chest_${i}`,
      });
      break;
    }
  }

  return {
    id: zoneId, def: zd, w: W, h: H,
    pxW: W * TILE, pxH: H * TILE,
    tiles, solid, props, interactables, spawnPoints, portals, bossSpot,
    foliage: zd.foliage || biome.foliage,
    biome: zd.biome,
    npcs: NPCS.filter((n) => n.zone === zoneId),
    villagers: zoneId === 'bull_village' ? VILLAGERS : [],
  };
}

// ---------------------------------------------------------------------------
//  helpers
// ---------------------------------------------------------------------------

function carveBlob(tiles, W, H, rng, type, count, rMin, rMax) {
  for (let i = 0; i < count; i++) {
    const cx = rng.int(8, W - 9), cy = rng.int(8, H - 9);
    const r = rng.int(rMin, rMax);
    for (let y = cy - r; y <= cy + r; y++) {
      for (let x = cx - r; x <= cx + r; x++) {
        if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) continue;
        const d = Math.hypot(x - cx, (y - cy) * 1.35) + rng.range(-1.2, 1.2);
        if (d <= r) tiles[y * W + x] = type;
      }
    }
  }
}

function drawRoad(set, x0, y0, x1, y1, type, width) {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = Math.round(x0 + (x1 - x0) * t);
    const y = Math.round(y0 + (y1 - y0) * t);
    const hw = Math.floor(width / 2);
    for (let dy = -hw; dy <= hw; dy++) for (let dx = -hw; dx <= hw; dx++) set(x + dx, y + dy, type);
  }
}

function markSolidCircle(solid, W, H, wx, wy, r) {
  const tx = Math.floor(wx / TILE), ty = Math.floor(wy / TILE);
  const tr = Math.max(0, Math.ceil(r / TILE));
  for (let y = ty - tr; y <= ty + tr; y++) {
    for (let x = tx - tr; x <= tx + tr; x++) {
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      solid[y * W + x] = 1;
    }
  }
}

/** Guarantees a connected walkable region around a seed point. */
function floodClear(solid, tiles, W, H, sx, sy, floorType) {
  const stack = [[sx, sy]];
  const seen = new Uint8Array(W * H);
  let cleared = 0;
  while (stack.length && cleared < W * H) {
    const [x, y] = stack.pop();
    if (x < 2 || y < 2 || x >= W - 2 || y >= H - 2) continue;
    const i = y * W + x;
    if (seen[i]) continue;
    seen[i] = 1;
    solid[i] = 0; tiles[i] = floorType; cleared++;
    if (cleared > W * H * 0.42) break;
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (const [dx, dy] of dirs) {
      const nx = x + dx, ny = y + dy;
      if (nx < 2 || ny < 2 || nx >= W - 2 || ny >= H - 2) continue;
      if (!seen[ny * W + nx] && Math.random() < 0.86) stack.push([nx, ny]);
    }
  }
}

// ---------------------------------------------------------------------------
//  Village — hand-authored layout (spec §13)
// ---------------------------------------------------------------------------
function buildVillage({ zd, W, H, set, props, interactables, rng, solid, at }) {
  // plaza
  const px0 = 32, py0 = 31, pw = 10, ph = 8;
  for (let y = py0; y < py0 + ph; y++) for (let x = px0; x < px0 + pw; x++) set(x, y, T.stone);
  drawRoad(set, 36, 8, 36, H - 8, T.path, 2);
  drawRoad(set, 8, 34, W - 8, 34, T.path, 2);
  drawRoad(set, 20, 24, 56, 24, T.path, 2);
  drawRoad(set, 20, 44, 56, 44, T.path, 2);

  // fountain at plaza centre
  for (let y = 33; y <= 36; y++) for (let x = 35; x <= 38; x++) set(x, y, T.water);
  props.push({ type: 'fountain', x: 36.5 * TILE + 8, y: 36 * TILE + 8, r: 22, cr: 24, solid: true });

  // buildings behind each service NPC
  const BUILDINGS = [
    { npc: 'blacksmith', kind: 'forge', w: 5, h: 3 },
    { npc: 'merchant', kind: 'shop', w: 5, h: 3 },
    { npc: 'questmaster', kind: 'hall', w: 6, h: 4 },
    { npc: 'healer', kind: 'temple', w: 4, h: 3 },
    { npc: 'banker', kind: 'bank', w: 5, h: 4 },
    { npc: 'innkeeper', kind: 'inn', w: 6, h: 4 },
    { npc: 'guildmaster', kind: 'hall', w: 5, h: 4 },
    { npc: 'trainer', kind: 'stall', w: 3, h: 2 },
  ];
  for (const b of BUILDINGS) {
    const npc = NPCS.find((n) => n.id === b.npc);
    if (!npc) continue;
    const bx = npc.tile.x, by = npc.tile.y - 2.2;
    props.push({
      type: 'building', kind: b.kind, tw: b.w, th: b.h,
      x: bx * TILE + 8, y: by * TILE + 8, r: (b.w * TILE) / 2, cr: (b.w * TILE) / 2,
      solid: true, service: npc.service,
    });
    for (let dy = -b.h; dy <= 0; dy++) {
      for (let dx = -Math.floor(b.w / 2); dx <= Math.floor(b.w / 2); dx++) {
        const X = Math.round(bx + dx), Y = Math.round(by + dy);
        if (X > 0 && Y > 0 && X < W && Y < H) solid[at(X, Y)] = 1;
      }
    }
    // doorstep
    set(Math.round(bx), Math.round(by) + 1, T.planks);
  }

  // campfire + torches + signs
  props.push({ type: 'campfire', x: 33 * TILE, y: 39 * TILE, r: 10, cr: 8, solid: true, animated: true });
  for (const [tx, ty] of [[30, 30], [43, 30], [30, 40], [43, 40], [36, 20], [36, 50], [16, 34], [58, 34]]) {
    props.push({ type: 'torch', x: tx * TILE + 8, y: ty * TILE + 8, r: 5, cr: 4, solid: true, animated: true });
  }
  props.push({ type: 'sign', x: 36 * TILE + 8, y: 26 * TILE, r: 7, cr: 6, solid: true, text: 'BULL VILLAGE — safe zone' });
  props.push({ type: 'sign', x: 62 * TILE, y: 34 * TILE - 10, r: 7, cr: 6, solid: true, text: 'EAST → PIXEL FOREST' });
  props.push({ type: 'sign', x: 36 * TILE + 26, y: 14 * TILE, r: 7, cr: 6, solid: true, text: 'NORTH → ARENA · PVP' });

  // quest board
  interactables.push({ kind: 'board', x: 44 * TILE, y: 30 * TILE, r: 22, id: 'quest_board' });
  props.push({ type: 'board', x: 44 * TILE, y: 30 * TILE, r: 10, cr: 9, solid: true });

  // fences + decorative greenery
  for (let x = 10; x < W - 10; x += 1) {
    if (Math.abs(x - 36) < 3) continue;
    if (x % 2 === 0) {
      props.push({ type: 'fence', x: x * TILE + 8, y: 18 * TILE, r: 8, cr: 7, solid: true });
      props.push({ type: 'fence', x: x * TILE + 8, y: 50 * TILE, r: 8, cr: 7, solid: true });
    }
  }
  for (let i = 0; i < 190; i++) {
    const x = rng.int(3, W - 4), y = rng.int(3, H - 4);
    const i2 = at(x, y);
    if (solid[i2]) continue;
    const dToPlaza = Math.hypot(x - 36, y - 34);
    if (dToPlaza < 9) continue;
    const roll = rng.float();
    if (roll < 0.45) props.push({ type: 'tree', x: x * TILE + 8, y: y * TILE + 8, r: 22, cr: 6, solid: true, size: rng.range(1.0, 1.45), variant: rng.int(0, 5), sway: rng.float() * 6 });
    else if (roll < 0.62) props.push({ type: 'bush', x: x * TILE + 8, y: y * TILE + 8, r: 9, cr: 5, solid: false, variant: rng.int(0, 3) });
    else if (roll < 0.8) props.push({ type: 'flower', x: x * TILE + 8, y: y * TILE + 8, r: 3, solid: false, variant: rng.int(0, 4) });
    else props.push({ type: 'rock', x: x * TILE + 8, y: y * TILE + 8, r: 8, cr: 6, solid: true, size: rng.range(0.6, 1), variant: rng.int(0, 3) });
  }
}

function buildArena({ zd, W, H, set, props, interactables, rng, solid, at }) {
  const cx = Math.floor(W / 2), cy = Math.floor(H / 2);
  const R = 18;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const d = Math.hypot(x - cx, (y - cy) * 1.1);
    if (d < R) set(x, y, T.sand);
    else if (d < R + 2) { set(x, y, T.stone); solid[at(x, y)] = 1; }
    else set(x, y, T.stonedark);
  }
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2;
    props.push({ type: 'torch', x: (cx + Math.cos(a) * (R + 1)) * TILE, y: (cy + Math.sin(a) * (R + 1) * 1.05) * TILE, r: 5, cr: 4, solid: true, animated: true });
  }
  interactables.push({ kind: 'duel', x: cx * TILE, y: (cy + 6) * TILE, r: 26, id: 'duel_pad' });
}

function scatterWilds({ zd, W, H, tiles, solid, at, props, interactables, rng, noise, biome }) {
  const density = zd.density ?? 0.6;
  const foliage = zd.foliage || biome.foliage;
  const count = Math.floor(W * H * 0.085 * density);
  const isCave = zd.biome === 'cave';
  const isFrozen = zd.biome === 'frozen';
  const isVolcano = zd.biome === 'volcano';
  const isShadow = zd.biome === 'shadow';

  for (let i = 0; i < count; i++) {
    const x = rng.int(2, W - 3), y = rng.int(2, H - 3);
    const idx = at(x, y);
    if (solid[idx]) continue;
    const wx = x * TILE + 8, wy = y * TILE + 8;
    const clump = noise(x * 0.13, y * 0.13);
    const roll = rng.float();

    if (isCave) {
      if (roll < 0.5) props.push({ type: 'rock', x: wx, y: wy, r: 10, cr: 7, solid: true, size: rng.range(0.8, 1.4), variant: rng.int(0, 3), tone: 'dark' });
      else if (roll < 0.72) props.push({ type: 'crystal', x: wx, y: wy, r: 8, cr: 6, solid: true, size: rng.range(0.7, 1.3), color: '#8de8ff' });
      else if (roll < 0.86) props.push({ type: 'ore', x: wx, y: wy, r: 9, cr: 7, solid: true, ore: rng.pick(['iron', 'crystal']) });
      else props.push({ type: 'deadtree', x: wx, y: wy, r: 10, cr: 5, solid: true, variant: rng.int(0, 3) });
    } else if (isVolcano) {
      if (roll < 0.45) props.push({ type: 'rock', x: wx, y: wy, r: 10, cr: 7, solid: true, size: rng.range(0.7, 1.3), variant: rng.int(0, 3), tone: 'dark' });
      else if (roll < 0.7) props.push({ type: 'deadtree', x: wx, y: wy, r: 12, cr: 5, solid: true, variant: rng.int(0, 3) });
      else if (roll < 0.85) props.push({ type: 'ore', x: wx, y: wy, r: 9, cr: 7, solid: true, ore: 'ember' });
      else props.push({ type: 'crystal', x: wx, y: wy, r: 8, cr: 6, solid: true, size: 0.9, color: '#ff7a34' });
    } else if (isFrozen) {
      if (roll < 0.5) props.push({ type: 'pine', x: wx, y: wy, r: 13, cr: 6, solid: true, size: rng.range(0.8, 1.3), variant: rng.int(0, 3), foliage: 'frost' });
      else if (roll < 0.75) props.push({ type: 'rock', x: wx, y: wy, r: 9, cr: 6, solid: true, size: rng.range(0.6, 1.1), variant: rng.int(0, 3) });
      else props.push({ type: 'crystal', x: wx, y: wy, r: 8, cr: 6, solid: true, size: rng.range(0.6, 1.1), color: '#c2dae1' });
    } else if (isShadow) {
      if (roll < 0.4) props.push({ type: 'deadtree', x: wx, y: wy, r: 12, cr: 5, solid: true, variant: rng.int(0, 3) });
      else if (roll < 0.7) props.push({ type: 'crystal', x: wx, y: wy, r: 9, cr: 6, solid: true, size: rng.range(0.8, 1.5), color: '#9a5cff' });
      else props.push({ type: 'rock', x: wx, y: wy, r: 10, cr: 7, solid: true, size: rng.range(0.7, 1.2), variant: rng.int(0, 3), tone: 'dark' });
    } else {
      // forest / valley
      const treeChance = 0.34 + clump * 0.36;
      if (roll < treeChance) {
        props.push({
          type: rng.bool(0.18) ? 'pine' : 'tree', x: wx, y: wy,
          r: 22, cr: 6, solid: true, size: rng.range(0.85, 1.5),
          variant: rng.int(0, 5), foliage, sway: rng.float() * 6,
        });
      } else if (roll < treeChance + 0.16) props.push({ type: 'bush', x: wx, y: wy, r: 9, cr: 5, solid: false, variant: rng.int(0, 3), foliage });
      else if (roll < treeChance + 0.3) props.push({ type: 'flower', x: wx, y: wy, r: 3, solid: false, variant: rng.int(0, 4) });
      else if (roll < treeChance + 0.42) props.push({ type: 'rock', x: wx, y: wy, r: 9, cr: 6, solid: true, size: rng.range(0.5, 1.1), variant: rng.int(0, 3) });
      else if (roll < treeChance + 0.5) props.push({ type: 'stump', x: wx, y: wy, r: 7, cr: 5, solid: true, variant: rng.int(0, 2) });
      else if (roll < treeChance + 0.56) props.push({ type: 'ore', x: wx, y: wy, r: 9, cr: 7, solid: true, ore: 'iron' });
    }
  }

  // gatherable nodes get an interaction handle
  for (const p of props) {
    if (p.type === 'ore') interactables.push({ kind: 'gather', node: 'ore', x: p.x, y: p.y, r: 26, prop: p, id: `${zd.id}_ore_${Math.round(p.x)}_${Math.round(p.y)}`, drops: p.ore === 'ember' ? 'm_ember' : p.ore === 'crystal' ? 'm_crystal' : 'm_iron' });
    else if (p.type === 'tree' && Math.random() < 0.25) interactables.push({ kind: 'gather', node: 'tree', x: p.x, y: p.y, r: 26, prop: p, id: `${zd.id}_tree_${Math.round(p.x)}_${Math.round(p.y)}`, drops: 'm_wood' });
  }
}

export { TILE };
