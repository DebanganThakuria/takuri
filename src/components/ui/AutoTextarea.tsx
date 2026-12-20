import { useLayoutEffect, useRef, type CSSProperties } from 'react'

const NATIVE_AUTOSIZE = typeof CSS !== 'undefined' && CSS.supports('field-sizing', 'content')

/** A textarea that grows with its content, natively where the browser can. */
export function AutoTextarea({
  value,
  onChange,
  className = 'textarea',
  placeholder,
  style,
  ariaLabel,
  minRows = 1,
}: {
  value: string
  onChange: (v: string) => void
  className?: string
  placeholder?: string
  style?: CSSProperties
  ariaLabel?: string
  minRows?: number
}) {
  const ref = useRef<HTMLTextAreaElement>(null)
  const measured = useRef<string | null>(null)
  useLayoutEffect(() => {
    // Browsers that size text boxes to their content natively need no
    // measuring; measuring many boxes one by one forces repeated layouts,
    // so the others measure only when the text has changed.
    if (NATIVE_AUTOSIZE || measured.current === value) return
    const el = ref.current
    if (!el) return
    measured.current = value
    el.style.height = 'auto'
    el.style.height = el.scrollHeight + 2 + 'px'
  })
  return (
    <textarea
      ref={ref}
      aria-label={ariaLabel ?? placeholder}
      rows={minRows}
      className={className}
      value={value}
      placeholder={placeholder}
      style={
        NATIVE_AUTOSIZE
          ? ({
              resize: 'none',
              overflow: 'hidden',
              fieldSizing: 'content',
              minHeight: minRows > 1 ? `calc(${minRows}lh + 1.2rem)` : 0,
              ...style,
            } as CSSProperties)
          : { resize: 'none', overflow: 'hidden', minHeight: 0, ...style }
      }
      onChange={(e) => onChange(e.target.value)}
    />
  )
}
