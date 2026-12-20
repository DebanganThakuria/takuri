import { THEMES } from '../themes'
import { Range, Row, Toggle } from '../controls'
import { useSettings } from '../useSettings'

/** Theme, system matching, interface font and size, motion. */
export function Appearance() {
  const [s, set] = useSettings()
  return (
    <>
      <section className="set-card panel">
        <h2>Theme</h2>
        <div className="themes">
          {THEMES.map((t) => (
            <button
              key={t.id}
              className={`theme-card ${s.theme === t.id ? 'on' : ''}`}
              onClick={() => set({ theme: t.id })}
            >
              <div className="theme-prev" style={{ background: t.colors[0] }}>
                <div className="theme-prev-panel" style={{ background: t.colors[1] }}>
                  <span style={{ background: t.colors[4], width: '70%' }} />
                  <span style={{ background: t.colors[4], width: '45%', opacity: 0.5 }} />
                  <span className="theme-prev-btn" style={{ background: t.colors[2] }} />
                </div>
                <span className="theme-prev-dot" style={{ background: t.colors[3] }} />
              </div>
              <div className="theme-name">{t.name}</div>
              <div className="faint tiny">{t.note}</div>
            </button>
          ))}
        </div>
        <Row label="Match my system" hint="Switch between a dark and light theme with your OS.">
          <Toggle on={s.followSystem} onChange={(v) => set({ followSystem: v })} label="Match system theme" />
        </Row>
      </section>
      <section className="set-card panel">
        <h2>Interface</h2>
        <Row label="Interface font">
          <div className="seg">
            {(
              [
                ['figtree', 'Figtree'],
                ['atkinson', 'Atkinson'],
                ['literata', 'Literata'],
              ] as const
            ).map(([k, l]) => (
              <button key={k} className={s.uiFont === k ? 'on' : ''} onClick={() => set({ uiFont: k })}>
                {l}
              </button>
            ))}
          </div>
        </Row>
        <Row label="Interface size">
          <Range
            label="Interface size"
            value={s.uiScale}
            min={0.85}
            max={1.25}
            step={0.05}
            onChange={(v) => set({ uiScale: v })}
            fmt={(v) => `${Math.round(v * 100)}%`}
          />
        </Row>
        <Row label="Reduce motion" hint="Turn off animations.">
          <Toggle on={s.reduceMotion} onChange={(v) => set({ reduceMotion: v })} label="Reduce motion" />
        </Row>
      </section>
    </>
  )
}
