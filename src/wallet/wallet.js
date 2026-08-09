// ============================================================================
//  WALLET
// ============================================================================
//  Non-custodial, read-only. We request an account, we read an address, we stop.
//
//  SECURITY (spec §49):
//   * never ask for a seed phrase or private key,
//   * never store keys — only the public address, and only in memory + save file,
//   * never send a transaction the player did not explicitly trigger.
//  The rest of the game talks to NFTProvider, not to this file.
// ============================================================================

import { bus } from '../core/events.js';

export class Wallet {
  constructor() {
    this.address = null;
    this.chainId = null;
    this.provider = null;
    this.connecting = false;
  }

  get available() { return typeof window !== 'undefined' && !!window.ethereum; }
  get connected() { return !!this.address; }

  async connect() {
    if (!this.available) {
      const err = new Error('NO_WALLET');
      err.friendly = 'No browser wallet detected. You can play in Demo Mode with a sample character.';
      throw err;
    }
    if (this.connecting) return this.address;
    this.connecting = true;
    try {
      const eth = window.ethereum;
      this.provider = eth;
      const accounts = await eth.request({ method: 'eth_requestAccounts' });
      if (!accounts || !accounts.length) throw new Error('NO_ACCOUNTS');
      this.address = accounts[0];
      try { this.chainId = await eth.request({ method: 'eth_chainId' }); } catch { this.chainId = null; }

      eth.on?.('accountsChanged', (accs) => {
        this.address = accs && accs.length ? accs[0] : null;
        bus.emit('wallet:changed', { address: this.address });
      });
      eth.on?.('chainChanged', (id) => { this.chainId = id; bus.emit('wallet:chain', { chainId: id }); });

      bus.emit('wallet:connected', { address: this.address });
      return this.address;
    } catch (e) {
      if (e && e.code === 4001) { e.friendly = 'Connection request rejected.'; }
      else if (!e.friendly) e.friendly = 'Could not connect to the wallet.';
      throw e;
    } finally {
      this.connecting = false;
    }
  }

  /** Silent reconnect on boot — never prompts. */
  async tryRestore() {
    if (!this.available) return null;
    try {
      const accs = await window.ethereum.request({ method: 'eth_accounts' });
      if (accs && accs.length) { this.address = accs[0]; return this.address; }
    } catch { /* ignore */ }
    return null;
  }

  disconnect() {
    this.address = null;
    this.chainId = null;
    bus.emit('wallet:disconnected', {});
  }
}

export const wallet = new Wallet();
