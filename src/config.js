// ============================================================================
//  DEPLOYMENT CONFIG — the only file you edit to point the game at services.
// ============================================================================

export const CONFIG = {
  /**
   * ---------------------------------------------------------------------
   *  THIS IS A GAME. NO REAL MONEY IS INVOLVED, ANYWHERE.
   * ---------------------------------------------------------------------
   *  Pixel Coins are a number in localStorage. They cannot be bought, sold,
   *  cashed out or transferred. There is no shop that takes real currency, no
   *  in-app purchase, no token and no payment code anywhere in this project.
   *
   *  `enableWallet: false` (the default) removes the wallet entirely from the
   *  UI: no connect button, no crypto wording, demo characters only. The
   *  NFT-to-character pipeline still runs — it is what draws every character —
   *  it just reads from the built-in collection instead of a chain.
   *
   *  Setting it true only ever adds READ-ONLY address lookup (eth_accounts /
   *  eth_requestAccounts). Even then the game never requests a signature and
   *  never sends a transaction, so it cannot move funds.
   */
  enableWallet: false,

  /**
   * Realtime server (see /server). Leave null to run the built-in local
   * simulation instead — the game is fully playable either way.
   *
   *   local dev :  'ws://localhost:8090'
   *   deployed  :  'wss://your-server.onrender.com'
   *
   * Must be wss:// (not ws://) when the game itself is served over https,
   * or the browser will block the connection as mixed content.
   *
   * If the server is unreachable or asleep, the client falls back to the local
   * simulation automatically rather than failing to start.
   */
  multiplayerUrl: null,

  /** How many simulated players to populate the world with in offline mode. */
  simulatedPlayers: 12,

  /**
   * NFT indexer for wallet mode. Null uses a deterministic set derived from the
   * connected address so the flow always produces a playable character.
   * Expected to answer `?owner=0x...` with { nfts: [...] }.
   */
  nftIndexerUrl: null,

  /** Optional backend for server-side saves (see RemoteAdapter in core/storage.js). */
  saveApiUrl: null,
};

/** `wss://` is required on https pages; catch the mistake early and loudly. */
export function resolveMultiplayerUrl() {
  const url = CONFIG.multiplayerUrl;
  if (!url) return null;
  if (location.protocol === 'https:' && url.startsWith('ws://')) {
    console.warn('[config] refusing ws:// from an https page (mixed content). Use wss://.');
    return null;
  }
  return url;
}
