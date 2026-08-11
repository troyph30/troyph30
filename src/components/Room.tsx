/**
 * The pet's world: pastel pixel-art rooms and outdoor scenes the Bull lives in.
 *
 * Each scene is an SVG drawn on a 64x54 unit grid with `crispEdges`, so every
 * shape lands on whole pixels and reads as hand-placed pixel art at any size.
 * The grid is stretched to fill the stage exactly (`preserveAspectRatio="none"`)
 * so a point in the artwork always lands on the same stage percentage — that is
 * what lets the Bull stand on the rug, climb into bed, or sit at a desk on every
 * screen size. See `src/game/locations.ts` for the mapping.
 *
 * Which scene shows depends on where the Bull is (home / school / park) and,
 * at home, on what it is doing — kitchen to eat, bathroom to wash, playroom
 * to play.
 */

export type RoomKind = 'bedroom' | 'kitchen' | 'bathroom' | 'playroom' | 'school' | 'park';

/** Pastel palette shared by every scene, so the world feels like one place. */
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
  lilacDeep: '#9a7fd8',
  coral: '#ffab8a',
  sky: '#a8dcf7',
  skyDay: '#aee4ff',
  grass: '#a8e08a',
  grassDark: '#8ccf6c',
  leaf: '#7fc96e',
  leafDark: '#5fae55',
  trunk: '#b5794a',
  board: '#3f6b57',
  boardLine: '#e9f6ee',
  ink: '#3b3350',
  shadow: 'rgba(120, 96, 160, 0.16)',
};

/** Horizon: wall (or sky) above, floor (or grass) below. */
const HORIZON = 33;

/**
 * The bed, in grid units. The Bull lies with its head on the pillow at the
 * left, so `.stage__blanket` covers the right-hand end — keep the two in step.
 */
const BED = { left: 31, right: 64, mattress: 31, base: 36, floor: 48 };

interface RoomProps {
  kind: RoomKind;
  night?: boolean;
}

/* ------------------------------------------------------------------ *
 * A little pixel bull, used for the world's other characters.
 * Drawn in a 14x16 box with its feet on the bottom edge.
 * ------------------------------------------------------------------ */

interface BullSpriteProps {
  coat: string;
  dark: string;
  light: string;
  /** The teacher wears glasses; friends don't. */
  glasses?: boolean;
}

export function BullSprite({ coat, dark, light, glasses = false }: BullSpriteProps) {
  return (
    <>
      {/* horns */}
      <rect x="1" y="0" width="2" height="3" fill={light} />
      <rect x="11" y="0" width="2" height="3" fill={light} />
      <rect x="1" y="2" width="2" height="1" fill={dark} />
      <rect x="11" y="2" width="2" height="1" fill={dark} />

      {/* ears */}
      <rect x="0" y="4" width="2" height="3" fill={dark} />
      <rect x="12" y="4" width="2" height="3" fill={dark} />

      {/* head */}
      <rect x="2" y="2" width="10" height="8" fill={coat} />
      <rect x="2" y="2" width="10" height="1" fill={light} opacity="0.55" />

      {/* muzzle */}
      <rect x="4" y="7" width="6" height="3" fill={light} />
      <rect x="5" y="8" width="1" height="1" fill={dark} />
      <rect x="8" y="8" width="1" height="1" fill={dark} />

      {/* eyes */}
      <rect x="4" y="4" width="2" height="2" fill={P.ink} />
      <rect x="8" y="4" width="2" height="2" fill={P.ink} />
      <rect x="4" y="4" width="1" height="1" fill={P.white} />
      <rect x="8" y="4" width="1" height="1" fill={P.white} />

      {glasses && (
        <>
          <rect x="3" y="3" width="4" height="4" fill="none" stroke={P.ink} strokeWidth="0.8" />
          <rect x="7" y="3" width="4" height="4" fill="none" stroke={P.ink} strokeWidth="0.8" />
          <rect x="7" y="4" width="1" height="1" fill={P.ink} />
          <rect x="1" y="4" width="2" height="1" fill={P.ink} />
        </>
      )}

      {/* body */}
      <rect x="2" y="10" width="10" height="5" fill={coat} />
      <rect x="2" y="10" width="10" height="1" fill={dark} opacity="0.5" />
      <rect x="4" y="12" width="6" height="2" fill={light} opacity="0.7" />

      {/* legs */}
      <rect x="3" y="15" width="2" height="1" fill={dark} />
      <rect x="9" y="15" width="2" height="1" fill={dark} />
    </>
  );
}

/**
 * The schoolbook the Bull carries at its side. Drawn over the stage rather
 * than onto the artwork — the uploaded picture is never altered.
 */
export function SchoolBook() {
  return (
    <svg className="prop__svg" viewBox="0 0 14 11" shapeRendering="crispEdges" aria-hidden="true">
      <rect x="0" y="0" width="14" height="11" fill={P.ink} />
      <rect x="1" y="1" width="12" height="9" fill="#d2604a" />
      <rect x="1" y="1" width="12" height="2" fill="#e37e66" />
      <rect x="6" y="1" width="2" height="9" fill="#a8452f" />
      <rect x="2" y="4" width="3" height="1" fill={P.cream} />
      <rect x="2" y="6" width="3" height="1" fill={P.cream} />
      <rect x="9" y="4" width="3" height="1" fill={P.cream} />
      <rect x="9" y="6" width="3" height="1" fill={P.cream} />
      <rect x="1" y="9" width="12" height="1" fill={P.white} opacity="0.5" />
    </svg>
  );
}

/** A standalone friend bull, positioned over the stage by `PetStage`. */
export function FriendBull({ coat, dark, light }: BullSpriteProps) {
  return (
    <svg className="npc__svg" viewBox="0 0 14 16" shapeRendering="crispEdges" aria-hidden="true">
      <BullSprite coat={coat} dark={dark} light={light} />
    </svg>
  );
}

/* ------------------------------------------------------------------ *
 * Scenes
 * ------------------------------------------------------------------ */

function Bedroom() {
  return (
    <>
      <rect x="0" y="0" width="64" height={HORIZON} fill={P.wallA} />
      {/* wall stars */}
      {[
        [7, 6],
        [12, 15],
        [50, 5],
        [58, 14],
      ].map(([x, y]) => (
        <g key={`${x}-${y}`} fill={P.yellow}>
          <rect x={x} y={y - 1} width="1" height="3" />
          <rect x={x - 1} y={y} width="3" height="1" />
        </g>
      ))}

      {/* window with curtains */}
      <rect x="18" y="5" width="16" height="14" fill={P.sky} />
      <rect x="18" y="5" width="16" height="14" fill="none" stroke={P.white} strokeWidth="1.5" />
      <rect x="25" y="5" width="1" height="14" fill={P.white} />
      <rect x="18" y="11" width="16" height="1" fill={P.white} />
      <rect x="15" y="4" width="4" height="16" fill={P.pink} />
      <rect x="33" y="4" width="4" height="16" fill={P.pink} />
      <rect x="14" y="3" width="24" height="2" fill={P.pinkDeep} />

      {/* dresser */}
      <rect x="1" y="19" width="12" height="14" fill={P.mint} />
      <rect x="1" y="19" width="12" height="2" fill={P.white} />
      <rect x="3" y="23" width="8" height="4" fill={P.cream} />
      <rect x="3" y="28" width="8" height="4" fill={P.cream} />
      <rect x="6" y="24" width="2" height="1" fill={P.line} />
      <rect x="6" y="29" width="2" height="1" fill={P.line} />

      {/* floor + rug */}
      <rect x="0" y={HORIZON} width="64" height={54 - HORIZON} fill={P.floor} />
      <rect x="0" y={HORIZON} width="64" height="1" fill={P.wallB} />
      {Array.from({ length: 8 }, (_, i) => (
        <rect key={i} x={i * 8} y={HORIZON + 1} width="4" height={54 - HORIZON} fill={P.floorAlt} />
      ))}
      <ellipse cx="27" cy="47" rx="18" ry="6" fill={P.pink} opacity="0.55" />
      <ellipse cx="27" cy="47" rx="11" ry="3.5" fill={P.cream} opacity="0.8" />

      {/* bed — the Bull climbs in here when it sleeps */}
      {/* headboard at the left, where its head ends up */}
      <rect x={BED.left} y="22" width="4" height={BED.floor - 22} fill={P.lilacDeep} />
      <rect x={BED.left} y="22" width="4" height="2" fill={P.lilac} />
      {/* base */}
      <rect
        x={BED.left + 2}
        y={BED.base}
        width={BED.right - BED.left - 2}
        height={BED.floor - BED.base}
        fill={P.lilac}
      />
      <rect x={BED.left + 2} y={BED.floor - 2} width={BED.right - BED.left - 2} height="2" fill={P.lilacDeep} />
      {/* mattress */}
      <rect
        x={BED.left + 2}
        y={BED.mattress}
        width={BED.right - BED.left - 2}
        height={BED.base - BED.mattress}
        fill={P.white}
      />
      <rect x={BED.left + 2} y={BED.mattress} width={BED.right - BED.left - 2} height="1" fill={P.cream} />
      {/* pillow */}
      <rect x={BED.left + 4} y="26" width="12" height="7" fill={P.white} />
      <rect x={BED.left + 4} y="26" width="12" height="1" fill={P.tileB} />
      <rect x={BED.left + 6} y="29" width="4" height="1" fill={P.pinkDeep} />
      <rect x={BED.left + 11} y="29" width="4" height="1" fill={P.pinkDeep} />
      {/* legs */}
      <rect x={BED.left + 4} y={BED.floor} width="3" height="2" fill={P.woodDark} />
      <rect x={BED.right - 6} y={BED.floor} width="3" height="2" fill={P.woodDark} />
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

function School() {
  return (
    <>
      <rect x="0" y="0" width="64" height={HORIZON} fill={P.wallMint} />
      {/* painted wainscot along the bottom of the wall */}
      <rect x="0" y="26" width="64" height={HORIZON - 26} fill={P.mint} opacity="0.55" />
      <rect x="0" y="26" width="64" height="1" fill={P.white} />

      {/* blackboard */}
      <rect x="15" y="2" width="34" height="22" fill={P.woodDark} />
      <rect x="16" y="3" width="32" height="20" fill={P.board} />
      {/* chalk: a little lesson */}
      <g fill={P.boardLine}>
        <rect x="19" y="6" width="10" height="1" />
        <rect x="19" y="9" width="16" height="1" />
        <rect x="19" y="12" width="7" height="1" />
        {/* 1 + 1 = */}
        <rect x="30" y="15" width="1" height="5" />
        <rect x="33" y="17" width="5" height="1" />
        <rect x="35" y="15" width="1" height="5" />
        <rect x="40" y="15" width="1" height="5" />
        <rect x="43" y="16" width="4" height="1" />
        <rect x="43" y="19" width="4" height="1" />
      </g>
      {/* chalk tray */}
      <rect x="15" y="24" width="34" height="1.5" fill={P.wood} />
      <rect x="18" y="23" width="4" height="1" fill={P.white} />

      {/* clock */}
      <circle cx="56" cy="7" r="4.5" fill={P.white} stroke={P.lilacDeep} strokeWidth="1" />
      <rect x="55.5" y="4" width="1" height="4" fill={P.ink} />
      <rect x="56" y="6.5" width="3" height="1" fill={P.ink} />

      {/* window */}
      <rect x="50" y="14" width="12" height="11" fill={P.sky} />
      <rect x="50" y="14" width="12" height="11" fill="none" stroke={P.white} strokeWidth="1.5" />
      <rect x="55" y="14" width="1" height="11" fill={P.white} />
      <rect x="50" y="19" width="12" height="1" fill={P.white} />

      {/* wooden floor */}
      <rect x="0" y={HORIZON} width="64" height={54 - HORIZON} fill={P.floorAlt} />
      <rect x="0" y={HORIZON} width="64" height="1" fill={P.woodDark} opacity="0.5" />
      {Array.from({ length: 7 }, (_, i) => (
        <rect
          key={i}
          x={i * 9 + 4}
          y={HORIZON + 1}
          width="1"
          height={54 - HORIZON}
          fill={P.woodDark}
          opacity="0.25"
        />
      ))}

      {/* the teacher, behind her desk */}
      <g transform="translate(3, 30)">
        <BullSprite coat="#d8c39a" dark="#a68f66" light="#f6ecd6" glasses />
      </g>
      <rect x="0" y="43" width="21" height="2" fill={P.wood} />
      <rect x="1" y="45" width="19" height="6" fill={P.woodDark} />
      <rect x="4" y="47" width="6" height="1" fill={P.wood} opacity="0.6" />

      {/* a student desk, waiting */}
      <rect x="45" y="38" width="16" height="2" fill={P.wood} />
      <rect x="47" y="40" width="1.5" height="8" fill={P.woodDark} />
      <rect x="57" y="40" width="1.5" height="8" fill={P.woodDark} />
      <rect x="49" y="36" width="7" height="2" fill={P.white} />
      <rect x="50" y="36.5" width="5" height="0.6" fill={P.line} opacity="0.7" />
    </>
  );
}

function Park() {
  return (
    <>
      {/* sky */}
      <rect x="0" y="0" width="64" height={HORIZON} fill={P.skyDay} />

      {/* sun */}
      <circle cx="55" cy="6" r="4" fill={P.yellow} />
      <circle cx="55" cy="6" r="6" fill={P.yellow} opacity="0.3" />

      {/* pixel clouds */}
      {[
        [6, 5],
        [30, 9],
        [44, 3],
      ].map(([x, y]) => (
        <g key={`${x}-${y}`} fill={P.white}>
          <rect x={x} y={y + 2} width="13" height="3" />
          <rect x={x + 2} y={y} width="5" height="2" />
          <rect x={x + 7} y={y + 1} width="4" height="1" />
          <rect x={x + 1} y={y + 5} width="10" height="1" opacity="0.7" />
        </g>
      ))}

      {/* rolling hills behind the field */}
      <ellipse cx="14" cy={HORIZON + 2} rx="20" ry="7" fill={P.leafDark} opacity="0.55" />
      <ellipse cx="46" cy={HORIZON + 1} rx="22" ry="6" fill={P.leafDark} opacity="0.45" />

      {/* grass */}
      <rect x="0" y={HORIZON} width="64" height={54 - HORIZON} fill={P.grass} />
      <rect x="0" y={HORIZON} width="64" height="1" fill={P.leafDark} opacity="0.5" />
      {Array.from({ length: 5 }, (_, r) =>
        Array.from({ length: 9 }, (_, c) => (
          <rect
            key={`${r}-${c}`}
            x={3 + c * 7 + (r % 2) * 3}
            y={HORIZON + 3 + r * 4}
            width="2"
            height="1"
            fill={P.grassDark}
          />
        )),
      )}

      {/* tree — the trunk carries on past the horizon so it looks planted */}
      <ellipse cx="10" cy="39" rx="8" ry="2.5" fill={P.leafDark} opacity="0.35" />
      <rect x="7" y="17" width="5" height="22" fill={P.trunk} />
      <rect x="7" y="17" width="2" height="22" fill={P.white} opacity="0.15" />
      <rect x="6" y="36" width="7" height="3" fill={P.trunk} />
      <g fill={P.leaf}>
        <rect x="2" y="8" width="15" height="9" />
        <rect x="4" y="5" width="11" height="3" />
        <rect x="0" y="10" width="19" height="5" />
      </g>
      <g fill={P.leafDark}>
        <rect x="4" y="5" width="11" height="1" />
        <rect x="0" y="14" width="19" height="1" />
        <rect x="3" y="11" width="2" height="2" />
        <rect x="13" y="9" width="2" height="2" />
      </g>

      {/* flowers */}
      {[
        [24, 44],
        [36, 49],
        [50, 42],
        [18, 51],
      ].map(([x, y]) => (
        <g key={`${x}-${y}`}>
          <rect x={x} y={y + 1} width="1" height="2" fill={P.leafDark} />
          <rect x={x - 1} y={y} width="3" height="1" fill={P.white} />
          <rect x={x} y={y - 1} width="1" height="3" fill={P.white} />
          <rect x={x} y={y} width="1" height="1" fill={P.yellow} />
        </g>
      ))}

      {/* bench */}
      <rect x="52" y="30" width="12" height="2" fill={P.wood} />
      <rect x="52" y="33" width="12" height="2" fill={P.wood} />
      <rect x="52" y="36" width="12" height="2" fill={P.woodDark} />
      <rect x="53" y="38" width="1.5" height="5" fill={P.woodDark} />
      <rect x="61" y="38" width="1.5" height="5" fill={P.woodDark} />
    </>
  );
}

const ROOMS: Record<RoomKind, () => JSX.Element> = {
  bedroom: Bedroom,
  kitchen: Kitchen,
  bathroom: Bathroom,
  playroom: Playroom,
  school: School,
  park: Park,
};

export function Room({ kind, night = false }: RoomProps) {
  const Scene = ROOMS[kind];
  return (
    <div className={`room room--${kind}`} aria-hidden="true">
      <svg
        className="room__svg"
        viewBox="0 0 64 54"
        preserveAspectRatio="none"
        shapeRendering="crispEdges"
      >
        <Scene />
      </svg>
      {night && <div className="room__night" />}
    </div>
  );
}
