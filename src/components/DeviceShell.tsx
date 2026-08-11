import type { ReactNode } from 'react';

interface DeviceShellProps {
  /** Everything that appears behind the glass. */
  screen: ReactNode;
  /** The key deck below the screen. */
  controls?: ReactNode;
  /** Small utility row along the bottom of the case. */
  footer?: ReactNode;
  /** Dims the backlight for sleep mode. */
  night?: boolean;
  /** Power LED state. */
  status?: 'on' | 'sleep' | 'off';
  /** Printed under the brand plate — model, or the current screen's name. */
  legend?: string;
}

/**
 * The physical unit. Every screen in the app is rendered inside this same
 * case, so the product reads as one object you're holding rather than a
 * series of web pages.
 *
 * The chrome is deliberately mechanical: a moulded case with a seam, four
 * bezel screws, a silkscreened brand plate, a drilled speaker grille and a
 * recessed key deck.
 */
export function DeviceShell({
  screen,
  controls,
  footer,
  night = false,
  status = 'on',
  legend = 'MODEL BT-01',
}: DeviceShellProps) {
  return (
    <div className="unit" data-night={night ? 'true' : 'false'}>
      <span className="unit__lug" aria-hidden="true" />

      <div className="unit__plate">
        <span className="unit__brand">
          Bulltoshi<span className="unit__brand-mark">·</span>TamaPet
        </span>
        <span className="unit__legend">{legend}</span>
        <span className={`unit__led unit__led--${status}`} aria-hidden="true" />
      </div>

      <div className="unit__bezel">
        <span className="unit__screw unit__screw--tl" aria-hidden="true" />
        <span className="unit__screw unit__screw--tr" aria-hidden="true" />
        <span className="unit__screw unit__screw--bl" aria-hidden="true" />
        <span className="unit__screw unit__screw--br" aria-hidden="true" />
        <div className={`screen${night ? ' screen--night' : ''}`}>
          <div className="screen__inner">
            {screen}
            <span className="screen__scan" aria-hidden="true" />
            <span className="screen__glare" aria-hidden="true" />
          </div>
        </div>
      </div>

      {controls && <div className="unit__deck">{controls}</div>}

      <div className="unit__foot">
        <span className="unit__grille" aria-hidden="true" />
        <div className="unit__utility">{footer}</div>
      </div>

      <span className="unit__seam" aria-hidden="true" />
    </div>
  );
}
