import { useEffect, useMemo, useRef, useState } from 'react';
import { moodOf, stageIndex, lifeStage } from '../game/engine';
import { LOCATIONS, MEET_SPOT, FRIEND_SPOT, type Spot } from '../game/locations';
import { PetRenderer } from '../pet/PetRenderer';
import { BathScene } from './BathScene';
import { FriendBull, Room, SchoolBook, type RoomKind } from './Room';
import type { DriverInputs } from '../pet/animation';
import type { Floater, Friend } from '../hooks/useGame';
import type { PetAction, SaveData } from '../game/types';

interface PetStageProps {
  save: SaveData;
  action: PetAction;
  speech: string | null;
  floaters: Floater[];
  levelUpBanner: number | null;
  /** The bull visiting the park, if any. */
  friend: Friend | null;
  /** True while the screen is fading between locations. */
  travelling: boolean;
  /** True while the mini-game covers the stage — pauses the render loop. */
  paused?: boolean;
}

interface Particle {
  id: string;
  kind: 'food' | 'bubble' | 'sparkle' | 'zzz' | 'heart';
  /** Only the sleep Zs carry text; the rest are drawn in CSS. */
  text?: string;
  left: number;
  top: number;
  delay: number;
}

/** How the transient action maps onto the character animation driver. */
const DRIVER_ACTION: Record<PetAction, DriverInputs['action']> = {
  idle: 'idle',
  eat: 'eat',
  play: 'play',
  clean: 'clean',
  sleep: 'sleep',
  happy: 'happy',
  sad: 'sad',
  levelup: 'levelup',
  // Studying is a focused, nodding idle; socialising is play with company.
  study: 'happy',
  social: 'play',
};

/** Particles are placed relative to wherever the Bull is standing. */
function makeParticles(action: PetAction, sleeping: boolean, at: Spot): Particle[] {
  // The stage measures `top` from the top edge but spots measure `y` from the
  // bottom, so anything anchored to the Bull converts once here.
  const headTop = 100 - at.y - 36;

  if (sleeping) {
    // Lying down, the Bull's body reaches left of its feet — the Zs drift up
    // from over its middle rather than from the spot itself.
    return [0, 1, 2].map((i) => ({
      id: `z${i}`,
      kind: 'zzz' as const,
      text: i === 0 ? 'Z' : i === 1 ? 'ZZ' : 'ZZZ',
      left: Math.min(88, Math.max(4, at.x - 24 + i * 6)),
      top: Math.max(4, 100 - at.y - 40 - i * 7),
      delay: i * 0.9,
    }));
  }

  switch (action) {
    case 'eat':
      return Array.from({ length: 5 }, (_, i) => ({
        id: `f${i}`,
        kind: 'food' as const,
        left: at.x - 16 + Math.random() * 32,
        top: 40 + Math.random() * 18,
        delay: i * 0.22,
      }));
    case 'clean':
      // A few strays above the tub; the bath scene supplies the rest.
      return Array.from({ length: 5 }, (_, i) => ({
        id: `b${i}`,
        kind: 'bubble' as const,
        left: 20 + Math.random() * 60,
        top: 22 + Math.random() * 22,
        delay: 0.9 + i * 0.22,
      }));
    case 'levelup':
      return Array.from({ length: 10 }, (_, i) => ({
        id: `s${i}`,
        kind: 'sparkle' as const,
        left: 12 + Math.random() * 76,
        top: 18 + Math.random() * 60,
        delay: i * 0.08,
      }));
    case 'study':
      // Ideas landing, right above the head.
      return Array.from({ length: 4 }, (_, i) => ({
        id: `i${i}`,
        kind: 'sparkle' as const,
        left: at.x - 10 + i * 7,
        top: Math.max(6, headTop - 4 - (i % 2) * 6),
        delay: i * 0.3,
      }));
    case 'social':
      // Hearts between the two bulls.
      return Array.from({ length: 6 }, (_, i) => ({
        id: `c${i}`,
        kind: i % 2 === 0 ? ('heart' as const) : ('sparkle' as const),
        left: MEET_SPOT.x - 4 + Math.random() * 22,
        top: 30 + Math.random() * 22,
        delay: i * 0.18,
      }));
    case 'play':
    case 'happy':
      return Array.from({ length: 4 }, (_, i) => ({
        id: `h${i}`,
        kind: i % 2 === 0 ? ('heart' as const) : ('sparkle' as const),
        left: at.x - 12 + Math.random() * 24,
        top: 34 + Math.random() * 22,
        delay: i * 0.16,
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
  friend,
  travelling,
  paused = false,
}: PetStageProps) {
  const mood = moodOf(save);
  const stage = lifeStage(save);
  const stageIdx = stageIndex(stage);
  // The renderer reports what it found in the artwork so the stage can frame
  // images that still carry their own background.
  const [framed, setFramed] = useState(false);

  const place = LOCATIONS[save.location];
  // Away from home there's no bed, so it curls up where it stands — lifted a
  // little so the lying pose doesn't hang off the bottom of the stage.
  const bedSpot = place.bed ?? { x: place.home.x, y: place.home.y + 12 };
  const sleeping = save.sleeping;
  const reduced = save.settings.reducedMotion;

  /* ------------------------------------------------------------------ *
   * Where the Bull is standing
   * ------------------------------------------------------------------ */

  const [spot, setSpot] = useState<Spot>(() => (sleeping ? bedSpot : place.home));
  // How long the walk to the current spot takes.
  const [moveMs, setMoveMs] = useState(500);
  // Read inside timers without making them depend on every step.
  const spotRef = useRef(spot);
  spotRef.current = spot;
  const placeRef = useRef(place);
  placeRef.current = place;

  // Arriving somewhere new: no sliding across the scene, just be there.
  const lastLocation = useRef(save.location);
  useEffect(() => {
    if (lastLocation.current !== save.location) {
      lastLocation.current = save.location;
      setMoveMs(0);
      setSpot(sleeping ? bedSpot : place.home);
      const t = window.setTimeout(() => setMoveMs(500), 80);
      return () => window.clearTimeout(t);
    }
    // Sleep walks the Bull to the bed; waking walks it back to the rug.
    setMoveMs(500);
    setSpot(sleeping ? bedSpot : place.home);
    return undefined;
  }, [save.location, sleeping, bedSpot.x, bedSpot.y, place.home.x, place.home.y]); // eslint-disable-line react-hooks/exhaustive-deps

  // Meeting a friend halfway.
  useEffect(() => {
    if (action !== 'social') return;
    setMoveMs(500);
    setSpot(MEET_SPOT);
  }, [action]);

  // Idle wandering, within whatever floor this place gives it.
  useEffect(() => {
    if (sleeping || paused || reduced || action !== 'idle') return undefined;
    let timer = 0;
    const schedule = () => {
      const [lo, hi] = placeRef.current.wander;
      timer = window.setTimeout(
        () => {
          const { minX, maxX } = placeRef.current.bounds;
          let next = minX + Math.random() * (maxX - minX);
          // Always take a step worth taking.
          if (Math.abs(next - spotRef.current.x) < 6) {
            next = spotRef.current.x < (minX + maxX) / 2 ? maxX : minX;
          }
          setMoveMs(1600);
          setSpot({ x: next, y: placeRef.current.home.y });
          schedule();
        },
        (lo + Math.random() * (hi - lo)) * 1000,
      );
    };
    schedule();
    return () => window.clearTimeout(timer);
  }, [sleeping, paused, reduced, action, save.location]);

  /* ------------------------------------------------------------------ *
   * Scene dressing
   * ------------------------------------------------------------------ */

  // A new particle burst each time the action changes.
  const [burst, setBurst] = useState(0);
  useEffect(() => setBurst((n) => n + 1), [action, sleeping]);
  const particles = useMemo(
    () => makeParticles(action, sleeping, sleeping ? bedSpot : spotRef.current),
    // `burst` intentionally re-randomises positions per trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [action, sleeping, burst],
  );

  const dirt = save.stats.hygiene < 45 ? Math.min(0.85, (45 - save.stats.hygiene) / 45) : 0;

  // At home the Bull moves between rooms for what it's doing. Out in the world
  // it stays where it is — apart from the bath, which is its own whole scene.
  const room: RoomKind =
    action === 'clean' ? 'bathroom'
    : save.location !== 'HOME' ? place.room
    : action === 'eat' ? 'kitchen'
    : action === 'play' ? 'playroom'
    : 'bedroom';

  const inBed = sleeping && Boolean(place.bed) && room === 'bedroom';
  const showFriend = Boolean(friend) && save.location === 'PARK' && !sleeping && room === 'park';

  // Buckets the stats so a 0.1/second drift doesn't re-sync the driver every tick.
  const animationInputs = useMemo<DriverInputs>(
    () => ({
      action: DRIVER_ACTION[action],
      sleeping,
      mood,
      hunger: Math.round(save.stats.hunger / 5) * 5,
      energy: Math.round(save.stats.energy / 5) * 5,
      hygiene: Math.round(save.stats.hygiene / 5) * 5,
    }),
    [
      action,
      sleeping,
      mood,
      Math.round(save.stats.hunger / 5),
      Math.round(save.stats.energy / 5),
      Math.round(save.stats.hygiene / 5),
    ],
  );

  return (
    <div
      className="stage"
      data-location={save.location}
      data-reduced={reduced ? 'true' : 'false'}
      style={{ ['--dirt' as string]: dirt }}
    >
      <Room kind={room} night={sleeping} />

      {showFriend && friend && (
        <div
          className="npc"
          style={{ ['--npc-x' as string]: `${FRIEND_SPOT.x}%`, ['--npc-y' as string]: `${FRIEND_SPOT.y}%` }}
          data-action={action}
        >
          <FriendBull coat={friend.coat.coat} dark={friend.coat.dark} light={friend.coat.light} />
        </div>
      )}

      <div
        className={`pet${framed ? ' pet--framed' : ''}`}
        data-action={action}
        data-mood={mood}
        data-stage={stageIdx}
        data-sleeping={sleeping ? 'true' : 'false'}
        data-pose={inBed ? 'bed' : sleeping ? 'lying' : 'stand'}
        style={{
          ['--pet-x' as string]: `${spot.x}%`,
          ['--pet-y' as string]: `${spot.y}%`,
          ['--pet-move' as string]: `${reduced ? 0 : moveMs}ms`,
        }}
      >
        <div className="pet__body">
          {save.image ? (
            <PetRenderer
              key={`${save.image.length}:${save.settings.chibi}`}
              image={save.image}
              alt={`${save.name}, your Bulltoshi virtual pet. Mood: ${mood.toLowerCase()}.`}
              inputs={animationInputs}
              cutout={save.settings.cutout}
              chibi={save.settings.chibi}
              reducedMotion={reduced}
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
      </div>

      {/* At school it carries a book at its side, kept in step with its walk. */}
      {save.location === 'SCHOOL' && !sleeping && room === 'school' && (
        <div
          className="prop"
          data-action={action}
          style={{
            ['--prop-x' as string]: `${spot.x - 16}%`,
            ['--prop-y' as string]: `${spot.y + 8}%`,
            ['--pet-move' as string]: `${reduced ? 0 : moveMs}ms`,
          }}
        >
          <SchoolBook />
        </div>
      )}

      {/* Tucked in: a simple blanket laid over the Bull's legs. */}
      {inBed && <div className="stage__blanket" aria-hidden="true" />}

      {action === 'clean' && <BathScene reducedMotion={reduced} />}

      <div className="stage__dirt" aria-hidden="true" />
      <div className="stage__night" aria-hidden="true" />

      {particles.map((p) => (
        <span
          key={`${burst}-${p.id}`}
          className={`particle particle--${p.kind}`}
          style={{ left: `${p.left}%`, top: `${p.top}%`, animationDelay: `${p.delay}s` }}
          aria-hidden="true"
        >
          {p.text}
        </span>
      ))}

      {speech && !sleeping && <div className="speech">{speech}</div>}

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

      {/* The screen dips while the Bull walks to somewhere new. */}
      <div className="stage__travel" data-on={travelling ? 'true' : 'false'} aria-hidden="true" />
    </div>
  );
}
