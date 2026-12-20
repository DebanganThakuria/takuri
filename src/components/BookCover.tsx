import type { CSSProperties } from 'react'
import { coverThemeFor, seedHash } from './coverThemes'

/**
 * A book: cover art with title and author, a spine, and a soft page edge.
 * Uploaded cover images are shown as they are, with the same binding.
 */
export function BookCover({
  seed,
  title,
  subtitle,
  author,
  image,
  theme,
  width = 160,
  tilt = true,
  className = '',
}: {
  seed: string
  title: string
  subtitle?: string
  author?: string
  image?: string
  theme?: string
  width?: number
  tilt?: boolean
  className?: string
}) {
  const t = coverThemeFor(seed, theme)
  const h = seedHash(seed)
  // Three threads crossing the cover, placed from the seed so each book differs.
  // Kept to the band between the title and the ornament so text stays clean.
  const threads = [0, 1, 2].map((i) => {
    const y1 = 168 + ((h >> (i * 4)) % 40)
    const y2 = 175 + ((h >> (i * 5 + 2)) % 45)
    const c = 140 + ((h >> (i * 3 + 7)) % 90)
    return `M-10 ${y1} C 60 ${c}, 130 ${390 - c}, 210 ${y2}`
  })
  const fontSize = title.length > 28 ? 15 : title.length > 18 ? 18 : 22
  return (
    <div
      className={`book3d ${tilt ? 'tilt' : ''} ${className}`}
      style={{ width, '--from': t.from, '--to': t.to, '--accent': t.accent } as CSSProperties}
      aria-hidden="true"
    >
      <div className="book3d-cover">
        {image ? (
          <img src={image} alt="" />
        ) : (
          <svg viewBox="0 0 200 300" preserveAspectRatio="xMidYMid slice" width="100%" height="100%">
            <defs>
              <linearGradient id={`bg-${seed}`} x1="0" y1="0" x2="0.6" y2="1">
                <stop offset="0" stopColor={t.to} />
                <stop offset="1" stopColor={t.from} />
              </linearGradient>
              <radialGradient id={`gl-${seed}`} cx="0.7" cy="0.15" r="0.8">
                <stop offset="0" stopColor="#fff" stopOpacity="0.22" />
                <stop offset="1" stopColor="#fff" stopOpacity="0" />
              </radialGradient>
            </defs>
            <rect width="200" height="300" fill={`url(#bg-${seed})`} />
            <rect width="200" height="300" fill={`url(#gl-${seed})`} />
            {threads.map((d, i) => (
              <path
                key={i}
                d={d}
                fill="none"
                stroke={i === 0 ? t.accent : '#fff'}
                strokeOpacity={i === 0 ? 0.75 : 0.18}
                strokeWidth={i === 0 ? 1.6 : 1}
              />
            ))}
            {/* small spindle ornament */}
            <g transform="translate(100 232)" opacity="0.85">
              <line x1="0" y1="-16" x2="0" y2="16" stroke={t.accent} strokeWidth="1.4" strokeLinecap="round" />
              <path d="M0 -11 C 5 -7, 6 -1, 5 5 L -5 5 C -6 -1, -5 -7, 0 -11 Z" fill={t.accent} />
              <ellipse cx="0" cy="9" rx="7.5" ry="2.2" fill={t.accent} />
            </g>
            <line x1="40" y1="44" x2="160" y2="44" stroke={t.accent} strokeOpacity="0.5" strokeWidth="0.8" />
            <foreignObject x="16" y="56" width="168" height="112">
              <div className="book3d-title" style={{ fontSize }}>
                {title || 'Untitled'}
              </div>
              {subtitle && <div className="book3d-sub">{subtitle}</div>}
            </foreignObject>
            {author && (
              <text x="100" y="282" textAnchor="middle" className="book3d-author" fill={t.accent}>
                {author.toUpperCase()}
              </text>
            )}
          </svg>
        )}
        <span className="book3d-spine" />
        <span className="book3d-gloss" />
      </div>
      <span className="book3d-pages" />
    </div>
  )
}
