import { SWATCHES } from '../lib/util'

function hash(s: string) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0
  return h
}

/** Generated cover art: a few silk threads crossing a warm gradient. */
export function Cover({ seed, image, title }: { seed: string; image?: string; title?: string }) {
  if (image) return <img src={image} alt="" />
  const h = hash(seed)
  const c1 = SWATCHES[h % SWATCHES.length]
  const c2 = SWATCHES[(h >> 4) % SWATCHES.length]
  const c3 = SWATCHES[(h >> 8) % SWATCHES.length]
  const paths = Array.from({ length: 4 }, (_, i) => {
    const y1 = 20 + ((h >> (i * 3)) % 110)
    const y2 = 20 + ((h >> (i * 5 + 1)) % 110)
    const cy = (h >> (i * 2 + 7)) % 150
    return `M-10 ${y1} C 90 ${cy}, 200 ${150 - cy}, 330 ${y2}`
  })
  return (
    <svg viewBox="0 0 320 150" preserveAspectRatio="xMidYMid slice" width="100%" height="100%" aria-hidden="true">
      <defs>
        <linearGradient id={`cv-${seed}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={c1} />
          <stop offset="1" stopColor={`color-mix(in srgb, ${c2} 70%, #2a1520)`} />
        </linearGradient>
      </defs>
      <rect width="320" height="150" fill={`url(#cv-${seed})`} />
      {paths.map((d, i) => (
        <path
          key={i}
          d={d}
          fill="none"
          stroke={i % 2 ? '#fff' : c3}
          strokeOpacity={i % 2 ? 0.35 : 0.8}
          strokeWidth={i === 0 ? 3 : 1.6}
          strokeLinecap="round"
        />
      ))}
      {title && (
        <text
          x="18"
          y="132"
          fill="#fff"
          fillOpacity="0.92"
          fontFamily="Fraunces Variable, Georgia, serif"
          fontSize="22"
          fontWeight="600"
        >
          {title.length > 26 ? title.slice(0, 25) + '…' : title}
        </text>
      )}
    </svg>
  )
}
