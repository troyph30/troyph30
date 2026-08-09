// ============================================================================
//  WORLD — owns the active zone: terrain, props, collision, interactables.
// ============================================================================

import { makeCanvas } from '../core/engine.js';
import { generateZone, T, TILE_TYPES } from './generator.js';
import {
  TILE, getTile, getTree, getPine, getDeadTree, getRock, getBush, getFlower,
  getStump, getCrystal, getBuilding, getFence, getSign, getChest, getCampfire,
  getTorch, getOre, getPortalArch,
} from './tiles.js';
import { groundShadow, glow, ellipse, px } from '../render/pixel.js';
import { TERRAIN, withAlpha, shade } from '../render/palette.js';
import { getZone } from '../data/zones.js';
import { bus, EV } from '../core/events.js';

export class World {
  constructor() {
    this.zone = null;
    this.terrain = null;
    this.mapImage = null;
    this.explored = new Map();     // zoneId -> Uint8Array fog mask
    this.time = 0;
    this.cache = new Map();        // zoneId -> generated zone (props keep their state)
  }

  load(zoneId) {
    let z = this.cache.get(zoneId);
    if (!z) {
      z = generateZone(zoneId);
      // keep at most 3 generated zones alive; regeneration is deterministic
      if (this.cache.size >= 3) this.cache.delete(this.cache.keys().next().value);
      this.cache.set(zoneId, z);
    }
    this.zone = z;
    this.bakeTerrain();
    this.bakeMapImage();
    if (!this.explored.has(zoneId)) this.explored.set(zoneId, new Uint8Array(z.w * z.h));
    this.sortProps();
    bus.emit(EV.ZONE_ENTER, { zone: zoneId, name: z.def.name, def: z.def });
    return z;
  }

  sortProps() {
    this.zone.props.sort((a, b) => a.y - b.y);
  }

  // ---- terrain ------------------------------------------------------------
  bakeTerrain() {
    const z = this.zone;
    const c = makeCanvas(z.pxW, z.pxH);
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    for (let y = 0; y < z.h; y++) {
      for (let x = 0; x < z.w; x++) {
        const t = z.tiles[y * z.w + x];
        const variant = ((x * 7 + y * 13) % 6);
        ctx.drawImage(getTile(TILE_TYPES[t], variant), x * TILE, y * TILE);
      }
    }
    // soft edge shading where solid terrain meets open ground
    ctx.globalAlpha = 0.25;
    for (let y = 1; y < z.h; y++) {
      for (let x = 0; x < z.w; x++) {
        if (z.solid[y * z.w + x] && !z.solid[(y - 1) * z.w + x]) {
          ctx.fillStyle = '#000000';
          ctx.fillRect(x * TILE, y * TILE - 3, TILE, 3);
        }
      }
    }
    ctx.globalAlpha = 1;
    this.terrain = c;
  }

  bakeMapImage() {
    const z = this.zone;
    const c = makeCanvas(z.w, z.h);
    const ctx = c.getContext('2d');
    const COL = {
      [T.grass]: '#4c6340', [T.grassdark]: '#3a5033', [T.lush]: '#5a7a45',
      [T.dirt]: '#6b563c', [T.path]: '#8a7350', [T.sand]: '#b6a173',
      [T.stone]: '#6a6f78', [T.stonedark]: '#3a3f47', [T.cave]: '#33313c',
      [T.snow]: '#cdd8e0', [T.ice]: '#8fb6c9', [T.ash]: '#4a4340',
      [T.void]: '#241f33', [T.planks]: '#8d6a41', [T.water]: '#3a6b7d', [T.lava]: '#c8452a',
    };
    for (let y = 0; y < z.h; y++) {
      for (let x = 0; x < z.w; x++) {
        const i = y * z.w + x;
        ctx.fillStyle = z.solid[i] && z.tiles[i] !== T.water && z.tiles[i] !== T.lava
          ? '#20242c' : (COL[z.tiles[i]] || '#4c6340');
        ctx.fillRect(x, y, 1, 1);
      }
    }
    ctx.fillStyle = '#2a4030';
    for (const p of z.props) {
      if (p.type === 'tree' || p.type === 'pine') ctx.fillRect(Math.floor(p.x / TILE), Math.floor(p.y / TILE), 1, 1);
    }
    this.mapImage = c;
  }

  // ---- collision ----------------------------------------------------------
  isSolidTile(tx, ty) {
    const z = this.zone;
    if (!z || tx < 0 || ty < 0 || tx >= z.w || ty >= z.h) return true;
    return !!z.solid[ty * z.w + tx];
  }

  isSolidAt(wx, wy) {
    return this.isSolidTile(Math.floor(wx / TILE), Math.floor(wy / TILE));
  }

  tileAt(wx, wy) {
    const z = this.zone;
    const tx = Math.floor(wx / TILE), ty = Math.floor(wy / TILE);
    if (!z || tx < 0 || ty < 0 || tx >= z.w || ty >= z.h) return T.grass;
    return z.tiles[ty * z.w + tx];
  }

  /**
   * Axis-separated movement with a small feet-box, so characters slide along
   * walls instead of sticking to them.
   */
  moveEntity(e, dx, dy, halfW = 5, halfH = 4) {
    const test = (x, y) => (
      this.isSolidAt(x - halfW, y - halfH) || this.isSolidAt(x + halfW, y - halfH) ||
      this.isSolidAt(x - halfW, y + halfH) || this.isSolidAt(x + halfW, y + halfH) ||
      this.isSolidAt(x, y + halfH) || this.isSolidAt(x, y - halfH)
    );
    if (dx) {
      const nx = e.x + dx;
      if (!test(nx, e.y)) e.x = nx;
      else {
        // corner nudge — helps squeezing through doorways
        const step = Math.sign(dx) * Math.min(Math.abs(dx), 1.2);
        if (!test(e.x + step, e.y - 2)) e.y -= 0.6;
        else if (!test(e.x + step, e.y + 2)) e.y += 0.6;
      }
    }
    if (dy) {
      const ny = e.y + dy;
      if (!test(e.x, ny)) e.y = ny;
      else {
        const step = Math.sign(dy) * Math.min(Math.abs(dy), 1.2);
        if (!test(e.x - 2, e.y + step)) e.x -= 0.6;
        else if (!test(e.x + 2, e.y + step)) e.x += 0.6;
      }
    }
    const z = this.zone;
    e.x = Math.max(TILE, Math.min(z.pxW - TILE, e.x));
    e.y = Math.max(TILE, Math.min(z.pxH - TILE, e.y));
  }

  /** Straight-line visibility used by ranged AI. */
  lineOfSight(x0, y0, x1, y1) {
    const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 8);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (this.isSolidAt(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t)) return false;
    }
    return true;
  }

  /** Any walkable tile — used when a zone has no combat spawn table. */
  randomWalkable(rng = Math, tries = 120) {
    const z = this.zone;
    for (let i = 0; i < tries; i++) {
      const x = 3 + Math.floor((rng.float ? rng.float() : Math.random()) * (z.w - 6));
      const y = 3 + Math.floor((rng.float ? rng.float() : Math.random()) * (z.h - 6));
      if (!z.solid[y * z.w + x]) return { x: x * TILE + 8, y: y * TILE + 8 };
    }
    return { x: (z.w / 2) * TILE, y: (z.h / 2) * TILE };
  }

  randomSpawnPoint(rng, awayFrom, minDist = 180) {
    const pts = this.zone.spawnPoints;
    if (!pts.length) return null;
    for (let i = 0; i < 24; i++) {
      const p = pts[Math.floor(rng.float() * pts.length)];
      if (!awayFrom || Math.hypot(p.x - awayFrom.x, p.y - awayFrom.y) > minDist) return p;
    }
    return pts[0];
  }

  // ---- exploration / fog ---------------------------------------------------
  markExplored(x, y, radius = 7) {
    const z = this.zone;
    const mask = this.explored.get(z.id);
    if (!mask) return;
    const tx = Math.floor(x / TILE), ty = Math.floor(y / TILE);
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (dx * dx + dy * dy > radius * radius) continue;
        const X = tx + dx, Y = ty + dy;
        if (X < 0 || Y < 0 || X >= z.w || Y >= z.h) continue;
        mask[Y * z.w + X] = 1;
      }
    }
  }
  exploredMask(zoneId = this.zone.id) { return this.explored.get(zoneId); }
  exploredPct(zoneId = this.zone.id) {
    const m = this.explored.get(zoneId);
    if (!m) return 0;
    let n = 0;
    for (let i = 0; i < m.length; i++) n += m[i];
    return n / m.length;
  }

  // ---- interactables -------------------------------------------------------
  nearestInteractable(x, y, maxDist = 34) {
    let best = null, bd = maxDist * maxDist;
    const consider = (o, label, kind) => {
      const d = (o.x - x) ** 2 + (o.y - y) ** 2;
      const rr = (o.r || 24) ** 2;
      if (d < Math.min(bd, rr)) { bd = d; best = { obj: o, label, kind }; }
    };
    for (const it of this.zone.interactables) {
      if (it.kind === 'chest' && it.opened) continue;
      if (it.kind === 'gather' && it.depleted) continue;
      consider(it,
        it.kind === 'chest' ? `Open ${it.chestType.toLowerCase()} chest`
          : it.kind === 'board' ? 'Read the quest board'
            : it.kind === 'gather' ? (it.node === 'ore' ? 'Mine ore' : 'Chop wood')
              : it.kind === 'duel' ? 'Enter the duelling pit' : 'Interact',
        it.kind);
    }
    for (const p of this.zone.props) {
      if (p.type === 'sign') consider(p, 'Read sign', 'sign');
      else if (p.type === 'campfire') consider(p, 'Rest by the fire', 'campfire');
      else if (p.type === 'portal') consider({ ...p, r: 30 }, `Travel to ${getZone(p.variant).name}`, 'portal');
    }
    return best;
  }

  // ---- rendering -----------------------------------------------------------
  drawTerrain(ctx, cam) {
    const z = this.zone;
    const sx = Math.max(0, Math.floor(cam.x));
    const sy = Math.max(0, Math.floor(cam.y));
    const sw = Math.min(z.pxW - sx, Math.ceil(cam.w) + 2);
    const sh = Math.min(z.pxH - sy, Math.ceil(cam.h) + 2);
    if (sw <= 0 || sh <= 0) return;
    ctx.drawImage(this.terrain, sx, sy, sw, sh, sx + cam.drawX, sy + cam.drawY, sw, sh);

    // animated liquid overlay for visible tiles only
    const phase = Math.floor(this.time * 4) % 6;
    const x0 = Math.max(0, Math.floor(cam.x / TILE)), x1 = Math.min(z.w - 1, Math.ceil((cam.x + cam.w) / TILE));
    const y0 = Math.max(0, Math.floor(cam.y / TILE)), y1 = Math.min(z.h - 1, Math.ceil((cam.y + cam.h) / TILE));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const t = z.tiles[y * z.w + x];
        if (t !== T.water && t !== T.lava) continue;
        ctx.drawImage(getTile(TILE_TYPES[t], (x * 7 + y * 13) % 6, phase), x * TILE + cam.drawX, y * TILE + cam.drawY);
      }
    }
  }

  /** Props that need to be y-sorted with the entities. */
  visibleProps(cam) {
    const out = this._visible || (this._visible = []);
    out.length = 0;
    for (const p of this.zone.props) {
      if (p.y < cam.y - 80 || p.y > cam.y + cam.h + 120) continue;
      if (p.x < cam.x - 90 || p.x > cam.x + cam.w + 90) continue;
      out.push(p);
    }
    return out;
  }

  drawProp(ctx, p, cam) {
    const t = this.time;
    const X = p.x + cam.drawX, Y = p.y + cam.drawY;
    let s = null;
    let swayX = 0;

    switch (p.type) {
      case 'tree':
        s = getTree(p.foliage || this.zone.foliage, p.size || 1, p.variant || 0);
        swayX = Math.sin(t * 0.9 + (p.sway || 0)) * 1.4;
        break;
      case 'pine':
        s = getPine(p.foliage || 'pine', p.size || 1, p.variant || 0);
        swayX = Math.sin(t * 0.8 + (p.sway || 0)) * 0.9;
        break;
      case 'deadtree': s = getDeadTree(p.variant || 0); swayX = Math.sin(t * 0.7 + p.x) * 0.5; break;
      case 'bush': s = getBush(p.foliage || this.zone.foliage, p.variant || 0); swayX = Math.sin(t * 1.3 + p.x * 0.1) * 0.8; break;
      case 'flower': s = getFlower(p.variant || 0); swayX = Math.sin(t * 1.8 + p.x * 0.2) * 0.5; break;
      case 'rock': s = getRock(p.size || 1, p.variant || 0, p.tone === 'dark' ? TERRAIN.stoneDark : TERRAIN.stone); break;
      case 'stump': s = getStump(p.variant || 0); break;
      case 'crystal': s = getCrystal(p.color || '#8de8ff', p.size || 1); break;
      case 'ore': s = getOre(p.ore || 'iron'); break;
      case 'fence': s = getFence(p.variant || 0); break;
      case 'sign': s = getSign(p.variant || 0); break;
      case 'board': s = getSign(1); break;
      case 'building': s = getBuilding(p.kind, p.tw, p.th, p.variant || 0); break;
      case 'campfire': s = getCampfire(Math.floor(t * 8)); break;
      case 'torch': s = getTorch(Math.floor(t * 7 + p.x)); break;
      case 'portal': s = getPortalArch('#8de8ff'); break;
      case 'fountain': this._drawFountain(ctx, X, Y, t); return;
      default: return;
    }
    if (!s) return;

    if (s.shadowR) groundShadow(ctx, X, Y - 1, s.shadowR, s.shadowR * 0.4, 0.26);
    ctx.drawImage(s.canvas, Math.round(X - s.ax + swayX), Math.round(Y - s.ay));

    if (p.type === 'portal') {
      const a = 0.35 + Math.sin(t * 2.4) * 0.12;
      glow(ctx, X, Y - 22, 26, '#8de8ff', a);
      for (let i = 0; i < 4; i++) {
        const yy = Y - 8 - ((t * 22 + i * 11) % 40);
        px(ctx, X - 6 + ((i * 5) % 12), yy, 2, 2, withAlpha('#bff0ff', 0.7));
      }
    }
    if (s.glow && (p.type === 'crystal')) glow(ctx, X, Y - 8, 16, s.glow, 0.22 + Math.sin(t * 1.6 + p.x) * 0.06);
  }

  _drawFountain(ctx, X, Y, t) {
    groundShadow(ctx, X, Y, 24, 9, 0.3);
    ellipse(ctx, X, Y - 6, 24, 11, '#7b7266');
    ellipse(ctx, X, Y - 7, 20, 8.5, '#5e636b');
    ellipse(ctx, X, Y - 7, 17, 7, TERRAIN.water[0]);
    ellipse(ctx, X - 4, Y - 9, 7, 2.6, shade(TERRAIN.water[0], 0.22));
    px(ctx, X - 3, Y - 22, 6, 16, '#7b7266');
    ellipse(ctx, X, Y - 24, 5, 3, '#8a8f98');
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + t;
      const rr = 3 + ((t * 12 + i * 3) % 9);
      px(ctx, X + Math.cos(a) * rr, Y - 22 + Math.sin(a) * rr * 0.5 + ((t * 14 + i * 4) % 12), 1, 2, withAlpha('#a8e0f0', 0.8));
    }
  }

  /** Light sources for the night pass. */
  lights(cam) {
    const out = [];
    for (const p of this.zone.props) {
      if (p.type !== 'torch' && p.type !== 'campfire' && p.type !== 'crystal' && p.type !== 'portal') continue;
      if (p.x < cam.x - 120 || p.x > cam.x + cam.w + 120 || p.y < cam.y - 120 || p.y > cam.y + cam.h + 120) continue;
      const flick = 1 + Math.sin(this.time * 9 + p.x) * 0.06;
      if (p.type === 'campfire') out.push({ x: p.x, y: p.y - 8, r: 84 * flick, color: '#ff9a3c', a: 0.5 });
      else if (p.type === 'torch') out.push({ x: p.x, y: p.y - 20, r: 62 * flick, color: '#ffb15a', a: 0.45 });
      else if (p.type === 'portal') out.push({ x: p.x, y: p.y - 20, r: 60, color: '#8de8ff', a: 0.4 });
      else out.push({ x: p.x, y: p.y - 8, r: 40, color: p.color || '#8de8ff', a: 0.3 });
    }
    return out;
  }

  drawChests(ctx, cam) {
    for (const it of this.zone.interactables) {
      if (it.kind !== 'chest') continue;
      if (it.x < cam.x - 40 || it.x > cam.x + cam.w + 40 || it.y < cam.y - 40 || it.y > cam.y + cam.h + 40) continue;
      const s = getChest(it.chestType, it.opened);
      const X = it.x + cam.drawX, Y = it.y + cam.drawY;
      groundShadow(ctx, X, Y, 9, 4, 0.3);
      const bob = it.opened ? 0 : Math.sin(this.time * 2 + it.x) * 0.6;
      ctx.drawImage(s.canvas, Math.round(X - s.ax), Math.round(Y - s.ay + bob));
      if (!it.opened && (it.chestType === 'GOLDEN' || it.chestType === 'MYTHIC')) {
        glow(ctx, X, Y - 8, 22, it.chestType === 'MYTHIC' ? '#ff5ad6' : '#e8c45a', 0.22 + Math.sin(this.time * 3) * 0.07);
      }
    }
  }

  update(dt) { this.time += dt; }
}

export const world = new World();
export { TILE };
