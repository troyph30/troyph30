/**
 * The pet's world: pastel pixel-art rooms the Bull lives in.
 *
 * Each room is an SVG drawn on a 64x54 unit grid with `crispEdges`, so every
 * shape lands on whole pixels and reads as hand-placed pixel art at any size.
 * The room changes with what the Bull is doing — kitchen to eat, bathroom to
 * wash, playroom to play, bedroom the rest of the time.
 */

export type RoomKind = 'bedroom' | 'kitchen' | 'bathroom' | 'playroom';

/** Pastel palette shared by every room, so the world feels like one place. */
const P = {
  wallA: '#cdbcf2',
  wallB: '#c0b0e8',
  wallMint: '#b9e6da',
  wallBlue: '#bcdcf6',
  wallPink: '#f8cfe2',
  floor: '#fdf4e3',
  floorAlt: '#ffe6c9',
  tileA: '#eafaff',
  tileB: '#c9edf7',
  line: '#8f7fc0',
  wood: '#e0a86a',
  woodDark: '#c1874c',
  white: '#ffffff',
  cream: '#fff6df',
  pink: '#ff9ecb',
  pinkDeep: '#f56ea9',
  yellow: '#ffe08a',
  mint: '#9fe3c9',
  lilac: '#b79ef2',
  coral: '#ffab8a',
  sky: '#a8dcf7',
  shadow: 'rgba(120, 96, 160, 0.16)',
};

/** Horizon: wall above, floor below. */
const HORIZON = 33;

interface RoomProps {
  kind: RoomKind;
  night?: boolean;
}

function Bedroom() {
  return (
    <>
      <rect x="0" y="0" width="64" height={HORIZON} fill={P.wallA} />
      {/* wall stars */}
      {[
        [8, 6],
        [22, 12],
        [52, 7],
        [42, 4],
      ].map(([x, y]) => (
        <g key={`${x}-${y}`} fill={P.yellow}>
          <rect x={x} y={y - 1} width="1" height="3" />
          <rect x={x - 1} y={y} width="3" height="1" />
        </g>
      ))}

      {/* window with curtains */}
      <rect x="24" y="5" width="17" height="15" fill={P.sky} />
      <rect x="24" y="5" width="17" height="15" fill="none" stroke={P.white} strokeWidth="1.5" />
      <rect x="32" y="5" width="1" height="15" fill={P.white} />
      <rect x="24" y="12" width="17" height="1" fill={P.white} />
      <rect x="21" y="4" width="4" height="17" fill={P.pink} />
      <rect x="40" y="4" width="4" height="17" fill={P.pink} />
      <rect x="20" y="3" width="25" height="2" fill={P.pinkDeep} />

      {/* dresser */}
      <rect x="3" y="18" width="14" height="15" fill={P.mint} />
      <rect x="3" y="18" width="14" height="2" fill={P.white} />
      <rect x="5" y="22" width="10" height="4" fill={P.cream} />
      <rect x="5" y="28" width="10" height="4" fill={P.cream} />
      <rect x="9" y="23" width="2" height="1" fill={P.line} />
      <rect x="9" y="29" width="2" height="1" fill={P.line} />

      {/* floor + rug */}
      <rect x="0" y={HORIZON} width="64" height={54 - HORIZON} fill={P.floor} />
      <rect x="0" y={HORIZON} width="64" height="1" fill={P.wallB} />
      {Array.from({ length: 8 }, (_, i) => (
        <rect key={i} x={i * 8} y={HORIZON + 1} width="4" height={54 - HORIZON} fill={P.floorAlt} />
      ))}
      <ellipse cx="32" cy="47" rx="22" ry="6" fill={P.pink} opacity="0.55" />
      <ellipse cx="32" cy="47" rx="14" ry="3.5" fill={P.cream} opacity="0.8" />

      {/* bed */}
      <rect x="44" y="30" width="19" height="12" fill={P.lilac} />
      <rect x="44" y="28" width="19" height="3" fill={P.white} />
      <rect x="46" y="24" width="9" height="6" fill={P.white} />
      <rect x="47" y="26" width="3" height="1" fill={P.pinkDeep} />
      <rect x="51" y="26" width="3" height="1" fill={P.pinkDeep} />
      <rect x="44" y="42" width="19" height="2" fill={P.woodDark} />
    </>
  );
}

function Kitchen() {
  return (
    <>
      <rect x="0" y="0" width="64" height={HORIZON} fill={P.wallMint} />
      {/* dotted wallpaper */}
      {Array.from({ length: 6 }, (_, r) =>
        Array.from({ length: 9 }, (_, c) => (
          <rect
            key={`${r}-${c}`}
            x={2 + c * 7 + (r % 2) * 3}
            y={3 + r * 5}
            width="1"
            height="1"
            fill={P.white}
            opacity="0.8"
          />
        )),
      )}

      {/* hanging lamp */}
      <rect x="19" y="0" width="1" height="5" fill={P.line} />
      <rect x="15" y="5" width="9" height="3" fill={P.yellow} />
      <rect x="16" y="8" width="7" height="1" fill={P.cream} />

      {/* fridge */}
      <rect x="2" y="12" width="13" height="21" fill={P.white} />
      <rect x="2" y="12" width="13" height="9" fill={P.tileA} />
      <rect x="2" y="21" width="13" height="1" fill={P.tileB} />
      <rect x="12" y="16" width="1" height="3" fill={P.line} />
      <rect x="12" y="24" width="1" height="3" fill={P.line} />
      <rect x="5" y="14" width="3" height="2" fill={P.pink} />

      {/* counter with jars */}
      <rect x="38" y="20" width="24" height="4" fill={P.white} />
      <rect x="38" y="24" width="24" height="9" fill={P.wallBlue} />
      <rect x="41" y="24" width="8" height="9" fill={P.tileA} />
      <rect x="52" y="24" width="8" height="9" fill={P.tileA} />
      <rect x="41" y="15" width="3" height="5" fill={P.mint} />
      <rect x="46" y="14" width="3" height="6" fill={P.coral} />
      <rect x="51" y="16" width="3" height="4" fill={P.yellow} />
      <rect x="57" y="15" width="3" height="5" fill={P.pink} />

      {/* hearts */}
      <g fill={P.pinkDeep}>
        <rect x="29" y="8" width="1" height="1" />
        <rect x="31" y="8" width="1" height="1" />
        <rect x="28" y="9" width="5" height="2" />
        <rect x="29" y="11" width="3" height="1" />
        <rect x="30" y="12" width="1" height="1" />
      </g>

      {/* checker floor */}
      <rect x="0" y={HORIZON} width="64" height={54 - HORIZON} fill={P.tileA} />
      {Array.from({ length: 4 }, (_, r) =>
        Array.from({ length: 11 }, (_, c) =>
          (r + c) % 2 === 0 ? (
            <rect key={`${r}-${c}`} x={c * 6} y={HORIZON + 1 + r * 5} width="6" height="5" fill={P.tileB} />
          ) : null,
        ),
      )}
      <rect x="0" y={HORIZON} width="64" height="1" fill={P.mint} />
    </>
  );
}

function Bathroom() {
  return (
    <>
      <rect x="0" y="0" width="64" height={HORIZON} fill={P.wallBlue} />
      {/* wall tiles */}
      {Array.from({ length: 5 }, (_, r) => (
        <rect key={r} x="0" y={r * 7} width="64" height="0.6" fill={P.white} opacity="0.7" />
      ))}
      {Array.from({ length: 9 }, (_, c) => (
        <rect key={c} x={c * 7} y="0" width="0.6" height={HORIZON} fill={P.white} opacity="0.7" />
      ))}

      {/* mirror */}
      <ellipse cx="12" cy="13" rx="7" ry="9" fill={P.tileA} stroke={P.yellow} strokeWidth="1.5" />
      <rect x="8" y="8" width="3" height="6" fill={P.white} opacity="0.85" />

      {/* towel shelf */}
      <rect x="26" y="6" width="18" height="1.5" fill={P.wood} />
      <rect x="27" y="1" width="7" height="5" fill={P.pink} />
      <rect x="27" y="3" width="7" height="1" fill={P.white} />
      <rect x="36" y="1" width="7" height="5" fill={P.mint} />
      <rect x="36" y="3" width="7" height="1" fill={P.white} />

      {/* toilet */}
      <rect x="50" y="14" width="10" height="7" fill={P.white} />
      <rect x="51" y="21" width="8" height="6" rx="2" fill={P.white} />
      <rect x="52" y="27" width="6" height="3" fill={P.tileB} />
      <rect x="52" y="16" width="4" height="1" fill={P.tileB} />

      {/* floor */}
      <rect x="0" y={HORIZON} width="64" height={54 - HORIZON} fill={P.tileA} />
      {Array.from({ length: 5 }, (_, r) =>
        Array.from({ length: 12 }, (_, c) =>
          (r + c) % 2 === 0 ? (
            <rect key={`${r}-${c}`} x={c * 6 - 2} y={HORIZON + r * 5} width="6" height="5" fill={P.tileB} />
          ) : null,
        ),
      )}
      <ellipse cx="32" cy="49" rx="20" ry="5" fill={P.pink} opacity="0.5" />
    </>
  );
}

function Playroom() {
  return (
    <>
      <rect x="0" y="0" width="64" height={HORIZON} fill={P.wallPink} />
      {/* bunting */}
      {Array.from({ length: 9 }, (_, i) => (
        <g key={i}>
          <rect x={i * 7 + 2} y="2" width="5" height="1" fill={P.line} opacity="0.4" />
          <rect
            x={i * 7 + 3}
            y="3"
            width="3"
            height="3"
            fill={[P.mint, P.yellow, P.lilac, P.coral][i % 4]}
          />
        </g>
      ))}

      {/* shelf with toys */}
      <rect x="3" y="18" width="20" height="1.5" fill={P.wood} />
      <rect x="5" y="12" width="5" height="6" fill={P.mint} />
      <rect x="12" y="13" width="4" height="5" fill={P.coral} />
      <rect x="18" y="11" width="4" height="7" fill={P.lilac} />
      <rect x="3" y="26" width="20" height="1.5" fill={P.wood} />
      <rect x="6" y="21" width="6" height="5" fill={P.yellow} />
      <rect x="15" y="20" width="6" height="6" fill={P.pink} />

      {/* window */}
      <rect x="42" y="8" width="16" height="14" fill={P.sky} />
      <rect x="42" y="8" width="16" height="14" fill="none" stroke={P.white} strokeWidth="1.5" />
      <rect x="49" y="8" width="1" height="14" fill={P.white} />
      <circle cx="53" cy="13" r="2" fill={P.yellow} />

      {/* striped floor */}
      <rect x="0" y={HORIZON} width="64" height={54 - HORIZON} fill={P.cream} />
      {Array.from({ length: 5 }, (_, i) => (
        <rect key={i} x="0" y={HORIZON + 1 + i * 4} width="64" height="2" fill={P.mint} opacity="0.55" />
      ))}
      <rect x="0" y={HORIZON} width="64" height="1" fill={P.pinkDeep} opacity="0.5" />

      {/* ball + blocks on the floor */}
      <circle cx="52" cy="45" r="4" fill={P.coral} />
      <rect x="49" y="44" width="6" height="1" fill={P.white} />
      <rect x="8" y="42" width="5" height="5" fill={P.lilac} />
      <rect x="14" y="44" width="4" height="3" fill={P.yellow} />
    </>
  );
}

const ROOMS: Record<RoomKind, () => JSX.Element> = {
  bedroom: Bedroom,
  kitchen: Kitchen,
  bathroom: Bathroom,
  playroom: Playroom,
};

export function Room({ kind, night = false }: RoomProps) {
  const Scene = ROOMS[kind];
  return (
    <div className={`room room--${kind}`} aria-hidden="true">
      <svg
        className="room__svg"
        viewBox="0 0 64 54"
        preserveAspectRatio="xMidYMid slice"
        shapeRendering="crispEdges"
      >
        <Scene />
      </svg>
      {night && <div className="room__night" />}
    </div>
  );
}
