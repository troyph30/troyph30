import { useRef, useState } from 'react';
import { sound } from '../audio/sound';
import { ACHIEVEMENTS } from '../game/achievements';
import { MAX_NAME_LENGTH } from '../game/constants';
import { dayNumber, formatDay, levelProgress, lifeStage, moodOf } from '../game/engine';
import { ImageError, processImageFile } from '../game/image';
import { ITEMS, ITEM_ORDER, SHOP_ORDER } from '../game/items';
import { LOCATIONS, LOCATION_ORDER, type LocationId } from '../game/locations';
import { fitImageForStorage, importSaveFile } from '../game/storage';
import type { GameApi } from '../hooks/useGame';
import type { ItemId, SaveData, Settings } from '../game/types';
import { Icon, type IconName } from './Icon';
import { Modal } from './Modal';

const ITEM_ICON: Record<ItemId, IconName> = {
  apple: 'apple',
  carrot: 'carrot',
  treat: 'cookie',
  goldenApple: 'star',
  energyDrink: 'drink',
  soap: 'soap',
  toyBall: 'ball',
};

const ACH_ICON: Record<string, IconName> = {
  firstFeed: 'apple',
  firstPlay: 'ball',
  firstClean: 'drop',
  firstSleep: 'moon',
  level5: 'star',
  level10: 'star',
  streak7: 'flame',
  streak30: 'flame',
  interactions100: 'heart',
  legendary: 'trophy',
  coinHoarder: 'coin',
  arcadeAce: 'ball',
};

const LOCATION_ICON: Record<LocationId, IconName> = {
  HOME: 'house',
  SCHOOL: 'school',
  PARK: 'tree',
};

type View =
  | 'root'
  | 'travel'
  | 'status'
  | 'rename'
  | 'inventory'
  | 'shop'
  | 'achievements'
  | 'settings'
  | 'reset'
  | 'about';

interface MenuModalProps {
  game: GameApi;
  save: SaveData;
  onClose: () => void;
}

const TITLES: Record<View, string> = {
  root: 'Menu',
  travel: 'Travel',
  status: 'Pet Status',
  rename: 'Rename Pet',
  inventory: 'Inventory',
  shop: 'Bull Shop',
  achievements: 'Achievements',
  settings: 'Settings',
  reset: 'Reset Pet',
  about: 'About',
};

export function MenuModal({ game, save, onClose }: MenuModalProps) {
  const [view, setView] = useState<View>('root');
  const [nameDraft, setNameDraft] = useState(save.name);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const importRef = useRef<HTMLInputElement>(null);
  const imageRef = useRef<HTMLInputElement>(null);

  const go = (next: View) => {
    sound.play(next === 'root' ? 'back' : 'select');
    setError(null);
    setView(next);
  };

  const handleImport = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const incoming = await importSaveFile(file);
      game.replaceSave(incoming);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That save file could not be read.');
      sound.play('error');
    } finally {
      setBusy(false);
      if (importRef.current) importRef.current.value = '';
    }
  };

  const handleNewImage = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const processed = await processImageFile(file);
      const fitted = await fitImageForStorage(processed.dataUrl);
      // A full or unavailable store never blocks the swap — the original is
      // shown for this session and the player is told it will not persist.
      game.updateImage(fitted.failed || fitted.ephemeral ? processed.dataUrl : fitted.dataUrl);
      if (fitted.failed || fitted.ephemeral) {
        game.pushToast('Picture updated', 'info', "It can't be saved, so it lasts this session only.");
      } else if (fitted.downscaled) {
        game.pushToast('Picture saved', 'info', 'A smaller lossless copy was stored to fit.');
      }
      setView('root');
    } catch (err) {
      setError(
        err instanceof ImageError ? err.message : "That image couldn't be used. Try another one.",
      );
      sound.play('error');
    } finally {
      setBusy(false);
      if (imageRef.current) imageRef.current.value = '';
    }
  };

  const toggle = (key: keyof Settings, value: boolean) => {
    game.setSetting(key, value);
    if (key === 'sound') sound.setEnabled(value);
    if (key === 'music') sound.setMusicEnabled(value);
    if (value) sound.play('click');
  };

  const back = () => go('root');
  const progress = levelProgress(save);

  const footer =
    view === 'root' ? (
      <button type="button" className="btn btn--ghost" onClick={onClose}>
        Close
      </button>
    ) : view === 'rename' ? (
      <>
        <button type="button" className="btn btn--ghost" onClick={back}>
          Back
        </button>
        <button
          type="button"
          className="btn btn--primary"
          onClick={() => {
            if (game.rename(nameDraft)) setView('root');
            else setError('Please enter a name (1–16 characters).');
          }}
        >
          Save
        </button>
      </>
    ) : view === 'reset' ? (
      <>
        <button type="button" className="btn btn--ghost" onClick={back}>
          Cancel
        </button>
        <button
          type="button"
          className="btn btn--danger"
          onClick={() => {
            game.resetPet();
            onClose();
          }}
        >
          Reset Pet
        </button>
      </>
    ) : (
      <button type="button" className="btn btn--ghost" onClick={back}>
        Back
      </button>
    );

  return (
    // Keyed by view so each sub-screen gets a fresh focus start.
    <Modal key={view} title={TITLES[view]} onClose={onClose} footer={footer}>
      {error && (
        <p className="error-msg" role="alert">
          <Icon name="alert" size={11} /> {error}
        </p>
      )}

      {view === 'root' && (
        <div className="menu-list">
          {(
            [
              ['travel', 'globe', 'Travel'],
              ['status', 'chart', 'Pet Status'],
              ['rename', 'tag', 'Rename Pet'],
              ['inventory', 'bag', 'Inventory'],
              ['shop', 'cart', 'Bull Shop'],
              ['achievements', 'trophy', 'Achievements'],
              ['settings', 'gear', 'Settings'],
              ['about', 'info', 'About'],
              ['reset', 'alert', 'Reset Pet'],
            ] as [View, IconName, string][]
          ).map(([key, icon, label]) => (
            <button
              type="button"
              key={key}
              className={`menu-item${key === 'reset' ? ' menu-item--danger' : ''}`}
              onClick={() => go(key)}
            >
              <Icon name={icon} size={13} />
              <span>{label}</span>
              <Icon name="chevron" size={9} className="menu-item__chevron" />
            </button>
          ))}
        </div>
      )}

      {view === 'travel' && (
        <>
          <p className="note">
            Where should {save.name.toUpperCase()} go? Stats keep ticking wherever you are, and the
            keys change to suit the place.
          </p>
          <div className="menu-list">
            {LOCATION_ORDER.map((id) => {
              const place = LOCATIONS[id];
              const here = save.location === id;
              return (
                <button
                  type="button"
                  key={id}
                  className={`travel-option${here ? ' travel-option--here' : ''}`}
                  disabled={here || save.sleeping}
                  onClick={() => {
                    game.travelTo(id);
                    onClose();
                  }}
                >
                  <Icon name={LOCATION_ICON[id]} size={16} className="travel-option__icon" />
                  <span className="travel-option__text">
                    <span className="travel-option__name">{place.label.toUpperCase()}</span>
                    <span className="travel-option__blurb">{place.blurb}</span>
                  </span>
                  <span className="travel-option__state">{here ? 'HERE' : 'GO'}</span>
                </button>
              );
            })}
          </div>
          {save.sleeping && (
            <p className="note">Your bull is asleep. Wake it up before going anywhere.</p>
          )}
        </>
      )}

      {view === 'status' && (
        <div className="readout">
          {(
            [
              ['NAME', save.name.toUpperCase()],
              ['WHERE', LOCATIONS[save.location].label.toUpperCase()],
              ['STAGE', lifeStage(save)],
              ['AGE', formatDay(dayNumber(save))],
              ['MOOD', save.sleeping ? 'SLEEPING' : moodOf(save)],
              ['LEVEL', `${save.level}`],
              ['XP', `${Math.round(progress.current)} / ${progress.needed}`],
              ['STREAK', `${save.streak} DAY${save.streak === 1 ? '' : 'S'}`],
              ['COINS', `${save.coins}`],
              ['HUNGER', `${Math.round(save.stats.hunger)}`],
              ['ENERGY', `${Math.round(save.stats.energy)}`],
              ['HAPPINESS', `${Math.round(save.stats.happiness)}`],
              ['HYGIENE', `${Math.round(save.stats.hygiene)}`],
              ['INTELLIGENCE', `${save.intelligence}`],
              ['FEEDS', `${save.counters.feeds}`],
              ['PLAYS', `${save.counters.plays}`],
              ['CLEANS', `${save.counters.cleans}`],
              ['STUDIES', `${save.counters.studies}`],
              ['BEST SCORE', `${save.counters.bestMiniGameScore}`],
            ] as [string, string][]
          ).map(([label, value]) => (
            <div className="readout__row" key={label}>
              <span>{label}</span>
              <span className="readout__value">{value}</span>
            </div>
          ))}
        </div>
      )}

      {view === 'rename' && (
        <div className="field">
          <label className="field__label" htmlFor="rename-input">
            What&apos;s your Bull&apos;s new name?
          </label>
          <input
            id="rename-input"
            className="input"
            value={nameDraft}
            maxLength={MAX_NAME_LENGTH}
            onChange={(e) => setNameDraft(e.target.value)}
            autoComplete="off"
          />
          <div className="field__meta">
            <span>1–{MAX_NAME_LENGTH} characters</span>
            <span>
              {nameDraft.trim().length}/{MAX_NAME_LENGTH}
            </span>
          </div>
        </div>
      )}

      {view === 'inventory' && (
        <>
          <p className="note">
            Tap an item to use it right away. Earn more from mini-games, daily visits and random
            events.
          </p>
          <div className="grid-2">
            {ITEM_ORDER.filter((id) => (save.inventory[id] ?? 0) > 0).map((id) => {
              const item = ITEMS[id];
              return (
                <button
                  type="button"
                  className="item-card"
                  key={id}
                  onClick={() => {
                    game.useItem(id);
                    onClose();
                  }}
                >
                  <Icon name={ITEM_ICON[id]} size={20} className="item-card__icon" />
                  <span className="item-card__name">{item.name}</span>
                  <span className="item-card__meta">{item.blurb}</span>
                  <span className="item-card__count">×{save.inventory[id]}</span>
                </button>
              );
            })}
          </div>
          {ITEM_ORDER.every((id) => (save.inventory[id] ?? 0) === 0) && (
            <p className="note">
              Your bag is empty. Visit the Bull Shop — you have {save.coins} Bull Coins.
            </p>
          )}
        </>
      )}

      {view === 'shop' && (
        <>
          <p className="note">
            <strong>{save.coins} BULL COINS</strong>
            <br />
            Bull Coins are an in-game currency only. They are not crypto, have no value outside this
            game, and can never be bought with real money.
          </p>
          <div className="grid-2">
            {SHOP_ORDER.map((id) => {
              const item = ITEMS[id];
              const affordable = save.coins >= item.price;
              return (
                <button
                  type="button"
                  className="item-card"
                  key={id}
                  disabled={!affordable}
                  style={{ opacity: affordable ? 1 : 0.5 }}
                  onClick={() => game.buyItem(id)}
                >
                  <Icon name={ITEM_ICON[id]} size={20} className="item-card__icon" />
                  <span className="item-card__name">{item.name}</span>
                  <span className="item-card__meta">{item.blurb}</span>
                  <span className="item-card__count">{item.price} COINS</span>
                </button>
              );
            })}
          </div>
        </>
      )}

      {view === 'achievements' && (
        <div className="ach-grid">
          {ACHIEVEMENTS.map((a) => {
            const unlocked = Boolean(save.achievements[a.id]);
            return (
              <div className={`ach${unlocked ? '' : ' ach--locked'}`} key={a.id}>
                <Icon name={unlocked ? ACH_ICON[a.id] : 'lock'} size={18} className="ach__icon" />
                <span className="ach__name">{unlocked ? a.name : '???'}</span>
                <span className="ach__hint">{a.hint}</span>
                <span className="sr-only">{unlocked ? 'Unlocked' : 'Locked'}</span>
              </div>
            );
          })}
        </div>
      )}

      {view === 'settings' && (
        <>
          <div className="toggle-row">
            <span>
              <span className="toggle-row__label">Sound Effects</span>
              <span className="toggle-row__hint">Blips, chomps and bubbles.</span>
            </span>
            <button
              type="button"
              role="switch"
              className="switch"
              aria-checked={save.settings.sound}
              aria-label="Sound effects"
              onClick={() => toggle('sound', !save.settings.sound)}
            />
          </div>

          <div className="toggle-row">
            <span>
              <span className="toggle-row__label">Music</span>
              <span className="toggle-row__hint">A quiet retro loop. Off by default.</span>
            </span>
            <button
              type="button"
              role="switch"
              className="switch"
              aria-checked={save.settings.music}
              aria-label="Music"
              onClick={() => toggle('music', !save.settings.music)}
            />
          </div>

          <div className="toggle-row">
            <span>
              <span className="toggle-row__label">Reduced Motion</span>
              <span className="toggle-row__hint">Calms animations down.</span>
            </span>
            <button
              type="button"
              role="switch"
              className="switch"
              aria-checked={save.settings.reducedMotion}
              aria-label="Reduced motion"
              onClick={() => toggle('reducedMotion', !save.settings.reducedMotion)}
            />
          </div>

          <div className="toggle-row">
            <span>
              <span className="toggle-row__label">8-Bit Pet</span>
              <span className="toggle-row__hint">
                Redraws your Bull as a chibi pixel sprite, keeping its colours and features. Turn
                off to raise the original artwork instead. Your file is never changed either way.
              </span>
            </span>
            <button
              type="button"
              role="switch"
              className="switch"
              aria-checked={save.settings.chibi}
              aria-label="8-bit pet"
              onClick={() => toggle('chibi', !save.settings.chibi)}
            />
          </div>

          <div className="toggle-row">
            <span>
              <span className="toggle-row__label">Cut Out Background</span>
              <span className="toggle-row__hint">
                Lifts your Bull off its background so it stands in the screen. Turn off to show the
                artwork exactly as uploaded, frame and all.
              </span>
            </span>
            <button
              type="button"
              role="switch"
              className="switch"
              aria-checked={save.settings.cutout}
              aria-label="Cut out background"
              onClick={() => toggle('cutout', !save.settings.cutout)}
            />
          </div>

          <div className="toggle-row">
            <span>
              <span className="toggle-row__label">Scanlines</span>
              <span className="toggle-row__hint">Retro CRT texture on the screen.</span>
            </span>
            <button
              type="button"
              role="switch"
              className="switch"
              aria-checked={save.settings.scanlines}
              aria-label="Scanlines"
              onClick={() => toggle('scanlines', !save.settings.scanlines)}
            />
          </div>

          <h3 className="panel__title" style={{ marginTop: 4 }}>
            Pet Picture
          </h3>
          <p className="note">
            Swap in a different Bulltoshi image. Your file is used exactly as-is, on your device,
            and never uploaded.
          </p>
          <button
            type="button"
            className="btn btn--block"
            disabled={busy}
            onClick={() => imageRef.current?.click()}
          >
            <Icon name="image" size={11} /> Change Picture
          </button>
          <input
            ref={imageRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="sr-only"
            onChange={(e) => void handleNewImage(e.target.files?.[0])}
          />

          <h3 className="panel__title" style={{ marginTop: 4 }}>
            Backup
          </h3>
          <p className="note">
            Your pet lives in this browser&apos;s local storage. Export a save file so clearing your
            browser data never costs you your bull.
          </p>
          <button type="button" className="btn btn--block" onClick={game.exportPet}>
            <Icon name="download" size={11} /> Export Pet
          </button>
          <button
            type="button"
            className="btn btn--block"
            disabled={busy}
            onClick={() => importRef.current?.click()}
          >
            <Icon name="upload" size={11} /> Import Pet
          </button>
          <input
            ref={importRef}
            type="file"
            accept="application/json,.json"
            className="sr-only"
            onChange={(e) => void handleImport(e.target.files?.[0])}
          />

          <h3 className="panel__title" style={{ marginTop: 4 }}>
            Bulltoshi Ownership
          </h3>
          <p className="note">
            Wallet verification is <strong>optional and not required</strong> — the whole game works
            without it. No wallet connection ships in this version, so nothing here can ask you to
            sign anything. Never share a seed phrase with any site.
          </p>
          <button type="button" className="btn btn--block" disabled>
            <Icon name="lock" size={11} /> Verify Ownership (later)
          </button>
        </>
      )}

      {view === 'about' && (
        <>
          <p className="note">
            <strong>Bulltoshi TamaPet</strong> — &ldquo;Your Bull. Your Pet. Your Journey.&rdquo;
          </p>
          <p className="note">
            An original retro-inspired virtual pet. Upload your Bulltoshi image, name it, and raise
            it. Everything runs in your browser: no accounts, no server, no wallet, no tracking.
          </p>
          <p className="note">
            Your image is processed locally and stored only in this browser. Bull Coins are an
            in-game currency with no real-world or crypto value. Nothing here is for sale.
          </p>
          <p className="note">
            Not affiliated with, endorsed by, or derived from any existing virtual-pet brand. All
            artwork, sounds and code here are original; sound effects are generated live with the
            Web Audio API.
          </p>
          <p className="note">
            Type font: Press Start 2P by CodeMan38, used under the SIL Open Font License 1.1.
          </p>
        </>
      )}

      {view === 'reset' && (
        <>
          <h3 className="panel__title">ARE YOU SURE?</h3>
          <p className="note">
            This will permanently reset your local pet. {save.name.toUpperCase()} — level{' '}
            {save.level}, {save.streak} day streak — will be gone, along with your inventory and
            achievements.
          </p>
          <p className="note">
            There is no undo. If you might want your bull back later, close this and export a save
            file first.
          </p>
        </>
      )}
    </Modal>
  );
}
