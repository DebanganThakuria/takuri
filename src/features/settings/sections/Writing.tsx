import type { Settings } from '../../../lib/types'
import { PROSE_FONTS } from '../../../components/editor/fonts'
import { EDITOR_SIZE } from '../../../lib/settings'
import { Range, Row, Toggle } from '../controls'
import { useSettings } from '../useSettings'

const FONT_NAMES: Record<Settings['editorFont'], string> = {
  literata: 'Literata',
  newsreader: 'Newsreader',
  fraunces: 'Fraunces',
  figtree: 'Figtree',
  atkinson: 'Atkinson Hyperlegible',
  jetbrains: 'JetBrains Mono',
}

/** The page (font, size, spacing, width, with a preview) and typing aids. */
export function Writing() {
  const [s, set] = useSettings()
  return (
    <>
      <section className="set-card panel">
        <h2>Page</h2>
        <div className="font-grid">
          {(Object.keys(FONT_NAMES) as Settings['editorFont'][]).map((f) => (
            <button
              key={f}
              className={`font-card ${s.editorFont === f ? 'on' : ''}`}
              onClick={() => set({ editorFont: f })}
              style={{ fontFamily: PROSE_FONTS[f] }}
            >
              <span className="font-sample">The ash came down like snow.</span>
              <span className="faint tiny" style={{ fontFamily: 'var(--font-ui)' }}>
                {FONT_NAMES[f]}
              </span>
            </button>
          ))}
        </div>
        <Row label="Text size">
          <Range
            label="Text size"
            value={s.editorSize}
            min={EDITOR_SIZE.min}
            max={EDITOR_SIZE.max}
            step={1}
            onChange={(v) => set({ editorSize: v })}
            fmt={(v) => `${v}px`}
          />
        </Row>
        <Row label="Line spacing">
          <Range
            label="Line spacing"
            value={s.editorLineHeight}
            min={1.3}
            max={2.2}
            step={0.05}
            onChange={(v) => set({ editorLineHeight: v })}
            fmt={(v) => v.toFixed(2)}
          />
        </Row>
        <Row label="Page width">
          <Range
            label="Page width"
            value={s.editorWidth}
            min={520}
            max={1000}
            step={20}
            onChange={(v) => set({ editorWidth: v })}
            fmt={(v) => `${v}px`}
          />
        </Row>
        <div
          className="font-preview"
          style={{
            fontFamily: PROSE_FONTS[s.editorFont],
            fontSize: s.editorSize,
            lineHeight: s.editorLineHeight,
            maxWidth: s.editorWidth,
          }}
        >
          She put down the bucket and followed. Behind her the well kept the stranger’s face, and the ash kept falling,
          soft as a promise nobody meant to keep.
        </div>
      </section>
      <section className="set-card panel">
        <h2>Typing</h2>
        <Row label="Smart quotes" hint="Turn straight quotes into curly ones as you type.">
          <Toggle on={s.smartQuotes} onChange={(v) => set({ smartQuotes: v })} label="Smart quotes" />
        </Row>
        <Row label="Spell check">
          <Toggle on={s.spellcheck} onChange={(v) => set({ spellcheck: v })} label="Spell check" />
        </Row>
        <Row label="Typewriter scrolling" hint="Keep the line you are writing in the middle of the screen.">
          <Toggle on={s.typewriter} onChange={(v) => set({ typewriter: v })} label="Typewriter scrolling" />
        </Row>
        <Row label="Show word count">
          <Toggle on={s.showWordCount} onChange={(v) => set({ showWordCount: v })} label="Show word count" />
        </Row>
        <Row label="Snapshot when leaving a chapter" hint="Save a restorable copy each time you switch chapters.">
          <Toggle on={s.snapshotOnLeave} onChange={(v) => set({ snapshotOnLeave: v })} label="Snapshot on leave" />
        </Row>
      </section>
    </>
  )
}
