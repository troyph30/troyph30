/**
 * The pet's animation brain: a small state machine, a registry of idle
 * behaviours, and the pose it produces each frame. No React, no canvas —
 * just timing and numbers, so behaviour can be reasoned about on its own.
 *
 * Design intent: the movement should read as a living animal, not as an
 * animated picture. That means small amplitudes, asymmetric timing, real
 * pauses, and organic noise instead of clean sine waves. Adding a new
 * behaviour is a single entry in IDLE_BEHAVIOURS.
 */

export type PetAnimationState =
  | 'IDLE'
  | 'FEED'
  | 'EAT'
  | 'PLAY'
  | 'SLEEP'
  | 'WAKE'
  | 'CLEAN'
  | 'HAPPY'
  | 'SAD'
  | 'HUNGRY'
  | 'SICK'
  | 'LEVEL_UP';

/** What the renderer needs to deform the artwork this frame. */
export interface Pose {
  /** Head swing, -1 (left) .. 1 (right). */
  headTurn: number;
  /** Head raise (+) / droop (-), in rig pixels. */
  headLift: number;
  /** Jaw opening, 0..1 — stretches the mouth band downwards. */
  jaw: number;
  /** Forward/backward body bend, -1..1. */
  lean: number;
  /** Whole-body hop offset in rig pixels (secondary motion only). */
  bounce: number;
  /** Chest expansion for breathing, 0..1. */
  breathe: number;
  /** Squash (>0 = wider and shorter), -1..1. */
  squash: number;
  /** Side-to-side travelling wave amplitude, in rig pixels. */
  wobble: number;
  /** Frequency multiplier for the wobble wave. */
  wobbleSpeed: number;
  /** High-frequency shiver, in rig pixels. */
  shiver: number;
  /** Eyelid closure, 0 (open) .. 1 (shut). */
  blink: number;
  /** Overall scale pulse. */
  scale: number;
  /** Celebration glow, 0..1. */
  glow: number;
  /** Whole-body horizontal drift, in rig pixels. */
  drift: number;
}

const NEUTRAL: Pose = {
  headTurn: 0,
  headLift: 0,
  jaw: 0,
  lean: 0,
  bounce: 0,
  breathe: 0,
  squash: 0,
  wobble: 0,
  wobbleSpeed: 1,
  shiver: 0,
  blink: 0,
  scale: 1,
  glow: 0,
  drift: 0,
};

export interface DriverInputs {
  action: 'idle' | 'eat' | 'play' | 'clean' | 'sleep' | 'happy' | 'sad' | 'levelup';
  sleeping: boolean;
  mood: string;
  hunger: number;
  energy: number;
  hygiene: number;
}

/* ------------------------------------------------------------------ *
 * Maths helpers
 * ------------------------------------------------------------------ */

const clamp01 = (n: number) => (n < 0 ? 0 : n > 1 ? 1 : n);
const smooth = (t: number) => {
  const x = clamp01(t);
  return x * x * (3 - 2 * x);
};
/** Rises to 1 and falls back to 0 across the window. */
const arc = (t: number) => Math.sin(clamp01(t) * Math.PI);
/** Ease with a small overshoot — movement that settles rather than stops dead. */
const settle = (t: number) => {
  const x = clamp01(t);
  return 1 - Math.pow(2, -9 * x) * Math.cos(x * 14);
};

const hash = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return (s - Math.floor(s)) * 2 - 1;
};

/** Smooth value noise in -1..1. Organic drift without visible periodicity. */
function noise(x: number, seed = 0): number {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  const a = hash(i + seed * 977);
  const b = hash(i + 1 + seed * 977);
  return a * (1 - u) + b * u;
}

/**
 * Breathing that isn't a sine wave: a quicker inhale, a brief hold at the top,
 * a long relaxed exhale, and a period that wanders slightly.
 */
function breathCurve(seconds: number, rate: number): number {
  const drift = 1 + noise(seconds * 0.05, 7) * 0.12;
  const phase = ((seconds * rate * drift) % 1 + 1) % 1;
  if (phase < 0.32) return smooth(phase / 0.32); // inhale
  if (phase < 0.42) return 1; // hold
  return 1 - smooth((phase - 0.42) / 0.58); // exhale
}

/* ------------------------------------------------------------------ *
 * Idle behaviour registry
 * ------------------------------------------------------------------ */

export interface BehaviourContext {
  /** Seconds since this behaviour started. */
  t: number;
  /** 0..1 through the behaviour's duration. */
  progress: number;
  /** Absolute clock in seconds, for continuous noise. */
  seconds: number;
  inputs: DriverInputs;
}

export interface IdleBehaviour {
  id: string;
  /** Relative likelihood of being chosen. */
  weight: number;
  /** [min, max] seconds. */
  duration: [number, number];
  /** Only offered when this passes. */
  when?: (inputs: DriverInputs) => boolean;
  /** Layered on top of the resting pose. */
  apply: (pose: Pose, c: BehaviourContext) => void;
}

/**
 * Small, specific movements. Most of the time the pet does almost nothing —
 * that stillness is what makes the occasional movement read as alive.
 */
export const IDLE_BEHAVIOURS: IdleBehaviour[] = [
  {
    id: 'settle',
    weight: 30,
    duration: [1.6, 3.4],
    apply: (pose, c) => {
      // Barely anything: a slow drift of weight, like standing still.
      pose.drift += noise(c.seconds * 0.14, 1) * 0.9;
      pose.headTurn += noise(c.seconds * 0.11, 2) * 0.12;
    },
  },
  {
    id: 'lookAround',
    weight: 15,
    duration: [1.4, 2.4],
    apply: (pose, c) => {
      const dir = hash(Math.floor(c.seconds / 7)) > 0 ? 1 : -1;
      // Turn, hold, drift back — with the return slower than the turn.
      const turn = c.progress < 0.28 ? smooth(c.progress / 0.28) : 1 - smooth((c.progress - 0.4) / 0.6);
      pose.headTurn += dir * turn * 0.7;
      pose.headLift += turn * 0.5;
    },
  },
  {
    id: 'doubleTake',
    weight: 5,
    duration: [0.9, 1.2],
    apply: (pose, c) => {
      // Caught something out of the corner of its eye.
      const snap = c.progress < 0.35 ? -smooth(c.progress / 0.35) : settle((c.progress - 0.35) / 0.65) - 1;
      pose.headTurn += snap * 0.85;
      pose.headLift += arc(c.progress) * 1.1;
    },
  },
  {
    id: 'sniff',
    weight: 12,
    duration: [1.1, 1.6],
    apply: (pose, c) => {
      const dip = arc(c.progress);
      pose.headLift -= dip * 1.6;
      pose.lean += dip * 0.12;
      // Three quick nose twitches rather than a smooth open.
      pose.jaw += Math.max(0, Math.sin(c.t * 17)) * 0.14 * dip;
    },
  },
  {
    id: 'earFlick',
    weight: 9,
    duration: [0.34, 0.5],
    apply: (pose, c) => {
      // Fast, tiny, only at the top of the body.
      pose.wobble += arc(c.progress) * 1.5;
      pose.wobbleSpeed = 9;
    },
  },
  {
    id: 'weightShift',
    weight: 13,
    duration: [1.8, 3.2],
    apply: (pose, c) => {
      const dir = hash(Math.floor(c.seconds / 11) + 3) > 0 ? 1 : -1;
      const amount = arc(c.progress);
      pose.drift += dir * amount * 2.2;
      pose.squash += amount * 0.025;
      pose.headTurn += dir * amount * 0.16;
    },
  },
  {
    id: 'headTilt',
    weight: 10,
    duration: [1.3, 2.2],
    apply: (pose, c) => {
      const dir = hash(Math.floor(c.seconds / 5) + 9) > 0 ? 1 : -1;
      const amount = c.progress < 0.3 ? smooth(c.progress / 0.3) : 1 - smooth((c.progress - 0.55) / 0.45);
      pose.headTurn += dir * amount * 0.3;
      pose.headLift += amount * 0.7;
      pose.lean -= dir * amount * 0.05;
    },
  },
  {
    id: 'stretch',
    weight: 6,
    duration: [1.3, 1.8],
    apply: (pose, c) => {
      const s = arc(c.progress);
      pose.headLift += s * 2.6;
      pose.squash -= s * 0.07;
      pose.lean -= s * 0.22;
      pose.jaw += Math.max(0, s - 0.6) * 0.8; // a little yawn at full stretch
    },
  },
  {
    id: 'hop',
    weight: 5,
    duration: [0.75, 0.95],
    apply: (pose, c) => {
      const lift = arc(c.progress);
      pose.bounce -= lift * 5;
      pose.squash += (1 - lift) * 0.07 - lift * 0.045;
    },
  },
  {
    id: 'shakeOff',
    weight: 4,
    duration: [0.55, 0.8],
    apply: (pose, c) => {
      // Shrugging off a fly.
      const s = arc(c.progress);
      pose.wobble += s * 2.4;
      pose.wobbleSpeed = 11;
      pose.headTurn += Math.sin(c.t * 34) * s * 0.2;
    },
  },
  {
    id: 'yawn',
    weight: 9,
    duration: [1.7, 2.3],
    when: (i) => i.energy < 58,
    apply: (pose, c) => {
      const open = c.progress < 0.4 ? smooth(c.progress / 0.4) : 1 - smooth((c.progress - 0.4) / 0.6);
      pose.jaw += open * 0.85;
      pose.headLift += open * 1.8;
      pose.blink = Math.max(pose.blink, open * 0.9);
      pose.squash -= open * 0.03;
    },
  },
  {
    id: 'droop',
    weight: 11,
    duration: [2.2, 3.6],
    when: (i) => i.energy < 42,
    apply: (pose, c) => {
      // Head sinks, then jerks back up — fighting sleep.
      const sink = c.progress < 0.75 ? smooth(c.progress / 0.75) : 1 - smooth((c.progress - 0.75) / 0.25);
      pose.headLift -= sink * 2.6;
      pose.lean += sink * 0.12;
      pose.blink = Math.max(pose.blink, sink * 0.55);
    },
  },
  {
    id: 'perkUp',
    weight: 7,
    duration: [0.9, 1.4],
    when: (i) => i.energy > 45,
    apply: (pose, c) => {
      const up = settle(c.progress);
      pose.headLift += up * 1.9;
      pose.headTurn += Math.sin(c.progress * Math.PI * 2) * 0.18;
    },
  },
];

/** Transient states run for a fixed time, then hand back to the mood state. */
const DURATIONS: Partial<Record<PetAnimationState, number>> = {
  FEED: 700,
  EAT: 2200,
  PLAY: 1900,
  CLEAN: 4000,
  WAKE: 1300,
  HAPPY: 1000,
  LEVEL_UP: 2100,
};

/** Which behaviours suit which resting state, and how eager it is to move. */
const RESTING_TEMPO: Record<string, { gapMin: number; gapVar: number; bias: Record<string, number> }> = {
  IDLE: { gapMin: 2.6, gapVar: 5.0, bias: {} },
  HUNGRY: { gapMin: 1.4, gapVar: 2.4, bias: { sniff: 3, lookAround: 2, weightShift: 1.6, settle: 0.4 } },
  SAD: { gapMin: 4.2, gapVar: 6.0, bias: { settle: 2.5, weightShift: 1.2, hop: 0, doubleTake: 0, perkUp: 0 } },
  SICK: { gapMin: 3.6, gapVar: 5.5, bias: { settle: 2, hop: 0, stretch: 0, perkUp: 0, doubleTake: 0 } },
};

/* ------------------------------------------------------------------ *
 * Driver
 * ------------------------------------------------------------------ */

export class PetAnimationDriver {
  private state: PetAnimationState = 'IDLE';
  private stateStart = 0;
  private queue: PetAnimationState[] = [];
  private base: PetAnimationState = 'IDLE';

  private behaviour: IdleBehaviour | null = null;
  private behaviourStart = 0;
  private behaviourDuration = 1;
  private nextBehaviourAt = 0;

  private blinkStart = -9999;
  private blinkDuration = 0.13;
  private blinkDepth = 1;
  private nextBlinkAt = 0;
  private blinkQueued = 0;

  private lastSleeping = false;
  private lastAction: DriverInputs['action'] = 'idle';

  constructor(now: number) {
    this.stateStart = now;
    this.nextBehaviourAt = now + 1500;
    this.nextBlinkAt = now + 1400 + Math.random() * 2000;
  }

  getState(): PetAnimationState {
    return this.state;
  }

  /** The behaviour currently playing — useful for debugging and tests. */
  getBehaviour(): string | null {
    return this.behaviour?.id ?? null;
  }

  private baseFor(inputs: DriverInputs): PetAnimationState {
    if (inputs.sleeping) return 'SLEEP';
    if (inputs.mood === 'SICK') return 'SICK';
    if (inputs.hunger < 30) return 'HUNGRY';
    if (inputs.mood === 'SAD' || inputs.mood === 'BORED') return 'SAD';
    return 'IDLE';
  }

  private enter(state: PetAnimationState, now: number) {
    this.state = state;
    this.stateStart = now;
    // An interaction interrupts whatever fidget was in progress.
    this.behaviour = null;
    this.nextBehaviourAt = now + 900;
  }

  sync(inputs: DriverInputs, now: number) {
    this.base = this.baseFor(inputs);

    if (inputs.sleeping !== this.lastSleeping) {
      this.lastSleeping = inputs.sleeping;
      this.queue = [];
      if (inputs.sleeping) this.enter('SLEEP', now);
      else {
        this.enter('WAKE', now);
        this.queue = ['HAPPY'];
      }
      return;
    }

    if (inputs.action !== this.lastAction) {
      this.lastAction = inputs.action;
      switch (inputs.action) {
        case 'eat':
          this.enter('FEED', now);
          this.queue = ['EAT', 'HAPPY'];
          return;
        case 'play':
          this.enter('PLAY', now);
          this.queue = ['HAPPY'];
          return;
        case 'clean':
          this.enter('CLEAN', now);
          this.queue = ['HAPPY'];
          return;
        case 'levelup':
          this.enter('LEVEL_UP', now);
          this.queue = ['HAPPY'];
          return;
        case 'happy':
          this.enter('HAPPY', now);
          this.queue = [];
          return;
        default:
          break;
      }
    }

    if (DURATIONS[this.state] === undefined && this.state !== this.base) {
      this.enter(this.base, now);
    }
  }

  private advance(now: number) {
    const duration = DURATIONS[this.state];
    if (duration === undefined) return;
    if (now - this.stateStart < duration) return;
    const next = this.queue.shift();
    this.enter(next ?? this.base, now);
  }

  /** Weighted pick from the behaviours allowed in the current resting state. */
  private pickBehaviour(inputs: DriverInputs): IdleBehaviour | null {
    const tempo = RESTING_TEMPO[this.state] ?? RESTING_TEMPO.IDLE;
    const pool: { b: IdleBehaviour; w: number }[] = [];
    let total = 0;
    for (const b of IDLE_BEHAVIOURS) {
      if (b.when && !b.when(inputs)) continue;
      const w = b.weight * (tempo.bias[b.id] ?? 1);
      if (w <= 0) continue;
      pool.push({ b, w });
      total += w;
    }
    if (!total) return null;
    let roll = Math.random() * total;
    for (const entry of pool) {
      roll -= entry.w;
      if (roll <= 0) return entry.b;
    }
    return pool[pool.length - 1].b;
  }

  private updateBehaviour(now: number, inputs: DriverInputs) {
    if (this.behaviour && (now - this.behaviourStart) / 1000 > this.behaviourDuration) {
      this.behaviour = null;
    }
    if (this.behaviour || now < this.nextBehaviourAt) return;

    const picked = this.pickBehaviour(inputs);
    if (!picked) return;
    const [min, max] = picked.duration;
    this.behaviour = picked;
    this.behaviourStart = now;
    this.behaviourDuration = min + Math.random() * (max - min);

    const tempo = RESTING_TEMPO[this.state] ?? RESTING_TEMPO.IDLE;
    this.nextBehaviourAt =
      now + this.behaviourDuration * 1000 + (tempo.gapMin + Math.random() * tempo.gapVar) * 1000;
  }

  private updateBlink(now: number, inputs: DriverInputs) {
    if (inputs.sleeping) return;
    if (now < this.nextBlinkAt) return;

    const drowsy = inputs.energy < 38;
    this.blinkStart = now;
    // Slow, heavy blinks when tired; quick ones otherwise. Every so often a
    // half-blink, which is what makes a run of blinks stop looking metronomic.
    this.blinkDuration = drowsy ? 0.24 + Math.random() * 0.12 : 0.1 + Math.random() * 0.07;
    this.blinkDepth = Math.random() < 0.18 ? 0.55 + Math.random() * 0.2 : 1;

    if (this.blinkQueued > 0) {
      this.blinkQueued -= 1;
      this.nextBlinkAt = now + this.blinkDuration * 1000 + 120 + Math.random() * 90;
    } else {
      if (Math.random() < 0.22) this.blinkQueued = 1; // occasional double blink
      const base = drowsy ? 1500 : 2600;
      this.nextBlinkAt = now + base + Math.random() * (drowsy ? 2200 : 4200);
    }
  }

  private blinkAmount(now: number): number {
    const since = (now - this.blinkStart) / 1000;
    if (since < 0 || since > this.blinkDuration) return 0;
    // Lids close faster than they open.
    const t = since / this.blinkDuration;
    const shape = t < 0.4 ? smooth(t / 0.4) : 1 - smooth((t - 0.4) / 0.6);
    return shape * this.blinkDepth;
  }

  frame(now: number, inputs: DriverInputs): { state: PetAnimationState; pose: Pose } {
    this.advance(now);

    const resting =
      this.state === 'IDLE' ||
      this.state === 'HUNGRY' ||
      this.state === 'SAD' ||
      this.state === 'SICK';
    if (resting) this.updateBehaviour(now, inputs);
    this.updateBlink(now, inputs);

    const t = (now - this.stateStart) / 1000;
    const duration = DURATIONS[this.state];
    const progress = duration ? clamp01((now - this.stateStart) / duration) : 0;
    const seconds = now / 1000;
    const pose: Pose = { ...NEUTRAL };

    const breathRate = inputs.sleeping ? 0.22 : this.state === 'SICK' ? 0.55 : 0.38;
    pose.breathe = breathCurve(seconds, breathRate);
    pose.blink = this.blinkAmount(now);

    switch (this.state) {
      case 'IDLE':
        break;

      case 'HUNGRY':
        pose.lean += 0.1;
        pose.jaw += 0.05 + Math.max(0, noise(seconds * 0.9, 4)) * 0.08;
        break;

      case 'SAD':
        pose.lean += 0.3;
        pose.headLift -= 2.4 + breathCurve(seconds, 0.2) * 0.5;
        pose.squash += 0.04;
        pose.breathe *= 0.7;
        break;

      case 'SICK':
        pose.headLift -= 1.8;
        pose.lean += 0.22;
        pose.shiver += 0.35 + Math.max(0, noise(seconds * 0.6, 5)) * 0.5;
        pose.wobble += 0.7;
        pose.wobbleSpeed = 0.7;
        break;

      case 'FEED':
        // Anticipation: notices the food, leans in, opens up.
        pose.lean -= 0.4 * smooth(progress);
        pose.headLift += smooth(progress) * 1.8;
        pose.jaw += smooth(progress) * 0.45;
        pose.drift += smooth(progress) * 2.5;
        pose.headTurn += smooth(progress) * 0.18;
        break;

      case 'EAT': {
        // Chews in bursts with a swallow at the end, not a metronome.
        const bursts = t < 1.5 ? Math.abs(Math.sin(t * Math.PI * 3.4)) : 0;
        const swallow = t >= 1.5 ? arc((t - 1.5) / 0.7) : 0;
        pose.jaw += 0.2 + bursts * 0.6;
        pose.headLift -= 1.2 + bursts * 1.2 - swallow * 1.6;
        pose.squash += bursts * 0.05;
        pose.lean -= 0.2 - swallow * 0.3;
        pose.headTurn += noise(t * 2.2, 6) * 0.1;
        pose.bounce -= bursts * 0.9;
        break;
      }

      case 'PLAY': {
        const hop = Math.abs(Math.sin(t * Math.PI * 2.4));
        pose.bounce -= hop * 13;
        pose.squash += (1 - hop) * 0.17 - hop * 0.09;
        pose.lean += Math.sin(t * Math.PI * 2.4) * 0.24;
        pose.headTurn += Math.sin(t * Math.PI * 4.8) * 0.4;
        pose.jaw += hop * 0.3;
        pose.headLift += hop * 1.6;
        break;
      }

      case 'CLEAN': {
        // Sits down into the tub, gets scrubbed, then shakes off at 3.2s.
        const settle = smooth(clamp01(t / 0.6));
        const scrub = clamp01((t - 0.9) / 1.8);
        const shake = arc(clamp01((t - 3.1) / 0.7));
        const dry = smooth(clamp01((t - 3.7) / 0.3));

        pose.bounce += settle * 5 - shake * 3 - dry * 4;
        pose.squash += settle * 0.06 + shake * 0.07 - dry * 0.05;

        // Being scrubbed: a slow sway with the odd contented wiggle.
        pose.wobble += scrub > 0 && t < 3 ? 1.1 + Math.max(0, noise(t * 1.6, 21)) * 1.6 : 0;
        pose.wobbleSpeed = 2.2;
        pose.headTurn += Math.sin(t * 1.9) * 0.18 * (t < 3 ? 1 : 0);
        pose.headLift += Math.sin(t * 2.4) * 0.6 * (t < 3 ? 1 : 0);
        pose.blink = Math.max(pose.blink, t > 0.8 && t < 2.9 ? 0.45 : 0);

        // The shake: fast, whole-body, exactly when the water stops.
        pose.wobble += shake * 4.2;
        if (shake > 0.05) pose.wobbleSpeed = 9;
        pose.headTurn += Math.sin(t * Math.PI * 14) * shake * 0.6;
        pose.blink = Math.max(pose.blink, shake * 0.9);
        break;
      }

      case 'SLEEP': {
        const deep = breathCurve(seconds, 0.22);
        pose.blink = 1;
        pose.headLift -= 3 + deep * 1.1;
        pose.lean += 0.24;
        pose.squash += 0.08 + deep * 0.04;
        pose.breathe = deep;
        pose.wobble += 0.4;
        pose.wobbleSpeed = 0.25;
        // The occasional twitch of a dreaming animal.
        const twitch = noise(seconds * 0.35, 8);
        if (twitch > 0.86) pose.shiver += (twitch - 0.86) * 4;
        break;
      }

      case 'WAKE': {
        const stretch = arc(progress);
        pose.headLift += stretch * 4;
        pose.squash -= stretch * 0.16;
        pose.lean -= stretch * 0.4;
        pose.bounce -= stretch * 3;
        pose.jaw += Math.max(0, stretch - 0.35) * 0.9;
        pose.blink = Math.max(0, 1 - smooth(progress * 1.4));
        pose.headTurn += Math.sin(progress * Math.PI * 2) * 0.22;
        break;
      }

      case 'HAPPY': {
        const hop = Math.abs(Math.sin(progress * Math.PI * 2));
        pose.bounce -= hop * 9;
        pose.squash += (1 - hop) * 0.13 - hop * 0.07;
        pose.headTurn += Math.sin(progress * Math.PI * 4) * 0.32;
        pose.jaw += hop * 0.3;
        pose.headLift += hop * 1.3;
        break;
      }

      case 'LEVEL_UP': {
        const rise = smooth(clamp01(progress * 2));
        const down = smooth(clamp01((progress - 0.55) / 0.45));
        pose.bounce += -rise * 12 + down * 12;
        pose.scale = 1 + rise * 0.07 - down * 0.07;
        pose.glow = arc(progress);
        pose.headLift += rise * 2.4 - down * 2.4;
        pose.headTurn += Math.sin(progress * Math.PI * 6) * 0.24;
        pose.squash += -rise * 0.09 + down * 0.09;
        break;
      }
    }

    // Idle behaviours layer on top of the resting pose.
    if (resting && this.behaviour) {
      this.behaviour.apply(pose, {
        t: (now - this.behaviourStart) / 1000,
        progress: clamp01((now - this.behaviourStart) / (this.behaviourDuration * 1000)),
        seconds,
        inputs,
      });
    }

    // A constant whisper of noise so nothing is ever perfectly still.
    if (!inputs.sleeping) {
      pose.drift += noise(seconds * 0.23, 11) * 0.35;
      pose.headTurn += noise(seconds * 0.31, 12) * 0.05;
    }

    return { state: this.state, pose };
  }
}
