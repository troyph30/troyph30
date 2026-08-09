// Colour system.
//
// Art direction reference: muted, slightly desaturated naturalistic palette with
// near-black outlines, layered canopy foliage and a global grade per time-of-day.
// Nothing in the game hardcodes a hex outside of here or a sprite recipe.

export const OUTLINE = '#161a17';
export const OUTLINE_SOFT = '#20261f';

export const TERRAIN = {
  // Low internal contrast on purpose: large fields must read as one surface,
  // not as a patchwork of tile types.
  grass:      ['#4a5f3f', '#455a3b', '#4e6442', '#425538'],
  grassDark:  ['#3f5336', '#3a4d32', '#445839'],
  grassLush:  ['#526a45', '#4c6440', '#587049'],
  dirt:       ['#5f4f38', '#584933', '#66553d'],
  path:       ['#6f5f43', '#68583e', '#776648'],
  sand:       ['#9c8c65', '#94845f', '#a5946c'],
  stone:      ['#5c626b', '#555b63', '#646a74'],
  stoneDark:  ['#343941', '#2f343b', '#3b4048'],
  water:      ['#35606f', '#305867', '#3b6b7c'],
  waterDeep:  ['#254a58', '#20424f'],
  snow:       ['#c3ced6', '#b8c3cc', '#cdd8e0'],
  ice:        ['#89aec0', '#7ba0b3'],
  lava:       ['#b83f26', '#d05f26', '#98301c'],
  ash:        ['#443e3b', '#3c3734', '#4d4643'],
  cave:       ['#2f2d38', '#292731', '#36343f'],
  void:       ['#221d2f', '#1c1828', '#282239'],
  wood:       ['#6d4c2d', '#5f4127', '#7a5533'],
  planks:     ['#7d5e3a', '#705334'],
  roof:       ['#7f4335', '#6e392d'],
};

export const FOLIAGE = {
  forest: { light: '#557042', mid: '#425a35', dark: '#324428', edge: '#1a2116', tuft: '#65834d' },
  pine:   { light: '#3a6247', mid: '#2e4f3a', dark: '#223b2c', edge: '#141c16', tuft: '#457454' },
  autumn: { light: '#87883a', mid: '#71702f', dark: '#555424', edge: '#211d12', tuft: '#9a9a45' },
  dead:   { light: '#615a49', mid: '#4f493b', dark: '#3b362b', edge: '#191713', tuft: '#6f6752' },
  frost:  { light: '#9fbcc6', mid: '#85a3ae', dark: '#65828d', edge: '#1a2327', tuft: '#b8d0d8' },
  ember:  { light: '#7f432f', mid: '#663526', dark: '#4b261b', edge: '#19100e', tuft: '#985438' },
  shadow: { light: '#453a62', mid: '#362e4e', dark: '#27213a', edge: '#120f1f', tuft: '#54487a' },
};

/** Elemental identity colours — powers, auras, particles, UI chips all read these. */
export const ELEMENTS = {
  FIRE:      { main: '#ff7a34', light: '#ffd08a', dark: '#a5300f', glow: 'rgba(255,122,52,0.42)' },
  LIGHTNING: { main: '#ffe14d', light: '#fffbc4', dark: '#b08a10', glow: 'rgba(255,225,77,0.40)' },
  ICE:       { main: '#77d6ff', light: '#d6f4ff', dark: '#2b7fa8', glow: 'rgba(119,214,255,0.40)' },
  SHADOW:    { main: '#9a5cff', light: '#d9bcff', dark: '#4b2288', glow: 'rgba(154,92,255,0.42)' },
  NATURE:    { main: '#7ddc5a', light: '#c9f7b4', dark: '#357a2b', glow: 'rgba(125,220,90,0.38)' },
  WIND:      { main: '#a7f0e0', light: '#e2fffa', dark: '#3d9b89', glow: 'rgba(167,240,224,0.34)' },
  CRYSTAL:   { main: '#ff8de0', light: '#ffd4f3', dark: '#a83a86', glow: 'rgba(255,141,224,0.40)' },
  LIGHT:     { main: '#ffe9a8', light: '#fffdf0', dark: '#c9a13c', glow: 'rgba(255,233,168,0.44)' },
  VOID:      { main: '#6b5cff', light: '#b9b2ff', dark: '#2b2266', glow: 'rgba(107,92,255,0.42)' },
  PHYSICAL:  { main: '#e8ecf5', light: '#ffffff', dark: '#7a8296', glow: 'rgba(232,236,245,0.30)' },
};

export const RARITY = {
  COMMON:    { color: '#b9c3d6', glow: null,       mult: 1.00, name: 'Common' },
  UNCOMMON:  { color: '#5ee08a', glow: null,       mult: 1.18, name: 'Uncommon' },
  RARE:      { color: '#4aa8e8', glow: null,       mult: 1.42, name: 'Rare' },
  EPIC:      { color: '#b06ce8', glow: 'soft',     mult: 1.75, name: 'Epic' },
  LEGENDARY: { color: '#e8a83a', glow: 'pulse',    mult: 2.20, name: 'Legendary' },
  MYTHIC:    { color: '#ff5ad6', glow: 'particle', mult: 2.90, name: 'Mythic' },
};
export const RARITY_ORDER = ['COMMON', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY', 'MYTHIC'];

/** Bull fur tones the NFT trait mapper can pick from. */
export const FUR = {
  brown:  '#8a5a34', darkbrown: '#6b4526', tan: '#b98a52', cream: '#d9c19a',
  white:  '#e6e6e0', grey: '#8a8f98', black: '#2e3138', charcoal: '#3c4048',
  gold:   '#e0b23c', bronze: '#b57a35', silver: '#c3ccd6',
  red:    '#a83a32', crimson: '#7e2420', blue: '#3f6ba8', cyan: '#3fa8a0',
  green:  '#4f8a44', purple: '#6b4a9e', pink: '#d97aa8', neon: '#4dffb0',
  void:   '#241f33', ember: '#c2452a', frost: '#9ed4e6', shadow: '#33304a',
};

export function shade(hex, amt) {
  const c = parseInt(hex.slice(1), 16);
  let r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255;
  r = Math.max(0, Math.min(255, Math.round(r + 255 * amt)));
  g = Math.max(0, Math.min(255, Math.round(g + 255 * amt)));
  b = Math.max(0, Math.min(255, Math.round(b + 255 * amt)));
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}

export function mix(a, b, t) {
  const ca = parseInt(a.slice(1), 16), cb = parseInt(b.slice(1), 16);
  const r = Math.round((((ca >> 16) & 255) * (1 - t)) + (((cb >> 16) & 255) * t));
  const g = Math.round((((ca >> 8) & 255) * (1 - t)) + (((cb >> 8) & 255) * t));
  const bl = Math.round(((ca & 255) * (1 - t)) + ((cb & 255) * t));
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | bl).toString(16).slice(1);
}

export function withAlpha(hex, a) {
  const c = parseInt(hex.slice(1), 16);
  return `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},${a})`;
}

export function elementOf(power) {
  return ELEMENTS[power] || ELEMENTS.PHYSICAL;
}
