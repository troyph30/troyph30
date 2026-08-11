import { useCallback, useEffect, useRef, useState } from 'react';
import { sound } from '../audio/sound';
import { MINIGAME_DURATION_MS } from '../game/constants';
import { Icon, type IconName } from '../components/Icon';

interface MiniGameProps {
  petName: string;
  onFinish: (score: number) => void;
  onCancel: () => void;
  reducedMotion: boolean;
}

type TargetKind = 'coin' | 'gem' | 'bomb';

interface Target {
  id: number;
  kind: TargetKind;
  /** Percentages of the play area. */
  x: number;
  y: number;
  vx: number;
  vy: number;
  bornAt: number;
  ttl: number;
}

const ICON: Record<TargetKind, IconName> = { coin: 'coin', gem: 'star', bomb: 'alert' };
const POINTS: Record<TargetKind, number> = { coin: 1, gem: 3, bomb: -2 };

let targetId = 0;

export function MiniGame({ petName, onFinish, onCancel, reducedMotion }: MiniGameProps) {
  const [phase, setPhase] = useState<'countdown' | 'playing' | 'result'>('countdown');
  const [countdown, setCountdown] = useState(3);
  const [targets, setTargets] = useState<Target[]>([]);
  const [score, setScore] = useState(0);
  const [remaining, setRemaining] = useState(Math.round(MINIGAME_DURATION_MS / 1000));

  const targetsRef = useRef<Target[]>([]);
  const rafRef = useRef<number | null>(null);
  const comboRef = useRef(0);
  const endsAtRef = useRef(0);
  const finishedRef = useRef(false);

  /* Countdown → play */
  useEffect(() => {
    if (phase !== 'countdown') return undefined;
    if (countdown <= 0) {
      setPhase('playing');
      endsAtRef.current = Date.now() + MINIGAME_DURATION_MS;
      return undefined;
    }
    sound.play('pop');
    const t = window.setTimeout(() => setCountdown((c) => c - 1), 700);
    return () => window.clearTimeout(t);
  }, [countdown, phase]);

  /* Main loop: spawn, move, expire, count down */
  useEffect(() => {
    if (phase !== 'playing') return undefined;

    let lastSpawn = 0;
    let lastFrame = performance.now();

    const step = (now: number) => {
      const dt = Math.min(64, now - lastFrame);
      lastFrame = now;

      let list = targetsRef.current;

      // Spawn
      if (now - lastSpawn > 620 && list.length < 5) {
        lastSpawn = now;
        const roll = Math.random();
        const kind: TargetKind = roll < 0.14 ? 'bomb' : roll < 0.34 ? 'gem' : 'coin';
        const speed = kind === 'gem' ? 0.028 : 0.02;
        list = [
          ...list,
          {
            id: ++targetId,
            kind,
            x: 15 + Math.random() * 70,
            y: 22 + Math.random() * 58,
            vx: (Math.random() > 0.5 ? 1 : -1) * (speed + Math.random() * 0.018),
            vy: (Math.random() > 0.5 ? 1 : -1) * (speed + Math.random() * 0.018),
            bornAt: now,
            ttl: kind === 'gem' ? 2200 : 3200,
          },
        ];
      }

      // Move + bounce off the walls of the play area
      list = list
        .map((t) => {
          let { x, y, vx, vy } = t;
          if (!reducedMotion) {
            x += vx * dt;
            y += vy * dt;
            if (x < 10) { x = 10; vx = Math.abs(vx); }
            if (x > 90) { x = 90; vx = -Math.abs(vx); }
            if (y < 18) { y = 18; vy = Math.abs(vy); }
            if (y > 86) { y = 86; vy = -Math.abs(vy); }
          }
          return { ...t, x, y, vx, vy };
        })
        .filter((t) => now - t.bornAt < t.ttl);

      targetsRef.current = list;
      setTargets(list);

      const msLeft = endsAtRef.current - Date.now();
      setRemaining(Math.max(0, Math.ceil(msLeft / 1000)));
      if (msLeft <= 0) {
        setPhase('result');
        return;
      }
      rafRef.current = requestAnimationFrame(step);
    };

    rafRef.current = requestAnimationFrame(step);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [phase, reducedMotion]);

  /* Clean up any stray frame on unmount */
  useEffect(
    () => () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    },
    [],
  );

  const hit = useCallback((target: Target) => {
    targetsRef.current = targetsRef.current.filter((t) => t.id !== target.id);
    setTargets(targetsRef.current);
    setScore((s) => Math.max(0, s + POINTS[target.kind]));
    if (target.kind === 'bomb') {
      comboRef.current = 0;
      sound.play('error');
    } else {
      comboRef.current += 1;
      sound.playPitched(target.kind === 'gem' ? 720 : 560, comboRef.current);
    }
  }, []);

  const finish = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    onFinish(score);
  }, [onFinish, score]);

  return (
    <div className="minigame" role="group" aria-label="Coin Rush mini-game">
      <div className="minigame__hud">
        <span>SCORE {score}</span>
        <span aria-live="off">{remaining}s</span>
      </div>

      {phase === 'playing' &&
        targets.map((t) => (
          <button
            key={t.id}
            type="button"
            className={`minigame__target${t.kind === 'bomb' ? ' minigame__target--bomb' : ''}`}
            style={{ left: `${t.x}%`, top: `${t.y}%` }}
            onPointerDown={(e) => {
              e.preventDefault();
              hit(t);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                hit(t);
              }
            }}
            aria-label={
              t.kind === 'bomb' ? 'Bomb — avoid' : t.kind === 'gem' ? 'Star, 3 points' : 'Coin, 1 point'
            }
          >
            <Icon name={ICON[t.kind]} size={t.kind === 'gem' ? 15 : 17} />
          </button>
        ))}

      {phase === 'countdown' && (
        <div className="minigame__overlay">
          <h3 className="minigame__title">COIN RUSH</h3>
          <p className="minigame__text">
            Tap coins and stars. Dodge the bombs. {petName.toUpperCase()} is watching.
          </p>
          <div className="minigame__count" aria-live="assertive">
            {countdown > 0 ? countdown : 'GO!'}
          </div>
          <button type="button" className="btn btn--ghost btn--sm" onClick={onCancel}>
            Cancel
          </button>
        </div>
      )}

      {phase === 'result' && (
        <div className="minigame__overlay">
          <h3 className="minigame__title">TIME!</h3>
          <p className="minigame__text">
            You scored <strong>{score}</strong> point{score === 1 ? '' : 's'}.
          </p>
          <button type="button" className="btn btn--primary" onClick={finish}>
            Collect Reward
          </button>
        </div>
      )}
    </div>
  );
}
