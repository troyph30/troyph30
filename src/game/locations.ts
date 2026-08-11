import type { RoomKind } from '../components/Room';

/**
 * The world the Bull lives in.
 *
 * Positions are expressed as stage percentages — `x` from the left edge, `y`
 * up from the bottom — because the room art is drawn on a 64x54 grid that is
 * stretched to fill the stage exactly (`preserveAspectRatio="none"`), so a
 * point in the artwork maps to a fixed percentage on every screen:
 *
 *   x% = svgX / 64 * 100        y% = (54 - svgY) / 54 * 100
 */
export type LocationId = 'HOME' | 'SCHOOL' | 'PARK';

export interface Spot {
  /** Percentage across the stage. */
  x: number;
  /** Percentage up from the bottom of the stage. */
  y: number;
}

export interface LocationDef {
  id: LocationId;
  label: string;
  blurb: string;
  /** Which room art to show when nothing else overrides it. */
  room: RoomKind;
  /** How far the Bull may wander, as stage percentages. */
  bounds: { minX: number; maxX: number };
  /** Where it stands by default. */
  home: Spot;
  /** Where it sleeps. Only HOME has a real bed. */
  bed?: Spot;
  /** Seconds between wanders — the park is livelier than a classroom. */
  wander: [number, number];
  /** Line the Bull says on arrival. */
  arrival: string;
}

export const LOCATIONS: Record<LocationId, LocationDef> = {
  HOME: {
    id: 'HOME',
    label: 'Home',
    blurb: 'The rug, the bed, and a full fridge.',
    room: 'bedroom',
    // The rug, stopping short of the bed on the right.
    bounds: { minX: 20, maxX: 48 },
    home: { x: 42, y: 13 },
    // The Bull's feet end up at the foot of the bed; lying down, its body
    // reaches back across the mattress towards the pillow on the left.
    bed: { x: 84, y: 27 },
    wander: [5, 11],
    arrival: 'home!',
  },
  SCHOOL: {
    id: 'SCHOOL',
    label: 'School',
    blurb: 'Study hard. Tiring, but the Bull gets smarter.',
    room: 'school',
    // Stays by its desk rather than roaming the classroom.
    bounds: { minX: 36, maxX: 62 },
    home: { x: 48, y: 13 },
    wander: [8, 16],
    arrival: 'school...',
  },
  PARK: {
    id: 'PARK',
    label: 'Park',
    blurb: 'Wide open grass, and sometimes a friend shows up.',
    room: 'park',
    // The whole field is fair game — roughly twice the range it gets indoors.
    bounds: { minX: 16, maxX: 78 },
    home: { x: 38, y: 13 },
    wander: [3, 7],
    arrival: 'outside!',
  },
};

export const LOCATION_ORDER: LocationId[] = ['HOME', 'SCHOOL', 'PARK'];

export const isLocationId = (value: unknown): value is LocationId =>
  typeof value === 'string' && value in LOCATIONS;

/** Study is only available at school; it takes the FEED key's place there. */
export const STUDY = {
  xp: 14,
  intelligence: 1,
  /** Studying is hard work — energy drops about twice as fast as playing. */
  energy: -16,
  happiness: -3,
  hunger: -4,
  coins: 2,
} as const;

/** Playing with a friend in the park. */
export const SOCIALISE = {
  xp: 16,
  happiness: 26,
  energy: -6,
  coins: 4,
} as const;

/** How long a park friend hangs around. */
export const FRIEND_VISIT_MS = 30_000;
/** Roughly how often one wanders in while you're at the park (per 1s tick). */
export const FRIEND_SPAWN_CHANCE_PER_TICK = 0.05;
/** Where the friend stands, and where the Bull meets it to socialise. */
export const FRIEND_SPOT: Spot = { x: 70, y: 17 };
export const MEET_SPOT: Spot = { x: 48, y: 13 };

/** Friend coats, so repeat visitors aren't always the same bull. */
export const FRIEND_COATS = [
  { coat: '#7fb2f0', dark: '#4f83c4', light: '#cfe6ff' },
  { coat: '#f2a2c0', dark: '#c96e93', light: '#ffdcea' },
  { coat: '#a9dd8b', dark: '#71ab5c', light: '#ddf6cc' },
  { coat: '#f5c86a', dark: '#c4963c', light: '#ffeec0' },
  { coat: '#b9a3ef', dark: '#8570c2', light: '#e5dcff' },
] as const;
