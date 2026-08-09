// ============================================================================
//  GAME — the orchestrator: world, entities, systems, render pipeline.
// ============================================================================

import { Engine, makeCanvas } from './core/engine.js';
import { Camera } from './core/camera.js';
import { input } from './core/input.js';
import { bus, EV } from './core/events.js';
import { SaveManager, LocalStorageAdapter, settings } from './core/storage.js';
import { rand, RNG } from './core/rng.js';
import { clamp, dist, todayKey, isTouchDevice } from './core/util.js';

import { world } from './world/world.js';
import { TILE } from './world/tiles.js';
import { dayNight } from './world/daynight.js';
import { weather } from './world/weather.js';
import { getZone, OPPOSITE, START_ZONE } from './data/zones.js';
import { arrivalTile } from './world/generator.js';

import { Player } from './entities/player.js';
import { Enemy } from './entities/enemy.js';
import { NPC, Villager } from './entities/npc.js';
import { RemotePlayer } from './entities/remote.js';

import { combat } from './combat/combat.js';
import { particles } from './render/particles.js';
import { withAlpha, ELEMENTS } from './render/palette.js';
import { drawText } from './render/font.js';
import { glow, px } from './render/pixel.js';

import { getEnemy, ENEMIES, BOSSES } from './data/enemies.js';
import { getItem } from './data/items.js';
import { rollLoot, rollChest } from './systems/loot.js';
import { QuestLog } from './quests/quests.js';
import { AchievementTracker } from './systems/achievements.js';
import { DailyCheckin } from './systems/daily.js';
import { shop } from './systems/shop.js';
import { net } from './multiplayer/net.js';
import { chat } from './chat/chat.js';
import { hud } from './ui/hud.js';
import { initPanels, open as openPanel, close as closePanel, isOpen as panelOpen, EMOTES } from './ui/panels.js';
import { initDialogue, talkTo, say, advance, updateDialogue, isDialogueOpen, closeDialogue } from './ui/dialogue.js';
import { audio } from './audio/audio.js';
import { wallet } from './wallet/wallet.js';
import { CONFIG, resolveMultiplayerUrl } from './config.js';

export class Game {
  constructor(canvas) {
    this.engine = new Engine(canvas);
    this.camera = new Camera();
    this.world = world;
    this.dayNight = dayNight;
    this.weather = weather;
    this.net = net;
    this.chat = chat;
    this.input = input;
    this.save_ = new SaveManager(new LocalStorageAdapter());

    this.player = null;
    this.enemies = [];
    this.npcs = [];
    this.villagers = [];
    this.remotePlayers = [];
    this.party = [];
    this.social = { friends: [], blocked: [] };
    this.activeBoss = null;
    this.interactTarget = null;
    this.mode = 'demo';
    this.walletAddress = null;
    this.time = 0;
    this.spawnTimer = 0;
    this.lastSaveAt = 0;
    this.paused = false;
    this.drawList = [];
    this.lightCanvas = null;
    this.transitioning = false;

    // One thrown frame should never end the session: log it once per kind and
    // keep the loop alive so the player can still save and keep playing.
    this.engine.onUpdate = (dt) => this.guard('update', () => this.update(dt));
    this.engine.onRender = (ctx, dt) => this.guard('render', () => this.render(ctx, dt));
    this.engine.onResize = (w, h) => this.onResize(w, h);
  }

  // =========================================================================
  //  Boot
  // =========================================================================
  async start(profile, { fresh = true } = {}) {
    this.player = new Player(profile);
    this.quests = new QuestLog(this.player);
    this.achievements = new AchievementTracker(this.player);
    this.daily = new DailyCheckin(this.player);

    if (profile.save) this.loadFrom(profile.save);

    combat.bind(this);
    initPanels(this);
    initDialogue(this);
    chat.mount(this);
    hud.mount(this);

    this.wireEvents();
    this.enterZone(this.player.zoneId || START_ZONE, { keepPosition: !fresh });

    if (fresh) {
      // starter kit so the first two minutes have things to press
      this.player.inventory.add('w_stick');
      this.player.inventory.add('a_cloth');
      this.player.inventory.add('p_hp_small', 3);
      this.player.equipment.equip(this.player.inventory.items[0], this.player.inventory, 99);
      this.player.equipment.equip(this.player.inventory.items[0], this.player.inventory, 99);
      this.quests.accept('main_1');
      chat.system(`Welcome, ${this.player.name}. Talk to Elder Maren by the fountain to begin.`);
    }

    const mpUrl = resolveMultiplayerUrl();
    await net.connect({
      mode: mpUrl ? 'ws' : 'mock',
      url: mpUrl,
      local: this.localSnapshot(),
      botCount: CONFIG.simulatedPlayers,
    });
    net.bindWorld(world);
    net.onJoin = (s) => this.syncRemote(s);
    net.onState = (s) => this.syncRemote(s);
    net.onLeave = (id) => { this.remotePlayers = this.remotePlayers.filter((r) => r.pid !== id); };

    audio.unlock();
    this.updateMusic(true);
    this.engine.start();
    this.autosave();
    return this;
  }

  wireEvents() {
    bus.on(EV.ENEMY_KILLED, ({ enemy, source }) => this.onEnemyKilled(enemy, source));
    bus.on(EV.BOSS_KILLED, ({ enemy, source }) => this.onEnemyKilled(enemy, source, true));
    bus.on(EV.PLAYER_DIED, ({ lostCoins }) => {
      this.player.setState('death', 1.4);
      audio.sfx('die');
      setTimeout(() => openPanel('death', { lost: lostCoins }), 1200);
    });
    bus.on('boss:summon', ({ boss, count }) => this.summonAdds(boss, count));
    bus.on('boss:phase', ({ phase }) => bus.emit(EV.TOAST, { text: phase.name, kind: 'bad' }));
    // Accepting a quest takes you to it — the walk from the village to the
    // objective is not the interesting part, and losing new players to it is
    // worse than losing the journey.
    bus.on(EV.QUEST_ACCEPT, ({ quest }) => {
      const dest = this.quests.destinationOf(quest.id);
      if (!dest || dest === this.player.zoneId) return;
      setTimeout(() => this.travelTo(dest, `Traveling to ${getZone(dest).name}`), 550);
    });
    bus.on(EV.LEVEL_UP, () => { this.save(); });
    bus.on(EV.QUEST_COMPLETE, () => this.save());
    bus.on(EV.DAILY_CLAIM, () => this.save());
    bus.on('wallet:connected', ({ address }) => { this.walletAddress = address; });
  }

  guard(label, fn) {
    try { fn(); } catch (e) {
      this._faults = this._faults || new Set();
      const key = label + ':' + (e && e.message);
      if (!this._faults.has(key)) {
        this._faults.add(key);
        console.error(`[bulltoshi] recovered from a ${label} error`, e);
      }
      if (label === 'update') input.endFrame();
    }
  }

  onResize(w, h) {
    this.camera.resize(w, h);
    if (this.player) this.camera.snap(this.player);
    this.lightCanvas = makeCanvas(Math.ceil(this.camera.w), Math.ceil(this.camera.h));
  }

  // =========================================================================
  //  Zones
  // =========================================================================
  enterZone(zoneId, { keepPosition = false, fromSide = null } = {}) {
    const z = world.load(zoneId);
    this.player.zoneId = zoneId;
    this.enemies.length = 0;
    this.activeBoss = null;
    combat.clear();
    particles.clear();

    // place the player
    if (!keepPosition) {
      if (fromSide) {
        // same formula the generator used to guarantee this spot is standable
        const t = arrivalTile(fromSide, z.w, z.h);
        this.player.x = t.x * TILE + 8; this.player.y = t.y * TILE + 8;
      } else if (z.def.spawn) {
        this.player.x = z.def.spawn.x * TILE + 8;
        this.player.y = z.def.spawn.y * TILE + 8;
      } else {
        this.player.x = (z.w / 2) * TILE;
        this.player.y = (z.h / 2) * TILE + 40;
      }
    }
    // Safety net. Random nudging could wander into an enclosed pocket, so this
    // is a ring search for the nearest tile the player's whole body fits in.
    if (!this.playerFits(this.player.x, this.player.y)) {
      const spot = this.findStandableNear(this.player.x, this.player.y);
      if (spot) { this.player.x = spot.x; this.player.y = spot.y; }
    }

    this.camera.setBounds(z.pxW, z.pxH);
    this.camera.snap(this.player);
    weather.setZone(z);

    this.npcs = z.npcs.map((d) => new NPC(d));
    this.villagers = z.villagers.map((d, i) => new Villager(d, i));
    this.remotePlayers = [];
    for (const s of net.inZone(zoneId)) this.syncRemote(s);

    this.spawnInitialEnemies();
    this.updateMusic(true);
    world.markExplored(this.player.x, this.player.y, 8);
    this.transitioning = false;
    this.portalLock = true;
  }

  /** Fast-travel to a zone, landing on its guaranteed-clear arrival spot. */
  travelTo(zoneId, message) {
    if (!getZone(zoneId) || this.transitioning) return false;
    this.transitioning = true;
    audio.sfx('portal');
    particles.burst(this.player.x, this.player.y - 12, 'teleport', { element: 'ICE', count: 26 });
    if (message) bus.emit(EV.TOAST, { text: message, kind: 'good' });
    setTimeout(() => {
      this.enterZone(zoneId, { fromSide: 'west' });
      particles.burst(this.player.x, this.player.y - 12, 'teleport', { element: 'ICE', count: 26 });
    }, 260);
    return true;
  }

  /** Does the player's collision box clear geometry at this position? */
  playerFits(x, y, halfW = 5, halfH = 4) {
    return !(
      world.isSolidAt(x - halfW, y - halfH) || world.isSolidAt(x + halfW, y - halfH) ||
      world.isSolidAt(x - halfW, y + halfH) || world.isSolidAt(x + halfW, y + halfH) ||
      world.isSolidAt(x, y + halfH) || world.isSolidAt(x, y - halfH)
    );
  }

  /** Nearest standable spot, searched outward ring by ring. */
  findStandableNear(x, y, maxRings = 24) {
    for (let r = 1; r <= maxRings; r++) {
      for (let a = 0; a < r * 8; a++) {
        const ang = (a / (r * 8)) * Math.PI * 2;
        const nx = x + Math.cos(ang) * r * TILE;
        const ny = y + Math.sin(ang) * r * TILE;
        if (nx < TILE * 2 || ny < TILE * 2) continue;
        if (nx > world.zone.pxW - TILE * 2 || ny > world.zone.pxH - TILE * 2) continue;
        if (this.playerFits(nx, ny)) return { x: nx, y: ny };
      }
    }
    return null;
  }

  /** Last-resort unstick, wired to the interact key when nothing else is near. */
  unstick() {
    const spot = this.findStandableNear(this.player.x, this.player.y);
    if (spot) {
      this.player.x = spot.x; this.player.y = spot.y;
      this.camera.snap(this.player);
      particles.burst(this.player.x, this.player.y - 10, 'teleport', { element: 'ICE' });
      bus.emit(EV.TOAST, { text: 'Freed from the scenery', kind: 'good' });
      return true;
    }
    return false;
  }

  checkPortals() {
    if (this.transitioning) return;
    const z = world.zone;
    // After arriving, portals stay inert until the player has stepped clear of
    // them — otherwise you bounce straight back through the door you came out of.
    if (this.portalLock) {
      const clear = z.portals.every((p) => dist(this.player.x, this.player.y, p.x, p.y) > 56);
      if (!clear) return;
      this.portalLock = false;
    }
    for (const p of z.portals) {
      if (Math.abs(this.player.x - p.x) < 26 && Math.abs(this.player.y - p.y) < 26) {
        this.transitioning = true;
        audio.sfx('portal');
        particles.burst(this.player.x, this.player.y - 12, 'teleport', { element: 'ICE', count: 24 });
        const side = OPPOSITE[p.side];
        setTimeout(() => this.enterZone(p.to, { fromSide: side }), 120);
        return;
      }
    }
  }

  // =========================================================================
  //  Enemies
  // =========================================================================
  spawnInitialEnemies() {
    const z = world.zone;
    if (!z.def.spawns?.length) return;
    const rng = new RNG(z.id + todayKey());
    for (const s of z.def.spawns) {
      const n = Math.ceil(s.max * 0.7);
      for (let i = 0; i < n; i++) this.spawnEnemy(s, rng);
    }
    if (z.bossSpot) this.spawnBoss();
  }

  spawnEnemy(spawnDef, rng = rand) {
    const z = world.zone;
    const def = getEnemy(spawnDef.id);
    if (!def) return null;
    if (def.night && !dayNight.isNight) return null;
    if (spawnDef.nightOnly && !dayNight.isNight) return null;
    const pt = world.randomSpawnPoint(rng, this.player, 220);
    if (!pt) return null;
    const band = z.def.levelBand;
    const level = Math.round(rand.range(band[0], band[1]));
    const e = new Enemy(def, pt.x, pt.y, level);
    if (rand.bool(0.07 + this.player.stats.luck * 0.0008)) e.makeElite();
    this.enemies.push(e);
    return e;
  }

  spawnBoss() {
    const z = world.zone;
    if (!z.bossSpot) return;
    const def = BOSSES[z.bossSpot.id];
    if (!def) return;
    const b = new Enemy(def, z.bossSpot.x, z.bossSpot.y, def.level);
    this.enemies.push(b);
    this.bossEntity = b;
  }

  summonAdds(boss, count) {
    const tag = boss.def.tag;
    const pool = Object.values(ENEMIES).filter((e) => e.tag === tag && !e.isBoss);
    if (!pool.length) return;
    for (let i = 0; i < count; i++) {
      const def = rand.pick(pool);
      const a = rand.range(0, Math.PI * 2);
      const e = new Enemy(def, boss.x + Math.cos(a) * 70, boss.y + Math.sin(a) * 60, boss.level - 4);
      particles.burst(e.x, e.y - 10, 'teleport', { element: 'SHADOW' });
      this.enemies.push(e);
    }
  }

  updateSpawns(dt) {
    const z = world.zone;
    if (!z.def.spawns?.length) return;
    this.spawnTimer -= dt;
    if (this.spawnTimer > 0) return;
    this.spawnTimer = 3.2 / weather.spawnModifier.rate;
    for (const s of z.def.spawns) {
      const alive = this.enemies.filter((e) => !e.dead && e.def.id === s.id).length;
      if (alive < s.max) this.spawnEnemy(s);
    }
  }

  onEnemyKilled(enemy, source, isBoss = false) {
    const p = this.player;
    if (!p) return;
    const events = dayNight.activeEvents();
    const xpMult = events.reduce((a, e) => a * (e.xpMult || 1), 1);
    const coinMult = events.reduce((a, e) => a * (e.coinMult || 1), 1);
    const luckMult = events.reduce((a, e) => a * (e.luckMult || 1), 1);

    p.addXp(enemy.def.xp * (enemy.elite ? 2.2 : 1), xpMult);
    const loot = rollLoot(enemy.def.loot, {
      luck: p.stats.luck, coinMult, rareMult: (enemy.elite ? 1.5 : 1) * luckMult,
    });
    if (loot.coins) {
      p.addCoins(loot.coins);
      particles.burst(enemy.x, enemy.y - 8, 'coin', { count: Math.min(9, 3 + Math.floor(loot.coins / 30)), target: p });
      particles.text(enemy.x, enemy.y - 16, `+${loot.coins} 🪙`, '#e8c45a', { scale: 1, life: 0.9 });
    }
    for (const it of loot.items) {
      const d = getItem(it.id);
      p.inventory.add(it.id, it.count);
      particles.burst(enemy.x, enemy.y - 10, 'pickup', { color: '#ffffff' });
      bus.emit(EV.TOAST, { text: `+${it.count > 1 ? it.count + 'x ' : ''}${d.name}`, kind: d.rarity === 'COMMON' ? '' : 'gold' });
    }
    if (p.power === 'LIGHT') p.stats.heal(p.stats.max.hp * 0.04);

    if (isBoss) {
      this.activeBoss = null;
      bus.emit(EV.TOAST, { text: `${enemy.def.name} DEFEATED`, kind: 'gold' });
      const z = world.zone;
      if (z.bossSpot) {
        setTimeout(() => {
          if (world.zone?.id === z.id) this.spawnBoss();
        }, (z.bossSpot.respawn || 300) * 1000);
      }
    }
    // clean the corpse up after the death animation
    setTimeout(() => { this.enemies = this.enemies.filter((e) => e !== enemy); }, 2200);
    this.save();
  }

  // =========================================================================
  //  Multiplayer glue
  // =========================================================================
  localSnapshot() {
    const p = this.player;
    if (!p) return {};
    return {
      id: net.localId, name: p.name, level: p.stats.level, title: p.title,
      power: p.power, nft: p.nft, zone: p.zoneId,
      x: Math.round(p.x), y: Math.round(p.y), dir: p.dir, state: p.state,
      hpPct: Math.max(0, p.stats.hpPct),
    };
  }

  syncRemote(s) {
    if (!settings.data.showOtherPlayers) return;
    if (s.zone !== this.player?.zoneId) {
      this.remotePlayers = this.remotePlayers.filter((r) => r.pid !== s.id);
      return;
    }
    let r = this.remotePlayers.find((x) => x.pid === s.id);
    if (!r) {
      r = new RemotePlayer(s);
      r.party = this.party.some((m) => m.pid === s.id);
      this.remotePlayers.push(r);
    } else r.applySnapshot(s);
  }

  addFriend(f) {
    if (this.social.friends.some((x) => x.id === f.id)) return;
    this.social.friends.push(f);
    bus.emit(EV.TOAST, { text: `${f.name} added as a friend`, kind: 'good' });
    this.save();
  }

  inviteParty(id) {
    if (this.party.length >= 4) { bus.emit(EV.TOAST, { text: 'Party is full', kind: 'bad' }); return; }
    const r = this.remotePlayers.find((x) => x.pid === id) || net.remotes.get(id);
    if (!r) return;
    this.party.push(r.pid ? r : { pid: id, name: r.name, level: r.level });
    const rp = this.remotePlayers.find((x) => x.pid === id);
    if (rp) rp.party = true;
    bus.emit(EV.TOAST, { text: `${r.name} joined your party`, kind: 'good' });
    chat.system(`${r.name} joined the party.`);
  }

  leaveParty(id) {
    this.party = this.party.filter((m) => (m.pid || m.id) !== id);
    const rp = this.remotePlayers.find((x) => x.pid === id);
    if (rp) rp.party = false;
  }

  challengeDuel(id) {
    const r = this.remotePlayers.find((x) => x.pid === id) || net.remotes.get(id);
    if (!r) return;
    if (world.zone.def.pvp) {
      chat.system(`Duel request sent to ${r.name}. Waiting for them to accept…`);
      bus.emit(EV.TOAST, { text: 'Duel requested', kind: 'good' });
    } else {
      bus.emit(EV.TOAST, { text: 'Duels only happen in Bulltoshi Arena', kind: 'bad' });
    }
  }

  doEmote(id) {
    const e = EMOTES.find((x) => x.id === id) || EMOTES[0];
    this.player.emote = { icon: e.icon, until: performance.now() / 1000 + 3 };
    this.player.setState(e.anim, e.anim === 'sit' ? 3 : 0.7);
    net.emote(e.icon, this.player);
    bus.emit(EV.EMOTE, { id: e.id });
  }

  // =========================================================================
  //  Interaction
  // =========================================================================
  findInteract() {
    const p = this.player;
    let best = null, bd = 44 * 44;

    for (const n of this.npcs) {
      if (!n.visible) continue;
      const d = dist(p.x, p.y, n.x, n.y) ** 2;
      if (d < bd) { bd = d; best = { kind: 'npc', obj: n, label: `Talk to ${n.name}` }; }
    }
    const wi = world.nearestInteractable(p.x, p.y, 40);
    if (wi) {
      const d = dist(p.x, p.y, wi.obj.x, wi.obj.y) ** 2;
      if (d < bd) best = wi;
    }
    return best;
  }

  interact() {
    const t = this.interactTarget;
    if (!t) return;
    const p = this.player;

    switch (t.kind) {
      case 'npc':
        p.faceTowards(t.obj.x, t.obj.y);
        talkTo(t.obj, this);
        break;
      case 'chest': {
        t.obj.opened = true;
        const loot = rollChest(t.obj.chestType, { coinMult: 1 });
        p.addCoins(loot.coins);
        particles.burst(t.obj.x, t.obj.y - 8, 'coin', { count: 10, target: p });
        const names = [];
        for (const it of loot.items) {
          p.inventory.add(it.id, it.count);
          names.push(getItem(it.id).name);
        }
        particles.burst(t.obj.x, t.obj.y - 10, 'levelup', { count: 20 });
        bus.emit(EV.CHEST_OPENED, { type: t.obj.chestType, loot });
        say({
          who: `${t.obj.chestType} CHEST`,
          lines: [`+${loot.coins} coins${names.length ? ', ' + names.join(', ') : ''}.`],
        });
        break;
      }
      case 'gather': {
        t.obj.depleted = true;
        const id = t.obj.drops;
        const n = rand.int(1, 3);
        p.inventory.add(id, n);
        particles.burst(t.obj.x, t.obj.y - 8, 'pickup', { count: 10, color: '#c9bda0' });
        audio.sfx('gather');
        bus.emit(EV.GATHER, { node: t.obj.node, id, count: n });
        bus.emit(EV.TOAST, { text: `+${n}x ${getItem(id).name}`, kind: 'good' });
        setTimeout(() => { t.obj.depleted = false; }, 45000);
        break;
      }
      case 'board':
        openPanel('quests');
        break;
      case 'sign':
        say({ who: 'SIGN', lines: [t.obj.text || 'The paint has worn away.'] });
        break;
      case 'campfire':
        p.stats.heal(p.stats.max.hp * 0.5);
        p.stats.mana = p.stats.max.mana;
        p.setState('sit', 2);
        particles.burst(p.x, p.y - 10, 'heal', { count: 16 });
        bus.emit(EV.TOAST, { text: 'Rested by the fire', kind: 'good' });
        break;
      case 'duel':
        openPanel('arena');
        break;
      case 'portal':
        this.transitioning = true;
        setTimeout(() => this.enterZone(t.obj.variant, { fromSide: null }), 100);
        break;
      default: break;
    }
  }

  handleClicks() {
    for (const c of input.clicks) {
      const w = this.camera.toWorld(c.x, c.y);
      // click a remote player -> profile
      let hit = null, hd = 24 * 24;
      for (const r of this.remotePlayers) {
        const d = (r.x - w.x) ** 2 + (r.y - 12 - w.y) ** 2;
        if (d < hd) { hd = d; hit = r; }
      }
      if (hit) { openPanel('profile', { id: hit.pid }); continue; }
      for (const n of this.npcs) {
        if (!n.visible) continue;
        if (dist(n.x, n.y - 12, w.x, w.y) < 22 && dist(n.x, n.y, this.player.x, this.player.y) < 70) {
          talkTo(n, this);
          break;
        }
      }
    }
  }

  // =========================================================================
  //  Update
  // =========================================================================
  update(dt) {
    this.time += dt;
    dayNight.update();
    world.update(dt);

    const uiBlocking = panelOpen() || chat.focused;

    if (isDialogueOpen()) {
      updateDialogue(dt);
      if (input.pressed('interact')) advance();
    }

    // ---- global hotkeys
    if (!chat.focused) {
      if (input.pressed('chat')) chat.focus();
      if (input.pressed('escape')) {
        if (isDialogueOpen()) closeDialogue();
        else if (panelOpen()) closePanel();
      }
      if (!isDialogueOpen()) {
        if (input.pressed('inventory')) openPanel('inventory');
        if (input.pressed('skills')) openPanel('skills');
        if (input.pressed('quests')) openPanel('quests');
        if (input.pressed('map')) openPanel('map');
        if (input.pressed('social')) openPanel('social');
        if (input.pressed('daily')) openPanel('daily');
        if (input.pressed('emotes')) openPanel('emotes');
      }
    }

    const ctx = {
      world, player: this.player, enemies: this.enemies, camera: this.camera,
      dayNight, time: this.time, party: this.party,
    };

    if (!uiBlocking && !isDialogueOpen() && !this.player.dead) {
      if (input.pressed('attack')) this.player.tryAttack(ctx);
      else if (input.down('attack') && this.player.attackTimer <= 0) this.player.tryAttack(ctx);
      if (input.pressed('dodge')) this.player.tryDodge(ctx);
      if (input.pressed('potion')) this.player.usePotion();
      for (let i = 0; i < 5; i++) if (input.pressed('ability' + (i + 1))) this.castAbility(i);
      if (input.pressed('interact')) {
        if (this.interactTarget) this.interact();
        else if (!this.playerFits(this.player.x, this.player.y)) this.unstick();
      }
      this.handleClicks();
    }

    // ---- entities
    this.player.update(dt, uiBlocking || isDialogueOpen()
      ? { ...ctx, frozen: true } : ctx);
    if (uiBlocking || isDialogueOpen()) {
      // keep the character still while a panel is open
      this.player.setState('idle');
    }

    for (const e of this.enemies) e.update(dt, ctx);
    for (const n of this.npcs) n.update(dt, ctx);
    for (const v of this.villagers) v.update(dt, ctx);
    for (const r of this.remotePlayers) r.update(dt);

    combat.update(dt, { player: this.player, enemies: this.enemies, remotes: this.remotePlayers });
    particles.update(dt);
    weather.update(dt, this.camera.w, this.camera.h);

    this.updateSpawns(dt);
    this.checkPortals();
    this.interactTarget = this.findInteract();
    this.activeBoss = this.enemies.find((e) => e.isBoss && !e.dead && dist(e.x, e.y, this.player.x, this.player.y) < 400) || null;

    world.markExplored(this.player.x, this.player.y, 7);
    if (dayNight.isNight) this.achievements.markNight();
    this.camera.follow(this.player, dt);

    // hazard tiles
    const t = world.tileAt(this.player.x, this.player.y);
    if (t === 15 /* lava */ && this.player.iframes <= 0) {
      combat.hit(null, this.player, { amount: Math.round(this.player.stats.max.hp * 0.04), ignoreIframes: true });
      this.player.iframes = 0.6;
    }

    net.update(dt, this.localSnapshot());
    this.updateMusic();
    hud.update(dt);
    this.quests.checkResets();
    input.endFrame();
  }

  castAbility(i) {
    const ctx = { world, player: this.player, enemies: this.enemies, camera: this.camera, party: this.party };
    this.player.tryAbility(i, ctx);
  }

  updateMusic(force = false) {
    const inCombat = this.player?.inCombat;
    const track = audio.contextTrack({
      zone: world.zone?.def.music || 'village',
      isNight: dayNight.isNight,
      inCombat,
      bossFight: !!this.activeBoss,
    });
    if (force || track !== this._track) {
      this._track = track;
      audio.playMusic(track);
    }
  }

  // =========================================================================
  //  Render
  // =========================================================================
  render(ctx, dt) {
    const cam = this.camera;
    const dpr = this.engine.dpr;
    const s = cam.zoom * dpr;
    ctx.setTransform(s, 0, 0, s, 0, 0);
    ctx.imageSmoothingEnabled = false;

    ctx.fillStyle = '#0a0d13';
    ctx.fillRect(0, 0, cam.w, cam.h);

    // ---- terrain
    world.drawTerrain(ctx, cam);

    // ---- ground effects (below characters)
    combat.draw(ctx, cam);
    world.drawChests(ctx, cam);

    // ---- y-sorted scene
    const list = this.drawList;
    list.length = 0;
    for (const p of world.visibleProps(cam)) list.push({ y: p.y, kind: 'prop', obj: p });
    for (const e of this.enemies) if (cam.visible(e.x, e.y, 60)) list.push({ y: e.y, kind: 'entity', obj: e });
    for (const n of this.npcs) if (n.visible && cam.visible(n.x, n.y, 40)) list.push({ y: n.y, kind: 'entity', obj: n });
    for (const v of this.villagers) if (cam.visible(v.x, v.y, 40)) list.push({ y: v.y, kind: 'entity', obj: v });
    for (const r of this.remotePlayers) if (cam.visible(r.x, r.y, 40)) list.push({ y: r.y, kind: 'entity', obj: r });
    list.push({ y: this.player.y, kind: 'entity', obj: this.player });
    list.sort((a, b) => a.y - b.y);

    for (const item of list) {
      if (item.kind === 'prop') world.drawProp(ctx, item.obj, cam);
      else item.obj.draw(ctx, cam, dt);
    }

    // ---- particles above the ground layer
    particles.draw(ctx, cam.drawX, cam.drawY);

    // ---- lighting pass (night + dark zones + weather)
    this.drawLighting(ctx, cam);

    // ---- overlays (always readable, above the grade)
    // Nameplates are distance-culled so a busy village stays readable.
    const px_ = this.player.x, py_ = this.player.y;
    const near = (e, d) => dist(e.x, e.y, px_, py_) < d;
    for (const e of this.enemies) if (!e.dead && cam.visible(e.x, e.y, 40)) e.drawOverlay(ctx, cam);
    for (const n of this.npcs) if (n.visible && cam.visible(n.x, n.y, 40)) n.drawOverlay(ctx, cam, this.interactTarget?.obj === n, near(n, 130));
    for (const v of this.villagers) if (cam.visible(v.x, v.y, 40)) { if (near(v, 110)) v.drawOverlay(ctx, cam); v.drawBubble(ctx, cam); }
    for (const r of this.remotePlayers) if (cam.visible(r.x, r.y, 40)) { if (near(r, 190)) r.drawOverlay(ctx, cam); r.drawBubble(ctx, cam); r.drawEmote(ctx, cam); }
    this.drawPlayerTag(ctx, cam);
    particles.drawTexts(ctx, cam.drawX, cam.drawY);

    // ---- weather in screen space
    weather.draw(ctx, cam.w, cam.h);

    // ---- vignette
    this.drawVignette(ctx, cam);

    if (settings.data.showFps) {
      drawText(ctx, `${this.engine.fps} FPS · ${particles.count}P · ${this.enemies.length}E`, 4, cam.h - 10,
        { scale: 1, color: '#7ce85a', outline: '#000' });
    }
  }

  drawPlayerTag(ctx, cam) {
    const p = this.player;
    // A permanent faint elemental halo keeps YOUR character findable in a crowd
    // and against dark ground, without lighting up the whole scene.
    const el = ELEMENTS[p.power];
    if (el) glow(ctx, Math.round(p.x + cam.drawX), Math.round(p.y + cam.drawY) - 10, 16, el.main, 0.12);
    p.drawNameplate(ctx, cam, { color: '#ffffff' });
    p.drawBubble(ctx, cam);
    p.drawEmote(ctx, cam);
    if (p.stats.shield > 0) {
      const X = Math.round(p.x + cam.drawX), Y = Math.round(p.y + cam.drawY);
      glow(ctx, X, Y - 14, 20, '#8de8ff', 0.25);
    }
    // status icons
    let i = 0;
    for (const [k, s] of Object.entries(p.status)) {
      px(ctx, Math.round(p.x + cam.drawX) - 10 + i * 5, Math.round(p.y + cam.drawY) - 46, 3, 3, s.color || '#fff');
      i++;
    }
  }

  drawLighting(ctx, cam) {
    const zone = world.zone;
    const nightAlpha = dayNight.alpha;
    const wOverlay = weather.overlay;
    const darkZone = zone.def.dark ? 0.42 : 0;
    // A constant base grade keeps the world moody and cohesive even at noon.
    const BASE_GRADE = 0.11;
    const total = Math.min(0.88, BASE_GRADE + nightAlpha + darkZone + (wOverlay?.alpha || 0));
    if (total < 0.02) return;

    if (!this.lightCanvas || this.lightCanvas.width !== Math.ceil(cam.w) || this.lightCanvas.height !== Math.ceil(cam.h)) {
      this.lightCanvas = makeCanvas(Math.ceil(cam.w), Math.ceil(cam.h));
    }
    const lc = this.lightCanvas;
    const lctx = lc.getContext('2d');
    lctx.globalCompositeOperation = 'source-over';
    // base darkness tinted by time of day and weather
    const tint = wOverlay ? wOverlay.color : dayNight.tint;
    lctx.fillStyle = withAlpha(zone.def.dark ? '#0a0a12' : tint, 1);
    lctx.globalAlpha = 1;
    lctx.fillRect(0, 0, lc.width, lc.height);

    // punch light holes
    lctx.globalCompositeOperation = 'destination-out';
    const worldLights = world.lights(cam);
    const lights = worldLights.slice();
    // the player always carries a little light at night
    lights.push({ x: this.player.x, y: this.player.y - 10, r: zone.def.dark ? 96 : 70, color: '#ffffff', a: 0.9 });
    const el = ELEMENTS[this.player.power];
    if (el && this.player.inCombat) lights.push({ x: this.player.x, y: this.player.y - 10, r: 60, color: el.main, a: 0.5 });
    for (const e of this.enemies) if (e.def.element && !e.dead && cam.visible(e.x, e.y, 60)) lights.push({ x: e.x, y: e.y - 10, r: 40, a: 0.4 });

    for (const L of lights) {
      const X = L.x + cam.drawX, Y = L.y + cam.drawY;
      const g = lctx.createRadialGradient(X, Y, 0, X, Y, L.r);
      g.addColorStop(0, `rgba(0,0,0,${L.a ?? 0.8})`);
      g.addColorStop(0.55, `rgba(0,0,0,${(L.a ?? 0.8) * 0.45})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = g;
      lctx.fillRect(X - L.r, Y - L.r, L.r * 2, L.r * 2);
    }
    lctx.globalCompositeOperation = 'source-over';

    ctx.save();
    ctx.globalAlpha = total;
    ctx.globalCompositeOperation = 'multiply';
    ctx.drawImage(lc, 0, 0);
    ctx.restore();

    // warm additive glow from the world's own light sources (reuses the list
    // gathered above rather than walking the prop array a second time)
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < worldLights.length; i++) {
      const L = worldLights[i];
      glow(ctx, L.x + cam.drawX, L.y + cam.drawY, L.r * 0.8, L.color, 0.16 * total);
    }
    ctx.restore();
  }

  drawVignette(ctx, cam) {
    if (!this._vig || this._vig.width !== Math.ceil(cam.w) || this._vig.height !== Math.ceil(cam.h)) {
      this._vig = makeCanvas(Math.ceil(cam.w), Math.ceil(cam.h));
      const c = this._vig.getContext('2d');
      const g = c.createRadialGradient(cam.w / 2, cam.h / 2, Math.min(cam.w, cam.h) * 0.35,
        cam.w / 2, cam.h / 2, Math.max(cam.w, cam.h) * 0.72);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(1, 'rgba(0,0,0,0.45)');
      c.fillStyle = g;
      c.fillRect(0, 0, cam.w, cam.h);
    }
    ctx.drawImage(this._vig, 0, 0);
  }

  // =========================================================================
  //  Death / respawn
  // =========================================================================
  respawnPlayer() {
    this.player.respawn(world, 'bull_village');
    this.enterZone('bull_village');
    bus.emit(EV.TOAST, { text: 'You wake up in Bull Village', kind: '' });
    this.save();
  }

  onPanelClosed() { /* hook for future UI state */ }
  onDialogueClosed() { /* hook */ }

  // =========================================================================
  //  Persistence
  // =========================================================================
  serialize() {
    return {
      player: this.player.toJSON(),
      quests: this.quests.toJSON(),
      achievements: this.achievements.toJSON(),
      daily: this.daily.toJSON(),
      social: { friends: this.social.friends, blocked: [...chat.blocked] },
      explored: Object.fromEntries([...world.explored.entries()].map(([k, v]) => [k, btoaBytes(v)])),
      mode: this.mode,
      settings: settings.data,
      savedAt: Date.now(),
    };
  }

  /** Every section loads independently: one corrupt block cannot lose the rest. */
  loadFrom(d) {
    if (!d) return;
    const section = (name, fn) => {
      try { fn(); } catch (e) { console.warn(`[save] "${name}" could not be restored`, e); }
    };
    section('player', () => this.player.load(d.player));
    section('quests', () => this.quests.load(d.quests));
    section('achievements', () => this.achievements.load(d.achievements));
    section('daily', () => this.daily.load(d.daily));
    section('social', () => {
      this.social.friends = Array.isArray(d.social?.friends) ? d.social.friends : [];
      chat.load({ blocked: d.social?.blocked });
    });
    this.mode = d.mode || 'demo';
    section('explored', () => {
      for (const [zoneId, enc] of Object.entries(d.explored || {})) {
        const bytes = atobBytes(enc);
        if (bytes) world.explored.set(zoneId, bytes);
      }
    });
  }

  save(immediate = false) {
    if (!this.player) return;
    const data = this.serialize();
    this.lastSaveAt = Date.now();
    if (immediate) this.save_.write(data);
    else this.save_.queue(() => this.serialize(), 1500);
  }

  autosave() {
    clearInterval(this._autosave);
    this._autosave = setInterval(() => this.save(true), 30000);
    addEventListener('beforeunload', () => this.save(true));
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.save(true); });
  }

  async wipe() {
    clearInterval(this._autosave);
    await this.save_.wipe();
    location.reload();
  }
}

// --- compact fog-of-war encoding -------------------------------------------
function btoaBytes(u8) {
  let s = '';
  // run-length encode: fog masks are mostly zeros
  let run = 0, cur = u8[0] || 0;
  const parts = [];
  for (let i = 0; i < u8.length; i++) {
    if (u8[i] === cur) run++;
    else { parts.push(`${cur}x${run}`); cur = u8[i]; run = 1; }
  }
  parts.push(`${cur}x${run}`);
  s = parts.join(',');
  return s;
}

function atobBytes(str) {
  try {
    const parts = String(str).split(',');
    let total = 0;
    const runs = parts.map((p) => {
      const [v, n] = p.split('x').map(Number);
      total += n;
      return [v, n];
    });
    const out = new Uint8Array(total);
    let i = 0;
    for (const [v, n] of runs) { out.fill(v, i, i + n); i += n; }
    return out;
  } catch { return null; }
}
