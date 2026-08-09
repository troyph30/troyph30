// ============================================================================
//  NFTProvider — the game's only door to "what NFTs does this player own?"
// ============================================================================
//  Gameplay code never touches a wallet API or an indexer directly. Swap the
//  active provider (demo / on-chain / marketplace API) and everything else keeps
//  working unchanged.
// ============================================================================

import { DEMO_NFTS, DEMO_COLLECTION } from './demo.js';
import { wallet } from '../wallet/wallet.js';
import { appearanceFromNFT } from './traits.js';

export class NFTProvider {
  get id() { return 'base'; }
  async connect() { throw new Error('not implemented'); }
  async getNFTs() { return []; }
  async getMetadata(_ref) { return null; }
  async verifyOwnership(_ref) { return false; }
  /** Every provider returns real characters, never raw images. */
  toAppearance(nft) { return appearanceFromNFT(nft); }
}

/** Local sample collection — no wallet, no network, full gameplay. */
export class DemoNFTProvider extends NFTProvider {
  get id() { return 'demo'; }
  async connect() { return { address: null, demo: true }; }
  async getNFTs() { return DEMO_NFTS.map((n) => ({ ...n })); }
  async getMetadata(ref) { return DEMO_NFTS.find((n) => n.tokenId === ref.tokenId) || null; }
  async verifyOwnership() { return true; }
}

/**
 * Wallet-backed provider.
 *
 * Discovery of a real holder's tokens needs an indexer (Alchemy / Reservoir /
 * your own API). Configure `endpoint` and this becomes live; with no endpoint it
 * degrades gracefully to a deterministic personalised set derived from the
 * connected address, so connecting a wallet always produces a playable, unique
 * character instead of a dead end.
 */
export class WalletNFTProvider extends NFTProvider {
  constructor({ endpoint = null, collection = DEMO_COLLECTION, contract = null } = {}) {
    super();
    this.endpoint = endpoint;
    this.collection = collection;
    this.contract = contract;
  }
  get id() { return 'wallet'; }

  async connect() {
    const address = await wallet.connect();
    return { address, demo: false };
  }

  async getNFTs() {
    if (!wallet.connected) throw new Error('WALLET_NOT_CONNECTED');
    if (this.endpoint) {
      try {
        const url = `${this.endpoint}?owner=${encodeURIComponent(wallet.address)}` +
          (this.contract ? `&contract=${encodeURIComponent(this.contract)}` : '');
        const res = await fetch(url, { headers: { accept: 'application/json' } });
        if (res.ok) {
          const json = await res.json();
          const list = json.nfts || json.tokens || json.ownedNfts || [];
          const out = list.map(normaliseRemoteNFT).filter(Boolean);
          if (out.length) return out;
        }
      } catch (e) {
        console.warn('[nft] indexer unavailable, using derived set', e);
      }
    }
    return derivedFromAddress(wallet.address, this.collection);
  }

  async getMetadata(ref) {
    const all = await this.getNFTs();
    return all.find((n) => n.tokenId === ref.tokenId) || null;
  }

  /**
   * Ownership is asserted client-side here only so the prototype can run.
   * A real deployment must verify server-side (signature challenge + chain read)
   * before granting anything of value.
   */
  async verifyOwnership(ref) {
    if (!wallet.connected) return false;
    const all = await this.getNFTs();
    return all.some((n) => n.tokenId === ref.tokenId);
  }
}

function normaliseRemoteNFT(raw) {
  const md = raw.metadata || raw.raw?.metadata || raw;
  const tokenId = String(raw.tokenId ?? raw.token_id ?? raw.id ?? md.tokenId ?? '');
  if (!tokenId) return null;
  return {
    tokenId,
    name: md.name || raw.name || `#${tokenId}`,
    image: md.image || md.image_url || raw.image?.cachedUrl || null,
    collection: raw.collection?.name || raw.contract?.name || 'NFT',
    contract: raw.contract?.address || null,
    attributes: md.attributes || md.traits || [],
  };
}

/**
 * Deterministic personal set derived from the wallet address. Same address =>
 * same characters, every session, on every device.
 */
function derivedFromAddress(address, collection) {
  const seedHex = (address || '0x0').slice(2);
  const out = [];
  const FUR = ['Brown', 'Black', 'White', 'Gold', 'Steel', 'Crimson', 'Jade Green', 'Cosmic Purple', 'Frost White'];
  const HORNS = ['Golden Horns', 'White Antlers', 'Ram Horns', 'Demon Horns', 'Crystal Horns'];
  const EYES = ['Laser Eyes', 'Glowing Eyes', 'Angry', 'Visor'];
  const OUTFIT = ['Plate Armor', 'Shadow Cloak', 'Red Jacket', 'Wizard Robe', 'Blue Tunic'];
  const WEAPON = ['Iron Sword', 'Battle Axe', 'Oak Staff', 'Steel Spear', 'Great Hammer', 'Void Scythe'];
  const HEAD = ['Crown', 'Steel Helm', 'Dark Hood', null];
  for (let i = 0; i < 4; i++) {
    const n = (k) => parseInt(seedHex.slice((i * 6 + k * 2) % 32, (i * 6 + k * 2) % 32 + 2) || '0', 16) || (i * 7 + k * 13);
    const attrs = [
      { trait_type: 'Fur', value: FUR[n(0) % FUR.length] },
      { trait_type: 'Horns', value: HORNS[n(1) % HORNS.length] },
      { trait_type: 'Eyes', value: EYES[n(2) % EYES.length] },
      { trait_type: 'Outfit', value: OUTFIT[n(3) % OUTFIT.length] },
      { trait_type: 'Weapon', value: WEAPON[n(4) % WEAPON.length] },
    ];
    const h = HEAD[n(5) % HEAD.length];
    if (h) attrs.push({ trait_type: 'Head', value: h });
    out.push({
      tokenId: String(1 + (n(0) * 251 + n(1)) % 9999),
      name: `Bulltoshi #${1 + (n(0) * 251 + n(1)) % 9999}`,
      collection,
      derived: true,
      attributes: attrs,
    });
  }
  return out;
}

/** Active provider — swapped at runtime by the creation flow. */
export const nftProviders = {
  demo: new DemoNFTProvider(),
  wallet: new WalletNFTProvider({ endpoint: null }),
};

let active = nftProviders.demo;
export function setProvider(id) { active = nftProviders[id] || nftProviders.demo; return active; }
export function getProvider() { return active; }
