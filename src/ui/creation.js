// ============================================================================
//  CHARACTER CREATION + MATERIALIZATION (spec §2, §58, §59)
// ============================================================================

import { getProvider, setProvider, nftProviders } from '../nft/provider.js';
import { appearanceFromNFT, applyPower } from '../nft/traits.js';
import { drawCharacterCard, getFrame, FRAME_W, FRAME_H } from '../player/spritegen.js';
import { POWER_LIST, getPower } from '../data/powers.js';
import { wallet } from '../wallet/wallet.js';
import { ELEMENTS, withAlpha } from '../render/palette.js';
import { cleanText, escapeHtml, shortAddr } from '../core/util.js';
import { audio } from '../audio/audio.js';
import { particles } from '../render/particles.js';
import { drawText } from '../render/font.js';
import { rand } from '../core/rng.js';
import { CONFIG } from '../config.js';

const STEPS = ['IDENTITY', 'NFT', 'POWER', 'CONFIRM'];

export class Creation {
  constructor(onDone) {
    this.onDone = onDone;
    this.step = 0;
    this.data = { name: '', gender: 'male', nft: null, power: null, mode: 'demo' };
    this.nfts = [];
    this.previewFrame = 0;
    this.el = {};
    this.raf = null;
  }

  start(mode = 'demo') {
    this.data.mode = CONFIG.enableWallet ? mode : 'demo';
    setProvider(this.data.mode === 'wallet' ? 'wallet' : 'demo');
    this.el.screen = document.getElementById('creation');
    this.el.title = document.getElementById('step-title');
    this.el.dots = document.getElementById('step-dots');
    this.el.body = document.getElementById('step-body');
    this.el.back = document.getElementById('step-back');
    this.el.next = document.getElementById('step-next');
    this.el.preview = document.getElementById('preview');
    this.el.pname = document.getElementById('preview-name');
    this.el.psub = document.getElementById('preview-sub');

    document.getElementById('boot').classList.add('hidden');
    this.el.screen.classList.remove('hidden');

    this.el.back.onclick = () => this.go(-1);
    this.el.next.onclick = () => this.go(1);

    this.step = 0;
    this.render();
    this.loop();
    if (this.data.mode === 'demo') this.loadNFTs();
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    this.el.screen.classList.add('hidden');
  }

  loop() {
    const tick = () => {
      this.raf = requestAnimationFrame(tick);
      this.previewFrame += 1 / 12;
      this.drawPreview();
    };
    tick();
  }

  get appearance() {
    const a = this.data.nft
      ? appearanceFromNFT(this.data.nft)
      : appearanceFromNFT({ tokenId: this.data.name || 'new', name: this.data.name || 'BULLTOSHI' });
    if (this.data.gender === 'female') a.build = 0.94;
    else if (this.data.gender === 'other') a.build = 0.98;
    if (this.data.power) applyPower(a, this.data.power);
    return a;
  }

  drawPreview() {
    const cv = this.el.preview;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, cv.width, cv.height);

    const el = this.data.power ? ELEMENTS[this.data.power] : null;
    const g = ctx.createLinearGradient(0, 0, 0, cv.height);
    g.addColorStop(0, el ? withAlpha(el.main, 0.22) : 'rgba(40,50,70,0.35)');
    g.addColorStop(1, 'rgba(11,14,20,0.9)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, cv.width, cv.height);

    // pedestal
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(cv.width / 2, cv.height - 26, 40, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    const app = this.appearance;
    const scale = 4;
    const frame = Math.floor(this.previewFrame) % 4;
    const img = getFrame(app, 'down', 'idle', frame);
    ctx.drawImage(img,
      Math.round((cv.width - FRAME_W * scale) / 2),
      Math.round(cv.height - 30 - FRAME_H * scale + 8),
      FRAME_W * scale, FRAME_H * scale);

    // aura ring
    if (el) {
      const t = performance.now() / 700;
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 + t;
        const r = 44 + Math.sin(t * 2 + i) * 5;
        ctx.fillStyle = withAlpha(i % 2 ? el.light : el.main, 0.8);
        ctx.fillRect(cv.width / 2 + Math.cos(a) * r, cv.height - 26 + Math.sin(a) * r * 0.32, 3, 3);
      }
    }

    this.el.pname.textContent = this.data.name || '—';
    this.el.psub.textContent = [
      this.data.nft ? this.data.nft.name : 'No character selected',
      this.data.power ? `${getPower(this.data.power).icon} ${getPower(this.data.power).name}` : '',
    ].filter(Boolean).join(' · ');
  }

  // -------------------------------------------------------------------------
  go(delta) {
    if (delta > 0 && !this.validate()) return;
    audio.unlock();
    audio.sfx('ui');
    const next = this.step + delta;
    if (next < 0) { this.destroy(); document.getElementById('boot').classList.remove('hidden'); return; }
    if (next >= STEPS.length) { this.finish(); return; }
    this.step = next;
    this.render();
  }

  validate() {
    if (this.step === 0) {
      const name = cleanText(this.el.body.querySelector('#c-name')?.value || '', 14);
      if (name.length < 2) { this.warn('Enter a name (2-14 characters).'); return false; }
      if (!/^[A-Za-z0-9_ -]+$/.test(name)) { this.warn('Letters, numbers, spaces, - and _ only.'); return false; }
      this.data.name = name;
      return true;
    }
    if (this.step === 1) {
      if (!this.data.nft) { this.warn('Select a character to embody.'); return false; }
      return true;
    }
    if (this.step === 2) {
      if (!this.data.power) { this.warn('Choose a power.'); return false; }
      return true;
    }
    return true;
  }

  warn(msg) {
    audio.sfx('error');
    let w = this.el.body.querySelector('.warn');
    if (!w) {
      w = document.createElement('div');
      w.className = 'warn note';
      w.style.color = 'var(--hp)';
      this.el.body.appendChild(w);
    }
    w.textContent = msg;
  }

  render() {
    this.el.dots.innerHTML = STEPS.map((_, i) => `<i class="${i <= this.step ? 'on' : ''}"></i>`).join('');
    this.el.next.textContent = this.step === STEPS.length - 1 ? 'ENTER THE WORLD' : 'NEXT';
    this.el.back.textContent = this.step === 0 ? 'CANCEL' : 'BACK';

    switch (this.step) {
      case 0: this.renderIdentity(); break;
      case 1: this.renderNFT(); break;
      case 2: this.renderPower(); break;
      default: this.renderConfirm(); break;
    }
  }

  renderIdentity() {
    this.el.title.textContent = 'CREATE YOUR CHARACTER';
    this.el.body.innerHTML = `
      <div class="field">
        <label>NAME</label>
        <input id="c-name" type="text" maxlength="14" placeholder="TROY" value="${escapeHtml(this.data.name)}" autocomplete="off" spellcheck="false">
      </div>
      <div class="field">
        <label>GENDER</label>
        <div class="opts" id="c-gender">
          ${[['male', 'Male'], ['female', 'Female'], ['other', 'Other']].map(([v, l]) =>
      `<button class="opt ${this.data.gender === v ? 'sel' : ''}" data-g="${v}">${l}</button>`).join('')}
        </div>
      </div>
      <div class="note">Your name appears above your character to every other player.
      Nothing else about you is ever shown.</div>`;

    const input = this.el.body.querySelector('#c-name');
    input.oninput = () => { this.data.name = cleanText(input.value, 14); };
    input.focus();
    this.el.body.querySelector('#c-gender').onclick = (e) => {
      const b = e.target.closest('.opt');
      if (!b) return;
      this.data.gender = b.dataset.g;
      for (const o of this.el.body.querySelectorAll('#c-gender .opt')) o.classList.toggle('sel', o === b);
      audio.sfx('ui');
    };
  }

  renderNFT() {
    const walletOn = CONFIG.enableWallet;
    this.el.title.textContent = walletOn ? 'CHOOSE YOUR CHARACTER' : 'CHOOSE YOUR CHARACTER';
    const connected = wallet.connected;
    this.el.body.innerHTML = `
      ${walletOn ? `<div class="walletbar">
        <button class="pbtn ghost" id="c-connect" style="min-width:auto;padding:8px 14px">
          ${connected ? `✅ ${shortAddr(wallet.address)}` : '🔗 CONNECT WALLET (optional)'}</button>
        <button class="pbtn ghost" id="c-demo" style="min-width:auto;padding:8px 14px">🎮 BUILT-IN CHARACTERS</button>
        <span class="muted" id="c-status"></span>
      </div>` : ''}
      <div class="nft-row" id="c-nfts"><span class="muted">Loading…</span></div>
      <div class="note">Every character is drawn from its traits — horns, eyes, armour and weapons all
      become real animated pixels. Nothing is ever shown as a flat image in the world.
      ${walletOn ? 'Connecting a wallet is optional and read-only: the game never asks for a signature and never sends a transaction.' : ''}</div>`;

    if (walletOn) {
      this.el.body.querySelector('#c-connect').onclick = () => this.connectWallet();
      this.el.body.querySelector('#c-demo').onclick = () => { setProvider('demo'); this.data.mode = 'demo'; this.loadNFTs(); };
    }
    this.renderNFTList();
    if (!this.nfts.length) this.loadNFTs();
  }

  async connectWallet() {
    const status = this.el.body.querySelector('#c-status');
    try {
      status.textContent = 'Waiting for wallet…';
      setProvider('wallet');
      this.data.mode = 'wallet';
      const res = await nftProviders.wallet.connect();
      status.textContent = `Connected ${shortAddr(res.address)}`;
      this.el.body.querySelector('#c-connect').textContent = `✅ ${shortAddr(res.address)}`;
      await this.loadNFTs();
    } catch (e) {
      status.textContent = e.friendly || 'Could not connect.';
      setProvider('demo');
      this.data.mode = 'demo';
      await this.loadNFTs();
    }
  }

  async loadNFTs() {
    try {
      this.nfts = await getProvider().getNFTs();
    } catch (e) {
      console.warn('[creation] nft load failed', e);
      setProvider('demo');
      this.nfts = await nftProviders.demo.getNFTs();
    }
    if (this.step === 1) this.renderNFTList();
  }

  renderNFTList() {
    const wrap = this.el.body?.querySelector('#c-nfts');
    if (!wrap) return;
    if (!this.nfts.length) { wrap.innerHTML = '<span class="muted">No characters found.</span>'; return; }
    wrap.innerHTML = this.nfts.map((n, i) => `
      <button class="nftcard ${this.data.nft?.tokenId === n.tokenId ? 'sel' : ''}" data-i="${i}">
        <canvas width="36" height="40"></canvas>
        <div class="nm">${escapeHtml(n.name)}</div>
        <div class="tr">${(n.attributes || []).length} traits</div>
      </button>`).join('');

    wrap.querySelectorAll('.nftcard').forEach((card, i) => {
      const app = appearanceFromNFT(this.nfts[i]);
      drawCharacterCard(card.querySelector('canvas'), app, { scale: 1 });
      card.onclick = () => {
        this.data.nft = this.nfts[i];
        if (!this.data.power && app.suggestedPower) this.suggested = app.suggestedPower;
        audio.sfx('ui');
        this.renderNFTList();
      };
    });
  }

  renderPower() {
    this.el.title.textContent = 'CHOOSE YOUR POWER';
    const suggested = this.suggested;
    this.el.body.innerHTML = `
      <div class="grid-powers" id="c-powers">
        ${POWER_LIST.map((p) => `
          <button class="pcard ${this.data.power === p.id ? 'sel' : ''}" data-p="${p.id}"
            style="color:${p.colors.main}">
            <span class="ico">${p.icon}</span>
            <span class="nm">${p.name.toUpperCase()}</span>
            ${suggested === p.id ? '<span class="tr" style="font-size:8px">NFT MATCH</span>' : ''}
          </button>`).join('')}
      </div>
      <div class="pdesc" id="c-pdesc"></div>`;

    const desc = this.el.body.querySelector('#c-pdesc');
    const show = (id) => {
      const p = getPower(id);
      const a = p.abilities;
      desc.innerHTML = `<b style="color:${p.colors.main}">${p.icon} ${p.name.toUpperCase()}</b> — ${escapeHtml(p.tagline)}<br>
        <b>Basic:</b> ${a[0].name} · <b>Special:</b> ${a[1].name}, ${a[2].name}, ${a[3].name}<br>
        <b>Passive:</b> ${escapeHtml(p.passive.name)} — ${escapeHtml(p.passive.desc)}<br>
        <b>Capstone:</b> ${p.capstone.name}`;
    };
    show(this.data.power || suggested || POWER_LIST[0].id);

    this.el.body.querySelector('#c-powers').onclick = (e) => {
      const b = e.target.closest('.pcard');
      if (!b) return;
      this.data.power = b.dataset.p;
      for (const c of this.el.body.querySelectorAll('.pcard')) c.classList.toggle('sel', c === b);
      show(this.data.power);
      audio.sfx('cast', { gain: 0.5 });
    };
    this.el.body.querySelectorAll('.pcard').forEach((b) => {
      b.onmouseenter = () => show(b.dataset.p);
    });
  }

  renderConfirm() {
    this.el.title.textContent = 'READY';
    const p = getPower(this.data.power);
    const app = this.appearance;
    const traits = (this.data.nft?.attributes || []).map((a) => `${a.trait_type}: ${a.value}`);
    this.el.body.innerHTML = `
      <div class="kv" style="font-size:13px;line-height:2">
        <div>NAME — <b>${escapeHtml(this.data.name)}</b></div>
        <div>GENDER — <b>${this.data.gender}</b></div>
        <div>CHARACTER — <b>${escapeHtml(this.data.nft?.name || '—')}</b></div>
        <div>POWER — <b style="color:${p.colors.main}">${p.icon} ${p.name}</b></div>
      </div>
      <h4 style="margin:12px 0 4px;font-size:11px;letter-spacing:2px;color:var(--gold)">TRAITS MAPPED TO YOUR BODY</h4>
      <div class="kv" style="max-height:120px;overflow:auto">
        ${traits.length ? traits.map((t) => `<div>· ${escapeHtml(t)}</div>`).join('') : '<div class="muted">Stylised character generated from your token.</div>'}
      </div>
      <div class="note">${app.unmappedTraits ? `${app.unmappedTraits} trait(s) had no direct pixel equivalent — a stylised fallback was generated for them.` : 'Every trait was mapped to a visible feature.'}</div>`;
  }

  finish() {
    this.destroy();
    materialize(this.data, () => this.onDone(this.data));
  }
}

// ===========================================================================
//  MATERIALIZATION — the character assembles out of particles (spec §59)
// ===========================================================================
export function materialize(data, done) {
  const screen = document.getElementById('materialize');
  const cv = document.getElementById('mat-canvas');
  const text = document.getElementById('mat-text');
  screen.classList.remove('hidden');

  const W = 240, H = 170;
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  const app = appearanceFromNFT(data.nft || { tokenId: data.name, name: data.name });
  if (data.gender === 'female') app.build = 0.94;
  applyPower(app, data.power);
  const el = ELEMENTS[data.power] || ELEMENTS.PHYSICAL;

  const scale = 3;
  const cx = W / 2, feetY = H - 26;

  const PHASES = [
    { t: 1.1, label: 'ASSEMBLING' },
    { t: 1.0, label: 'BINDING TRAITS' },
    { t: 0.9, label: 'AWAKENING POWER' },
    { t: 1.4, label: '' },
  ];
  let phase = 0, timer = 0, total = 0;
  particles.clear();

  // seed the incoming particle cloud
  for (let i = 0; i < 150; i++) {
    const a = rand.range(0, Math.PI * 2), r = rand.range(60, 150);
    particles.spawn({
      x: cx + Math.cos(a) * r, y: feetY - 30 + Math.sin(a) * r * 0.7,
      vx: -Math.cos(a) * r * 0.9, vy: -Math.sin(a) * r * 0.6,
      life: rand.range(0.9, 1.8), size: rand.int(1, 3),
      color: rand.bool(0.4) ? el.main : el.light, glow: 1.4, shrink: false, drag: 0.4,
    });
  }
  text.innerHTML = `ASSEMBLING<small>${escapeHtml(data.nft?.name || data.name)}</small>`;

  let last = performance.now();
  audio.unlock();
  audio.sfx('portal');

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    timer += dt; total += dt;

    ctx.fillStyle = '#05070c';
    ctx.fillRect(0, 0, W, H);

    // ground glow
    const grd = ctx.createRadialGradient(cx, feetY, 2, cx, feetY, 70);
    grd.addColorStop(0, withAlpha(el.main, 0.5));
    grd.addColorStop(1, withAlpha(el.main, 0));
    ctx.fillStyle = grd;
    ctx.fillRect(cx - 70, feetY - 40, 140, 70);

    const p = PHASES[phase];
    const prog = Math.min(1, timer / p.t);

    // the body reveals bottom-up as it assembles
    const img = getFrame(app, 'down', phase >= 2 ? 'levelup' : 'idle', Math.floor(total * 6) % 4);
    const dw = FRAME_W * scale, dh = FRAME_H * scale;
    const dx = Math.round(cx - dw / 2), dy = Math.round(feetY - dh + 9);

    const reveal = phase === 0 ? prog * 0.55 : phase === 1 ? 0.55 + prog * 0.45 : 1;
    const visH = Math.round(dh * reveal);
    ctx.save();
    ctx.globalAlpha = phase === 0 ? 0.35 + prog * 0.5 : 1;
    ctx.drawImage(img, 0, FRAME_H - Math.ceil(FRAME_H * reveal), FRAME_W, Math.ceil(FRAME_H * reveal),
      dx, dy + (dh - visH), dw, visH);
    ctx.restore();

    // scan line
    if (phase < 2) {
      ctx.fillStyle = withAlpha(el.light, 0.8);
      ctx.fillRect(dx - 6, dy + (dh - visH), dw + 12, 2);
    }

    if (phase >= 2) {
      for (let i = 0; i < 3; i++) particles.aura(cx, feetY - 12, data.power, 1);
      if (Math.random() < 0.3) {
        particles.spawn({
          x: cx + rand.range(-24, 24), y: feetY - rand.range(0, 60),
          vx: rand.range(-10, 10), vy: -rand.range(20, 60),
          life: rand.range(0.4, 0.9), size: rand.int(1, 3), color: el.main, glow: 1.4,
        });
      }
    }

    particles.update(dt);
    particles.draw(ctx, 0, 0);

    if (phase === 3) {
      const a = Math.min(1, timer / 0.5);
      ctx.globalAlpha = a;
      drawText(ctx, `WELCOME, ${data.name}`, cx, 18, { scale: 2, color: '#ffe9a8', align: 'center', outline: '#000' });
      ctx.globalAlpha = 1;
    }

    if (timer >= p.t) {
      timer = 0;
      phase++;
      if (phase === 1) { audio.sfx('cast'); text.innerHTML = `BINDING TRAITS<small>${(data.nft?.attributes || []).length} traits</small>`; }
      if (phase === 2) { audio.sfx('buff'); text.innerHTML = `AWAKENING ${getPower(data.power).name.toUpperCase()}<small>${getPower(data.power).icon}</small>`; }
      if (phase === 3) {
        audio.sfx('levelup');
        particles.burst(cx, feetY - 20, 'materialize', { color: el.light, count: 80 });
        text.innerHTML = `WELCOME TO BULLTOSHI PIXEL<small>${escapeHtml(data.name)}</small>`;
      }
      if (phase >= PHASES.length) {
        screen.classList.add('hidden');
        particles.clear();
        done();
        return;
      }
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
