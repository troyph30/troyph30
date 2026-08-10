/**
 * Original chiptune-style sound engine built entirely on the Web Audio API.
 * No audio files, no third-party samples, nothing copyrighted.
 *
 * The AudioContext is only created after a real user gesture, so browsers
 * that block autoplay never see a violation (and never log a warning).
 */

export type SoundName =
  | 'click'
  | 'select'
  | 'back'
  | 'feed'
  | 'eat'
  | 'play'
  | 'success'
  | 'clean'
  | 'bubble'
  | 'sleep'
  | 'wake'
  | 'levelup'
  | 'notify'
  | 'error'
  | 'coin'
  | 'boot'
  | 'pop';

type Wave = OscillatorType;

interface ToneSpec {
  freq: number;
  /** Optional glide target. */
  to?: number;
  start: number;
  duration: number;
  wave?: Wave;
  gain?: number;
}

const RECIPES: Record<SoundName, ToneSpec[]> = {
  click: [{ freq: 660, start: 0, duration: 0.05, wave: 'square', gain: 0.16 }],
  select: [
    { freq: 520, start: 0, duration: 0.05, wave: 'square', gain: 0.15 },
    { freq: 780, start: 0.05, duration: 0.07, wave: 'square', gain: 0.14 },
  ],
  back: [
    { freq: 480, start: 0, duration: 0.05, wave: 'square', gain: 0.13 },
    { freq: 300, start: 0.05, duration: 0.08, wave: 'square', gain: 0.12 },
  ],
  feed: [
    { freq: 400, to: 720, start: 0, duration: 0.12, wave: 'triangle', gain: 0.2 },
    { freq: 880, start: 0.12, duration: 0.1, wave: 'triangle', gain: 0.16 },
  ],
  eat: [
    { freq: 220, to: 140, start: 0, duration: 0.09, wave: 'square', gain: 0.16 },
    { freq: 260, to: 150, start: 0.11, duration: 0.09, wave: 'square', gain: 0.14 },
    { freq: 300, to: 170, start: 0.22, duration: 0.1, wave: 'square', gain: 0.13 },
  ],
  play: [
    { freq: 523, start: 0, duration: 0.08, wave: 'square', gain: 0.15 },
    { freq: 659, start: 0.08, duration: 0.08, wave: 'square', gain: 0.15 },
    { freq: 784, start: 0.16, duration: 0.12, wave: 'square', gain: 0.15 },
  ],
  success: [
    { freq: 660, start: 0, duration: 0.09, wave: 'square', gain: 0.16 },
    { freq: 880, start: 0.09, duration: 0.09, wave: 'square', gain: 0.16 },
    { freq: 1174, start: 0.18, duration: 0.16, wave: 'triangle', gain: 0.14 },
  ],
  clean: [
    { freq: 900, to: 1500, start: 0, duration: 0.16, wave: 'sine', gain: 0.12 },
    { freq: 1200, to: 1900, start: 0.12, duration: 0.16, wave: 'sine', gain: 0.1 },
  ],
  bubble: [{ freq: 700, to: 1300, start: 0, duration: 0.12, wave: 'sine', gain: 0.11 }],
  sleep: [
    { freq: 420, to: 200, start: 0, duration: 0.4, wave: 'sine', gain: 0.14 },
    { freq: 260, to: 130, start: 0.3, duration: 0.4, wave: 'sine', gain: 0.1 },
  ],
  wake: [
    { freq: 300, to: 700, start: 0, duration: 0.18, wave: 'triangle', gain: 0.15 },
    { freq: 700, to: 980, start: 0.16, duration: 0.18, wave: 'triangle', gain: 0.13 },
  ],
  levelup: [
    { freq: 523, start: 0, duration: 0.1, wave: 'square', gain: 0.15 },
    { freq: 659, start: 0.1, duration: 0.1, wave: 'square', gain: 0.15 },
    { freq: 784, start: 0.2, duration: 0.1, wave: 'square', gain: 0.15 },
    { freq: 1047, start: 0.3, duration: 0.28, wave: 'triangle', gain: 0.17 },
  ],
  notify: [
    { freq: 880, start: 0, duration: 0.07, wave: 'triangle', gain: 0.13 },
    { freq: 1174, start: 0.08, duration: 0.1, wave: 'triangle', gain: 0.12 },
  ],
  error: [
    { freq: 240, start: 0, duration: 0.1, wave: 'sawtooth', gain: 0.12 },
    { freq: 160, start: 0.1, duration: 0.16, wave: 'sawtooth', gain: 0.12 },
  ],
  coin: [
    { freq: 988, start: 0, duration: 0.06, wave: 'square', gain: 0.14 },
    { freq: 1319, start: 0.06, duration: 0.14, wave: 'square', gain: 0.13 },
  ],
  boot: [
    { freq: 392, start: 0, duration: 0.1, wave: 'square', gain: 0.13 },
    { freq: 523, start: 0.12, duration: 0.1, wave: 'square', gain: 0.13 },
    { freq: 784, start: 0.24, duration: 0.22, wave: 'triangle', gain: 0.15 },
  ],
  pop: [{ freq: 1000, to: 600, start: 0, duration: 0.07, wave: 'triangle', gain: 0.13 }],
};

/** Gentle four-bar loop in A minor — deliberately sparse so it never nags. */
const MUSIC_SEQUENCE = [
  220, 0, 330, 0, 262, 0, 330, 0, 196, 0, 294, 0, 247, 0, 294, 0, 220, 0, 349, 0, 262, 0, 330, 0,
  175, 0, 262, 0, 220, 0, 165, 0,
];
const MUSIC_STEP_SECONDS = 0.22;

class SoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private enabled = true;
  private musicEnabled = false;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private nextNoteTime = 0;
  private unlocked = false;

  /** Must be called from a user gesture handler. */
  unlock(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
    this.unlocked = true;
    if (this.musicEnabled) this.startMusic();
  }

  private ensureContext(): AudioContext | null {
    if (this.ctx) return this.ctx;
    try {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      const ctx = new Ctor();
      const master = ctx.createGain();
      master.gain.value = 0.6;
      master.connect(ctx.destination);
      const musicGain = ctx.createGain();
      musicGain.gain.value = 0.0;
      musicGain.connect(master);
      this.ctx = ctx;
      this.master = master;
      this.musicGain = musicGain;
      return ctx;
    } catch {
      // Audio simply isn't available — the game stays fully playable.
      return null;
    }
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  setMusicEnabled(on: boolean): void {
    this.musicEnabled = on;
    if (on) {
      if (this.unlocked) this.startMusic();
    } else {
      this.stopMusic();
    }
  }

  play(name: SoundName): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.master) return;
    if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);

    const recipe = RECIPES[name];
    if (!recipe) return;
    const now = ctx.currentTime;

    for (const tone of recipe) {
      try {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = tone.wave ?? 'square';
        const t0 = now + tone.start;
        const t1 = t0 + tone.duration;
        osc.frequency.setValueAtTime(tone.freq, t0);
        if (tone.to !== undefined) {
          osc.frequency.exponentialRampToValueAtTime(Math.max(20, tone.to), t1);
        }
        const peak = tone.gain ?? 0.15;
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.exponentialRampToValueAtTime(peak, t0 + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.0001, t1);
        osc.connect(gain);
        gain.connect(this.master);
        osc.start(t0);
        osc.stop(t1 + 0.02);
        osc.onended = () => {
          osc.disconnect();
          gain.disconnect();
        };
      } catch {
        /* a dropped blip is never worth breaking the game over */
      }
    }
  }

  /** Rising blip used by the mini-game as the combo climbs. */
  playPitched(base: number, index: number): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.master) return;
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t0 = ctx.currentTime;
      osc.type = 'square';
      osc.frequency.setValueAtTime(base * Math.pow(1.06, Math.min(index, 18)), t0);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(0.14, t0 + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.12);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(t0);
      osc.stop(t0 + 0.14);
      osc.onended = () => {
        osc.disconnect();
        gain.disconnect();
      };
    } catch {
      /* ignore */
    }
  }

  private startMusic(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.musicGain || this.musicTimer !== null) return;
    this.musicGain.gain.setTargetAtTime(0.055, ctx.currentTime, 0.4);
    this.nextNoteTime = ctx.currentTime + 0.1;
    this.musicStep = 0;
    // Lookahead scheduler: timers are imprecise, the audio clock is not.
    this.musicTimer = window.setInterval(() => this.scheduleMusic(), 60);
  }

  private scheduleMusic(): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicGain) return;
    while (this.nextNoteTime < ctx.currentTime + 0.4) {
      const freq = MUSIC_SEQUENCE[this.musicStep % MUSIC_SEQUENCE.length];
      if (freq > 0) {
        try {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, this.nextNoteTime);
          gain.gain.setValueAtTime(0.0001, this.nextNoteTime);
          gain.gain.exponentialRampToValueAtTime(0.6, this.nextNoteTime + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.0001, this.nextNoteTime + 0.2);
          osc.connect(gain);
          gain.connect(this.musicGain);
          osc.start(this.nextNoteTime);
          osc.stop(this.nextNoteTime + 0.24);
          osc.onended = () => {
            osc.disconnect();
            gain.disconnect();
          };
        } catch {
          /* ignore */
        }
      }
      this.nextNoteTime += MUSIC_STEP_SECONDS;
      this.musicStep += 1;
    }
  }

  private stopMusic(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.ctx && this.musicGain) {
      this.musicGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.2);
    }
  }
}

export const sound = new SoundEngine();
