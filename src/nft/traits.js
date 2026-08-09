// ============================================================================
//  NFT TRAIT MAPPER
// ============================================================================
//  Converts arbitrary NFT metadata into an Appearance the sprite generator can
//  animate. Rules are keyword-driven, never per-token, so a collection of any
//  size works. Anything unrecognised falls through to a deterministic stylised
//  build derived from the token id — the result is ALWAYS a real character,
//  never a pasted image.
// ============================================================================

import { FUR, ELEMENTS, shade } from '../render/palette.js';
import { appearanceKey } from '../player/spritegen.js';
import { hashStr } from '../core/util.js';
import { RNG } from '../core/rng.js';

// --- vocabulary -------------------------------------------------------------

const COLOR_WORDS = {
  gold: FUR.gold, golden: FUR.gold, bronze: FUR.bronze, silver: FUR.silver,
  white: FUR.white, ivory: FUR.cream, cream: FUR.cream, bone: FUR.cream,
  black: FUR.black, dark: FUR.charcoal, charcoal: FUR.charcoal, obsidian: FUR.black,
  grey: FUR.grey, gray: FUR.grey, steel: FUR.silver, iron: '#6f7681',
  brown: FUR.brown, tan: FUR.tan, chestnut: FUR.darkbrown, wood: '#7a5533',
  red: FUR.red, crimson: FUR.crimson, blood: FUR.crimson, ruby: '#c02040',
  blue: FUR.blue, azure: '#4a8fd0', sapphire: '#2f5fc0', navy: '#26406e',
  cyan: FUR.cyan, teal: '#3f8a8a', aqua: FUR.cyan,
  green: FUR.green, emerald: '#2f9e5a', jade: '#4aa87a', forest: '#3f6b3a',
  purple: FUR.purple, violet: '#7a5ac0', amethyst: '#9a6ae0',
  pink: FUR.pink, magenta: '#d94aa8', rose: '#e08aa8',
  orange: '#d97a2a', amber: '#e0a03c', yellow: '#e0c93c',
  neon: FUR.neon, toxic: '#8aff4d', slime: '#7ddc5a',
  void: FUR.void, shadow: FUR.shadow, ember: FUR.ember, frost: FUR.frost, ice: FUR.frost,
  rainbow: '#ff7ad0', holographic: '#9ad0ff', cosmic: '#6b5cff', galaxy: '#4a3f8a',
  zombie: '#7a9e6a', ghost: '#c8d8e8', skeleton: '#e0dccc',
};

const ELEMENT_WORDS = {
  fire: 'FIRE', flame: 'FIRE', inferno: 'FIRE', ember: 'FIRE', lava: 'FIRE', magma: 'FIRE', burn: 'FIRE',
  lightning: 'LIGHTNING', thunder: 'LIGHTNING', electric: 'LIGHTNING', volt: 'LIGHTNING', storm: 'LIGHTNING',
  ice: 'ICE', frost: 'ICE', snow: 'ICE', frozen: 'ICE', glacier: 'ICE', arctic: 'ICE',
  shadow: 'SHADOW', dark: 'SHADOW', night: 'SHADOW', phantom: 'SHADOW', ghost: 'SHADOW',
  nature: 'NATURE', forest: 'NATURE', leaf: 'NATURE', vine: 'NATURE', druid: 'NATURE', toxic: 'NATURE',
  wind: 'WIND', air: 'WIND', sky: 'WIND', cloud: 'WIND', gale: 'WIND',
  crystal: 'CRYSTAL', diamond: 'CRYSTAL', gem: 'CRYSTAL', prism: 'CRYSTAL', quartz: 'CRYSTAL',
  light: 'LIGHT', holy: 'LIGHT', divine: 'LIGHT', solar: 'LIGHT', angel: 'LIGHT', halo: 'LIGHT',
  void: 'VOID', cosmic: 'VOID', galaxy: 'VOID', space: 'VOID', astral: 'VOID', eldritch: 'VOID',
};

/**
 * Rule table. Each rule inspects one `trait_type: value` pair (lower-cased and
 * concatenated) and mutates the appearance. Order matters only within a slot.
 */
const RULES = [
  // ---- horns --------------------------------------------------------------
  { re: /antler|deer|elk|stag/, fn: (a, m, c) => { a.horns.style = 'antler'; a.horns.color = c.color || '#e6e6e0'; } },
  { re: /ram|curl(ed)? horn|spiral horn/, fn: (a, m, c) => { a.horns.style = 'ram'; a.horns.color = c.color || FUR.bronze; } },
  { re: /demon|devil|fiend|cursed horn/, fn: (a, m, c) => { a.horns.style = 'demon'; a.horns.color = c.color || '#8a2a2a'; } },
  { re: /crystal horn|gem horn|diamond horn|prism/, fn: (a, m, c) => { a.horns.style = 'crystal'; a.horns.color = c.color || '#8de8ff'; } },
  { re: /broken horn|short horn|stub/, fn: (a, m, c) => { a.horns.style = 'short'; a.horns.color = c.color || FUR.cream; } },
  { re: /no horn|hornless/, fn: (a) => { a.horns.style = 'none'; } },
  { re: /horn/, fn: (a, m, c) => { a.horns.style = a.horns.style === 'none' ? 'bull' : a.horns.style; if (c.color) a.horns.color = c.color; if (/big|large|huge|giant|mega/.test(m)) a.horns.size = 1.35; } },

  // ---- eyes ---------------------------------------------------------------
  { re: /laser eye|laser|beam eye/, fn: (a, m, c) => { a.eyes.style = 'laser'; a.eyes.color = c.color || '#ff3b3b'; } },
  { re: /glow(ing)? eye|neon eye|burning eye|fire eye/, fn: (a, m, c) => { a.eyes.style = 'glow'; a.eyes.color = c.color || '#ffe14d'; } },
  { re: /visor|goggle|cyber eye|scouter|shades|sunglass/, fn: (a, m, c) => { a.eyes.style = 'visor'; a.eyes.color = c.color || '#4aa8e8'; } },
  { re: /closed eye|sleepy|zen/, fn: (a) => { a.eyes.style = 'closed'; } },
  { re: /angry|rage|furious|mad/, fn: (a, m, c) => { a.eyes.style = 'angry'; a.eyes.color = c.color || '#ff5a3c'; } },
  { re: /eye/, fn: (a, m, c) => { if (c.color) a.eyes.color = c.color; } },

  // ---- headwear -----------------------------------------------------------
  { re: /crown|tiara|diadem/, fn: (a, m, c) => { a.hat.style = 'crown'; a.hat.color = c.color || FUR.gold; } },
  { re: /helm|helmet|casque/, fn: (a, m, c) => { a.hat.style = 'helm'; a.hat.color = c.color || '#7f8896'; } },
  { re: /hood|cowl/, fn: (a, m, c) => { a.hat.style = 'hood'; a.hat.color = c.color || '#2b2f38'; } },
  { re: /wizard hat|mage hat|witch hat|pointy hat/, fn: (a, m, c) => { a.hat.style = 'wizard'; a.hat.color = c.color || '#3f3a6b'; } },
  { re: /cap|beanie|bandana|headband|hat/, fn: (a, m, c) => { a.hat.style = 'cap'; a.hat.color = c.color || '#3f5a8a'; } },
  { re: /halo/, fn: (a, m, c) => { a.hat.style = 'halo'; a.hat.color = c.color || '#ffe9a8'; } },

  // ---- hair / mane --------------------------------------------------------
  { re: /mohawk|punk/, fn: (a, m, c) => { a.hair.style = 'mohawk'; a.hair.color = c.color || '#c03a5a'; } },
  { re: /long hair|flowing/, fn: (a, m, c) => { a.hair.style = 'long'; a.hair.color = c.color || '#3a2a20'; } },
  { re: /topknot|samurai|bun/, fn: (a, m, c) => { a.hair.style = 'topknot'; a.hair.color = c.color || '#241d18'; } },
  { re: /spiky|spike hair/, fn: (a, m, c) => { a.hair.style = 'spiky'; a.hair.color = c.color || '#e0c93c'; } },
  { re: /mane|fur crest|hair/, fn: (a, m, c) => { a.hair.style = 'mane'; a.hair.color = c.color || shade(a.fur, -0.25); } },

  // ---- body / outfit ------------------------------------------------------
  { re: /plate|armou?r|knight|paladin|breastplate/, fn: (a, m, c) => { a.outfit.style = 'armor'; a.outfit.color = c.color || '#7f8896'; a.outfit.accent = shade(a.outfit.color, -0.3); } },
  { re: /cloak|cape robe|shroud|mantle/, fn: (a, m, c) => { a.outfit.style = 'cloak'; a.outfit.color = c.color || '#2b2f38'; } },
  { re: /robe|wizard|mage|monk|priest/, fn: (a, m, c) => { a.outfit.style = 'robe'; a.outfit.color = c.color || '#3f3a6b'; } },
  { re: /jacket|hoodie|bomber|coat|suit|tuxedo|blazer/, fn: (a, m, c) => { a.outfit.style = 'jacket'; a.outfit.color = c.color || '#8a3a3a'; a.outfit.accent = shade(a.outfit.color, 0.2); } },
  { re: /shirt|tunic|vest|top|gi/, fn: (a, m, c) => { a.outfit.style = 'tunic'; a.outfit.color = c.color || '#4a6b8a'; } },
  { re: /naked|bare|topless|none/, fn: (a) => { if (a.outfit.style === 'tunic') a.outfit.style = 'bare'; } },

  // ---- back ---------------------------------------------------------------
  { re: /wing/, fn: (a, m, c) => { a.cape.style = 'wings'; a.cape.color = c.color || '#e6e6e0'; } },
  { re: /cape|scarf|banner/, fn: (a, m, c) => { a.cape.style = 'cape'; a.cape.color = c.color || '#8a2a3a'; } },

  // ---- weapon -------------------------------------------------------------
  { re: /greatsword|claymore|zweihander/, fn: (a, m, c) => { a.weapon.style = 'greatsword'; a.weapon.color = c.color || '#c3ccd6'; } },
  { re: /sword|blade|katana|sabre|saber/, fn: (a, m, c) => { a.weapon.style = 'sword'; a.weapon.color = c.color || '#c3ccd6'; } },
  { re: /axe|cleaver/, fn: (a, m, c) => { a.weapon.style = 'axe'; a.weapon.color = c.color || '#b0b8c4'; } },
  { re: /hammer|mace|maul/, fn: (a, m, c) => { a.weapon.style = 'hammer'; a.weapon.color = c.color || '#9aa2ae'; } },
  { re: /spear|lance|pike|trident/, fn: (a, m, c) => { a.weapon.style = 'spear'; a.weapon.color = c.color || '#c3ccd6'; } },
  { re: /dagger|knife|shiv/, fn: (a, m, c) => { a.weapon.style = 'dagger'; a.weapon.color = c.color || '#c3ccd6'; } },
  { re: /staff|wand|scepter|sceptre/, fn: (a, m, c) => { a.weapon.style = 'staff'; a.weapon.color = c.color || '#8de8ff'; } },
  { re: /scythe/, fn: (a, m, c) => { a.weapon.style = 'scythe'; a.weapon.color = c.color || '#b06ce8'; } },
  { re: /bow|crossbow/, fn: (a, m, c) => { a.weapon.style = 'bow'; a.weapon.color = c.color || '#7a5533'; } },

  // ---- offhand ------------------------------------------------------------
  { re: /shield|buckler|aegis/, fn: (a, m, c) => { a.offhand.style = 'shield'; a.offhand.color = c.color || '#8a6a3a'; } },
  { re: /orb|sphere|crystal ball/, fn: (a, m, c) => { a.offhand.style = 'orb'; a.offhand.color = c.color || '#8de8ff'; } },
  { re: /torch|lantern/, fn: (a) => { a.offhand.style = 'torch'; } },
  { re: /book|tome|grimoire|scroll/, fn: (a, m, c) => { a.offhand.style = 'book'; a.offhand.color = c.color || '#8a3a3a'; } },

  // ---- skin / markings ----------------------------------------------------
  { re: /stripe/, fn: (a) => { a.markings = 'stripes'; } },
  { re: /spot|dots|patch/, fn: (a) => { a.markings = 'spots'; } },
  { re: /rune|tattoo|glyph|sigil/, fn: (a) => { a.markings = 'runes'; a.markingsLight = true; } },
  { re: /fur|skin|body|base|colou?r|coat/, fn: (a, m, c) => { if (c.color) a.fur = c.color; } },
  { re: /boots?|shoes|greaves|sandals/, fn: (a, m, c) => { a.boots.color = c.color || '#4a3527'; } },
];

function findColor(text) {
  for (const w of Object.keys(COLOR_WORDS)) {
    if (text.includes(w)) return { color: COLOR_WORDS[w], word: w };
  }
  return {};
}

function findElement(text) {
  for (const w of Object.keys(ELEMENT_WORDS)) if (text.includes(w)) return ELEMENT_WORDS[w];
  return null;
}

/** Neutral starting point every NFT is layered on top of. */
export function baseAppearance(seed = 'bulltoshi') {
  const rng = new RNG(seed);
  const fur = rng.pick([FUR.brown, FUR.darkbrown, FUR.tan, FUR.grey, FUR.charcoal, FUR.cream]);
  return {
    fur,
    snout: shade(fur, 0.22),
    build: 1,
    markings: 'none',
    markingsLight: false,
    eyes: { style: 'dot', color: '#2b2f38' },
    horns: { style: 'bull', color: FUR.cream, size: 1 },
    hair: { style: 'none', color: shade(fur, -0.25) },
    outfit: { style: 'tunic', color: '#4a6b8a', accent: '#2f4258' },
    hat: { style: 'none', color: '#7f8896' },
    cape: { style: 'none', color: '#8a2a3a' },
    weapon: { style: 'none', color: '#c3ccd6', grip: '#5a3a22' },
    offhand: { style: 'none', color: '#8a6a3a' },
    boots: { color: '#4a3527' },
    aura: 'PHYSICAL',
    outline: null,
  };
}

/**
 * Main entry point: NFT metadata -> Appearance.
 * @param {object} nft { tokenId, name, image, attributes:[{trait_type,value}], collection }
 */
export function appearanceFromNFT(nft, opts = {}) {
  const seed = `${nft.collection || 'bulltoshi'}#${nft.tokenId ?? nft.name ?? '0'}`;
  const app = baseAppearance(seed);
  const rng = new RNG(seed);
  const traits = normaliseAttributes(nft);
  const matched = [];

  // Deterministic stylised fallback first — guarantees a distinct character even
  // when metadata is empty or completely unrecognised (spec §57).
  applyFallbackLook(app, rng);

  let detectedElement = null;
  for (const t of traits) {
    const text = `${t.trait_type} ${t.value}`.toLowerCase();
    const byValue = findColor(String(t.value).toLowerCase());
    const col = byValue.color ? byValue : findColor(text);
    detectedElement = detectedElement || findElement(text);
    let hit = false;
    for (const rule of RULES) {
      if (rule.re.test(text)) { rule.fn(app, text, col); hit = true; }
    }
    if (hit) matched.push(t);
    else if (col.color && /fur|colou?r|body|base|background|skin/.test(t.trait_type.toLowerCase())) {
      app.fur = col.color; app.snout = shade(col.color, 0.22);
    }
  }

  if (detectedElement && !opts.power) app.suggestedPower = detectedElement;
  app.snout = shade(app.fur, app.fur === FUR.black || app.fur === FUR.void ? 0.3 : 0.2);
  app.unmappedTraits = traits.length - matched.length;
  app.traitCount = traits.length;
  app.key = appearanceKey(app);
  return app;
}

/**
 * Deterministic stylised look derived from the token seed. Used as the base for
 * every NFT and as the complete answer when nothing could be mapped.
 */
function applyFallbackLook(app, rng) {
  app.horns.style = rng.pick(['bull', 'bull', 'antler', 'ram', 'short', 'crystal', 'demon']);
  app.horns.color = rng.pick([FUR.cream, FUR.white, FUR.gold, FUR.silver, FUR.bronze]);
  app.eyes.style = rng.pick(['dot', 'dot', 'glow', 'angry']);
  app.eyes.color = rng.pick(['#2b2f38', '#ffe14d', '#77d6ff', '#ff5a3c', '#7ddc5a']);
  app.outfit.style = rng.pick(['tunic', 'jacket', 'cloak', 'armor', 'robe']);
  app.outfit.color = rng.pick(['#4a6b8a', '#8a3a3a', '#2b2f38', '#3f3a6b', '#4f6b3f', '#7f8896', '#6b4526']);
  app.outfit.accent = shade(app.outfit.color, rng.bool() ? 0.22 : -0.28);
  app.boots.color = shade(app.outfit.color, -0.3);
  if (rng.bool(0.22)) { app.hair.style = rng.pick(['mane', 'mohawk', 'topknot', 'spiky']); app.hair.color = rng.pick(['#241d18', '#c03a5a', '#e0c93c', '#e6e6e0']); }
  if (rng.bool(0.16)) { app.hat.style = rng.pick(['cap', 'crown', 'helm', 'hood']); app.hat.color = rng.pick(['#3f5a8a', FUR.gold, '#7f8896', '#2b2f38']); }
  if (rng.bool(0.12)) { app.cape.style = rng.pick(['cape', 'wings']); app.cape.color = rng.pick(['#8a2a3a', '#e6e6e0', '#2f4258']); }
  if (rng.bool(0.18)) app.markings = rng.pick(['stripes', 'spots', 'runes']);
}

/** Accepts OpenSea-style attributes, plain objects, or nothing at all. */
export function normaliseAttributes(nft) {
  const raw = nft.attributes || nft.traits || nft.properties || [];
  if (Array.isArray(raw)) {
    return raw.filter(Boolean).map((a) => ({
      trait_type: String(a.trait_type ?? a.traitType ?? a.type ?? a.key ?? 'trait'),
      value: String(a.value ?? a.trait_value ?? ''),
    })).filter((a) => a.value);
  }
  if (typeof raw === 'object') {
    return Object.entries(raw).map(([k, v]) => ({ trait_type: String(k), value: String(v?.value ?? v) }));
  }
  return [];
}

/** Applies the chosen power to the appearance (aura + subtle recolours). */
export function applyPower(app, power) {
  app.aura = power;
  const el = ELEMENTS[power];
  if (!el) return app;
  if (app.eyes.style === 'dot') app.eyes.color = el.dark;
  if (app.weapon.style === 'staff' || app.weapon.style === 'wand') app.weapon.color = el.main;
  app.key = appearanceKey(app);
  return app;
}

/** Equipment overlay: gear visibly replaces trait-driven parts. */
export function applyEquipment(base, equipped) {
  const app = structuredCloneSafe(base);
  app.nftLook = {
    horns: { ...base.horns }, hat: { ...base.hat }, outfit: { ...base.outfit },
  };
  for (const [slot, item] of Object.entries(equipped || {})) {
    if (!item) continue;
    const v = item.visual || {};
    switch (slot) {
      case 'weapon': app.weapon = { ...app.weapon, style: v.style || 'sword', color: v.color || app.weapon.color }; break;
      case 'offhand': app.offhand = { ...app.offhand, style: v.style || 'shield', color: v.color || app.offhand.color }; break;
      case 'head': if (v.style) { app.hat = { ...app.hat, style: v.style, color: v.color || app.hat.color }; } break;
      case 'body': if (v.style) { app.outfit = { ...app.outfit, style: v.style, color: v.color || app.outfit.color, accent: v.accent || app.outfit.accent }; } break;
      case 'boots': if (v.color) app.boots = { color: v.color }; break;
      case 'acc1': case 'acc2':
        if (v.cape) app.cape = { style: v.cape, color: v.color || '#8a2a3a' };
        if (v.hat) app.hat = { ...app.hat, style: v.hat, color: v.color || app.hat.color };
        if (v.horns) app.horns = { ...app.horns, color: v.color || app.horns.color };
        break;
      default: break;
    }
  }
  app.key = appearanceKey(app);
  return app;
}

function structuredCloneSafe(o) {
  return JSON.parse(JSON.stringify(o));
}

/** Human-readable summary for the profile screen. */
export function describeAppearance(app) {
  const bits = [];
  if (app.horns.style !== 'none') bits.push(`${app.horns.style} horns`);
  if (app.eyes.style !== 'dot') bits.push(`${app.eyes.style} eyes`);
  if (app.hat.style !== 'none') bits.push(app.hat.style);
  if (app.cape.style !== 'none') bits.push(app.cape.style);
  if (app.outfit.style !== 'bare') bits.push(app.outfit.style);
  return bits.join(' · ');
}

export { hashStr };
