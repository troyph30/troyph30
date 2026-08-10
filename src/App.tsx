import { useEffect, useState } from 'react';
import { sound } from './audio/sound';
import { BootScreen } from './components/BootScreen';
import { Device } from './components/Device';
import { Landing } from './components/Landing';
import { MenuModal } from './components/MenuModal';
import { Modal } from './components/Modal';
import { NameScreen } from './components/NameScreen';
import { Toasts } from './components/Toasts';
import { UploadScreen } from './components/UploadScreen';
import { STAT_LABELS } from './game/constants';
import { formatDuration } from './game/engine';
import type { StatKey } from './game/types';
import { useGame } from './hooks/useGame';

type Phase = 'landing' | 'upload' | 'name';

export default function App() {
  const game = useGame();
  const [booted, setBooted] = useState(false);
  const [phase, setPhase] = useState<Phase>('landing');
  const [pendingImage, setPendingImage] = useState('');
  const [pendingNotice, setPendingNotice] = useState<string | null>(null);
  const [howItWorks, setHowItWorks] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [playing, setPlaying] = useState(false);

  const settings = game.save?.settings;

  /* Audio may only start after a real user gesture. */
  useEffect(() => {
    const unlock = () => sound.unlock();
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  /* Mirror player settings into the audio engine and the document. */
  useEffect(() => {
    if (!settings) return;
    sound.setEnabled(settings.sound);
    sound.setMusicEnabled(settings.music);
    document.body.classList.toggle('reduced-motion', settings.reducedMotion);
    document.body.classList.toggle('no-scanlines', !settings.scanlines);
  }, [settings]);

  if (!booted || !game.ready) {
    return (
      <BootScreen
        tagline={game.save ? 'YOUR BULL IS WAITING.' : 'READY WHEN YOU ARE.'}
        onDone={() => setBooted(true)}
      />
    );
  }

  const save = game.save;

  return (
    <div className="app">
      <div className={`stack${!save ? ' stack--wide' : ''}`}>
        {game.storageNotice && (
          <div className="banner" role="status">
            <span aria-hidden="true">💾</span>
            <span style={{ flex: 1 }}>{game.storageNotice}</span>
            <button type="button" onClick={game.dismissStorageNotice} aria-label="Dismiss">
              ✕
            </button>
          </div>
        )}

        {!save && phase === 'landing' && (
          <Landing onCreate={() => setPhase('upload')} onHowItWorks={() => setHowItWorks(true)} />
        )}

        {!save && phase === 'upload' && (
          <UploadScreen
            onBack={() => setPhase('landing')}
            onReady={(dataUrl, notice) => {
              setPendingImage(dataUrl);
              setPendingNotice(notice);
              setPhase('name');
            }}
            onSkip={() => {
              setPendingImage('');
              setPendingNotice(null);
              setPhase('name');
            }}
          />
        )}

        {!save && phase === 'name' && (
          <NameScreen
            image={pendingImage}
            onBack={() => setPhase('upload')}
            onConfirm={(name) => {
              game.createPet(name, pendingImage);
              if (pendingNotice) game.pushToast('Picture saved', 'info', pendingNotice);
              setPendingImage('');
              setPendingNotice(null);
              setPhase('landing');
            }}
          />
        )}

        {save && (
          <>
            <Device
              game={game}
              save={save}
              onOpenMenu={() => setMenuOpen(true)}
              playing={playing}
              setPlaying={setPlaying}
            />
            <p className="footer-note">
              Free · no wallet · no accounts · your image stays on your device
            </p>
          </>
        )}
      </div>

      {howItWorks && (
        <Modal
          title="How it works"
          onClose={() => setHowItWorks(false)}
          footer={
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => {
                setHowItWorks(false);
                setPhase('upload');
              }}
            >
              Create Your Pet
            </button>
          }
        >
          <div className="steps">
            {[
              [
                '01',
                'Upload your Bull',
                'Pick your Bulltoshi image (PNG, JPG or WEBP, up to 10MB). Your original file becomes the pet — it is never redrawn, and never sent anywhere.',
              ],
              [
                '02',
                'Name your pet',
                'Anything from 1 to 16 characters. You can rename your bull whenever you like.',
              ],
              [
                '03',
                'Raise it',
                'Feed, play, clean and let it sleep. Every action earns XP, levels and Bull Coins.',
              ],
              [
                '04',
                'Keep it alive',
                'Stats drift while you are away — gently. Come back daily for streak rewards and watch your bull grow through four life stages.',
              ],
            ].map(([num, title, body]) => (
              <div className="step" key={num}>
                <span className="step__num">{num}</span>
                <span>
                  <h3 className="step__title">{title}</h3>
                  <p className="step__body">{body}</p>
                </span>
              </div>
            ))}
          </div>
          <p className="note">
            <strong>No wallet is ever required.</strong> There is no minting, no transaction and no
            signature — this is just a toy for your bull. Bull Coins are in-game only.
          </p>
        </Modal>
      )}

      {save && game.dailyReward && (
        <Modal
          title="Daily bonus"
          onClose={game.dismissDailyReward}
          footer={
            <button type="button" className="btn btn--primary" onClick={game.dismissDailyReward}>
              Nice!
            </button>
          }
        >
          <div style={{ textAlign: 'center', display: 'grid', gap: 10 }}>
            <span style={{ fontSize: 42 }} aria-hidden="true">
              🎁
            </span>
            <h3 className="panel__title" style={{ margin: 0 }}>
              Your bull missed you.
            </h3>
            <p className="note">
              +{game.dailyReward.xp} XP · +{game.dailyReward.coins} Bull Coins
            </p>
            <p className="logo__sub">🔥 {game.dailyReward.streak} DAY STREAK</p>
            {game.dailyReward.streakReset && (
              <p className="note">Your streak restarted — visit daily to build it back up.</p>
            )}
          </div>
        </Modal>
      )}

      {save && !game.dailyReward && game.offlineReport && (
        <Modal
          title="While you were away"
          onClose={game.dismissOfflineReport}
          footer={
            <button type="button" className="btn btn--primary" onClick={game.dismissOfflineReport}>
              Back to {save.name.toUpperCase()}
            </button>
          }
        >
          <p className="note">
            You were gone for about {formatDuration(game.offlineReport.elapsedMs)}.{' '}
            {game.offlineReport.wasSleeping
              ? `${save.name.toUpperCase()} slept the whole time and recovered energy.`
              : `${save.name.toUpperCase()} kept itself busy.`}
          </p>
          <div className="readout">
            {(Object.entries(game.offlineReport.changes) as [StatKey, number][]).map(
              ([key, value]) => (
                <div className="readout__row" key={key}>
                  <span>{STAT_LABELS[key]}</span>
                  <span
                    className="readout__value"
                    style={{ color: value >= 0 ? 'var(--green)' : 'var(--red)' }}
                  >
                    {value > 0 ? '+' : ''}
                    {Math.round(value)}
                  </span>
                </div>
              ),
            )}
            {Object.keys(game.offlineReport.changes).length === 0 && (
              <p className="note">Nothing much changed. Your bull is doing fine.</p>
            )}
          </div>
          <p className="note">
            Offline decay is capped on purpose — your bull can never be lost just because life got
            busy.
          </p>
        </Modal>
      )}

      {/* Celebrations queue behind anything else on screen — never interrupt play. */}
      {save &&
        game.achievement &&
        !game.dailyReward &&
        !game.offlineReport &&
        !playing &&
        !menuOpen && (
        <Modal
          title="Achievement unlocked"
          onClose={game.dismissAchievement}
          footer={
            <button type="button" className="btn btn--gold" onClick={game.dismissAchievement}>
              Collect
            </button>
          }
        >
          <div style={{ textAlign: 'center', display: 'grid', gap: 10 }}>
            <span style={{ fontSize: 46 }} aria-hidden="true">
              {game.achievement.icon}
            </span>
            <h3 className="panel__title" style={{ margin: 0 }}>
              {game.achievement.name}
            </h3>
            <p className="note">{game.achievement.hint}</p>
          </div>
        </Modal>
      )}

      {save && menuOpen && (
        <MenuModal game={game} save={save} onClose={() => setMenuOpen(false)} />
      )}

      <Toasts toasts={game.toasts} />
    </div>
  );
}
