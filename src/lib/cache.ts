// Memoised derived data. Project objects are immutable (immer), so an
// unchanged chapter keeps the same object between edits and its cached word
// count or mention list can be reused. Only the chapter being edited is
// recomputed.

import type { Chapter, Entity, Project } from './types'
import { countWords } from './util'

const words = new WeakMap<object, number>()

/** Word count of a chapter (or anything with a body), cached per object. */
export function wordsOf(c: { body: string }): number {
  let n = words.get(c)
  if (n === undefined) {
    n = countWords(c.body)
    words.set(c, n)
  }
  return n
}

const totals = new WeakMap<object, number>()
/** Total words across chapters, cached per chapters array. */
export function totalWords(chapters: readonly Chapter[]): number {
  let n = totals.get(chapters)
  if (n === undefined) {
    n = 0
    for (const c of chapters) n += wordsOf(c)
    totals.set(chapters, n)
  }
  return n
}

interface Matcher {
  re: RegExp | null
  byName: Map<string, Entity>
}
const matchers = new WeakMap<readonly Entity[], Matcher>()

/** Text made safe to put in a regular expression. */
export const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Finds any of the names as whole words, longest first, in any case; null when there are none. */
export function namesPattern(names: readonly string[]): RegExp | null {
  const parts = names.toSorted((a, b) => b.length - a.length).map(escapeRe)
  return parts.length ? new RegExp(`(?<![\\p{L}\\p{N}])(?:${parts.join('|')})(?![\\p{L}\\p{N}])`, 'giu') : null
}

/** One regular expression that finds any entity name or alias in a single pass. */
function entityMatcher(entities: readonly Entity[]): Matcher {
  let m = matchers.get(entities)
  if (m) return m
  const byName = new Map<string, Entity>()
  for (const e of entities) {
    for (const n of [e.name, ...e.aliases]) {
      const k = n.trim().toLowerCase()
      if (k.length > 2 && !byName.has(k)) byName.set(k, e)
    }
  }
  const re = namesPattern([...byName.keys()])
  m = { re, byName }
  matchers.set(entities, m)
  return m
}

/** Entities linked with [[...]] or named in a text, in order of first appearance. */
export function scanMentions(entities: readonly Entity[], text: string): Entity[] {
  const { re, byName } = entityMatcher(entities)
  const found = new Map<string, Entity>()
  for (const m of text.matchAll(/\[\[([^\]|#]+)(?:[|#][^\]]*)?\]\]/g)) {
    const k = m[1].trim().toLowerCase()
    const e =
      byName.get(k) ?? entities.find((x) => x.name.toLowerCase() === k || x.aliases.some((a) => a.toLowerCase() === k))
    if (e) found.set(e.id, e)
  }
  if (re) {
    re.lastIndex = 0
    for (const m of text.matchAll(re)) {
      const e = byName.get(m[0].toLowerCase())
      if (e && !found.has(e.id)) found.set(e.id, e)
    }
  }
  return [...found.values()]
}

const chapterMentions = new WeakMap<object, { entities: readonly Entity[]; result: Entity[] }>()

/** Mentions in a chapter, cached per chapter object and entity list. */
export function mentionsOf(p: Project, c: Chapter): Entity[] {
  const hit = chapterMentions.get(c)
  if (hit && hit.entities === p.entities) return hit.result
  const result = scanMentions(p.entities, c.body)
  chapterMentions.set(c, { entities: p.entities, result })
  return result
}
