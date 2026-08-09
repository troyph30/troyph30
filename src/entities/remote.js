// ============================================================================
//  REMOTE PLAYER — another player's character in this world.
// ============================================================================
//  Fed by snapshots from the network layer and interpolated, so it behaves the
//  same whether the source is a real server or the local simulation.
// ============================================================================

import { Entity } from './entity.js';
import { appearanceFromNFT, applyPower } from '../nft/traits.js';
import { drawText } from '../render/font.js';
import { px } from '../render/pixel.js';
import { lerp } from '../core/util.js';

export class RemotePlayer extends Entity {
  constructor(snap) {
    super({ x: snap.x, y: snap.y, name: snap.name });
    this.isRemote = true;
    this.pid = snap.id;
    this.level = snap.level || 1;
    this.title = snap.title || '';
    this.power = snap.power || 'FIRE';
    this.nft = snap.nft || null;
    this.zoneId = snap.zone;
    this.appearance = snap.appearance || this.buildAppearance();
    this.target = { x: snap.x, y: snap.y };
    this.dir = snap.dir || 'down';
    this.state = snap.state || 'idle';
    this.hpPct = snap.hpPct ?? 1;
    this.lastUpdate = performance.now();
    this.radius = 8;
    this.guild = snap.guild || null;
    this.party = false;
  }

  buildAppearance() {
    const a = this.nft
      ? appearanceFromNFT(this.nft)
      : appearanceFromNFT({ tokenId: this.pid, name: this.name });
    applyPower(a, this.power);
    return a;
  }

  applySnapshot(s) {
    this.target.x = s.x; this.target.y = s.y;
    if (s.dir) this.dir = s.dir;
    if (s.state && s.state !== this.state) this.setState(s.state);
    if (s.level != null) this.level = s.level;
    if (s.title != null) this.title = s.title;
    if (s.hpPct != null) this.hpPct = s.hpPct;
    if (s.zone) this.zoneId = s.zone;
    if (s.emote) this.emote = { icon: s.emote, until: performance.now() / 1000 + 3 };
    if (s.say) this.say(s.say);
    this.lastUpdate = performance.now();
  }

  update(dt) {
    // smooth toward the last known position
    const k = Math.min(1, dt * 11);
    const moving = Math.hypot(this.target.x - this.x, this.target.y - this.y) > 1.2;
    this.x = lerp(this.x, this.target.x, k);
    this.y = lerp(this.y, this.target.y, k);
    if (this.stateLock <= 0) this.setState(moving ? (this.state === 'run' ? 'run' : 'walk') : 'idle');
    this.updateAnim(dt);
  }

  drawOverlay(ctx, cam) {
    const X = Math.round(this.x + cam.drawX), Y = Math.round(this.y + cam.drawY);
    if (this.title) drawText(ctx, `[${this.title}]`, X, Y - 52, { scale: 1, color: '#e8c45a', align: 'center', outline: '#000' });
    drawText(ctx, this.name, X, Y - 44, { scale: 1, color: this.party ? '#e8b6ff' : '#8fd0ff', align: 'center', outline: '#000' });
    drawText(ctx, `LV${this.level}`, X, Y - 36, { scale: 1, color: '#93a0bb', align: 'center', outline: '#000' });
    if (this.hpPct < 1) {
      const w = 22;
      px(ctx, X - w / 2 - 1, Y - 30, w + 2, 4, '#0b0e14');
      px(ctx, X - w / 2, Y - 29, w, 2, '#2a1418');
      px(ctx, X - w / 2, Y - 29, Math.round(w * this.hpPct), 2, '#e84a5b');
    }
  }
}
