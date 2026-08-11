/**
 * The pet's animation brain: a small state machine plus the pose it produces
 * each frame. Kept free of React and of canvas code so it can be reasoned
 * about (and reused) on its own.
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
  /** Horizontal drift toward the food bowl, in rig pixels. */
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

/** Transient states run for a fixed time, then hand back to the mood state. */
const DURATIONS: Partial<Record<PetAnimationState, number>> = {
  FEED: 620,
  EAT: 2000,
  PLAY: 1900,
  CLEAN: 1900,
  WAKE: 1100,
  HAPPY: 900,
  LEVEL_UP: 2100,
};

type IdleBehaviour = 'rest' | 'lookLeft' | 'lookRight' | 'hop' | 'stretch' | 'shuffle' | 'perk';

const IDLE_BEHAVIOURS: IdleBehaviour[] = [
  'rest',
  'lookLeft',
  'lookRight',
  'hop',
  'stretch',
  'shuffle',
  'perk',
];

const clamp01 = (n: number) => (n < 0 ? 0 : n > 1 ? 1 : n);
const smooth = (t: number) => {
  const x = clamp01(t);
  return x * x * (3 - 2 * x);
};
/** Rises to 1 and falls back to 0 across the window. */
const arc = (t: number) => Math.sin(clamp01(t) * Math.PI);

export interface DriverInputs {
  /** Transient action coming from the game (feed, play, clean, level up…). */
  action: 'idle' | 'eat' | 'play' | 'clean' | 'sleep' | 'happy' | 'sad' | 'levelup';
  sleeping: boolean;
  mood: string;
  hunger: number;
  energy: number;
  hygiene: number;
}

/**
 * Drives state transitions and turns time into a Pose.
 *
 * Transient actions queue up (FEED → EAT → HAPPY) and always fall back to the
 * state implied by the pet's mood, so the machine can never get stuck.
 */
export class PetAnimationDriver {
  private state: PetAnimationState = 'IDLE';
  private stateStart = 0;
  private queue: PetAnimationState[] = [];
  private base: PetAnimationState = 'IDLE';

  private idle: IdleBehaviour = 'rest';
  private idleStart = 0;
  private idleDuration = 1500;
  private nextIdleAt = 0;

  private blinkStart = -9999;
  private nextBlinkAt = 0;
  private blinkDouble = false;

  private lastSleeping = false;
  private lastAction: DriverInputs['action'] = 'idle';

  constructor(now: number) {
    this.stateStart = now;
    this.nextIdleAt = now + 1200;
    this.nextBlinkAt = now + 1800;
  }

  getState(): PetAnimationState {
    return this.state;
  }

  /** Recomputes the resting state from the pet's stats/mood. */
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
  }

  /** Called whenever game inputs change; queues the matching animation. */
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

    // Resting states follow the mood immediately.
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

  private updateIdle(now: number) {
    if (now < this.nextIdleAt) {
      if (now - this.idleStart > this.idleDuration) this.idle = 'rest';
      return;
    }
    // Weighted pick so the pet mostly rests and only occasionally acts up.
    const roll = Math.random();
    this.idle =
      roll < 0.34
        ? 'rest'
        : IDLE_BEHAVIOURS[1 + Math.floor(Math.random() * (IDLE_BEHAVIOURS.length - 1))];
    this.idleStart = now;
    this.idleDuration = this.idle === 'rest' ? 1600 : 900 + Math.random() * 900;
    this.nextIdleAt = now + this.idleDuration + 1800 + Math.random() * 4200;
  }

  private updateBlink(now: number, sleeping: boolean) {
    if (sleeping) return;
    if (now >= this.nextBlinkAt) {
      this.blinkStart = now;
      this.blinkDouble = Math.random() < 0.25;
      this.nextBlinkAt = now + 2600 + Math.random() * 4600;
    }
  }

  private blinkAmount(now: number): number {
    const since = now - this.blinkStart;
    const one = (t: number) => (t < 0 || t > 150 ? 0 : arc(t / 150));
    return Math.max(one(since), this.blinkDouble ? one(since - 260) : 0);
  }

  /** Produces the pose for this instant. */
  frame(now: number, inputs: DriverInputs): { state: PetAnimationState; pose: Pose } {
    this.advance(now);
    if (this.state === 'IDLE' || this.state === 'HUNGRY' || this.state === 'SAD') {
      this.updateIdle(now);
    }
    this.updateBlink(now, inputs.sleeping);

    const t = (now - this.stateStart) / 1000;
    const duration = DURATIONS[this.state];
    const progress = duration ? clamp01((now - this.stateStart) / duration) : 0;
    const seconds = now / 1000;
    const pose: Pose = { ...NEUTRAL };

    // Breathing underlies everything except the most energetic states.
    const breathRate = inputs.sleeping ? 0.55 : this.state === 'SICK' ? 1.5 : 1.05;
    pose.breathe = (Math.sin(seconds * breathRate * Math.PI) + 1) / 2;
    pose.blink = this.blinkAmount(now);

    switch (this.state) {
      case 'IDLE': {
        const local = (now - this.idleStart) / this.idleDuration;
        switch (this.idle) {
          case 'lookLeft':
            pose.headTurn = -arc(local) * 0.9;
            break;
          case 'lookRight':
            pose.headTurn = arc(local) * 0.9;
            break;
          case 'hop': {
            const hops = Math.abs(Math.sin(local * Math.PI * 2));
            pose.bounce = -hops * 7 * (1 - local * 0.4);
            pose.squash = (1 - hops) * 0.16 - hops * 0.08;
            break;
          }
          case 'stretch':
            pose.headLift = arc(local) * 3.5;
            pose.squash = -arc(local) * 0.13;
            pose.lean = -arc(local) * 0.35;
            break;
          case 'shuffle':
            pose.wobble = arc(local) * 2.4;
            pose.wobbleSpeed = 3.4;
            pose.drift = Math.sin(local * Math.PI * 2) * 3;
            break;
          case 'perk':
            pose.headLift = arc(local) * 2.2;
            pose.headTurn = Math.sin(local * Math.PI * 3) * 0.35;
            break;
          default:
            pose.wobble = 0.5;
            pose.wobbleSpeed = 0.5;
            break;
        }
        break;
      }

      case 'HUNGRY': {
        const local = (now - this.idleStart) / this.idleDuration;
        pose.headTurn = Math.sin(seconds * 2.2) * 0.45;
        pose.jaw = 0.12 + Math.max(0, Math.sin(seconds * 3.1)) * 0.16;
        pose.lean = 0.16;
        if (this.idle === 'hop' || this.idle === 'shuffle') {
          pose.bounce = -Math.abs(Math.sin(local * Math.PI * 3)) * 4;
          pose.drift = Math.sin(local * Math.PI * 4) * 2.5;
        }
        break;
      }

      case 'SAD':
        pose.lean = 0.42;
        pose.headLift = -3.2 - Math.sin(seconds * 0.7) * 0.8;
        pose.headTurn = Math.sin(seconds * 0.45) * 0.18;
        pose.squash = 0.06;
        pose.breathe *= 0.6;
        break;

      case 'SICK':
        pose.headLift = -2.4;
        pose.lean = 0.3;
        pose.shiver = 0.9 + Math.sin(seconds * 1.3) * 0.4;
        pose.wobble = 1.2;
        pose.wobbleSpeed = 0.8;
        pose.squash = 0.05;
        break;

      case 'FEED':
        // Anticipation: lean in and open up before the first bite.
        pose.lean = -0.5 * smooth(progress);
        pose.headLift = smooth(progress) * 2.4;
        pose.jaw = smooth(progress) * 0.55;
        pose.drift = smooth(progress) * 4;
        pose.headTurn = smooth(progress) * 0.25;
        break;

      case 'EAT': {
        // Four chew cycles: jaw works, head bobs into the bowl.
        const chew = Math.abs(Math.sin(t * Math.PI * 4));
        pose.jaw = 0.25 + chew * 0.75;
        pose.headLift = -1.6 - chew * 1.8;
        pose.squash = chew * 0.09;
        pose.lean = -0.28;
        pose.headTurn = Math.sin(t * Math.PI * 2) * 0.12;
        pose.bounce = -chew * 1.4;
        break;
      }

      case 'PLAY': {
        const hop = Math.abs(Math.sin(t * Math.PI * 2.6));
        pose.bounce = -hop * 16;
        pose.squash = (1 - hop) * 0.22 - hop * 0.12;
        pose.lean = Math.sin(t * Math.PI * 2.6) * 0.3;
        pose.headTurn = Math.sin(t * Math.PI * 5.2) * 0.5;
        pose.jaw = hop * 0.35;
        pose.headLift = hop * 2;
        break;
      }

      case 'CLEAN': {
        // Shakes off the water like a wet animal.
        const shakeWindow = clamp01((t - 0.35) / 0.9);
        pose.wobble = 3.4 + arc(shakeWindow) * 4.5;
        pose.wobbleSpeed = 7.5;
        pose.headTurn = Math.sin(t * Math.PI * 9) * arc(shakeWindow) * 0.7;
        pose.squash = arc(shakeWindow) * 0.1;
        pose.blink = Math.max(pose.blink, arc(shakeWindow) * 0.85);
        pose.bounce = -arc(shakeWindow) * 3;
        break;
      }

      case 'SLEEP': {
        const sleepBreath = (Math.sin(seconds * 0.55 * Math.PI) + 1) / 2;
        pose.blink = 1;
        pose.headLift = -3.6 - sleepBreath * 1.2;
        pose.lean = 0.28;
        pose.squash = 0.1 + sleepBreath * 0.05;
        pose.breathe = sleepBreath;
        pose.wobble = 0.6;
        pose.wobbleSpeed = 0.35;
        break;
      }

      case 'WAKE': {
        // Big stretch, then settle.
        const stretch = arc(progress);
        pose.headLift = stretch * 5;
        pose.squash = -stretch * 0.2;
        pose.lean = -stretch * 0.5;
        pose.bounce = -stretch * 4;
        pose.blink = 1 - smooth(progress * 1.6);
        pose.headTurn = Math.sin(progress * Math.PI * 2) * 0.3;
        break;
      }

      case 'HAPPY': {
        const hop = Math.abs(Math.sin(progress * Math.PI * 2));
        pose.bounce = -hop * 11;
        pose.squash = (1 - hop) * 0.17 - hop * 0.09;
        pose.headTurn = Math.sin(progress * Math.PI * 4) * 0.4;
        pose.jaw = hop * 0.4;
        pose.headLift = hop * 1.6;
        break;
      }

      case 'LEVEL_UP': {
        const rise = smooth(clamp01(progress * 2));
        const settle = smooth(clamp01((progress - 0.55) / 0.45));
        pose.bounce = -rise * 14 + settle * 14;
        pose.scale = 1 + rise * 0.1 - settle * 0.1;
        pose.glow = arc(progress);
        pose.headLift = rise * 3 - settle * 3;
        pose.headTurn = Math.sin(progress * Math.PI * 6) * 0.3;
        pose.squash = -rise * 0.12 + settle * 0.12;
        break;
      }
    }

    return { state: this.state, pose };
  }
}
