// Builds compact, self-contained Markdown context bundles that can be pasted
// into any AI assistant. They describe the story world around a chapter or a
// codex entry so the assistant does not invent contradictions.

import type { Entity, Project } from './types'
import { KIND_META, mentionsIn, orderedChapters } from './actions'
import { countWords } from './util'
import { mentionsOf } from './cache'

function entityBlock(p: Project, e: Entity) {
  const lines = [`### ${e.name} (${KIND_META[e.kind].label}${e.role ? `, ${e.role}` : ''})`]
  if (e.aliases.length) lines.push(`Also called: ${e.aliases.join(', ')}`)
  if (e.summary) lines.push(e.summary)
  for (const f of e.fields) lines.push(`- ${f.key}: ${f.value}`)
  const parent = p.entities.find((x) => x.id === e.parentId)
  if (parent) lines.push(`- ${e.kind === 'location' ? 'Inside' : 'Based in'}: ${parent.name}`)
  const sys = p.powerSystems.find((s) => s.id === e.powerSystemId)
  const last = e.progression[e.progression.length - 1]
  if (sys && last) {
    const tier = last.tier !== undefined ? sys.tiers[last.tier]?.name : undefined
    const stats = Object.entries(last.stats)
      .map(([k, v]) => `${k} ${v}`)
      .join(', ')
    lines.push(`- ${sys.name}: ${[tier, stats].filter(Boolean).join('; ')}`)
  }
  if (e.body.trim()) lines.push('', e.body.trim())
  return lines.join('\n')
}

/** Markdown a writer can paste into an AI tool to work on one chapter: its place in the story, codex and text. */
export function chapterContext(p: Project, chapterId: string, opts: { includeText?: boolean } = {}) {
  const chapters = orderedChapters(p)
  const idx = chapters.findIndex((c) => c.id === chapterId)
  const ch = chapters[idx]
  if (!ch) return ''
  const out: string[] = []
  out.push(`# Story context: ${p.title}`, '')
  if (p.synopsis) out.push(`**Premise:** ${p.synopsis}`, '')
  out.push(`**Genre:** ${p.genre}`, '')
  const before = chapters.slice(Math.max(0, idx - 5), idx)
  if (before.length) {
    out.push('## Previously', '')
    for (const c of before) out.push(`- **${c.title}**: ${c.synopsis || '(no synopsis)'}`)
    const prev = before[before.length - 1]
    const tail = prev.body
      .trim()
      .split(/\n\s*\n/)
      .slice(-3)
      .join('\n\n')
    if (tail) out.push('', `End of “${prev.title}”:`, '', tail.slice(-1500))
    out.push('')
  }
  out.push(`## This chapter: ${ch.title}`, '')
  const pov = p.entities.find((e) => e.id === ch.povId)
  if (pov) out.push(`POV: ${pov.name}`)
  if (ch.synopsis) out.push(`Synopsis: ${ch.synopsis}`)
  out.push(`Status: ${ch.status}, ${countWords(ch.body)} words${ch.wordGoal ? ` of ${ch.wordGoal} planned` : ''}.`, '')
  const cast = mentionsIn(p, ch.body + ' ' + ch.synopsis)
  if (pov && !cast.includes(pov)) cast.unshift(pov)
  if (cast.length) {
    out.push('## Who and what appears', '')
    for (const e of cast) out.push(entityBlock(p, e), '')
  }
  for (const s of p.powerSystems) {
    if (!cast.some((e) => e.powerSystemId === s.id)) continue
    out.push(`## Power system: ${s.name}`, '')
    s.tiers.forEach((t, i) => out.push(`${i + 1}. **${t.name}**: ${t.description}`))
    out.push('')
  }
  const plants = p.plants.filter(
    (x) => !x.paidIn && x.plantedIn && chapters.findIndex((c) => c.id === x.plantedIn) <= idx,
  )
  if (plants.length) {
    out.push('## Open foreshadowing (planted, not yet paid off)', '')
    for (const pl of plants) out.push(`- ${pl.title}${pl.note ? `: ${pl.note}` : ''}`)
    out.push('')
  }
  if (opts.includeText !== false && ch.body.trim()) {
    out.push('## Chapter text', '', ch.body.trim(), '')
  }
  out.push('---', 'Conventions: [[Name]] links to a codex entry. "> TODO:" lines are the author’s notes to self.')
  return out.join('\n')
}

/** The threads tying an entry to other cards on any board; `from` when the thread starts at the entry. */
export function relationsOf(p: Project, id: string) {
  const relations: { label: string; name: string; from: boolean }[] = []
  for (const b of p.boards) {
    const mine = b.cards.filter((c) => c.ref.type === 'entity' && c.ref.id === id).map((c) => c.id)
    for (const t of b.threads) {
      const other = mine.includes(t.from) ? t.to : mine.includes(t.to) ? t.from : null
      if (!other) continue
      const card = b.cards.find((c) => c.id === other)
      const name = card?.ref.type === 'entity' ? p.entities.find((x) => x.id === card.ref.id)?.name : card?.text
      if (name) relations.push({ label: t.label || 'linked to', name, from: mine.includes(t.from) })
    }
  }
  return relations
}

/** Markdown a writer can paste into an AI tool to talk about one codex entry. */
export function entityContext(p: Project, id: string) {
  const e = p.entities.find((x) => x.id === id)
  if (!e) return ''
  const out = [`# ${p.title}: ${e.name}`, '', entityBlock(p, e), '']
  const appearances = orderedChapters(p).filter((c) => mentionsOf(p, c).some((x) => x.id === id))
  if (appearances.length)
    out.push('## Appears in', '', ...appearances.map((c) => `- ${c.title}${c.synopsis ? `: ${c.synopsis}` : ''}`), '')
  const rel = relationsOf(p, id).map(({ label, name, from }) =>
    from ? `- ${label} → ${name}` : `- ${name} → ${label} → ${e.name}`,
  )
  if (rel.length) out.push('## Relationships', '', ...rel, '')
  const events = p.events.filter((ev) => ev.entityIds.includes(id)).toSorted((a, b) => a.start - b.start)
  if (events.length)
    out.push('## Timeline', '', ...events.map((ev) => `- ${p.calendar.unit} ${ev.start}: ${ev.title}`), '')
  return out.join('\n')
}

/** Copy text to the clipboard, falling back to a hidden textarea; true when it worked. */
export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    const ta = document.createElement('textarea')
    ta.value = text
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand('copy')
    ta.remove()
    return ok
  }
}

/** Copy rich text (HTML) with a plain-text fallback, for pasting into web serial sites. */
export async function copyRich(html: string, text: string) {
  try {
    await navigator.clipboard.write([
      new ClipboardItem({
        'text/html': new Blob([html], { type: 'text/html' }),
        'text/plain': new Blob([text], { type: 'text/plain' }),
      }),
    ])
    return true
  } catch {
    return copyText(text)
  }
}
