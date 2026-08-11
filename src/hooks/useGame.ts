import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { sound } from '../audio/sound';
import { evaluateAchievements } from '../game/achievements';
import {
  COINS,
  FREE_SNACK,
  MAX_NAME_LENGTH,
  PLAY_ENERGY_COST,
  XP,
} from '../game/constants';
import {
  applyElapsed,
  catchUpOffline,
  claimDailyReward,
  clamp,
  createNewPet,
  resolveLevelUps,
  round1,
} from '../game/engine';
import { RANDOM_EVENT_CHANCE_PER_TICK, idleLine, rollRandomEvent } from '../game/events';
import { ITEMS } from '../game/items';
import {
  FRIEND_COATS,
  FRIEND_SPAWN_CHANCE_PER_TICK,
  FRIEND_VISIT_MS,
  LOCATIONS,
  SOCIALISE,
  STUDY,
  type LocationId,
} from '../game/locations';
import {
  clearSave,
  exportSaveFile,
  loadSave,
  storageAvailable,
  writeSave,
} from '../game/storage';
import type {
  AchievementDef,
  DailyReward,
  ItemId,
  OfflineReport,
  PetAction,
  SaveData,
  StatKey,
  Stats,
} from '../game/types';

export type ToneName = 'good' | 'bad' | 'info' | 'gold';

export interface Toast {
  id: number;
  text: string;
  detail?: string;
  tone: ToneName;
}

export interface Floater {
  id: number;
  text: string;
  tone: ToneName;
  x: number;
}

/** A bull that wanders into the park for a while. Transient — never saved. */
export interface Friend {
  coat: (typeof FRIEND_COATS)[number];
  /** Timestamp it leaves. */
  until: number;
}

let uid = 0;
const nextId = () => ++uid;

const cloneSave = (save: SaveData): SaveData => ({
  ...save,
  stats: { ...save.stats },
  inventory: { ...save.inventory },
  achievements: { ...save.achievements },
  counters: { ...save.counters },
  settings: { ...save.settings },
});

/** Passive stat drift is written at most this often; player actions save instantly. */
const PERSIST_INTERVAL_MS = 15000;

export function useGame() {
  const [save, setSave] = useState<SaveData | null>(null);
  const [ready, setReady] = useState(false);
  const [storageNotice, setStorageNotice] = useState<string | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [floaters, setFloaters] = useState<Floater[]>([]);
  const [petAction, setPetAction] = useState<PetAction>('idle');
  const [speech, setSpeech] = useState<string | null>(null);
  const [offlineReport, setOfflineReport] = useState<OfflineReport | null>(null);
  const [dailyReward, setDailyReward] = useState<DailyReward | null>(null);
  const [levelUpBanner, setLevelUpBanner] = useState<number | null>(null);
  const [achievementQueue, setAchievementQueue] = useState<AchievementDef[]>([]);
  const [friend, setFriend] = useState<Friend | null>(null);
  const [travelling, setTravelling] = useState(false);

  const saveRef = useRef<SaveData | null>(null);
  const dirtyRef = useRef(false);
  const lastPersistRef = useRef(0);
  const actionTimerRef = useRef<number | null>(null);
  const speechTimerRef = useRef<number | null>(null);
  const storageOkRef = useRef(true);
  const friendRef = useRef<Friend | null>(null);
  const travelTimersRef = useRef<number[]>([]);

  const setFriendState = useCallback((next: Friend | null) => {
    friendRef.current = next;
    setFriend(next);
  }, []);

  /* ---------------------------------------------------------------- *
   * Feedback helpers
   * ---------------------------------------------------------------- */

  const pushToast = useCallback((text: string, tone: ToneName = 'info', detail?: string) => {
    const id = nextId();
    setToasts((list) => [...list.slice(-2), { id, text, tone, detail }]);
    window.setTimeout(() => {
      setToasts((list) => list.filter((t) => t.id !== id));
    }, 3200);
  }, []);

  const pushFloater = useCallback((text: string, tone: ToneName = 'good') => {
    const id = nextId();
    const x = 20 + Math.random() * 60;
    setFloaters((list) => [...list.slice(-5), { id, text, tone, x }]);
    window.setTimeout(() => {
      setFloaters((list) => list.filter((f) => f.id !== id));
    }, 1400);
  }, []);

  const flashAction = useCallback((action: PetAction, ms = 1500) => {
    setPetAction(action);
    if (actionTimerRef.current) window.clearTimeout(actionTimerRef.current);
    actionTimerRef.current = window.setTimeout(() => setPetAction('idle'), ms);
  }, []);

  const say = useCallback((line: string, ms = 3000) => {
    setSpeech(line);
    if (speechTimerRef.current) window.clearTimeout(speechTimerRef.current);
    speechTimerRef.current = window.setTimeout(() => setSpeech(null), ms);
  }, []);

  /* ---------------------------------------------------------------- *
   * Persistence
   * ---------------------------------------------------------------- */

  const persist = useCallback((data: SaveData) => {
    const result = writeSave(data);
    lastPersistRef.current = Date.now();
    dirtyRef.current = false;
    if (result.status !== 'ok') {
      if (storageOkRef.current) {
        storageOkRef.current = false;
        setStorageNotice(result.message ?? 'Progress could not be saved.');
      }
      if (result.droppedImage && saveRef.current) {
        saveRef.current.imageMissing = true;
      }
    } else if (!storageOkRef.current) {
      storageOkRef.current = true;
      setStorageNotice(null);
    }
  }, []);

  /**
   * Single entry point for every state change: clone → mutate → resolve
   * level-ups and achievements → persist. Keeps game rules in one place.
   *
   * Player actions save immediately so nothing is lost if the tab closes a
   * second later; only passive drift is throttled.
   */
  const mutate = useCallback(
    (fn: (draft: SaveData) => void, options: { throttle?: boolean; silent?: boolean } = {}) => {
      const current = saveRef.current;
      if (!current) return;
      const draft = cloneSave(current);
      fn(draft);

      const levels = resolveLevelUps(draft);
      const unlocked = evaluateAchievements(draft);

      saveRef.current = draft;
      setSave(draft);
      dirtyRef.current = true;

      if (!options.throttle || Date.now() - lastPersistRef.current > PERSIST_INTERVAL_MS) {
        persist(draft);
      }

      if (levels > 0 && !options.silent) {
        // The action that earned the level (a feed, say) plays its own
        // animation first; the celebration lands just after so the two
        // don't fight over the pet.
        window.setTimeout(() => {
          setLevelUpBanner(draft.level);
          flashAction('levelup', 2200);
          sound.play('levelup');
          window.setTimeout(() => setLevelUpBanner(null), 2600);
        }, 850);
      }
      if (unlocked.length > 0) {
        // Let the action animation play out before the celebration lands.
        window.setTimeout(() => setAchievementQueue((q) => [...q, ...unlocked]), 1600);
      }
    },
    [flashAction, persist],
  );

  /* ---------------------------------------------------------------- *
   * Boot: load save, run offline progression, claim daily reward
   * ---------------------------------------------------------------- */

  useEffect(() => {
    const result = loadSave();
    if (result.message) setStorageNotice(result.message);
    if (!storageAvailable()) storageOkRef.current = false;

    if (result.save) {
      const loaded = result.save;
      const report = catchUpOffline(loaded);
      const reward = claimDailyReward(loaded);
      resolveLevelUps(loaded);
      evaluateAchievements(loaded);
      saveRef.current = loaded;
      setSave(loaded);
      setOfflineReport(report);
      setDailyReward(reward);
      persist(loaded);
    }
    setReady(true);
  }, [persist]);

  /* ---------------------------------------------------------------- *
   * Heartbeat: stat decay, random events, throttled saving
   * ---------------------------------------------------------------- */

  useEffect(() => {
    if (!save) return undefined;
    const timer = window.setInterval(() => {
      const current = saveRef.current;
      if (!current) return;

      const draft = cloneSave(current);
      applyElapsed(draft);

      let eventToast: { text: string; detail: string } | null = null;
      if (!draft.sleeping && Math.random() < RANDOM_EVENT_CHANCE_PER_TICK) {
        const event = rollRandomEvent();
        if (event.stats) {
          for (const [key, value] of Object.entries(event.stats) as [StatKey, number][]) {
            draft.stats[key] = clamp(draft.stats[key] + value);
          }
        }
        if (event.coins) {
          draft.coins += event.coins;
          draft.counters.coinsEarned += event.coins;
        }
        if (event.xp) draft.xp += event.xp;
        if (event.item) {
          draft.inventory[event.item] = (draft.inventory[event.item] ?? 0) + 1;
        }
        eventToast = { text: event.text, detail: event.detail };
      }

      // Park friends: one wanders in now and then, stays half a minute, leaves.
      const now = Date.now();
      const visitor = friendRef.current;
      if (draft.location !== 'PARK' || draft.sleeping) {
        if (visitor) setFriendState(null);
      } else if (visitor) {
        if (now >= visitor.until) {
          setFriendState(null);
          say('bye bye!', 2200);
        }
      } else if (Math.random() < FRIEND_SPAWN_CHANCE_PER_TICK) {
        setFriendState({
          coat: FRIEND_COATS[Math.floor(Math.random() * FRIEND_COATS.length)],
          until: now + FRIEND_VISIT_MS,
        });
        pushToast('A friend came by!', 'good', 'Press PLAY to hang out — they stay 30s.');
        sound.play('notify');
      }

      const levels = resolveLevelUps(draft);
      const unlocked = evaluateAchievements(draft);
      saveRef.current = draft;
      setSave(draft);
      dirtyRef.current = true;

      if (Date.now() - lastPersistRef.current > PERSIST_INTERVAL_MS) persist(draft);

      if (eventToast) {
        pushToast(eventToast.text, 'gold', eventToast.detail);
        pushFloater(eventToast.detail, 'gold');
        sound.play('notify');
        flashAction('happy', 1200);
      }
      if (levels > 0) {
        setLevelUpBanner(draft.level);
        window.setTimeout(() => setLevelUpBanner(null), 2600);
        sound.play('levelup');
      }
      if (unlocked.length > 0) {
        window.setTimeout(() => setAchievementQueue((q) => [...q, ...unlocked]), 1600);
      }
    }, 1000);

    return () => window.clearInterval(timer);
    // Only the presence of a save matters; the interval reads through the ref.
  }, [save !== null, flashAction, persist, pushFloater, pushToast, say, setFriendState]); // eslint-disable-line react-hooks/exhaustive-deps

  /* Catch up whenever the tab comes back or is about to go away. */
  useEffect(() => {
    const onVisibility = () => {
      const current = saveRef.current;
      if (!current) return;
      if (document.visibilityState === 'hidden') {
        persist(current);
        return;
      }
      const draft = cloneSave(current);
      applyElapsed(draft, Date.now(), { offline: true });
      const reward = claimDailyReward(draft);
      resolveLevelUps(draft);
      saveRef.current = draft;
      setSave(draft);
      persist(draft);
      if (reward) setDailyReward(reward);
    };
    const onPageHide = () => {
      if (saveRef.current) persist(saveRef.current);
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
    };
  }, [persist]);

  /* Idle chatter — occasional, never spammy. */
  useEffect(() => {
    if (!save) return undefined;
    let cancelled = false;
    let timer: number;

    const schedule = () => {
      timer = window.setTimeout(() => {
        if (cancelled) return;
        const current = saveRef.current;
        if (current && !current.sleeping && document.visibilityState === 'visible') {
          say(idleLine(current), 3400);
        }
        schedule();
      }, 14000 + Math.random() * 16000);
    };
    schedule();

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [save !== null, say]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(
    () => () => {
      if (actionTimerRef.current) window.clearTimeout(actionTimerRef.current);
      if (speechTimerRef.current) window.clearTimeout(speechTimerRef.current);
      for (const id of travelTimersRef.current) window.clearTimeout(id);
    },
    [],
  );

  /* ---------------------------------------------------------------- *
   * Actions
   * ---------------------------------------------------------------- */

  const createPet = useCallback(
    (name: string, image: string) => {
      const fresh = createNewPet(name, image);
      saveRef.current = fresh;
      setSave(fresh);
      persist(fresh);
      sound.play('success');
      say('moo!', 3000);
    },
    [persist, say],
  );

  const applyStats = (draft: SaveData, deltas: Partial<Stats>) => {
    for (const [key, value] of Object.entries(deltas) as [StatKey, number][]) {
      draft.stats[key] = round1(clamp(draft.stats[key] + value));
    }
  };

  const feed = useCallback(
    (itemId?: ItemId) => {
      const current = saveRef.current;
      if (!current) return;
      if (current.sleeping) {
        pushToast('Your bull is asleep.', 'info', 'Wake it up first.');
        sound.play('error');
        return;
      }
      if (itemId && (current.inventory[itemId] ?? 0) <= 0) {
        pushToast("You don't have that item.", 'bad');
        sound.play('error');
        return;
      }
      if (!itemId && current.stats.hunger >= 98) {
        pushToast('Your bull is completely full!', 'info');
        say('so full...', 2400);
        sound.play('error');
        return;
      }

      const item = itemId ? ITEMS[itemId] : null;
      const gainedXp = item ? item.xp : XP.feed;

      mutate((draft) => {
        if (item) {
          draft.inventory[item.id] = Math.max(0, (draft.inventory[item.id] ?? 0) - 1);
          if (draft.inventory[item.id] === 0) delete draft.inventory[item.id];
          applyStats(draft, item.effects);
        } else {
          applyStats(draft, { hunger: FREE_SNACK.hunger, happiness: FREE_SNACK.happiness });
        }
        draft.xp += gainedXp;
        draft.coins += COINS.feed;
        draft.counters.coinsEarned += COINS.feed;
        draft.counters.feeds += 1;
        draft.counters.interactions += 1;
      });

      flashAction('eat', 1600);
      pushFloater(`+${gainedXp} XP`, 'good');
      say(Math.random() > 0.5 ? 'YUM!' : 'CHOMP!', 1800);
      sound.play('feed');
      window.setTimeout(() => sound.play('eat'), 140);
    },
    [flashAction, mutate, pushFloater, pushToast, say],
  );

  const clean = useCallback(
    (useSoap = false) => {
      const current = saveRef.current;
      if (!current) return;
      if (current.sleeping) {
        pushToast('Your bull is asleep.', 'info', 'Wake it up first.');
        sound.play('error');
        return;
      }
      if (useSoap && (current.inventory.soap ?? 0) <= 0) {
        pushToast("You're out of soap.", 'bad');
        sound.play('error');
        return;
      }
      if (!useSoap && current.stats.hygiene >= 99) {
        pushToast('Your bull is already spotless!', 'info');
        sound.play('error');
        return;
      }

      const gainedXp = useSoap ? ITEMS.soap.xp : XP.clean;
      mutate((draft) => {
        if (useSoap) {
          draft.inventory.soap = Math.max(0, (draft.inventory.soap ?? 0) - 1);
          if (draft.inventory.soap === 0) delete draft.inventory.soap;
          applyStats(draft, ITEMS.soap.effects);
        } else {
          applyStats(draft, { hygiene: 25, happiness: 4 });
        }
        draft.xp += gainedXp;
        draft.coins += COINS.clean;
        draft.counters.coinsEarned += COINS.clean;
        draft.counters.cleans += 1;
        draft.counters.interactions += 1;
      });

      // The bath is a 4s scene, so the pet stays in CLEAN for its duration.
      flashAction('clean', 4000);
      pushFloater(`+${gainedXp} XP`, 'good');
      sound.play('clean');
      // Beats that land with the water, the foam and the shake-off.
      const beats: [number, 'bubble' | 'clean' | 'success'][] = [
        [600, 'bubble'],
        [1500, 'bubble'],
        [2300, 'bubble'],
        [3200, 'clean'],
        [3750, 'success'],
      ];
      for (const [at, name] of beats) window.setTimeout(() => sound.play(name), at);
      window.setTimeout(() => say('so fresh!', 1800), 3500);
    },
    [flashAction, mutate, pushFloater, pushToast, say],
  );

  const canPlay = useMemo(() => {
    if (!save) return false;
    return !save.sleeping && save.stats.energy >= PLAY_ENERGY_COST;
  }, [save]);

  /** Awards the result of a finished mini-game round. */
  const completeMiniGame = useCallback(
    (score: number) => {
      const gainedXp = 10 + score * 2;
      const gainedCoins = COINS.play + Math.floor(score / 2);
      mutate((draft) => {
        applyStats(draft, {
          happiness: 12 + Math.min(18, score),
          energy: -PLAY_ENERGY_COST,
          hunger: -3,
        });
        draft.xp += gainedXp;
        draft.coins += gainedCoins;
        draft.counters.coinsEarned += gainedCoins;
        draft.counters.plays += 1;
        draft.counters.interactions += 1;
        draft.counters.bestMiniGameScore = Math.max(draft.counters.bestMiniGameScore, score);
      });
      flashAction('play', 1800);
      pushFloater(`+${gainedXp} XP`, 'good');
      pushToast('GOOD BULL!', 'good', `+${gainedXp} XP · +${gainedCoins} COINS`);
      say('GOOD BULL!', 2200);
      sound.play('success');
    },
    [flashAction, mutate, pushFloater, pushToast, say],
  );

  /** Instant play with the Toy Ball item (no mini-game). */
  const playWithToy = useCallback(() => {
    const current = saveRef.current;
    if (!current) return;
    if ((current.inventory.toyBall ?? 0) <= 0) {
      pushToast("You don't have a toy ball.", 'bad');
      sound.play('error');
      return;
    }
    mutate((draft) => {
      draft.inventory.toyBall = Math.max(0, (draft.inventory.toyBall ?? 0) - 1);
      if (draft.inventory.toyBall === 0) delete draft.inventory.toyBall;
      applyStats(draft, ITEMS.toyBall.effects);
      draft.xp += ITEMS.toyBall.xp;
      draft.counters.plays += 1;
      draft.counters.interactions += 1;
    });
    flashAction('play', 1600);
    pushFloater(`+${ITEMS.toyBall.xp} XP`, 'good');
    say('wheee!', 2000);
    sound.play('play');
  }, [flashAction, mutate, pushFloater, pushToast, say]);

  const toggleSleep = useCallback(() => {
    const current = saveRef.current;
    if (!current) return;
    const goingToSleep = !current.sleeping;

    mutate((draft) => {
      draft.sleeping = goingToSleep;
      if (goingToSleep) {
        draft.xp += XP.sleep;
        draft.counters.sleeps += 1;
        draft.counters.interactions += 1;
      }
    });

    if (goingToSleep) {
      flashAction('sleep', 2000);
      say('zzz...', 2600);
      sound.play('sleep');
    } else {
      flashAction('happy', 1200);
      say('gm', 2200);
      sound.play('wake');
    }
  }, [flashAction, mutate, say]);

  /* ---------------------------------------------------------------- *
   * The world: travelling, school, the park
   * ---------------------------------------------------------------- */

  /**
   * Walks the Bull to another place. The screen fades out, the scene is
   * swapped at the darkest point, then it fades back in — so the change of
   * place reads as a journey rather than a jump cut.
   */
  const travelTo = useCallback(
    (id: LocationId) => {
      const current = saveRef.current;
      if (!current || current.location === id) return;
      if (current.sleeping) {
        pushToast('Your bull is asleep.', 'info', 'Wake it up first.');
        sound.play('error');
        return;
      }
      if (travelTimersRef.current.length > 0) return; // already on the way

      setTravelling(true);
      sound.play('select');

      travelTimersRef.current = [
        window.setTimeout(() => {
          mutate((draft) => {
            draft.location = id;
          });
          setFriendState(null);
          say(LOCATIONS[id].arrival, 2600);
        }, 300),
        window.setTimeout(() => {
          travelTimersRef.current = [];
          setTravelling(false);
        }, 700),
      ];
    },
    [mutate, pushToast, say, setFriendState],
  );

  /** School's answer to feeding: costs a lot of energy, buys intelligence. */
  const study = useCallback(() => {
    const current = saveRef.current;
    if (!current) return;
    if (current.sleeping) {
      pushToast('Your bull is asleep.', 'info', 'Wake it up first.');
      sound.play('error');
      return;
    }
    if (current.location !== 'SCHOOL') {
      pushToast('Studying happens at school.', 'info', 'Travel there from the menu.');
      sound.play('error');
      return;
    }
    if (current.stats.energy < 12) {
      pushToast('Too tired to study.', 'info', 'A nap or an energy drink would help.');
      say('so sleepy...', 2200);
      sound.play('error');
      return;
    }

    mutate((draft) => {
      applyStats(draft, {
        energy: STUDY.energy,
        happiness: STUDY.happiness,
        hunger: STUDY.hunger,
      });
      draft.intelligence += STUDY.intelligence;
      draft.xp += STUDY.xp;
      draft.coins += STUDY.coins;
      draft.counters.coinsEarned += STUDY.coins;
      draft.counters.studies += 1;
      draft.counters.interactions += 1;
    });

    flashAction('study', 2400);
    pushFloater(`+${STUDY.xp} XP`, 'good');
    pushFloater(`INT ${current.intelligence + STUDY.intelligence}`, 'info');
    say(Math.random() > 0.5 ? 'hmm...' : 'i get it!', 2400);
    sound.play('click');
    window.setTimeout(() => sound.play('select'), 600);
    window.setTimeout(() => sound.play('success'), 1500);
  }, [flashAction, mutate, pushFloater, pushToast, say]);

  /** Play with the friend visiting the park — both bulls bounce together. */
  const socialise = useCallback(() => {
    const current = saveRef.current;
    if (!current) return;
    if (current.sleeping || !friendRef.current) return;

    mutate((draft) => {
      applyStats(draft, {
        happiness: SOCIALISE.happiness,
        energy: SOCIALISE.energy,
        hunger: -2,
      });
      draft.xp += SOCIALISE.xp;
      draft.coins += SOCIALISE.coins;
      draft.counters.coinsEarned += SOCIALISE.coins;
      draft.counters.plays += 1;
      draft.counters.socials += 1;
      draft.counters.interactions += 1;
    });

    flashAction('social', 2600);
    pushFloater(`+${SOCIALISE.xp} XP`, 'good');
    pushToast('BEST FRIENDS!', 'good', `+${SOCIALISE.happiness} happiness`);
    say('friend!!', 2600);
    sound.play('play');
    window.setTimeout(() => sound.play('pop'), 500);
    window.setTimeout(() => sound.play('success'), 1100);
  }, [flashAction, mutate, pushFloater, pushToast, say]);

  const rename = useCallback(
    (name: string) => {
      const clean = name.trim().slice(0, MAX_NAME_LENGTH);
      if (!clean) {
        pushToast('Your bull needs a name.', 'bad');
        sound.play('error');
        return false;
      }
      mutate((draft) => {
        draft.name = clean;
      });
      pushToast(`Say hello to ${clean.toUpperCase()}!`, 'good');
      sound.play('success');
      return true;
    },
    [mutate, pushToast],
  );

  const updateImage = useCallback(
    (dataUrl: string) => {
      mutate((draft) => {
        draft.image = dataUrl;
        draft.imageMissing = dataUrl.length === 0;
      });
      pushToast('Picture updated!', 'good');
      sound.play('success');
    },
    [mutate, pushToast],
  );

  const buyItem = useCallback(
    (itemId: ItemId) => {
      const current = saveRef.current;
      if (!current) return;
      const item = ITEMS[itemId];
      if (current.coins < item.price) {
        pushToast('Not enough Bull Coins.', 'bad', 'Play the mini-game to earn more.');
        sound.play('error');
        return;
      }
      mutate((draft) => {
        draft.coins -= item.price;
        draft.inventory[itemId] = Math.min(999, (draft.inventory[itemId] ?? 0) + 1);
      });
      pushToast(`Bought ${item.name}`, 'gold', `-${item.price} COINS`);
      sound.play('coin');
    },
    [mutate, pushToast],
  );

  const useItem = useCallback(
    (itemId: ItemId) => {
      const item = ITEMS[itemId];
      if (item.kind === 'care') clean(true);
      else if (item.kind === 'toy') playWithToy();
      else feed(itemId);
    },
    [clean, feed, playWithToy],
  );

  const setSetting = useCallback(
    <K extends keyof SaveData['settings']>(key: K, value: SaveData['settings'][K]) => {
      mutate((draft) => {
        draft.settings[key] = value;
      }, { silent: true });
    },
    [mutate],
  );

  const resetPet = useCallback(() => {
    clearSave();
    saveRef.current = null;
    setSave(null);
    setFriendState(null);
    setOfflineReport(null);
    setDailyReward(null);
    setAchievementQueue([]);
    setSpeech(null);
    sound.play('back');
  }, [setFriendState]);

  const replaceSave = useCallback(
    (incoming: SaveData) => {
      const draft = cloneSave(incoming);
      catchUpOffline(draft);
      resolveLevelUps(draft);
      evaluateAchievements(draft);
      saveRef.current = draft;
      setSave(draft);
      persist(draft);
      pushToast(`${draft.name.toUpperCase()} is back!`, 'good', 'Save imported.');
      sound.play('success');
    },
    [persist, pushToast],
  );

  const exportPet = useCallback(() => {
    const current = saveRef.current;
    if (!current) return;
    try {
      exportSaveFile(current);
      pushToast('Save exported.', 'good', 'Keep the file somewhere safe.');
      sound.play('select');
    } catch {
      pushToast("The save file couldn't be created.", 'bad');
      sound.play('error');
    }
  }, [pushToast]);

  const dismissOfflineReport = useCallback(() => setOfflineReport(null), []);
  const dismissDailyReward = useCallback(() => setDailyReward(null), []);
  const dismissAchievement = useCallback(() => setAchievementQueue((q) => q.slice(1)), []);
  const dismissStorageNotice = useCallback(() => setStorageNotice(null), []);

  return {
    save,
    ready,
    storageNotice,
    toasts,
    floaters,
    petAction,
    speech,
    offlineReport,
    dailyReward,
    levelUpBanner,
    achievement: achievementQueue[0] ?? null,
    canPlay,
    friend,
    travelling,
    createPet,
    feed,
    clean,
    completeMiniGame,
    playWithToy,
    toggleSleep,
    travelTo,
    study,
    socialise,
    rename,
    updateImage,
    buyItem,
    useItem,
    setSetting,
    resetPet,
    replaceSave,
    exportPet,
    pushToast,
    say,
    dismissOfflineReport,
    dismissDailyReward,
    dismissAchievement,
    dismissStorageNotice,
  };
}

export type GameApi = ReturnType<typeof useGame>;
