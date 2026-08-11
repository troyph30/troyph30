import { useEffect, useRef, useState } from 'react';
import { PetAnimationDriver, type DriverInputs, type Pose } from './animation';
import { buildRig, type PetRig } from './rig';

interface PetRendererProps {
  image: string;
  alt: string;
  inputs: DriverInputs;
  /** Player setting: mask out a solid background so the pet stands in the screen. */
  cutout: boolean;
  /** Player setting: render as a chibi 8-bit sprite. */
  chibi: boolean;
  reducedMotion: boolean;
  /** Stops the loop while something covers the pet (e.g. the mini-game). */
  paused: boolean;
  onRigReady?: (rig: PetRig) => void;
}

/** Horizontal slices used to deform the body. More = smoother, but costlier. */
const BANDS = 34;
/** Room around the artwork for hops and sways, as a fraction of its size. */
const PAD = 0.12;
const MIN_FRAME_MS = 1000 / 40;

/**
 * Draws one frame by cutting the artwork into horizontal bands and giving each
 * band its own offset and scale. Because the head, jaw and body bands move
 * independently, the character bends, chews and leans — the whole image is
 * never simply translated or rotated.
 */
function drawFrame(
  ctx: CanvasRenderingContext2D,
  rig: PetRig,
  pose: Pose,
  seconds: number,
  padX: number,
  padY: number,
  canvasW: number,
  canvasH: number,
) {
  ctx.clearRect(0, 0, canvasW, canvasH);

  const { subject, headLine, jawLine } = rig;
  const bandHeight = subject.h / BANDS;

  // Vertical mapping: breathing lifts the chest, the jaw band stretches down.
  const breatheAmp = pose.breathe * 1.9 + 0.35;
  const jawDrop = pose.jaw * Math.max(2, subject.h * 0.035);
  const headTop = subject.y;
  const headSpan = Math.max(1, headLine - headTop);

  // Smoothstep rather than a power curve: the head's influence fades in and
  // out gradually, so the neck bends instead of looking sliced.
  const headWeight = (y: number) => {
    if (y >= headLine) return 0;
    const t = 1 - (y - headTop) / headSpan;
    return t * t * (3 - 2 * t);
  };

  const yMap = (y: number) => {
    const rowT = (y - subject.y) / subject.h;
    let out = y;
    out -= breatheAmp * (1 - rowT); // chest expansion
    out += jawDrop * (y > jawLine ? Math.min(1, (y - jawLine) / (bandHeight * 2)) : 0);
    out -= pose.headLift * headWeight(y);
    return out;
  };

  const totalScaleY = 1 - pose.squash * 0.5;
  const totalScaleX = (1 + pose.squash * 0.5) * pose.scale;
  const anchorY = subject.y + subject.h;
  const centerX = subject.x + subject.w / 2;

  if (pose.glow > 0.01) {
    ctx.save();
    ctx.globalAlpha = pose.glow * 0.5;
    const gradient = ctx.createRadialGradient(
      padX + centerX,
      padY + subject.y + subject.h / 2,
      subject.w * 0.15,
      padX + centerX,
      padY + subject.y + subject.h / 2,
      subject.w * 0.85,
    );
    gradient.addColorStop(0, 'rgba(255, 210, 63, 0.85)');
    gradient.addColorStop(1, 'rgba(255, 210, 63, 0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, canvasW, canvasH);
    ctx.restore();
  }

  const bandTransform = (y: number) => {
    const rowT = (y - subject.y) / subject.h;
    const head = headWeight(y);
    const dx =
      pose.lean * (1 - rowT) * (1 - rowT) * (subject.w * 0.07) +
      pose.headTurn * head * (subject.w * 0.045) +
      pose.wobble * Math.sin(seconds * pose.wobbleSpeed * 4 + rowT * 3.2) +
      pose.shiver * Math.sin(seconds * 46 + rowT * 9) +
      pose.drift;
    return { dx, rowT };
  };

  // Pixel art is drawn without smoothing, so fractional offsets would make the
  // grid shimmer. Snapping keeps it crisp — and stepped motion is how pixel
  // animation is supposed to look anyway.
  const snap = rig.pixelArt ? (n: number) => Math.round(n) : (n: number) => n;

  for (let i = 0; i < BANDS; i++) {
    const sy = subject.y + i * bandHeight;
    const sh = bandHeight;
    const { dx } = bandTransform(sy + sh / 2);

    // Map through yMap so neighbouring bands stay flush — no seams, no gaps.
    const y0 = anchorY + (yMap(sy) - anchorY) * totalScaleY + pose.bounce;
    const y1 = anchorY + (yMap(sy + sh) - anchorY) * totalScaleY + pose.bounce;
    const destH = Math.max(0.6, y1 - y0 + 0.6);

    ctx.drawImage(
      rig.source,
      0,
      sy,
      rig.width,
      sh,
      snap(padX + centerX + (0 - centerX + dx) * totalScaleX),
      snap(padY + y0),
      rig.width * totalScaleX,
      destH,
    );
  }

  // Eyelids ride along with the head band they belong to.
  if (rig.eyes && pose.blink > 0.02) {
    for (const eye of rig.eyes) {
      const mid = eye.y + eye.h / 2;
      const { dx } = bandTransform(mid);
      // padY matters here exactly as it does for the bands above — without it
      // the lids paint above the eyes instead of over them.
      const top = padY + anchorY + (yMap(eye.y) - anchorY) * totalScaleY + pose.bounce;
      const bottom = padY + anchorY + (yMap(eye.y + eye.h) - anchorY) * totalScaleY + pose.bounce;
      const height = Math.max(1, (bottom - top) * pose.blink);
      const x = padX + centerX + (eye.x - centerX + dx) * totalScaleX;
      const width = eye.w * totalScaleX;
      // Overdraw by a hair so no dark pixels peek out at the edges.
      ctx.fillStyle = rig.lidColor;
      ctx.fillRect(x - 0.5, top - 0.5, width + 1, height + 0.5);
      if (pose.blink > 0.75) {
        ctx.fillStyle = rig.lidShadow;
        ctx.fillRect(x, top + height - 1, width, 1);
      }
    }
  }
}

export function PetRenderer({
  image,
  alt,
  inputs,
  cutout,
  chibi,
  reducedMotion,
  paused,
  onRigReady,
}: PetRendererProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [rig, setRig] = useState<PetRig | null>(null);
  const [failed, setFailed] = useState(false);
  const driverRef = useRef<PetAnimationDriver | null>(null);
  const inputsRef = useRef(inputs);
  inputsRef.current = inputs;
  const rafRef = useRef<number | null>(null);

  /* Build the rig once per image (and per cutout preference). */
  useEffect(() => {
    let cancelled = false;
    setFailed(false);
    setRig(null);
    if (!image) return () => undefined;

    buildRig(image, cutout, chibi)
      .then((built) => {
        if (cancelled) return;
        setRig(built);
        onRigReady?.(built);
        // Debug hook: what the rig found in this artwork. Metadata only (no
        // pixels), handy when a particular NFT animates oddly.
        (window as unknown as { __tamapetRig?: unknown }).__tamapetRig = {
          size: [built.width, built.height],
          subject: built.subject,
          headLine: Math.round(built.headLine),
          jawLine: Math.round(built.jawLine),
          eyes: built.eyes,
          cutout: built.cutout,
          pixelArt: built.pixelArt,
          chibi: built.chibi,
        };
      })
      .catch(() => {
        // Any analysis failure falls back to the plain <img> path.
        if (!cancelled) setFailed(true);
      });

    return () => {
      cancelled = true;
    };
    // onRigReady is intentionally not a dependency — it is a notification only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [image, cutout, chibi]);

  /* Keep the state machine in step with the game. */
  useEffect(() => {
    if (!driverRef.current) driverRef.current = new PetAnimationDriver(performance.now());
    driverRef.current.sync(inputs, performance.now());
  }, [inputs]);

  /* The render loop. */
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!rig || !canvas) return undefined;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setFailed(true);
      return undefined;
    }

    const padX = rig.width * PAD;
    const padY = rig.height * PAD;
    const canvasW = rig.width + padX * 2;
    const canvasH = rig.height + padY * 2;
    const dpr = Math.min(2, window.devicePixelRatio || 1);

    canvas.width = Math.round(canvasW * dpr);
    canvas.height = Math.round(canvasH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = !rig.pixelArt;

    if (!driverRef.current) driverRef.current = new PetAnimationDriver(performance.now());
    const driver = driverRef.current;

    const render = (now: number) => {
      const { pose } = driver.frame(now, inputsRef.current);
      drawFrame(ctx, rig, pose, now / 1000, padX, padY, canvasW, canvasH);
    };

    // Reduced motion: draw a single resting frame and never start a loop.
    if (reducedMotion) {
      render(performance.now());
      return () => undefined;
    }

    let last = 0;
    let running = true;

    const loop = (now: number) => {
      if (!running) return;
      if (now - last >= MIN_FRAME_MS) {
        last = now;
        render(now);
      }
      rafRef.current = requestAnimationFrame(loop);
    };

    const start = () => {
      if (running && rafRef.current === null) {
        last = 0;
        rafRef.current = requestAnimationFrame(loop);
      }
    };
    const stop = () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };

    // Never burn frames on a hidden tab or behind the mini-game.
    const onVisibility = () => {
      if (document.visibilityState === 'hidden' || paused) stop();
      else start();
    };
    document.addEventListener('visibilitychange', onVisibility);

    if (paused || document.visibilityState === 'hidden') render(performance.now());
    else start();

    return () => {
      running = false;
      stop();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [rig, reducedMotion, paused]);

  // Fallback: the original image, exactly as before this system existed.
  if (failed || !image) {
    return image ? (
      <img className="pet__img pet__img--fallback" src={image} alt={alt} draggable={false} />
    ) : null;
  }

  return (
    <canvas
      ref={canvasRef}
      className={`pet__canvas${rig?.pixelArt ? ' pet__canvas--pixel' : ''}`}
      role="img"
      aria-label={alt}
      // Placeholder ratio until the rig lands, so the layout doesn't jump.
      style={{ aspectRatio: rig ? `${rig.width + rig.width * PAD * 2} / ${rig.height + rig.height * PAD * 2}` : '1 / 1' }}
    />
  );
}
