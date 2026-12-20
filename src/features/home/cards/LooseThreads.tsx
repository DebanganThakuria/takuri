import { useMemo, type CSSProperties } from 'react'
import { MessageSquareDashed, Sprout, UserRoundSearch } from 'lucide-react'
import { routeHref } from '../../../lib/router'
import { orderedChapters } from '../../../lib/actions'
import { mentionsOf, wordsOf } from '../../../lib/cache'
import { plural } from '../../../lib/util'
import type { Project } from '../../../lib/types'
import { Avatar } from '../../../components/ui'

/** Things a writer tends to lose track of in a long serial. */
export function LooseThreads({ p }: { p: Project }) {
  const data = useMemo(() => {
    const chapters = orderedChapters(p)
    const unpaid = p.plants.filter((x) => !x.paidIn)
    const todos: { chapterId: string; title: string; text: string }[] = []
    for (const c of chapters)
      for (const m of c.body.matchAll(/^>\s*TODO:?\s*(.+)$/gim))
        todos.push({ chapterId: c.id, title: c.title, text: m[1] })
    // Characters absent from the most recent written chapters.
    const written = chapters.filter((c) => wordsOf(c) > 30)
    const lastSeen = new Map<string, number>()
    written.forEach((c, i) => mentionsOf(p, c).forEach((e) => lastSeen.set(e.id, i)))
    const missing = p.entities
      .filter((e) => e.kind === 'character' && e.status !== 'dead' && lastSeen.has(e.id))
      .map((e) => ({ e, gap: written.length - 1 - lastSeen.get(e.id)! }))
      .filter((x) => x.gap >= 2)
      .toSorted((a, b) => b.gap - a.gap)
      .slice(0, 4)
    return { unpaid, todos, missing }
  }, [p])

  const nothing = !data.unpaid.length && !data.todos.length && !data.missing.length
  return (
    <section className="panel dash-card loose" style={{ '--i': 7 } as CSSProperties}>
      <h2 className="card-title">
        <Sprout size={16} /> Loose threads
      </h2>
      {nothing && (
        <p className="muted small">
          Nothing dangling. Plant some foreshadowing in Plot, or leave yourself a “&gt; TODO:” in a chapter.
        </p>
      )}
      {data.unpaid.length > 0 && (
        <a className="loose-row" href={routeHref('plot', 'plants')}>
          <Sprout />
          <span className="grow">
            <strong>{plural(data.unpaid.length, 'plant')}</strong> waiting for a payoff
            <span className="faint small block">
              {data.unpaid
                .slice(0, 3)
                .map((x) => x.title)
                .join(' · ')}
            </span>
          </span>
        </a>
      )}
      {data.todos.slice(0, 4).map((t, i) => (
        <a key={i} className="loose-row" href={routeHref('write', t.chapterId)}>
          <MessageSquareDashed />
          <span className="grow">
            {t.text}
            <span className="faint small block">{t.title}</span>
          </span>
        </a>
      ))}
      {data.missing.map(({ e, gap }) => (
        <a key={e.id} className="loose-row" href={routeHref('codex', e.kind, e.id)}>
          <UserRoundSearch />
          <span className="grow row">
            <Avatar entity={e} size={22} radius={7} />
            <span>
              {e.name} has been offstage for {plural(gap, 'chapter')}
            </span>
          </span>
        </a>
      ))}
    </section>
  )
}
