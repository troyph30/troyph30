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

export function BathScene({ reducedMotion }: BathSceneProps) {
  return (
    <div className={`bath${reducedMotion ? ' bath--still' : ''}`} aria-hidden="true">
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
