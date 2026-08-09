// ============================================================================
//  NPCs — village residents, services and dialogue.
// ============================================================================
//  `tile` positions are village-map tile coordinates (see world/village.js).
//  `service` opens a panel; everything else is flavour that makes the town feel
//  inhabited.
// ============================================================================

export const NPCS = [
  {
    id: 'blacksmith', name: 'Grum', role: 'Blacksmith', icon: '🔨',
    zone: 'bull_village', tile: { x: 26, y: 30 }, service: 'blacksmith',
    look: { fur: '#6b4526', outfit: 'jacket', outfitColor: '#4a3527', hat: 'none', horns: 'ram', hornColor: '#c9b28a', weapon: 'hammer' },
    greeting: 'Bring me metal and coin, and I will make your gear meaner.',
    lines: [
      'Every +1 is a gamble past +3. That is the honest truth.',
      'Iron from the cave, crystal from the deep. Both fine by me.',
      'That blade of yours has seen things.',
    ],
  },
  {
    id: 'merchant', name: 'Pip', role: 'Merchant', icon: '🛒',
    zone: 'bull_village', tile: { x: 36, y: 28 }, service: 'shop',
    look: { fur: '#b98a52', outfit: 'tunic', outfitColor: '#3f6b8a', hat: 'cap', hatColor: '#8a3a3a', horns: 'short' },
    greeting: 'Potions, blades, boots! Stock rotates, so do not dawdle.',
    lines: [
      'New stock every few minutes. Blame the caravan schedule.',
      'Coins first, questions later. That is the Pip guarantee.',
      'You look like someone who needs a bigger potion.',
    ],
  },
  {
    id: 'questmaster', name: 'Elder Maren', role: 'Quest Master', icon: '📜',
    zone: 'bull_village', tile: { x: 44, y: 34 }, service: 'quests',
    look: { fur: '#8a8f98', outfit: 'robe', outfitColor: '#4a4f6b', hat: 'wizard', hatColor: '#39365e', horns: 'bull', hornColor: '#d9c19a', weapon: 'staff' },
    greeting: 'The valley is restless. Perhaps you can help with that. The village is safe — the trouble starts east, through the gate.',
    lines: [
      'Take a contract. The board is never empty for long.',
      'Follow the road east and you will find the forest. Slimes first — they are patient teachers.',
      'The Bear King has been sighted again in the north valley.',
      'Return at dawn, and the world will have changed a little.',
    ],
  },
  {
    id: 'healer', name: 'Sister Rowe', role: 'Healer', icon: '💚',
    zone: 'bull_village', tile: { x: 20, y: 36 }, service: 'heal',
    look: { fur: '#d9c19a', outfit: 'robe', outfitColor: '#e0e4ea', hat: 'hood', hatColor: '#e0e4ea', horns: 'short', hornColor: '#f0e8d8' },
    greeting: 'Sit. Breathe. I will put you back together — free of charge.',
    lines: [
      'You keep coming back hurt. I keep patching you up.',
      'Rest is a weapon too, you know.',
      'Full health, no charge. The herd looks after its own.',
    ],
  },
  {
    id: 'banker', name: 'Ledger', role: 'Banker', icon: '🏦',
    zone: 'bull_village', tile: { x: 52, y: 28 }, service: 'bank',
    look: { fur: '#3c4048', outfit: 'jacket', outfitColor: '#2b2f38', hat: 'cap', hatColor: '#1f232b', horns: 'short', hornColor: '#8a8f98' },
    greeting: 'Your coin is safe here. Mostly.',
    lines: [
      'Deposits are recorded. Withdrawals are remembered.',
      'A bank in a pixel village. Yes, I hear it too.',
      'Interest? In this economy?',
    ],
  },
  {
    id: 'innkeeper', name: 'Bessy', role: 'Innkeeper', icon: '🍺',
    zone: 'bull_village', tile: { x: 32, y: 40 }, service: 'daily',
    look: { fur: '#a86a3a', outfit: 'tunic', outfitColor: '#8a5a2a', hat: 'none', horns: 'bull', hornColor: '#e0d0a8' },
    greeting: 'Back again! Your daily room is ready — reward and all.',
    lines: [
      'Come by every day. The rewards get better.',
      'Seven days running earns you something special.',
      'Sleep here, wake up richer. Simple as that.',
    ],
  },
  {
    id: 'guildmaster', name: 'Warden Kol', role: 'Guild Master', icon: '⚔️',
    zone: 'bull_village', tile: { x: 58, y: 36 }, service: 'guild',
    look: { fur: '#5e6470', outfit: 'armor', outfitColor: '#7f8896', hat: 'helm', hatColor: '#6f7681', horns: 'demon', hornColor: '#8a2a2a', weapon: 'greatsword' },
    greeting: 'Guilds are forming. When they open, you will want to be early.',
    lines: [
      'Parties first, guilds later. Build your circle.',
      'The arena is north. Settle it there, not in my street.',
      'Raids take more than one bull.',
    ],
  },
  {
    id: 'mystery', name: '???', role: 'Mystery', icon: '🌑',
    zone: 'bull_village', tile: { x: 14, y: 22 }, service: 'mystery', nightOnly: true,
    look: { fur: '#241f33', outfit: 'cloak', outfitColor: '#1a1726', hat: 'hood', hatColor: '#1a1726', horns: 'antler', hornColor: '#e6e6e0', eyes: 'glow', eyeColor: '#9a5cff' },
    greeting: 'You can see me. Interesting.',
    lines: [
      'The Shadow Realm remembers every name that enters it.',
      'Come back at night. Daylight makes me… inattentive.',
      'Your NFT is older than you think.',
    ],
  },
  {
    id: 'trainer', name: 'Master Duro', role: 'Trainer', icon: '🌟',
    zone: 'bull_village', tile: { x: 40, y: 44 }, service: 'skills',
    look: { fur: '#8a5a34', outfit: 'tunic', outfitColor: '#6b4526', hat: 'none', horns: 'bull', hornColor: '#e0d0a8', weapon: 'spear' },
    greeting: 'Power without discipline is noise. Spend your points wisely.',
    lines: [
      'Every level grants a skill point. Do not hoard them.',
      'Your element decides your path. Walk it fully.',
      'A capstone changes everything. Reach for it.',
    ],
  },
  {
    id: 'arena_master', name: 'Vex', role: 'Arena Master', icon: '🏟️',
    zone: 'bulltoshi_arena', tile: { x: 32, y: 40 }, service: 'arena',
    look: { fur: '#a83a32', outfit: 'armor', outfitColor: '#8a2a2a', hat: 'helm', hatColor: '#6b2020', horns: 'demon', hornColor: '#e0c93c', weapon: 'axe' },
    greeting: 'Duels only. Winner takes the coin, loser takes the lesson.',
    lines: [
      'One versus one. Two versus two. Nothing personal.',
      'PvP stays in the sand. Village rules are village rules.',
    ],
  },
];

/** Wandering villagers — pure atmosphere (spec §61). */
export const VILLAGERS = [
  { name: 'Tull', fur: '#8a5a34', route: [{ x: 30, y: 34 }, { x: 44, y: 34 }, { x: 44, y: 42 }, { x: 30, y: 42 }] },
  { name: 'Nia', fur: '#b98a52', route: [{ x: 24, y: 26 }, { x: 24, y: 38 }, { x: 34, y: 38 }] },
  { name: 'Hob', fur: '#6b4526', route: [{ x: 50, y: 32 }, { x: 56, y: 40 }, { x: 46, y: 44 }, { x: 44, y: 32 }] },
  { name: 'Sable', fur: '#3c4048', route: [{ x: 18, y: 44 }, { x: 36, y: 46 }, { x: 52, y: 44 }] },
  { name: 'Corrin', fur: '#d9c19a', route: [{ x: 38, y: 24 }, { x: 48, y: 24 }, { x: 48, y: 30 }, { x: 38, y: 30 }] },
];

export function npcsForZone(zoneId) { return NPCS.filter((n) => n.zone === zoneId); }
export function getNPC(id) { return NPCS.find((n) => n.id === id); }
