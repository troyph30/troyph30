// Demo collection — lets every gameplay system be exercised without a wallet
// or any blockchain infrastructure (spec §55).

export const DEMO_COLLECTION = 'Bulltoshi Genesis (Demo)';

export const DEMO_NFTS = [
  {
    tokenId: '777',
    name: 'Bulltoshi #777',
    collection: DEMO_COLLECTION,
    demo: true,
    attributes: [
      { trait_type: 'Fur', value: 'Brown' },
      { trait_type: 'Horns', value: 'Golden Horns' },
      { trait_type: 'Eyes', value: 'Angry' },
      { trait_type: 'Outfit', value: 'Red Jacket' },
      { trait_type: 'Weapon', value: 'Iron Sword' },
      { trait_type: 'Background', value: 'Village' },
    ],
  },
  {
    tokenId: '001',
    name: 'Golden Bull #001',
    collection: DEMO_COLLECTION,
    demo: true,
    attributes: [
      { trait_type: 'Fur', value: 'Gold' },
      { trait_type: 'Horns', value: 'Big Golden Horns' },
      { trait_type: 'Eyes', value: 'Laser Eyes' },
      { trait_type: 'Head', value: 'Crown' },
      { trait_type: 'Outfit', value: 'Golden Armor' },
      { trait_type: 'Back', value: 'Red Cape' },
      { trait_type: 'Weapon', value: 'Gold Greatsword' },
      { trait_type: 'Aura', value: 'Light' },
    ],
  },
  {
    tokenId: '013',
    name: 'Shadow Bull #013',
    collection: DEMO_COLLECTION,
    demo: true,
    attributes: [
      { trait_type: 'Fur', value: 'Black' },
      { trait_type: 'Horns', value: 'White Antlers' },
      { trait_type: 'Eyes', value: 'Glowing Eyes' },
      { trait_type: 'Head', value: 'Dark Hood' },
      { trait_type: 'Outfit', value: 'Shadow Cloak' },
      { trait_type: 'Weapon', value: 'Void Scythe' },
      { trait_type: 'Aura', value: 'Shadow' },
    ],
  },
  {
    tokenId: '404',
    name: 'Cyber Bull #404',
    collection: DEMO_COLLECTION,
    demo: true,
    attributes: [
      { trait_type: 'Fur', value: 'Steel' },
      { trait_type: 'Horns', value: 'Crystal Horns' },
      { trait_type: 'Eyes', value: 'Cyan Visor' },
      { trait_type: 'Outfit', value: 'Neon Jacket' },
      { trait_type: 'Back', value: 'Holographic Wings' },
      { trait_type: 'Weapon', value: 'Plasma Staff' },
      { trait_type: 'Aura', value: 'Lightning' },
    ],
  },
  {
    tokenId: '256',
    name: 'Frost Bull #256',
    collection: DEMO_COLLECTION,
    demo: true,
    attributes: [
      { trait_type: 'Fur', value: 'Frost White' },
      { trait_type: 'Horns', value: 'Ice Ram Horns' },
      { trait_type: 'Eyes', value: 'Ice Glowing Eyes' },
      { trait_type: 'Head', value: 'Frost Helm' },
      { trait_type: 'Outfit', value: 'Frozen Plate Armor' },
      { trait_type: 'Offhand', value: 'Ice Shield' },
      { trait_type: 'Weapon', value: 'Frost Hammer' },
    ],
  },
  {
    tokenId: '099',
    name: 'Ember Bull #099',
    collection: DEMO_COLLECTION,
    demo: true,
    attributes: [
      { trait_type: 'Fur', value: 'Crimson' },
      { trait_type: 'Horns', value: 'Demon Horns' },
      { trait_type: 'Eyes', value: 'Fire Eyes' },
      { trait_type: 'Markings', value: 'Runes' },
      { trait_type: 'Outfit', value: 'Ember Robe' },
      { trait_type: 'Weapon', value: 'Flame Wand' },
      { trait_type: 'Aura', value: 'Fire' },
    ],
  },
  {
    tokenId: '888',
    name: 'Jade Bull #888',
    collection: DEMO_COLLECTION,
    demo: true,
    attributes: [
      { trait_type: 'Fur', value: 'Jade Green' },
      { trait_type: 'Horns', value: 'Emerald Horns' },
      { trait_type: 'Hair', value: 'Long Green Hair' },
      { trait_type: 'Outfit', value: 'Forest Cloak' },
      { trait_type: 'Weapon', value: 'Nature Bow' },
      { trait_type: 'Boots', value: 'Leather Boots' },
    ],
  },
  {
    tokenId: '042',
    name: 'Void Bull #042',
    collection: DEMO_COLLECTION,
    demo: true,
    attributes: [
      { trait_type: 'Fur', value: 'Cosmic Purple' },
      { trait_type: 'Horns', value: 'Void Crystal Horns' },
      { trait_type: 'Eyes', value: 'Purple Glowing Eyes' },
      { trait_type: 'Head', value: 'Astral Halo' },
      { trait_type: 'Outfit', value: 'Galaxy Robe' },
      { trait_type: 'Back', value: 'Void Cape' },
      { trait_type: 'Weapon', value: 'Cosmic Scythe' },
    ],
  },
];

/** Names for simulated players so the world feels populated. */
export const BOT_NAMES = [
  'ANSEM', 'BULLKING', 'PIXELPUNK', 'MOOFASA', 'SATOSHIBULL', 'HORNET', 'GWEIGOD',
  'NGMI', 'DEGENDAN', 'FROSTBYTE', 'RAVENX', 'TAUROS', 'MINTMAXI', 'BLOCKY',
  'ZEROKNIGHT', 'STAMPEDE', 'LUNARBULL', 'OXIDIZE', 'SHADOWFAX', 'CANDLEWICK',
  'HODLINA', 'PIXELMOO', 'ANVIL', 'RUNEBULL', 'VOIDWALKER', 'EMBERTON',
];

/** Generates a plausible random NFT for a simulated player. */
export function randomBotNFT(rng, i) {
  const furs = ['Brown', 'Black', 'White', 'Gold', 'Steel', 'Crimson', 'Jade Green', 'Cosmic Purple', 'Frost White', 'Tan'];
  const horns = ['Golden Horns', 'White Antlers', 'Ram Horns', 'Demon Horns', 'Crystal Horns', 'Short Horns', 'Big Horns'];
  const eyes = ['Laser Eyes', 'Glowing Eyes', 'Angry', 'Visor', 'Blue Eyes'];
  const outfits = ['Red Jacket', 'Plate Armor', 'Shadow Cloak', 'Blue Tunic', 'Wizard Robe', 'Green Hoodie'];
  const weapons = ['Iron Sword', 'Battle Axe', 'Oak Staff', 'Steel Spear', 'Silver Dagger', 'Great Hammer', 'Hunter Bow', 'Void Scythe'];
  const heads = ['Crown', 'Steel Helm', 'Dark Hood', 'Bandana', 'None'];
  const backs = ['Red Cape', 'White Wings', 'None'];
  const attributes = [
    { trait_type: 'Fur', value: rng.pick(furs) },
    { trait_type: 'Horns', value: rng.pick(horns) },
    { trait_type: 'Eyes', value: rng.pick(eyes) },
    { trait_type: 'Outfit', value: rng.pick(outfits) },
    { trait_type: 'Weapon', value: rng.pick(weapons) },
  ];
  const h = rng.pick(heads); if (h !== 'None') attributes.push({ trait_type: 'Head', value: h });
  const b = rng.pick(backs); if (b !== 'None') attributes.push({ trait_type: 'Back', value: b });
  return {
    tokenId: String(1000 + i * 37 + rng.int(0, 30)),
    name: `Bulltoshi #${1000 + i * 37}`,
    collection: DEMO_COLLECTION,
    demo: true,
    attributes,
  };
}
