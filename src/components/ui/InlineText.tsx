import type { CSSProperties } from 'react'
import { AutoTextarea } from './AutoTextarea'

/** Text input that commits on blur/enter but shows edits live. */
export function InlineText({
  value,
  onChange,
  className = 'ghost-input',
  placeholder,
  style,
  multiline,
  ariaLabel,
}: {
  value: string
  onChange: (v: string) => void
  className?: string
  placeholder?: string
  style?: CSSProperties
  multiline?: boolean
  ariaLabel?: string
}) {
  if (multiline)
    return (
      <AutoTextarea
        className={className}
        value={value}
        placeholder={placeholder}
        style={style}
        onChange={onChange}
        ariaLabel={ariaLabel}
      />
    )
  return (
    <input
      aria-label={ariaLabel ?? placeholder}
      className={className}
      value={value}
      placeholder={placeholder}
      style={style}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
    />
  )
}
