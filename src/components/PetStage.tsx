import { useEffect, useMemo, useState } from 'react';
import { moodOf, stageIndex, lifeStage } from '../game/engine';
import { PetRenderer } from '../pet/PetRenderer';
import type { DriverInputs } from '../pet/animation';
import type { Floater } from '../hooks/useGame';
import type { PetAction, SaveData } from '../game/types';

interface PetStageProps {
  save: SaveData;
  action: PetAction;
  speech: string | null;
  floaters: Floater[];
  levelUpBanner: number | null;
  /** True while the mini-game covers the stage — pauses the render loop. */
  paused?: boolean;
}

const FOOD_ICONS = ['🍎', '🌾', '🥕', '🍪'];
const AURA_BY_STAGE = [
  'rgba(20, 241, 149, 0.18)',
  'rgba(20, 241, 149, 0.26)',
  'rgba(153, 69, 255, 0.3)',
  'rgba(255, 210, 63, 0.38)',
];

interface Particle {
  id: string;
  kind: 'food' | 'bubble' | 'sparkle' | 'zzz' | 'heart';
  icon: string;
  left: number;
  top: number;
  delay: number;
}

function makeParticles(action: PetAction, sleeping: boolean): Particle[] {
  if (sleeping) {
    return [0, 1, 2].map((i) => ({
      id: `z${i}`,
      kind: 'zzz' as const,
      icon: i === 0 ? 'Z' : i === 1 ? 'ZZ' : 'ZZZ',
      left: 58 + i * 4,
      top: 28 - i * 4,
      delay: i * 0.9,
    }));
  }

  switch (action) {
    case 'eat':
      return Array.from({ length: 5 }, (_, i) => ({
        id: `f${i}`,
        kind: 'food' as const,
        icon: FOOD_ICONS[i % FOOD_ICONS.length],
        left: 28 + Math.random() * 44,
        top: 34 + Math.random() * 22,
        delay: i * 0.22,
      }));
    case 'clean':
      return Array.from({ length: 9 }, (_, i) => ({
        id: `b${i}`,
        kind: 'bubble' as const,
        icon: '🫧',
        left: 15 + Math.random() * 70,
        top: 55 + Math.random() * 25,
        delay: i * 0.12,
      }));
    case 'levelup':
      return Array.from({ length: 10 }, (_, i) => ({
        id: `s${i}`,
        kind: 'sparkle' as const,
        icon: i % 2 === 0 ? '✨' : '⭐',
        left: 10 + Math.random() * 80,
        top: 15 + Math.random() * 65,
        delay: i * 0.08,
      }));
    case 'play':
    case 'happy':
      return Array.from({ length: 5 }, (_, i) => ({
        id: `h${i}`,
        kind: 'heart' as const,
        icon: i % 2 === 0 ? '💚' : '✨',
        left: 22 + Math.random() * 56,
        top: 32 + Math.random() * 26,
        delay: i * 0.14,
      }));
    default:
      return [];
  }
}

export function PetStage({
  save,
  action,
  speech,
  floaters,
  levelUpBanner,
  paused = false,
}: PetStageProps) {
  const mood = moodOf(save);
  const stage = lifeStage(save);
  const stageIdx = stageIndex(stage);
  // The renderer reports what it found in the artwork so the stage can frame
  // images that still carry their own background.
  const [framed, setFramed] = useState(false);

  // A new particle burst each time the action changes.
  const [burst, setBurst] = useState(0);
  useEffect(() => setBurst((n) => n + 1), [action, save.sleeping]);
  const particles = useMemo(
    () => makeParticles(action, save.sleeping),
    // `burst` intentionally re-randomises positions per trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [action, save.sleeping, burst],
  );

  const dirt = save.stats.hygiene < 45 ? Math.min(0.85, (45 - save.stats.hygiene) / 45) : 0;

  // Buckets the stats so a 0.1/second drift doesn't re-sync the driver every tick.
  const animationInputs = useMemo<DriverInputs>(
    () => ({
      action: action === 'levelup' ? 'levelup' : (action as DriverInputs['action']),
      sleeping: save.sleeping,
      mood,
      hunger: Math.round(save.stats.hunger / 5) * 5,
      energy: Math.round(save.stats.energy / 5) * 5,
      hygiene: Math.round(save.stats.hygiene / 5) * 5,
    }),
    [
      action,
      save.sleeping,
      mood,
      Math.round(save.stats.hunger / 5),
      Math.round(save.stats.energy / 5),
      Math.round(save.stats.hygiene / 5),
    ],
  );

  return (
    <div className="stage" style={{ ['--dirt' as string]: dirt }}>
      <div className="stage__floor" aria-hidden="true" />

      <div
        className={`pet${framed ? ' pet--framed' : ''}`}
        data-action={action}
        data-mood={mood}
        data-stage={stageIdx}
        data-sleeping={save.sleeping ? 'true' : 'false'}
      >
        <span
          className="pet__aura"
          aria-hidden="true"
          style={{ ['--aura-color' as string]: AURA_BY_STAGE[stageIdx] }}
        />
        {save.image ? (
          <PetRenderer
            key={save.image.length}
            image={save.image}
            alt={`${save.name}, your Bulltoshi virtual pet. Mood: ${mood.toLowerCase()}.`}
            inputs={animationInputs}
            cutout={save.settings.cutout}
            reducedMotion={save.settings.reducedMotion}
            paused={paused}
            onRigReady={(rig) => setFramed(rig.opaqueBackground && !rig.cutout)}
          />
        ) : (
          <div className="pet__placeholder" role="img" aria-label={`${save.name} has no picture`}>
            NO IMAGE
            <br />
            ADD ONE IN
            <br />
            THE MENU
          </div>
        )}
      </div>

      <div className="stage__dirt" aria-hidden="true" />
      <div className="stage__night" aria-hidden="true" />

      {particles.map((p) => (
        <span
          key={`${burst}-${p.id}`}
          className={`particle particle--${p.kind}`}
          style={{ left: `${p.left}%`, top: `${p.top}%`, animationDelay: `${p.delay}s` }}
          aria-hidden="true"
        >
          {p.icon}
        </span>
      ))}

      {speech && !save.sleeping && <div className="speech">{speech}</div>}

      {floaters.map((f) => (
        <span key={f.id} className="floater" data-tone={f.tone} style={{ left: `${f.x}%` }}>
          {f.text}
        </span>
      ))}

      {levelUpBanner !== null && (
        <div className="levelup-banner" role="status">
          LEVEL UP!
          <br />
          LEVEL {levelUpBanner}
        </div>
      )}
    </div>
  );
}
