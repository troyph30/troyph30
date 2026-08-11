import { STAT_KEYS, STAT_LABELS } from '../game/constants';
import type { StatKey, Stats } from '../game/types';
import { Icon, type IconName } from './Icon';

const SEGMENTS = 12;

const STAT_ICON: Record<StatKey, IconName> = {
  hunger: 'apple',
  energy: 'bolt',
  happiness: 'heart',
  hygiene: 'drop',
};

function levelOf(value: number): 'low' | 'mid' | 'ok' {
  if (value < 25) return 'low';
  if (value < 50) return 'mid';
  return 'ok';
}

export function StatBars({ stats }: { stats: Stats }) {
  return (
    <div className="stats">
      {STAT_KEYS.map((key) => {
        const value = Math.round(stats[key]);
        const level = levelOf(value);
        const filled = Math.round((value / 100) * SEGMENTS);
        return (
          <div className="stat" key={key} data-level={level}>
            <Icon name={STAT_ICON[key]} size={8} className="stat__icon" />
            <span className="stat__label">{STAT_LABELS[key]}</span>
            <span
              className="stat__track"
              role="meter"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={value}
              aria-label={`${STAT_LABELS[key]} ${value} of 100${
                level === 'low' ? ' — needs attention' : ''
              }`}
            >
              {Array.from({ length: SEGMENTS }, (_, i) => (
                <span key={i} className={`stat__seg${i < filled ? ' stat__seg--on' : ''}`} />
              ))}
            </span>
            <span className="stat__value">{value}</span>
          </div>
        );
      })}
    </div>
  );
}
