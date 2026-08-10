import { STAT_ICONS, STAT_KEYS, STAT_LABELS } from '../game/constants';
import type { Stats } from '../game/types';

const SEGMENTS = 10;

function levelOf(value: number): 'low' | 'mid' | 'ok' {
  if (value < 25) return 'low';
  if (value < 50) return 'mid';
  return 'ok';
}

const SEG_COLOR: Record<'low' | 'mid' | 'ok', string> = {
  low: '#ff4d6d',
  mid: '#ffd23f',
  ok: '#14f195',
};

export function StatBars({ stats }: { stats: Stats }) {
  return (
    <div className="stats">
      {STAT_KEYS.map((key) => {
        const value = Math.round(stats[key]);
        const level = levelOf(value);
        const filled = Math.round((value / 100) * SEGMENTS);
        return (
          <div className="stat" key={key} data-level={level}>
            <span className="stat__label">
              <span aria-hidden="true">{STAT_ICONS[key]}</span>
              {STAT_LABELS[key]}
            </span>
            <span
              className="stat__track"
              role="meter"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={value}
              aria-label={`${STAT_LABELS[key]} ${value} out of 100${
                level === 'low' ? ' — needs attention' : ''
              }`}
            >
              {Array.from({ length: SEGMENTS }, (_, i) => (
                <span
                  key={i}
                  className={`stat__seg${i < filled ? ' stat__seg--on' : ''}`}
                  style={{ ['--seg-color' as string]: SEG_COLOR[level] }}
                />
              ))}
            </span>
            <span className="stat__value">{value}</span>
          </div>
        );
      })}
    </div>
  );
}
