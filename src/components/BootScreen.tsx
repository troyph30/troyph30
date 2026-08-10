import { useEffect, useRef, useState } from 'react';
import { Logo } from './Logo';

const LINES = [
  '> BOOTING TAMAPET OS...',
  '> LOADING PET CORE......OK',
  '> SOUND CHIP............OK',
  '> READY.',
];

interface BootScreenProps {
  onDone: () => void;
  /** Message shown on the final beat. */
  tagline: string;
}

/** Short retro boot sequence. Deliberately quick — under two seconds. */
export function BootScreen({ onDone, tagline }: BootScreenProps) {
  const [step, setStep] = useState(0);
  const [progress, setProgress] = useState(0);

  // Kept in a ref so the sequence runs exactly once, no matter how often
  // the parent re-renders (the game ticks once a second behind this screen).
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    const timers: number[] = [];
    LINES.forEach((_, index) => {
      timers.push(window.setTimeout(() => setStep(index + 1), 260 * (index + 1)));
    });
    timers.push(window.setTimeout(() => setProgress(100), 120));
    timers.push(window.setTimeout(() => onDoneRef.current(), 1750));
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, []);

  return (
    <div className="boot" role="status" aria-live="polite">
      <Logo showSub={false} />
      <div className="boot__lines">
        {LINES.slice(0, step).map((line) => (
          <div className="boot__line" key={line}>
            {line}
          </div>
        ))}
        <span className="boot__cursor">_</span>
      </div>
      <div
        className="boot__bar"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={progress}
        aria-label="Loading"
      >
        <div className="boot__fill" style={{ width: `${progress}%`, transitionDuration: '1.5s' }} />
      </div>
      <p className="logo__sub">{tagline}</p>
    </div>
  );
}
