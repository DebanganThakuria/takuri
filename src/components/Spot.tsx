import type { ReactNode } from 'react'

const SPOT_ICONS: Record<string, ReactNode> = {
  board: (
    <g>
      <rect x="96" y="40" width="34" height="24" rx="6" />
      <rect x="150" y="70" width="34" height="24" rx="6" />
      <path d="M130 52 C 142 52, 140 82, 150 82" />
    </g>
  ),
  timeline: (
    <g>
      <path d="M92 74 H 188" />
      <circle cx="110" cy="74" r="5" />
      <circle cx="140" cy="74" r="5" />
      <circle cx="170" cy="74" r="5" />
    </g>
  ),
  map: (
    <g>
      <path d="M96 50 L 120 42 L 148 52 L 176 44 V 88 L 148 96 L 120 86 L 96 94 Z" />
      <circle cx="140" cy="66" r="5" />
    </g>
  ),
  codex: (
    <g>
      <circle cx="138" cy="56" r="12" />
      <path d="M114 96 C 118 80, 158 80, 162 96" />
    </g>
  ),
  plot: (
    <g>
      <path d="M96 92 C 120 40, 150 110, 184 50" />
      <circle cx="96" cy="92" r="4" />
      <circle cx="184" cy="50" r="4" />
    </g>
  ),
  write: (
    <g>
      <path d="M104 46 H 172 M 104 60 H 166 M 104 74 H 172 M 104 88 H 140" />
    </g>
  ),
}

/** Small illustration for empty screens: a spindle spinning a thread into the screen's shape. */
export function Spot({ kind, size = 200 }: { kind: keyof typeof SPOT_ICONS; size?: number }) {
  return (
    <svg className="spot" width={size} height={size * 0.55} viewBox="0 0 220 120" aria-hidden="true">
      <defs>
        <linearGradient id={`spot-${kind}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="var(--accent)" />
          <stop offset="1" stopColor="var(--accent-2)" />
        </linearGradient>
      </defs>
      {/* spindle */}
      <g transform="translate(40 60)">
        <line
          x1="0"
          y1="-38"
          x2="0"
          y2="40"
          stroke="currentColor"
          strokeOpacity="0.45"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <path d="M0 -26 C 9 -19, 12 -8, 10 4 L -10 4 C -12 -8, -9 -19, 0 -26 Z" fill={`url(#spot-${kind})`} />
        <ellipse cx="0" cy="12" rx="14" ry="4.2" fill="currentColor" fillOpacity="0.5" />
      </g>
      {/* thread from the spindle into the shape */}
      <path
        d="M50 46 C 66 30, 80 70, 92 58"
        fill="none"
        stroke={`url(#spot-${kind})`}
        strokeWidth="2"
        strokeLinecap="round"
      />
      <g fill="none" stroke={`url(#spot-${kind})`} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
        {SPOT_ICONS[kind]}
      </g>
    </svg>
  )
}
