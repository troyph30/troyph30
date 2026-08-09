// ============================================================================
//  NPCs + wandering villagers — the same character pipeline as players.
// ============================================================================

import { Entity } from './entity.js';
import { baseAppearance } from '../nft/traits.js';
import { appearanceKey } from '../player/spritegen.js';
import { shade } from '../render/palette.js';
import { drawText } from '../render/font.js';
import { px } from '../render/pixel.js';
import { rand, RNG } from '../core/rng.js';
import { dirFromVec, dist } from '../core/util.js';
import { TILE } from '../world/tiles.js';

function appearanceFromLook(look = {}, seed = 'npc') {
  const a = baseAppearance(seed);
  if (look.fur) { a.fur = look.fur; a.snout = shade(look.fur, 0.2); }
  a.horns = { style: look.horns || 'bull', color: look.hornColor || '#d9c19a', size: 1 };
  a.eyes = { style: look.eyes || 'dot', color: look.eyeColor || '#2b2f38' };
  a.outfit = { style: look.outfit || 'tunic', color: look.outfitColor || '#4a6b8a', accent: shade(look.outfitColor || '#4a6b8a', -0.28) };
  a.hat = { style: look.hat || 'none', color: look.hatColor || '#7f8896' };
  a.hair = { style: look.hair || 'none', color: look.hairColor || '#241d18' };
  a.cape = { style: look.cape || 'none', color: look.capeColor || '#8a2a3a' };
  a.weapon = { style: look.weapon || 'none', color: look.weaponColor || '#c3ccd6', grip: '#5a3a22' };
  a.offhand = { style: look.offhand || 'none', color: '#8a6a3a' };
  a.boots = { color: shade(look.outfitColor || '#4a6b8a', -0.35) };
  a.aura = 'PHYSICAL';
  a.key = appearanceKey(a);
  return a;
}

export class NPC extends Entity {
  constructor(def) {
    super({
      x: def.tile.x * TILE + 8,
      y: def.tile.y * TILE + 8,
      name: def.name,
    });
    this.def = def;
    this.isNPC = true;
    this.service = def.service;
    this.role = def.role;
    this.icon = def.icon;
    this.appearance = appearanceFromLook(def.look, def.id);
    this.radius = 8;
    this.idleTimer = rand.range(1, 4);
    this.baseX = this.x; this.baseY = this.y;
    this.nightOnly = !!def.nightOnly;
    this.visible = true;
  }

  update(dt, ctx) {
    this.visible = !this.nightOnly || ctx.dayNight.isNight;
    if (!this.visible) return;

    // face the player when they are close, otherwise idle-glance around
    const d = ctx.player ? dist(this.x, this.y, ctx.player.x, ctx.player.y) : 999;
    if (d < 48) this.faceTowards(ctx.player.x, ctx.player.y);
    else {
      this.idleTimer -= dt;
      if (this.idleTimer <= 0) {
        this.idleTimer = rand.range(2, 6);
        this.dir = rand.pick(['down', 'left', 'right', 'up']);
      }
    }
    this.setState('idle');
    this.updateAnim(dt);
  }

  drawOverlay(ctx, cam, isTarget, showText = true) {
    if (!this.visible) return;
    const X = Math.round(this.x + cam.drawX), Y = Math.round(this.y + cam.drawY);
    if (showText) {
      drawText(ctx, this.name, X, Y - 44, { scale: 1, color: '#ffe9a8', align: 'center', outline: '#000000' });
      drawText(ctx, this.role, X, Y - 36, { scale: 1, color: '#93a0bb', align: 'center', outline: '#000000' });
    }
    const near = isTarget;
    // interaction marker
    const bob = Math.sin(performance.now() / 260) * 2;
    ctx.font = '11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(near ? '💬' : this.icon, X, Y - 50 + bob);
    ctx.textAlign = 'left';
  }
}

/** Ambient villagers that walk fixed routes (spec §61). */
export class Villager extends Entity {
  constructor(def, i) {
    super({ x: def.route[0].x * TILE + 8, y: def.route[0].y * TILE + 8, name: def.name });
    this.isVillager = true;
    const rng = new RNG('villager' + i + def.name);
    this.appearance = appearanceFromLook({
      fur: def.fur,
      outfit: rng.pick(['tunic', 'jacket', 'robe']),
      outfitColor: rng.pick(['#4a6b8a', '#8a5a2a', '#5a6b4a', '#6b4a6b', '#7a5533']),
      horns: rng.pick(['bull', 'short', 'ram']),
      hat: rng.bool(0.3) ? 'cap' : 'none',
      hatColor: '#5a4a3a',
    }, 'villager' + def.name);
    this.route = def.route;
    this.leg = 0;
    this.pause = rand.range(0, 3);
    this.radius = 7;
    this.speed = 22;
    this.chatTimer = rand.range(10, 40);
    this.lines = ['Lovely evening.', 'Did you hear about the valley?', 'Grum makes fine steel.',
      'Careful out east.', 'The fountain never freezes.', 'Bessy pours a good drink.'];
  }

  update(dt, ctx) {
    const target = this.route[(this.leg + 1) % this.route.length];
    const tx = target.x * TILE + 8, ty = target.y * TILE + 8;
    if (this.pause > 0) {
      this.pause -= dt;
      this.setState('idle');
    } else {
      const dx = tx - this.x, dy = ty - this.y;
      const len = Math.hypot(dx, dy);
      if (len < 4) {
        this.leg = (this.leg + 1) % this.route.length;
        this.pause = rand.range(1, 4);
      } else {
        ctx.world.moveEntity(this, (dx / len) * this.speed * dt, 0);
        ctx.world.moveEntity(this, 0, (dy / len) * this.speed * dt);
        this.dir = dirFromVec(dx, dy, this.dir);
        this.setState('walk');
      }
    }
    this.chatTimer -= dt;
    if (this.chatTimer <= 0) {
      this.chatTimer = rand.range(25, 70);
      if (Math.random() < 0.5) this.say(rand.pick(this.lines), 4);
    }
    this.updateAnim(dt);
  }

  drawOverlay(ctx, cam) {
    const X = Math.round(this.x + cam.drawX), Y = Math.round(this.y + cam.drawY);
    drawText(ctx, this.name, X, Y - 40, { scale: 1, color: '#b9c3d6', align: 'center', outline: '#000000' });
  }
}

export { appearanceFromLook };
