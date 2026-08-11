/**
 * The bath. CLEAN stops being "some bubbles" and becomes a room: the wall and
 * diamond-tiled floor come up, the fixtures fade in, the shower swings over,
 * the tub fills, foam piles on, the Bull scrubs and shakes off, then it all
 * drains away.
 *
 * Drawn entirely in the LCD's phosphor, in three depths — faint fixtures,
 * mid-tone tub, full-colour Bull — so the Bull stays the subject of the shot.
 * Pure CSS timing, and reduced motion holds the mid-bath frame.
 */

const SPRAY_COLUMNS = 7;
const BUBBLES = 12;
const FOAM = 14;

interface BathSceneProps {
  reducedMotion: boolean;
}

/** Room fixtures, drawn once at the back of the scene. */
function Bathroom() {
  return (
    <svg
      className="bath__fixtures"
      viewBox="0 0 160 130"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <g fill="none" stroke="currentColor" strokeWidth="1.4" vectorEffect="non-scaling-stroke">
        {/* Where the wall meets the floor. */}
        <line x1="0" y1="72" x2="160" y2="72" />

        {/* Mirror */}
        <ellipse cx="26" cy="30" rx="13" ry="17" />
        <ellipse cx="26" cy="30" rx="9" ry="13" opacity="0.5" />

        {/* Towel shelf with two folded towels */}
        <line x1="52" y1="24" x2="94" y2="24" />
        <rect x="56" y="13" width="16" height="11" />
        <line x1="56" y1="18" x2="72" y2="18" opacity="0.6" />
        <rect x="76" y="13" width="16" height="11" />
        <line x1="76" y1="18" x2="92" y2="18" opacity="0.6" />

        {/* Toilet, bottom left */}
        <rect x="5" y="74" width="17" height="13" />
        <path d="M6 87 h15 v6 a8 8 0 0 1 -8 8 h-1 a6 6 0 0 1 -6 -6 z" />
        <line x1="11" y1="101" x2="11" y2="110" />
        <line x1="17" y1="101" x2="17" y2="110" />
        <line x1="8" y1="110" x2="20" y2="110" />

        {/* Bath mat under the tub */}
        <ellipse cx="82" cy="120" rx="48" ry="8" opacity="0.75" />
      </g>
    </svg>
  );
}

export function BathScene({ reducedMotion }: BathSceneProps) {
  return (
    <div className={`bath${reducedMotion ? ' bath--still' : ''}`} aria-hidden="true">
      <div className="bath__room">
        <div className="bath__wall" />
        <div className="bath__floor" />
        <Bathroom />
      </div>

      <div className="bath__shower">
        <span className="bath__pipe" />
        <span className="bath__head" />
        <span className="bath__spray">
          {Array.from({ length: SPRAY_COLUMNS }, (_, i) => (
            <span
              key={i}
              className="bath__jet"
              style={{ animationDelay: `${i * 0.04}s`, left: `${i * 5}px` }}
            />
          ))}
        </span>
      </div>

      <div className="bath__tub">
        <div className="bath__basin">
          <div className="bath__water" />
          <div className="bath__foamline">
            {Array.from({ length: FOAM }, (_, i) => (
              // Deterministic variation — clustered and uneven, like foam,
              // rather than a row of identical circles.
              <span
                key={i}
                className="bath__foam"
                style={{
                  animationDelay: `${(i % 5) * 0.06}s`,
                  left: `${1 + i * 7.1 + (i % 3) * 1.6}%`,
                  bottom: `${(i % 4) * 2 - 1}px`,
                  ['--foam' as string]: `${7 + (i % 4) * 3}px`,
                }}
              />
            ))}
          </div>
          <span className="bath__duck" />
        </div>
        <span className="bath__rim" />
        <span className="bath__foot bath__foot--l" />
        <span className="bath__foot bath__foot--r" />
      </div>

      {Array.from({ length: BUBBLES }, (_, i) => (
        <span
          key={i}
          className="bath__bubble"
          style={{
            left: `${12 + ((i * 37) % 76)}%`,
            animationDelay: `${0.9 + (i % 6) * 0.28}s`,
            ['--size' as string]: `${4 + (i % 3) * 3}px`,
          }}
        />
      ))}

      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="bath__steam"
          style={{ left: `${30 + i * 20}%`, animationDelay: `${1.2 + i * 0.5}s` }}
        />
      ))}

      <span className="bath__shine" />
    </div>
  );
}
