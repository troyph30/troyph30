import { useMemo, useState } from 'react';
import { sound } from '../audio/sound';
import { FREE_SNACK, PLAY_ENERGY_COST } from '../game/constants';
import { dayNumber, formatDay, levelProgress, lifeStage, moodOf } from '../game/engine';
import { ITEMS, ITEM_ORDER, isFoodItem } from '../game/items';
import { LOCATIONS } from '../game/locations';
import type { GameApi } from '../hooks/useGame';
import type { ItemId, SaveData } from '../game/types';
import { DeviceShell } from './DeviceShell';
import { Icon, type IconName } from './Icon';
import { MiniGame } from './MiniGame';
import { Modal } from './Modal';
import { PetStage } from './PetStage';
import { StatBars } from './StatBars';

interface DeviceProps {
  game: GameApi;
  save: SaveData;
  onOpenMenu: () => void;
  /** Lifted so celebration panels can wait until the mini-game is over. */
  playing: boolean;
  setPlaying: (playing: boolean) => void;
}

const ITEM_ICON: Record<ItemId, IconName> = {
  apple: 'apple',
  carrot: 'carrot',
  treat: 'cookie',
  goldenApple: 'star',
  energyDrink: 'drink',
  soap: 'soap',
  toyBall: 'ball',
};

/** Moods that mean "look at me". */
const ALERT_MOODS = new Set(['SAD', 'SICK']);

export function Device({ game, save, onOpenMenu, playing, setPlaying }: DeviceProps) {
  const [feedTrayOpen, setFeedTrayOpen] = useState(false);

  const mood = moodOf(save);
  const stage = lifeStage(save);
  const progress = levelProgress(save);
  const day = dayNumber(save);
  const xpCells = 16;
  const xpFilled = Math.round((progress.pct / 100) * xpCells);

  const foods = useMemo(
    () => ITEM_ORDER.filter((id) => isFoodItem(id) && (save.inventory[id] ?? 0) > 0),
    [save.inventory],
  );

  const atSchool = save.location === 'SCHOOL';
  // A friend in the park turns PLAY into playing *together*.
  const hasFriend = Boolean(game.friend) && save.location === 'PARK';

  const startPlay = () => {
    if (save.sleeping) {
      game.pushToast('Bull is asleep', 'info', 'Wake it up first.');
      sound.play('error');
      return;
    }
    if (save.stats.energy < PLAY_ENERGY_COST) {
      game.pushToast('Too tired to play', 'info', 'Try a nap or an energy drink.');
      sound.play('error');
      return;
    }
    if (hasFriend) {
      game.socialise();
      return;
    }
    sound.play('play');
    setPlaying(true);
  };

  const handleFeedPress = () => {
    if (save.sleeping) {
      game.pushToast('Bull is asleep', 'info', 'Wake it up first.');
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

  const screen = (
    <>
      <div className="hud">
        <span className="hud__block">
          <span className="hud__name">{save.name.toUpperCase()}</span>
          <span className="hud__meta">
            {formatDay(day)} · LV{save.level}
          </span>
        </span>
        <span className="hud__block hud__block--right">
          <span className="hud__mood" data-alert={ALERT_MOODS.has(mood) ? 'true' : 'false'}>
            {save.sleeping ? 'ASLEEP' : mood}
          </span>
          <span className="hud__meta">
            {LOCATIONS[save.location].label.toUpperCase()} · {stage}
          </span>
        </span>
      </div>

      <div className="screen__body">
        <PetStage
          save={save}
          action={game.petAction}
          speech={game.speech}
          floaters={game.floaters}
          levelUpBanner={game.levelUpBanner}
          friend={game.friend}
          travelling={game.travelling}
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
    </>
  );

  const controls = (
    <>
      <div className="keys">
        {/* At school the first key becomes STUDY — no snacks in class. */}
        {atSchool ? (
          <button
            type="button"
            className="key"
            data-key="study"
            onClick={() => {
              sound.play('click');
              game.study();
            }}
          >
            <Icon name="book" size={16} />
            <span className="key__label">Study</span>
            <span className="key__chip" aria-hidden="true" />
          </button>
        ) : (
          <button type="button" className="key" data-key="feed" onClick={handleFeedPress}>
            <Icon name="apple" size={16} />
            <span className="key__label">Feed</span>
            <span className="key__chip" aria-hidden="true" />
          </button>
        )}
        <button type="button" className="key" data-key="play" onClick={startPlay}>
          <Icon name={hasFriend ? 'heart' : 'ball'} size={16} />
          <span className="key__label">{hasFriend ? 'Friend' : 'Play'}</span>
          <span className="key__chip" aria-hidden="true" />
        </button>
        <button
          type="button"
          className="key"
          data-key="clean"
          onClick={() => {
            sound.play('click');
            game.clean(false);
          }}
        >
          <Icon name="drop" size={16} />
          <span className="key__label">Clean</span>
          <span className="key__chip" aria-hidden="true" />
        </button>
        <button
          type="button"
          className="key"
          data-key="sleep"
          onClick={() => {
            sound.play('click');
            game.toggleSleep();
          }}
        >
          <Icon name={save.sleeping ? 'sun' : 'moon'} size={16} />
          <span className="key__label">{save.sleeping ? 'Wake Up' : 'Sleep'}</span>
          <span className="key__chip" aria-hidden="true" />
        </button>
      </div>

      {/* Progress is printed on the case, keeping the screen for the Bull. */}
      <div className="xp">
        <span className="xp__level">LV{save.level}</span>
        <span
          className="xp__track"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={progress.needed}
          aria-valuenow={Math.round(progress.current)}
          aria-label={`Level ${save.level} progress`}
        >
          {Array.from({ length: xpCells }, (_, i) => (
            <span key={i} className={`xp__cell${i < xpFilled ? ' xp__cell--on' : ''}`} />
          ))}
        </span>
        <span className="xp__count">
          {Math.round(progress.current)}/{progress.needed}
        </span>
      </div>
    </>
  );

  const footer = (
    <>
      <button
        type="button"
        className="pill"
        onClick={() => {
          sound.play('select');
          onOpenMenu();
        }}
      >
        <Icon name="menu" size={9} />
        Menu
      </button>
      <span className="pill pill--reading">
        <Icon name="coin" size={9} />
        {save.coins}
        <span className="sr-only">bull coins</span>
      </span>
      <button
        type="button"
        className="pill"
        aria-pressed={save.settings.sound}
        aria-label={save.settings.sound ? 'Sound on' : 'Sound off'}
        onClick={() => {
          const next = !save.settings.sound;
          sound.setEnabled(next);
          game.setSetting('sound', next);
          if (next) sound.play('select');
        }}
      >
        <Icon name={save.settings.sound ? 'sound' : 'mute'} size={9} />
      </button>
    </>
  );

  return (
    <>
      <DeviceShell
        screen={screen}
        controls={controls}
        footer={footer}
        night={save.sleeping}
        status={save.sleeping ? 'sleep' : 'on'}
        legend={`${save.streak}D STREAK`}
      />

      {feedTrayOpen && (
        <Modal title="Feed" onClose={() => setFeedTrayOpen(false)}>
          <div className="grid-2">
            <button type="button" className="item-card" onClick={() => chooseFood()}>
              <Icon name="hay" size={22} className="item-card__icon" />
              <span className="item-card__name">{FREE_SNACK.name}</span>
              <span className="item-card__meta">Always free · +{FREE_SNACK.hunger} hunger</span>
            </button>
            {foods.map((id) => {
              const item = ITEMS[id];
              return (
                <button type="button" className="item-card" key={id} onClick={() => chooseFood(id)}>
                  <Icon name={ITEM_ICON[id]} size={22} className="item-card__icon" />
                  <span className="item-card__name">{item.name}</span>
                  <span className="item-card__meta">{item.blurb}</span>
                  <span className="item-card__count">×{save.inventory[id]}</span>
                </button>
              );
            })}
          </div>
        </Modal>
      )}
    </>
  );
}
