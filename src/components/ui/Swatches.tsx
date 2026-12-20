import { SWATCHES } from '../../lib/util'

/** A row of colour buttons plus a custom colour picker. */
export function Swatches({
  value,
  onChange,
  colors = SWATCHES,
}: {
  value?: string
  onChange: (c: string) => void
  colors?: string[]
}) {
  return (
    <div className="swatches">
      {colors.map((c) => (
        <button
          key={c}
          type="button"
          aria-label={`Colour ${c}`}
          className={`swatch ${value === c ? 'on' : ''}`}
          style={{ background: c }}
          onClick={() => onChange(c)}
        />
      ))}
      <label
        className="swatch"
        style={{
          background: 'conic-gradient(#e8875b, #e3b04b, #8bbf5a, #5a9fd6, #8d7be0, #c46fb0, #e8875b)',
          position: 'relative',
        }}
        title="Custom colour"
      >
        <input
          type="color"
          value={value ?? '#e8875b'}
          onChange={(e) => onChange(e.target.value)}
          style={{ opacity: 0, position: 'absolute', inset: 0, cursor: 'pointer' }}
        />
      </label>
    </div>
  )
}
