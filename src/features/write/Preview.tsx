import { useDeferredValue, useMemo } from 'react'
import { useStore } from '../../lib/store'
import { renderMarkdown } from '../../lib/md'

/** The chapter rendered as it will read, a beat behind typing. */
export function Preview({ body, title }: { body: string; title: string }) {
  // Defer the project with the text, so both settle in the same background render.
  const live = useStore((s) => s.project)
  const p = useDeferredValue(live)
  const lagging = useDeferredValue(body)
  const html = useMemo(() => renderMarkdown(lagging, p), [lagging, p])
  return (
    <div className="pane preview-pane">
      <article className="prose">
        <h1 className="display prose-title">{title}</h1>
        <div dangerouslySetInnerHTML={{ __html: html }} />
      </article>
    </div>
  )
}
