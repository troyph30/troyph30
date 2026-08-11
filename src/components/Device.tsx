import { useMemo, useState } from 'react';
import { sound } from '../audio/sound';
import { FREE_SNACK, PLAY_ENERGY_COST } from '../game/constants';
import { dayNumber, formatDay, levelProgress, lifeStage, moodOf } from '../game/engine';
import { ITEMS, ITEM_ORDER, isFoodItem } from '../game/items';
import type { GameApi } from '../hooks/useGame';
import type { ItemId, SaveData } from '../game/types';
import { MiniGame } from './MiniGame';
import { Modal } from './Modal';
import { PetStage } from './PetStage';
import { StatBars } from './StatBars';

interface DeviceProps {
  game: GameApi;
  save: SaveData;
  onOpenMenu: () => void;
  /** Lifted so celebration modals can wait until the mini-game is over. */
  playing: boolean;
  setPlaying: (playing: boolean) => void;
}

export function Device({ game, save, onOpenMenu, playing, setPlaying }: DeviceProps) {
  const [feedTrayOpen, setFeedTrayOpen] = useState(false);

  const mood = moodOf(save);
  const stage = lifeStage(save);
  const progress = levelProgress(save);
  const day = dayNumber(save);

  const foods = useMemo(
    () => ITEM_ORDER.filter((id) => isFoodItem(id) && (save.inventory[id] ?? 0) > 0),
    [save.inventory],
  );

  const startPlay = () => {
    if (save.sleeping) {
      game.pushToast('Your bull is asleep.', 'info', 'Wake it up first.');
      sound.play('error');
      return;
    }
    if (save.stats.energy < PLAY_ENERGY_COST) {
      game.pushToast('Too tired to play.', 'info', 'Try a nap or an energy drink.');
      sound.play('error');
      return;
    }
    sound.play('play');
    setPlaying(true);
  };

  const handleFeedPress = () => {
    if (save.sleeping) {
      game.pushToast('Your bull is asleep.', 'info', 'Wake it up first.');
      sound.play('error');
      return;
    }
    sound.play('select');
    if (foods.length === 0) {
      game.feed();
      return;
    }
    setFeedTrayOpen(true);
  };

  const chooseFood = (itemId?: ItemId) => {
    setFeedTrayOpen(false);
    game.feed(itemId);
  };

  return (
    <section className="device" aria-label={`${save.name} the virtual pet`}>
      <div className="device__top">
        <span className="device__brand">BULLTOSHI TAMAPET</span>
        <span className="device__leds" aria-hidden="true">
          <span className={`led ${save.sleeping ? 'led--sleep' : 'led--on'}`} />
          <span className={`led ${save.stats.hunger > 30 ? 'led--on' : ''}`} />
          <span className={`led ${save.stats.happiness > 40 ? 'led--on' : ''}`} />
        </span>
      </div>

      <div className={`screen${save.sleeping ? ' screen--night' : ''}`}>
        <div className="screen__inner">
          <div className="hud">
            <span className="hud__block">
              <span className="hud__name">{save.name.toUpperCase()}</span>
              <span className="hud__meta">
                {formatDay(day)} · LV {save.level}
              </span>
            </span>
            <span className="hud__block hud__block--right">
              <span className="hud__mood">{save.sleeping ? 'SLEEPING' : mood}</span>
              <span className="hud__meta">
                {stage} · 🔥{save.streak}
              </span>
            </span>
          </div>

          <div style={{ position: 'relative' }}>
            <PetStage
              save={save}
              action={game.petAction}
              speech={game.speech}
              floaters={game.floaters}
              levelUpBanner={game.levelUpBanner}
              paused={playing}
            />
            {playing && (
              <MiniGame
                petName={save.name}
                reducedMotion={save.settings.reducedMotion}
                onCancel={() => setPlaying(false)}
                onFinish={(score) => {
                  setPlaying(false);
                  game.completeMiniGame(score);
                }}
              />
            )}
          </div>

          <StatBars stats={save.stats} />

          <span className="screen__scan" aria-hidden="true" />
          <span className="screen__glare" aria-hidden="true" />
        </div>
      </div>

      <div className="xp">
        <div className="xp__head">
          <span className="xp__level">LEVEL {save.level}</span>
          <span>
            {Math.round(progress.current)} / {progress.needed} XP
          </span>
        </div>
        <div
          className="xp__track"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={progress.needed}
          aria-valuenow={Math.round(progress.current)}
          aria-label={`Level ${save.level} progress`}
        >
          <div className="xp__fill" style={{ width: `${progress.pct}%` }} />
        </div>
      </div>

      <div className="controls">
        <button type="button" className="btn btn--primary ctrl" onClick={handleFeedPress}>
          <span className="ctrl__icon" aria-hidden="true">
            🍎
          </span>
          <span className="ctrl__label">Feed</span>
        </button>
        <button type="button" className="btn btn--gold ctrl" onClick={startPlay}>
          <span className="ctrl__icon" aria-hidden="true">
            🎮
          </span>
          <span className="ctrl__label">Play</span>
        </button>
        <button
          type="button"
          className="btn btn--purple ctrl"
          onClick={() => {
            sound.play('click');
            game.clean(false);
          }}
        >
          <span className="ctrl__icon" aria-hidden="true">
            🫧
          </span>
          <span className="ctrl__label">Clean</span>
        </button>
        <button
          type="button"
          className="btn ctrl"
          onClick={() => {
            sound.play('click');
            game.toggleSleep();
          }}
        >
          <span className="ctrl__icon" aria-hidden="true">
            {save.sleeping ? '☀️' : '🌙'}
          </span>
          <span className="ctrl__label">{save.sleeping ? 'Wake Up' : 'Sleep'}</span>
        </button>
      </div>

      <div className="device__footer">
        <button
          type="button"
          className="btn btn--ghost btn--sm"
          onClick={() => {
            sound.play('select');
            onOpenMenu();
          }}
        >
          ☰ Menu
        </button>
        <span className="btn btn--ghost btn--sm" aria-hidden="true">
          <span className="coin-chip">🪙 {save.coins}</span>
        </span>
        <span className="sr-only">{save.coins} bull coins</span>
        <button
          type="button"
          className="btn btn--ghost btn--sm"
          aria-pressed={save.settings.sound}
          onClick={() => {
            const next = !save.settings.sound;
            sound.setEnabled(next);
            game.setSetting('sound', next);
            if (next) sound.play('select');
          }}
        >
          {save.settings.sound ? '🔊 On' : '🔇 Off'}
        </button>
      </div>

      {feedTrayOpen && (
        <Modal title="Feed your bull" onClose={() => setFeedTrayOpen(false)}>
          <div className="grid-2">
            <button type="button" className="item-card" onClick={() => chooseFood()}>
              <span className="item-card__icon" aria-hidden="true">
                {FREE_SNACK.icon}
              </span>
              <span className="item-card__name">{FREE_SNACK.name}</span>
              <span className="item-card__meta">Always free · +{FREE_SNACK.hunger} hunger</span>
            </button>
            {foods.map((id) => {
              const item = ITEMS[id];
              return (
                <button type="button" className="item-card" key={id} onClick={() => chooseFood(id)}>
                  <span className="item-card__icon" aria-hidden="true">
                    {item.icon}
                  </span>
                  <span className="item-card__name">{item.name}</span>
                  <span className="item-card__meta">{item.blurb}</span>
                  <span className="item-card__count">×{save.inventory[id]}</span>
                </button>
              );
            })}
          </div>
        </Modal>
      )}
    </section>
  );
}
