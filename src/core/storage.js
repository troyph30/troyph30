// Save system.
//
// Everything goes through a SaveAdapter so the prototype's localStorage can be
// swapped for an authoritative backend without touching gameplay code.

export const SAVE_VERSION = 3;
const KEY = 'bulltoshi.save.v1';
const SETTINGS_KEY = 'bulltoshi.settings.v1';

export class SaveAdapter {
  async load() { throw new Error('not implemented'); }
  async save() { throw new Error('not implemented'); }
  async wipe() { throw new Error('not implemented'); }
}

export class LocalStorageAdapter extends SaveAdapter {
  constructor(key = KEY) { super(); this.key = key; }
  async load() {
    try {
      const raw = localStorage.getItem(this.key);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { console.warn('[save] load failed', e); return null; }
  }
  async save(data) {
    try { localStorage.setItem(this.key, JSON.stringify(data)); return true; }
    catch (e) { console.warn('[save] write failed', e); return false; }
  }
  async wipe() { localStorage.removeItem(this.key); }
}

/**
 * Backend-ready adapter. When a real server exists, point BASE at it; the rest of
 * the game does not care which adapter is installed.
 */
export class RemoteAdapter extends SaveAdapter {
  constructor(baseUrl, token) { super(); this.base = baseUrl; this.token = token; }
  get headers() {
    return { 'content-type': 'application/json', ...(this.token ? { authorization: `Bearer ${this.token}` } : {}) };
  }
  async load() {
    const r = await fetch(`${this.base}/save`, { headers: this.headers });
    return r.ok ? r.json() : null;
  }
  async save(data) {
    // NOTE: a real backend must re-validate coins/level/loot server-side.
    const r = await fetch(`${this.base}/save`, { method: 'POST', headers: this.headers, body: JSON.stringify(data) });
    return r.ok;
  }
  async wipe() { await fetch(`${this.base}/save`, { method: 'DELETE', headers: this.headers }); }
}

/** Version migrations. Each fn takes the old blob and returns the next version's blob. */
const MIGRATIONS = {
  1: (d) => { d.social = d.social || { friends: [], blocked: [] }; return d; },
  2: (d) => { d.stats = d.stats || {}; d.stats.counters = d.stats.counters || {}; return d; },
};

export class SaveManager {
  constructor(adapter = new LocalStorageAdapter()) {
    this.adapter = adapter;
    this.data = null;
    this._dirty = false;
    this._timer = null;
  }

  async load() {
    let d = await this.adapter.load();
    if (!d) return null;
    let v = d.version || 1;
    while (v < SAVE_VERSION) {
      const m = MIGRATIONS[v];
      if (m) { try { d = m(d); } catch (e) { console.warn('[save] migration failed', v, e); } }
      v++;
    }
    d.version = SAVE_VERSION;
    this.data = d;
    return d;
  }

  async write(data) {
    data.version = SAVE_VERSION;
    data.savedAt = Date.now();
    this.data = data;
    this._dirty = false;
    return this.adapter.save(data);
  }

  /** Coalesced autosave — callers can spam this. */
  queue(getData, delay = 1200) {
    this._dirty = true;
    clearTimeout(this._timer);
    this._timer = setTimeout(() => { if (this._dirty) this.write(getData()); }, delay);
  }

  async wipe() { this.data = null; await this.adapter.wipe(); }
  async has() { return !!(await this.adapter.load()); }
}

export const settings = {
  data: {
    music: true, sfx: true, volume: 0.6, showFps: false,
    damageNumbers: true, screenShake: true, touchControls: 'auto', showOtherPlayers: true,
  },
  load() {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (raw) Object.assign(this.data, JSON.parse(raw));
    } catch { /* defaults are fine */ }
    return this.data;
  },
  save() {
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(this.data)); } catch { /* quota */ }
  },
  set(k, v) { this.data[k] = v; this.save(); return v; },
};
