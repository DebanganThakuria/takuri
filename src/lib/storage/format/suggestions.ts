// `suggestions/<chapter-id>.md`: what the assistant has proposed for one chapter and the writer has not yet
// accepted or rejected. It is kept apart so that chapter files hold only the writer's prose.

import type { Chapter, Suggestion } from '../../types'
import { now, uid } from '../../util'
import { frontmatter, isoTime, objects, readTime, restOf, str } from './common'

const KINDS: readonly Suggestion['kind'][] = ['fix', 'rewrite', 'note', 'title', 'synopsis']
const TEXT_KEYS = ['quote', 'prefix', 'suffix', 'text', 'reason'] as const

/** The file of a chapter's suggestions. */
export function suggestionsFile(c: Chapter) {
  const suggestions = c.suggestions.map(({ extra, at, ...s }) => ({
    ...extra,
    ...Object.fromEntries(Object.entries(s).filter(([, v]) => v !== '')),
    at: isoTime(at),
  }))
  return frontmatter(
    { chapter: c.id, suggestions },
    'Suggestions and notes waiting for the writer, kept by Takuri until accepted or rejected.\n',
  )
}

/** Reads the list in a suggestions file; an item that is not a suggestion is dropped with a warning. */
export function readSuggestions(value: unknown, what: string, warnings: string[]): Suggestion[] {
  const seen = new Set<string>()
  return objects(value, what, warnings).flatMap((item, i) => {
    const kind = KINDS.find((k) => k === item.kind)
    if (!kind) {
      warnings.push(`${what} item ${i} has no known kind and was ignored`)
      return []
    }
    const id = typeof item.id === 'string' && item.id && !seen.has(item.id) ? item.id : uid('sug')
    seen.add(id)
    const [quote, prefix, suffix, text, reason] = TEXT_KEYS.map((key) => str(item[key]))
    const extra = restOf(item, ['id', 'kind', 'at', ...TEXT_KEYS])
    const at = readTime(item.at, now())
    return [{ id, kind, quote, prefix, suffix, text, reason, at, ...(extra ? { extra } : {}) }]
  })
}
