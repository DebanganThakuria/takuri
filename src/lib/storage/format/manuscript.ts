// The manuscript export: every chapter in reading order as one Markdown file.

import type { Project } from '../../types'
import { chapterNumber, orderedChapters } from '../../model'

/** "Chapter 3: The Storm", or just "Chapter 3" when the title is only a placeholder. */
export function numberedTitle(n: number, title: string) {
  const t = title.trim()
  return !t || /^chapter\s+\d+$/i.test(t) ? `Chapter ${n}` : `Chapter ${n}: ${t}`
}

/** Prose without notes to self, hidden comments or link brackets. */
export function stripNotes(md: string) {
  return md
    .replace(/%%[\s\S]*?%%/g, '')
    .replace(/^>\s*TODO:.*(\n>.*)*/gim, '')
    .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2')
    .replace(/\[\[([^\]]+)\]\]/g, '$1')
}

/** One Markdown file with the full manuscript, for reading or publishing. */
export function manuscript(p: Project): string {
  const out: string[] = [`# ${p.title}`, '']
  if (p.subtitle) out.push(`*${p.subtitle}*`, '')
  if (p.author) out.push(`by ${p.author}`, '')
  for (const v of p.volumes.toSorted((a, b) => a.order - b.order)) {
    const list = orderedChapters(p).filter((c) => c.volumeId === v.id)
    if (!list.length) continue
    out.push(`\n# ${v.title}\n`)
    for (const c of list) out.push(`\n## ${numberedTitle(chapterNumber(p, c.id), c.title)}\n`, stripNotes(c.body), '')
  }
  return out.join('\n')
}
