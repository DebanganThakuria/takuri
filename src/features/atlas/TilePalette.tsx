// The tile palette: pick a brush to paint with, or none to click hexes and edit them.

import { ChevronDown, MousePointer2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { TILES, type TileDef, type TileGroup } from '../../lib/atlas/tiles'
import { isTextTarget } from '../../lib/util'

const GROUPS: { id: TileGroup; title: string }[] = [
  { id: 'terrain', title: 'Terrain' },
  { id: 'water', title: 'Water' },
  { id: 'forests-mountains', title: 'Forests and mountains' },
  { id: 'buildings', title: 'Buildings and landmarks' },
]

/** A tile as a button: its art at 56 px with the name under it. */
export function TileButton({ tile, pressed, onClick }: { tile: TileDef; pressed?: boolean; onClick: () => void }) {
  return (
    <button className="tile-btn" aria-label={tile.name} aria-pressed={pressed} title={tile.name} onClick={onClick}>
      <img src={tile.src} alt="" width={56} height={56} draggable={false} />
      <span>{tile.name}</span>
    </button>
  )
}

/** Tiles grouped by kind; Escape puts the brush down. */
export function TilePalette({ brush, onBrush }: { brush: string | null; onBrush: (id: string | null) => void }) {
  const [open, setOpen] = useState(() => !window.matchMedia('(max-width: 900px)').matches)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isTextTarget(e.target)) onBrush(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onBrush])

  return (
    <aside className={`tile-palette ${open ? '' : 'collapsed'}`} aria-label="Tile palette">
      <div className="tile-palette-head">
        <button className="btn" aria-pressed={brush === null} onClick={() => onBrush(null)}>
          <MousePointer2 /> No brush (edit)
        </button>
        <button
          className="icon-btn tile-palette-toggle"
          aria-label={open ? 'Hide tiles' : 'Show tiles'}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <ChevronDown style={{ transform: open ? 'rotate(180deg)' : undefined }} />
        </button>
      </div>
      <div className="tile-palette-body">
        {GROUPS.map((g) => {
          const tiles = TILES.filter((t) => t.group === g.id)
          return tiles.length ? (
            <section key={g.id}>
              <h3>{g.title}</h3>
              <div className="tile-grid">
                {tiles.map((t) => (
                  <TileButton
                    key={t.id}
                    tile={t}
                    pressed={brush === t.id}
                    onClick={() => onBrush(brush === t.id ? null : t.id)}
                  />
                ))}
              </div>
            </section>
          ) : null
        })}
      </div>
    </aside>
  )
}
