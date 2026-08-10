interface LogoProps {
  small?: boolean;
  showSub?: boolean;
}

/** Original pixel-bull mark — drawn here, not borrowed from anywhere. */
export function BullMark({ className = 'logo__bull' }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      role="img"
      aria-label="Pixel bull"
    >
      <g fill="#14f195">
        <rect x="1" y="2" width="2" height="2" />
        <rect x="13" y="2" width="2" height="2" />
        <rect x="2" y="3" width="2" height="3" />
        <rect x="12" y="3" width="2" height="3" />
      </g>
      <g fill="#9945ff">
        <rect x="4" y="4" width="8" height="8" />
        <rect x="5" y="12" width="6" height="2" />
      </g>
      <g fill="#0b0713">
        <rect x="5" y="6" width="2" height="2" />
        <rect x="9" y="6" width="2" height="2" />
        <rect x="6" y="9" width="4" height="2" />
      </g>
      <g fill="#ffd23f">
        <rect x="6" y="9" width="1" height="1" />
        <rect x="9" y="9" width="1" height="1" />
      </g>
    </svg>
  );
}

export function Logo({ small = false, showSub = true }: LogoProps) {
  return (
    <div className="logo">
      <div className="logo__mark">
        <BullMark />
        <h1 className={`logo__title${small ? ' logo__title--small' : ''}`}>
          Bulltoshi
          <br />
          TamaPet
        </h1>
      </div>
      {showSub && <p className="logo__sub">Your Bull. Your Pet. Your Journey.</p>}
    </div>
  );
}
