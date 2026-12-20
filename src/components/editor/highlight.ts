import { HighlightStyle, syntaxHighlighting } from '@codemirror/language'
import { tags as t } from '@lezer/highlight'

const style = HighlightStyle.define([
  { tag: t.heading1, fontFamily: 'var(--font-display)', fontSize: '1.65em', fontWeight: '600', color: 'var(--text)' },
  { tag: t.heading2, fontFamily: 'var(--font-display)', fontSize: '1.35em', fontWeight: '600', color: 'var(--text)' },
  { tag: [t.heading3, t.heading4, t.heading5, t.heading6], fontWeight: '700', fontSize: '1.1em', color: 'var(--text)' },
  { tag: t.emphasis, fontStyle: 'italic' },
  { tag: t.strong, fontWeight: '700' },
  { tag: t.strikethrough, textDecoration: 'line-through', color: 'var(--text-3)' },
  { tag: t.quote, color: 'var(--text-2)', fontStyle: 'italic' },
  { tag: [t.processingInstruction, t.meta], color: 'var(--text-3)', opacity: '0.7' },
  { tag: t.monospace, fontFamily: 'var(--font-mono)', fontSize: '0.88em', color: 'var(--accent-2)' },
  { tag: t.link, color: 'var(--accent)' },
  { tag: t.url, color: 'var(--text-3)' },
  { tag: t.contentSeparator, color: 'var(--text-3)' },
  { tag: t.comment, color: 'var(--text-3)', fontStyle: 'italic' },
])

/** Markdown styling for prose: display headings, quiet syntax marks, coloured links. */
export const proseHighlighting = syntaxHighlighting(style)
