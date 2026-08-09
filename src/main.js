// ============================================================================
//  BULLTOSHI PIXEL — entry point.
// ============================================================================

import { Game } from './game.js';
import { Creation } from './ui/creation.js';
import { input } from './core/input.js';
import { settings, SaveManager, LocalStorageAdapter } from './core/storage.js';
import { audio } from './audio/audio.js';
import { wallet } from './wallet/wallet.js';
import { bus } from './core/events.js';

const canvas = document.getElementById('game');
const boot = document.getElementById('boot');
const btnNew = document.getElementById('btn-newgame');
const btnContinue = document.getElementById('btn-continue');
const btnDemo = document.getElementById('btn-demo');

settings.load();
input.attach(canvas);

let game = null;
let creation = null;
const saves = new SaveManager(new LocalStorageAdapter());

async function boot_() {
  const existing = await saves.load();
  if (existing?.player?.name) {
    btnContinue.classList.remove('hidden');
    btnContinue.textContent = `CONTINUE — ${existing.player.name} (LV ${existing.player.stats?.level || 1})`;
    btnNew.textContent = 'NEW CHARACTER';
  }
  // silent wallet restore, never prompts
  wallet.tryRestore();
}

function unlockAudioOnce() {
  audio.unlock();
  removeEventListener('pointerdown', unlockAudioOnce);
  removeEventListener('keydown', unlockAudioOnce);
}
addEventListener('pointerdown', unlockAudioOnce);
addEventListener('keydown', unlockAudioOnce);

btnNew.onclick = () => startCreation('wallet');
btnDemo.onclick = () => startCreation('demo');
btnContinue.onclick = async () => {
  const data = await saves.load();
  if (!data) return;
  boot.classList.add('hidden');
  game = new Game(canvas);
  window.game = game;
  await game.start({ ...data.player, save: data }, { fresh: false });
};

function startCreation(mode) {
  audio.unlock();
  creation = new Creation(async (data) => {
    boot.classList.add('hidden');
    game = new Game(canvas);
    window.game = game;
    game.mode = data.mode;
    game.walletAddress = wallet.address;
    await game.start({
      name: data.name,
      gender: data.gender,
      power: data.power,
      nft: data.nft,
      coins: 150,
      createdAt: Date.now(),
    }, { fresh: true });
    game.save(true);
  });
  creation.start(mode);
}

// Surface hard failures instead of a black screen.
addEventListener('error', (e) => {
  console.error('[bulltoshi]', e.error || e.message);
});
addEventListener('unhandledrejection', (e) => {
  console.error('[bulltoshi] unhandled rejection', e.reason);
});

boot_();

export { game };
