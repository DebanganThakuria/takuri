/**
 * Takuri: an Assamese hand spindle. A shaft, a whorl near its foot, yarn
 * wound in a cone above it, and a loose thread drifting off to the right.
 */
export function Logo({ size = 28, mono = false }: { size?: number; mono?: boolean }) {
  const id = mono ? 'tk-mono' : 'tk'
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-yarn`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={mono ? 'currentColor' : '#f2b25c'} />
          <stop offset="1" stopColor={mono ? 'currentColor' : '#d9544f'} />
        </linearGradient>
        <linearGradient id={`${id}-thread`} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor={mono ? 'currentColor' : '#e98a4f'} />
          <stop offset="1" stopColor={mono ? 'currentColor' : '#d9544f'} stopOpacity="0.15" />
        </linearGradient>
      </defs>
      {/* loose thread */}
      <path
        d="M40 22 C 48 18, 50 8, 60 5"
        fill="none"
        stroke={`url(#${id}-thread)`}
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      {/* shaft */}
      <line
        x1="32"
        y1="5"
        x2="32"
        y2="60"
        stroke="currentColor"
        strokeOpacity="0.55"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      {/* wound yarn */}
      <path d="M32 13 C 41 20, 44 30, 42 41 L 22 41 C 20 30, 23 20, 32 13 Z" fill={`url(#${id}-yarn)`} />
      <g stroke="#fff" strokeOpacity="0.35" strokeWidth="1.4" strokeLinecap="round">
        <path d="M26 24 L 38 20" />
        <path d="M23.5 30 L 41 25" />
        <path d="M22.5 36 L 42 31" />
      </g>
      {/* whorl */}
      <ellipse cx="32" cy="47.5" rx="13" ry="4.2" fill="currentColor" fillOpacity="0.75" />
    </svg>
  )
}
