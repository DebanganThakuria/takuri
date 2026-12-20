import { Row, Toggle } from '../controls'
import { useSettings } from '../useSettings'

/** Thread style, grid snapping and the minimap. */
export function BoardSettings() {
  const [s, set] = useSettings()
  return (
    <section className="set-card panel">
      <h2>Board</h2>
      <Row label="Thread style">
        <div className="seg">
          {(['silk', 'straight', 'step'] as const).map((m) => (
            <button key={m} className={s.threadStyle === m ? 'on' : ''} onClick={() => set({ threadStyle: m })}>
              {m === 'silk' ? 'Curved' : m === 'straight' ? 'Straight' : 'Angled'}
            </button>
          ))}
        </div>
      </Row>
      <Row label="Snap cards to grid">
        <Toggle on={s.boardSnap} onChange={(v) => set({ boardSnap: v })} label="Snap to grid" />
      </Row>
      <Row label="Show minimap">
        <Toggle on={s.boardMinimap} onChange={(v) => set({ boardMinimap: v })} label="Minimap" />
      </Row>
    </section>
  )
}
