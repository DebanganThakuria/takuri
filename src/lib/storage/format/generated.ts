// Files and sections Takuri writes from the rest of the story: the format guide
// for AI agents, the story bible, and the readable chronology in timeline.md.

import type { Project } from '../../types'
import { ENTITY_KINDS } from '../../types'
import { KIND_META, orderedChapters } from '../../model'
import { totalWords, wordsOf } from '../../cache'
import { GENERATED_NOTE } from './common'
import { KIND_DIR } from './paths'

/** A calendar time without trailing zeros: 12, 12.5. */
export function formatTime(n: number) {
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0+$/, '').replace(/\.$/, '')
}

/** The format guide written to every story folder as AGENTS.md. */
export const AGENTS_MD = `${GENERATED_NOTE}

# Takuri story format (takuri/2)

This folder is one story managed by Takuri, a local writing studio for long fiction.
Humans and AI agents can both edit these files. Takuri checks the folder every few
seconds and merges what changed into the open story; the writer can undo it.

## Layout

- \`story.md\`: title, author, genre, volumes, calendar and daily goal in front matter.
  The body is the synopsis.
- \`chapters/VV-CC-slug.md\`: one chapter per file. VV = volume number, CC = chapter number.
- \`codex/<kind>/slug.md\`: one entry per character, location, item, faction or lore topic.
  Kinds: ${ENTITY_KINDS.map((k) => `\`${KIND_DIR[k]}\``).join(', ')}.
- \`boards/slug.md\`: one board: its cards and the threads between them.
- \`timeline.md\`: timeline rows (\`lanes\`) and \`events\` in front matter. The body is a
  generated chronology; edit the front matter, not the list.
- \`plot/arcs/slug.md\`: one arc and its \`beats\`. The body is the arc summary.
- \`plot/plants.md\`: foreshadowing (\`plants\`) and where each pays off.
- \`maps/slug.md\`: one map: \`pins\` and \`journeys\`. The image is in \`assets/\`.
- \`world/slug.md\`: one power system: \`tiers\` and \`stats\`.
- \`writing-log.md\`: words written per day.
- \`snapshots/<chapter-id>/<time>.md\`: saved versions of a chapter.
- \`STORY-BIBLE.md\`: a generated summary of the whole story. Read it first for context.
- \`assets/\`: images (cover, maps, portraits).

## Front matter

Every Markdown file starts with YAML front matter between \`---\` lines.

- Keep the \`id\` field unchanged; it is how Takuri matches a file to its record.
  File names are only for humans.
- To add a chapter, codex entry, board, arc, map or power system, create a new file
  without an \`id\`. Takuri assigns one and may rename the file.
- Chapters: \`title\`, \`volume\` (volume title), \`order\`, \`status\` (idea, outline, draft, revised,
  final), \`pov\` (character name), \`synopsis\`, \`release\` (yyyy-mm-dd).
- Codex entries: \`name\`, \`aliases\`, \`summary\`, \`role\`, \`status\`, \`parent\` (name of the
  containing location or home), \`members\` (names), \`tags\`, \`facts\` (map), \`power_system\`,
  \`progression\` (list of \`chapter\` title, \`tier\` name, \`stats\` map, \`note\`).
- \`created\` and \`updated\` are times kept by Takuri. \`words\` is informational and ignored.
- \`contents\` in story.md lists records in Takuri's order. Files missing from it go last.

## Prose conventions

- Standard Markdown. \`[[Name]]\` links to a codex entry by name or alias; \`[[Name|shown text]]\` works too.
- \`> TODO:\` blockquotes are notes to self; Takuri highlights them.
- \`%% comment %%\` is hidden from preview and exports.

## Generated files

\`AGENTS.md\`, \`STORY-BIBLE.md\` and the body of \`timeline.md\` are rewritten on every save.
Their first line says so. Edits to them are not kept.
`

/** The readable chronology under timeline.md's front matter. */
export function timelineBody(p: Project) {
  const lines = [GENERATED_NOTE, '', '# Timeline', '']
  const lane = (id: string) => p.lanes.find((l) => l.id === id)?.name ?? ''
  for (const ev of p.events.toSorted((a, b) => a.start - b.start))
    lines.push(
      `- ${p.calendar.unit} ${formatTime(ev.start)}${ev.end !== undefined ? ` to ${formatTime(ev.end)}` : ''} [${lane(ev.laneId)}] **${ev.title}**${ev.summary ? `: ${ev.summary}` : ''}`,
    )
  if (!p.events.length) lines.push('No events yet.')
  return lines.join('\n') + '\n'
}

/** A Markdown summary of the whole story, for AI assistants and for skimming. */
export function storyBible(p: Project): string {
  const chapters = orderedChapters(p)
  const lines: string[] = [`# ${p.title}`, '']
  if (p.subtitle) lines.push(`*${p.subtitle}*`, '')
  if (p.synopsis) lines.push(p.synopsis, '')
  lines.push(
    `Genre: ${p.genre || 'n/a'}. ${chapters.length} chapters, ${totalWords(p.chapters).toLocaleString()} words.`,
    '',
  )
  lines.push('## Chapters', '')
  for (const v of p.volumes.toSorted((a, b) => a.order - b.order)) {
    lines.push(`### ${v.title}`, '')
    for (const c of chapters.filter((x) => x.volumeId === v.id)) {
      const pov = p.entities.find((e) => e.id === c.povId)
      lines.push(
        `- **${c.title}** (${c.status}${pov ? `, POV ${pov.name}` : ''}, ${wordsOf(c)} words)${c.synopsis ? `: ${c.synopsis}` : ''}`,
      )
    }
    lines.push('')
  }
  for (const k of ENTITY_KINDS) {
    const list = p.entities.filter((e) => e.kind === k)
    if (!list.length) continue
    lines.push(`## ${KIND_META[k].plural}`, '')
    for (const e of list) {
      const bits = [e.role, e.aliases.length ? `aka ${e.aliases.join(', ')}` : ''].filter(Boolean).join('; ')
      lines.push(`- **${e.name}**${bits ? ` (${bits})` : ''}: ${e.summary || '…'}`)
      for (const f of e.fields) lines.push(`  - ${f.key}: ${f.value}`)
      const sys = p.powerSystems.find((s) => s.id === e.powerSystemId)
      const last = e.progression[e.progression.length - 1]
      if (sys && last?.tier !== undefined) lines.push(`  - ${sys.name} tier: ${sys.tiers[last.tier]?.name}`)
    }
    lines.push('')
  }
  if (p.powerSystems.length) {
    lines.push('## Power systems', '')
    for (const s of p.powerSystems) {
      lines.push(`### ${s.name}`, '')
      s.tiers.forEach((t, i) => lines.push(`${i + 1}. **${t.name}**: ${t.description}`))
      lines.push('')
    }
  }
  if (p.events.length) {
    lines.push('## Timeline', '')
    const lane = (id: string) => p.lanes.find((l) => l.id === id)?.name ?? ''
    for (const ev of p.events.toSorted((a, b) => a.start - b.start))
      lines.push(
        `- ${p.calendar.unit} ${formatTime(ev.start)}${ev.end !== undefined ? `–${formatTime(ev.end)}` : ''} [${lane(ev.laneId)}] **${ev.title}**${ev.summary ? `: ${ev.summary}` : ''}`,
      )
    lines.push('')
  }
  if (p.arcs.length) {
    lines.push('## Arcs', '')
    for (const a of p.arcs) {
      lines.push(`### ${a.name}`, '', a.summary, '')
      for (const b of a.beats)
        lines.push(
          `- [${b.done ? 'x' : ' '}] ${b.title}${b.chapterId ? ` (${chapters.find((c) => c.id === b.chapterId)?.title ?? ''})` : ''}`,
        )
      lines.push('')
    }
  }
  if (p.plants.length) {
    lines.push('## Plants and payoffs', '')
    for (const pl of p.plants) {
      const planted = chapters.find((c) => c.id === pl.plantedIn)?.title
      const paid = chapters.find((c) => c.id === pl.paidIn)?.title
      lines.push(
        `- **${pl.title}** (${pl.importance}): planted in ${planted ?? '?'}, ${paid ? `paid off in ${paid}` : 'NOT YET PAID OFF'}. ${pl.note}`,
      )
    }
    lines.push('')
  }
  for (const b of p.boards) {
    if (!b.threads.length) continue
    lines.push(`## Board: ${b.name}`, '')
    const label = (cardId: string) => {
      const c = b.cards.find((x) => x.id === cardId)
      if (!c) return '?'
      if (c.ref.type === 'note') return `“${(c.text ?? '').slice(0, 40)}”`
      if (c.ref.type === 'entity') return p.entities.find((e) => e.id === c.ref.id)?.name ?? '?'
      if (c.ref.type === 'chapter') return p.chapters.find((e) => e.id === c.ref.id)?.title ?? '?'
      return p.events.find((e) => e.id === c.ref.id)?.title ?? '?'
    }
    for (const t of b.threads) lines.push(`- ${label(t.from)} → ${t.label || 'linked to'} → ${label(t.to)}`)
    lines.push('')
  }
  return lines.join('\n')
}
