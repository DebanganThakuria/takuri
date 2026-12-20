/** A ring showing today's words as a share of the daily goal. */
export function GoalRing({ value, goal }: { value: number; goal: number }) {
  const pct = Math.min(1, value / Math.max(1, goal))
  const r = 46
  const c = 2 * Math.PI * r
  return (
    <svg className="ring" viewBox="0 0 120 120" role="img" aria-label={`${Math.round(pct * 100)}% of daily goal`}>
      <circle cx="60" cy="60" r={r} fill="none" stroke="var(--surface-3)" strokeWidth="11" />
      <circle
        cx="60"
        cy="60"
        r={r}
        fill="none"
        stroke="url(#ringg)"
        strokeWidth="11"
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - pct)}
        transform="rotate(-90 60 60)"
        style={{ transition: 'stroke-dashoffset .6s var(--ease)' }}
      />
      <defs>
        <linearGradient id="ringg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--accent)" />
          <stop offset="1" stopColor="var(--accent-2)" />
        </linearGradient>
      </defs>
      <text
        x="60"
        y="66"
        textAnchor="middle"
        fontSize="20"
        fontWeight="700"
        fill="var(--text)"
        fontFamily="var(--font-ui)"
      >
        {Math.round(pct * 100)}%
      </text>
    </svg>
  )
}
