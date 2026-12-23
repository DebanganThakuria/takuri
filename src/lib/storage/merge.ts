// Merging records changed outside Takuri into the open story.

import type { Draft } from 'immer'
import type { Project } from '../types'
import { now, uid } from '../util'
import { parseFrontmatter, type FileData } from './format/common'
import { recordKind } from './format/paths'
import type { ReadResult } from './format/read'

/** Replaces the touched records of `draft` with those read from disk; nothing else changes. */
export function applyRead(d: Draft<Project>, { project: merged, touched }: ReadResult) {
  for (const id of touched.chapters) {
    const c = merged.chapters.find((x) => x.id === id)
    if (!c) continue
    const i = d.chapters.findIndex((x) => x.id === id)
    if (i >= 0) d.chapters[i] = c
    else d.chapters.push(c)
  }
  // Only the suggestions: the chapter itself may have been typed in since it was read.
  for (const id of touched.suggestions) {
    const c = d.chapters.find((x) => x.id === id)
    if (c) c.suggestions = merged.chapters.find((x) => x.id === id)!.suggestions
  }
  for (const id of touched.entities) {
    const e = merged.entities.find((x) => x.id === id)
    if (!e) continue
    const i = d.entities.findIndex((x) => x.id === id)
    if (i >= 0) d.entities[i] = e
    else d.entities.push(e)
  }
  for (const k of touched.keys) (d as unknown as Record<string, unknown>)[k] = merged[k]
  for (const v of merged.volumes) if (!d.volumes.some((x) => x.id === v.id)) d.volumes.push(v)
  // Keep chapter positions gap-free inside each volume.
  for (const v of d.volumes) {
    d.chapters
      .filter((c) => c.volumeId === v.id)
      .toSorted((a, b) => a.order - b.order)
      .forEach((c, i) => (c.order = i))
  }
}

/** "chapter-one, sefa-marrow and 2 more": the files a merge came from, for a toast. */
export function describeChanges(paths: string[]) {
  const names = paths.map((c) =>
    c
      .split('/')
      .pop()!
      .replace(/\.(md|json)$/, ''),
  )
  return `${names.slice(0, 3).join(', ')}${names.length > 3 ? ` and ${names.length - 3} more` : ''}`
}

/**
 * A chapter file that changed outside Takuri while the writer had typed into it since the last save: the
 * writer's text stays in the chapter, and the other version is kept as a snapshot, so neither is lost.
 * `before` is what Takuri last read or wrote for each file.
 */
export function keepUnsavedText(
  r: ReadResult,
  current: Project,
  files: Map<string, FileData>,
  before: Map<string, string | undefined>,
) {
  for (const [path, text] of files) {
    const was = before.get(path)
    if (recordKind(path) !== 'chapter' || typeof text !== 'string' || was === undefined) continue
    const id = parseFrontmatter(text).data.id
    const ours = current.chapters.find((c) => c.id === id)
    const theirs = r.project.chapters.find((c) => c.id === id)
    if (!ours || !theirs) continue
    const typed = ours.body.trim() !== parseFrontmatter(was).body.trim()
    if (!typed || ours.body.trim() === theirs.body.trim()) continue
    theirs.snapshots = [
      { id: uid('snap'), at: now(), label: 'Changed outside Takuri', body: theirs.body },
      ...theirs.snapshots,
    ]
    theirs.body = ours.body
    r.warnings.push(
      `${path}, changed outside Takuri while you had unsaved edits; your text is kept and the other version is in the chapter's snapshots`,
    )
  }
}
