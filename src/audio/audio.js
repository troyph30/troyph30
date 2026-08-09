// ============================================================================
//  AUDIO — synthesised SFX + procedural music.
// ============================================================================
//  No audio assets are required to play. If files are dropped into
//  /assets/audio/<name>.(ogg|mp3) they are used instead of the synth voice, so
//  swapping in real audio later is a drop-in change (spec §46).
// ============================================================================

import { settings } from '../core/storage.js';
import { bus, EV } from '../core/events.js';

const SFX_DEFS = {
  hit:     { type: 'noise', freq: 320, dur: 0.09, gain: 0.30, decay: 12, filter: 900 },
  crit:    { type: 'noise', freq: 520, dur: 0.16, gain: 0.42, decay: 9,  filter: 1600, sweep: -600 },
  swing:   { type: 'noise', freq: 800, dur: 0.10, gain: 0.16, decay: 18, filter: 2400, sweep: -1200 },
  hurt:    { type: 'saw',   freq: 220, dur: 0.16, gain: 0.24, decay: 10, sweep: -120 },
  die:     { type: 'saw',   freq: 180, dur: 0.5,  gain: 0.26, decay: 4,  sweep: -140 },
  cast:    { type: 'sine',  freq: 440, dur: 0.22, gain: 0.22, decay: 8,  sweep: 380 },
  zap:     { type: 'square', freq: 900, dur: 0.14, gain: 0.18, decay: 14, sweep: -500 },
  boom:    { type: 'noise', freq: 120, dur: 0.42, gain: 0.42, decay: 5,  filter: 500 },
  storm:   { type: 'noise', freq: 200, dur: 0.6,  gain: 0.3,  decay: 3,  filter: 800 },
  dash:    { type: 'noise', freq: 600, dur: 0.16, gain: 0.16, decay: 12, filter: 1800, sweep: 900 },
  heal:    { type: 'sine',  freq: 520, dur: 0.4,  gain: 0.2,  decay: 5,  sweep: 320 },
  buff:    { type: 'triangle', freq: 330, dur: 0.35, gain: 0.2, decay: 6, sweep: 220 },
  coin:    { type: 'square', freq: 1180, dur: 0.09, gain: 0.16, decay: 16, sweep: 420 },
  levelup: { type: 'arp',   notes: [523, 659, 784, 1047], dur: 0.11, gain: 0.24 },
  quest:   { type: 'arp',   notes: [440, 554, 659], dur: 0.13, gain: 0.2 },
  chest:   { type: 'arp',   notes: [392, 523, 659, 784], dur: 0.09, gain: 0.22 },
  ui:      { type: 'square', freq: 700, dur: 0.04, gain: 0.10, decay: 26 },
  uiBack:  { type: 'square', freq: 400, dur: 0.05, gain: 0.09, decay: 24 },
  error:   { type: 'square', freq: 180, dur: 0.13, gain: 0.14, decay: 12 },
  step:    { type: 'noise', freq: 200, dur: 0.05, gain: 0.05, decay: 30, filter: 600 },
  thunder: { type: 'noise', freq: 80,  dur: 1.1,  gain: 0.4,  decay: 2.4, filter: 320 },
  portal:  { type: 'sine',  freq: 260, dur: 0.7,  gain: 0.24, decay: 3, sweep: 500 },
  gather:  { type: 'noise', freq: 260, dur: 0.14, gain: 0.2, decay: 14, filter: 700 },
  upgrade: { type: 'arp',   notes: [659, 784, 988], dur: 0.1, gain: 0.22 },
  fail:    { type: 'saw',   freq: 200, dur: 0.3, gain: 0.2, decay: 7, sweep: -110 },
};

// --- procedural music: one scale + chord loop per track --------------------
const SCALE = { minor: [0, 2, 3, 5, 7, 8, 10], major: [0, 2, 4, 5, 7, 9, 11], dorian: [0, 2, 3, 5, 7, 9, 10] };

const TRACKS = {
  village:  { root: 57, scale: 'major',  bpm: 92,  wave: 'triangle', bass: 'sine',     mood: 0.9, prog: [0, 5, 3, 4] },
  forest:   { root: 55, scale: 'dorian', bpm: 84,  wave: 'triangle', bass: 'sine',     mood: 0.75, prog: [0, 3, 5, 4] },
  wild:     { root: 53, scale: 'minor',  bpm: 96,  wave: 'square',   bass: 'triangle', mood: 0.7, prog: [0, 5, 3, 6] },
  cave:     { root: 45, scale: 'minor',  bpm: 68,  wave: 'sine',     bass: 'sine',     mood: 0.45, prog: [0, 6, 3, 5] },
  volcano:  { root: 48, scale: 'minor',  bpm: 104, wave: 'sawtooth', bass: 'square',   mood: 0.6, prog: [0, 1, 5, 6] },
  frozen:   { root: 60, scale: 'minor',  bpm: 72,  wave: 'sine',     bass: 'triangle', mood: 0.55, prog: [0, 3, 6, 4] },
  shadow:   { root: 43, scale: 'minor',  bpm: 88,  wave: 'sawtooth', bass: 'sine',     mood: 0.4, prog: [0, 6, 1, 5] },
  arena:    { root: 50, scale: 'minor',  bpm: 118, wave: 'square',   bass: 'square',   mood: 0.8, prog: [0, 5, 0, 6] },
  battle:   { root: 50, scale: 'minor',  bpm: 132, wave: 'square',   bass: 'sawtooth', mood: 1.0, prog: [0, 5, 6, 4] },
  boss:     { root: 41, scale: 'minor',  bpm: 140, wave: 'sawtooth', bass: 'sawtooth', mood: 1.0, prog: [0, 1, 6, 5] },
  night:    { root: 52, scale: 'minor',  bpm: 64,  wave: 'sine',     bass: 'sine',     mood: 0.35, prog: [0, 5, 3, 4] },
};

const midiToHz = (m) => 440 * Math.pow(2, (m - 69) / 12);

class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.track = null;
    this.trackName = null;
    this.step = 0;
    this.nextTime = 0;
    this.timer = null;
    this.buffers = new Map();
    this.unlocked = false;
    this.noiseBuf = null;
  }

  /** Browsers require a user gesture before audio can start. */
  unlock() {
    if (this.unlocked) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = settings.data.volume ?? 0.6;
    this.master.connect(this.ctx.destination);
    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = settings.data.music ? 0.32 : 0;
    this.musicGain.connect(this.master);
    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = settings.data.sfx ? 1 : 0;
    this.sfxGain.connect(this.master);

    // one shared noise buffer for percussive sounds
    const len = this.ctx.sampleRate * 1.2;
    this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

    this.unlocked = true;
    if (this.ctx.state === 'suspended') this.ctx.resume();
    if (this.pendingTrack) this.playMusic(this.pendingTrack);
  }

  setVolume(v) { settings.set('volume', v); if (this.master) this.master.gain.value = v; }
  setMusic(on) { settings.set('music', on); if (this.musicGain) this.musicGain.gain.value = on ? 0.32 : 0; }
  setSfx(on) { settings.set('sfx', on); if (this.sfxGain) this.sfxGain.gain.value = on ? 1 : 0; }

  // -------------------------------------------------------------------------
  //  SFX
  // -------------------------------------------------------------------------
  async loadSample(name, url) {
    if (!this.ctx) return null;
    try {
      const res = await fetch(url);
      if (!res.ok) return null;
      const buf = await this.ctx.decodeAudioData(await res.arrayBuffer());
      this.buffers.set(name, buf);
      return buf;
    } catch { return null; }
  }

  sfx(name, opts = {}) {
    if (!this.unlocked || !settings.data.sfx) return;
    const ctx = this.ctx;
    if (ctx.state === 'suspended') ctx.resume();

    const sample = this.buffers.get(name);
    if (sample) {
      const src = ctx.createBufferSource();
      src.buffer = sample;
      src.playbackRate.value = opts.rate || 1;
      const g = ctx.createGain();
      g.gain.value = opts.gain ?? 0.6;
      src.connect(g); g.connect(this.sfxGain);
      src.start();
      return;
    }

    const def = SFX_DEFS[name];
    if (!def) return;
    const t = ctx.currentTime;

    if (def.type === 'arp') {
      def.notes.forEach((f, i) => this._tone('triangle', f, t + i * def.dur, def.dur * 1.6, def.gain, 0));
      return;
    }
    if (def.type === 'noise') {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const filt = ctx.createBiquadFilter();
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(def.filter || 1200, t);
      if (def.sweep) filt.frequency.exponentialRampToValueAtTime(Math.max(80, (def.filter || 1200) + def.sweep), t + def.dur);
      const g = ctx.createGain();
      g.gain.setValueAtTime(def.gain * (opts.gain ?? 1), t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + def.dur);
      src.connect(filt); filt.connect(g); g.connect(this.sfxGain);
      src.start(t); src.stop(t + def.dur + 0.02);
      return;
    }
    this._tone(def.type, def.freq * (opts.rate || 1), t, def.dur, def.gain * (opts.gain ?? 1), def.sweep || 0);
  }

  _tone(type, freq, start, dur, gain, sweep) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = type === 'saw' ? 'sawtooth' : type;
    osc.frequency.setValueAtTime(freq, start);
    if (sweep) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + sweep), start + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), start + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(g); g.connect(this.sfxGain);
    osc.start(start); osc.stop(start + dur + 0.03);
  }

  // -------------------------------------------------------------------------
  //  Music — a 16-step sequencer over a 4-chord progression
  // -------------------------------------------------------------------------
  playMusic(name) {
    if (!this.unlocked) { this.pendingTrack = name; return; }
    if (this.trackName === name) return;
    this.trackName = name;
    this.track = TRACKS[name] || TRACKS.village;
    this.step = 0;
    this.nextTime = this.ctx.currentTime + 0.1;
    if (!this.timer) this.timer = setInterval(() => this._schedule(), 60);
  }

  stopMusic() { clearInterval(this.timer); this.timer = null; this.trackName = null; }

  _schedule() {
    if (!this.ctx || !this.track || !settings.data.music) return;
    const spb = 60 / this.track.bpm / 2;   // eighth notes
    while (this.nextTime < this.ctx.currentTime + 0.35) {
      this._playStep(this.step, this.nextTime, spb);
      this.step = (this.step + 1) % 32;
      this.nextTime += spb;
    }
  }

  _playStep(step, t, spb) {
    const tr = this.track;
    const scale = SCALE[tr.scale];
    const chordIdx = tr.prog[Math.floor(step / 8) % tr.prog.length];
    const g = this.musicGain;
    const ctx = this.ctx;

    const note = (midi, dur, gain, wave) => {
      const osc = ctx.createOscillator();
      osc.type = wave;
      osc.frequency.value = midiToHz(midi);
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.exponentialRampToValueAtTime(gain, t + 0.02);
      env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(env); env.connect(g);
      osc.start(t); osc.stop(t + dur + 0.05);
    };

    // bass on every downbeat
    if (step % 4 === 0) note(tr.root - 12 + scale[chordIdx % scale.length], spb * 3.2, 0.16, tr.bass);
    // chord pad every half bar
    if (step % 8 === 0) {
      for (const iv of [0, 2, 4]) {
        note(tr.root + scale[(chordIdx + iv) % scale.length], spb * 6, 0.05, 'sine');
      }
    }
    // melody arpeggio
    const melodyOn = tr.mood > 0.5 ? (step % 2 === 0) : (step % 4 === 0);
    if (melodyOn) {
      const deg = (chordIdx + [0, 2, 4, 2, 5, 4, 2, 0][Math.floor(step / 2) % 8]) % scale.length;
      const oct = tr.mood > 0.8 && step % 8 === 6 ? 12 : 0;
      note(tr.root + 12 + scale[deg] + oct, spb * 1.6, 0.075, tr.wave);
    }
    // hat
    if (tr.mood > 0.6 && step % 2 === 1) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      const f = ctx.createBiquadFilter();
      f.type = 'highpass'; f.frequency.value = 6000;
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.05, t);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
      src.connect(f); f.connect(env); env.connect(g);
      src.start(t); src.stop(t + 0.06);
    }
  }

  /** Picks a track from zone + time + combat context. */
  contextTrack({ zone, isNight, inCombat, bossFight }) {
    if (bossFight) return 'boss';
    if (inCombat) return 'battle';
    if (isNight && (zone === 'village' || zone === 'forest')) return 'night';
    return TRACKS[zone] ? zone : 'village';
  }
}

export const audio = new AudioEngine();

bus.on('world:thunder', () => audio.sfx('thunder'));
bus.on(EV.LEVEL_UP, () => audio.sfx('levelup'));
bus.on(EV.QUEST_COMPLETE, () => audio.sfx('quest'));
bus.on(EV.CHEST_OPENED, () => audio.sfx('chest'));
