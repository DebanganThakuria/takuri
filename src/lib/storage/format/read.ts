// Files -> Project. Reads format takuri/2, the older takuri.json index, and
// Markdown files without ids (made outside Takuri), which are given ids once.

import type { Project } from '../../types'
import { uid } from '../../util'
import { INDEX_FILE, LEGACY_INDEX_FILE, asText, parseFrontmatter, unreadableReason, type FileData } from './common'
import { applyLegacyIndex, legacyContents, legacyProject } from './legacy'
import { LOG_FILE, PLANTS_FILE, STORY_FILE, TIMELINE_FILE, recordKind } from './paths'
import { finish, readRecord, type ReadContext } from './records'
import { emptyProject } from './story'

/**
 * Records changed by a read: chapters and entities by id, the chapters whose suggestions were read, and other
 * top-level fields by name.
 */
export interface Touched {
  chapters: string[]
  suggestions: string[]
  entities: string[]
  keys: Set<keyof Project>
}

/** What a read produced. `adopted` lists files that had no id and were given one. */
export interface ReadResult {
  project: Project
  adopted: { path: string; id: string }[]
  touched: Touched
  /** The files were in format takuri/1 (a takuri.json index). */
  legacy: boolean
  /** Problems in files that were still read (a map file with a bad row, say), each naming its file. */
  warnings: string[]
  /** Files that could not be read at all (a map with broken front matter, say); a save must leave them alone. */
  unreadable: string[]
}

/** The files with one fixed path that are read as Markdown. */
const FIXED_FILES = new Set([STORY_FILE, LOG_FILE, TIMELINE_FILE, PLANTS_FILE])

/** Story file first, then the records others refer to, snapshots last. */
function rank(path: string) {
  if (path === STORY_FILE) return 0
  const kind = recordKind(path)
  return kind === 'world' ? 1 : kind === 'chapter' ? 2 : kind === 'entity' ? 3 : kind === 'snapshot' ? 5 : 4
}

/**
 * Builds a story from its files. With `base`, records are matched by id and
 * keep what the files do not carry. With `partial`, only the given files are
 * applied to `base` and everything else is kept as it is. `claims` says which file already holds each
 * record id, for a partial read that sees only some of the files.
 */
export async function readStory(
  raw: Map<string, FileData>,
  opts: { base?: Project; partial?: boolean; claims?: Map<string, string> } = {},
): Promise<ReadResult> {
  const { base } = opts
  const partial = !!(opts.partial && base)
  const index = raw.get(INDEX_FILE) ?? raw.get(LEGACY_INDEX_FILE)
  const hasStory = raw.has(STORY_FILE)
  const touched: Touched = { chapters: [], suggestions: [], entities: [], keys: new Set() }
  let p: Project
  if (partial) {
    p = {
      ...base!,
      chapters: base!.chapters.map((c) => ({ ...c })),
      entities: [...base!.entities],
      volumes: base!.volumes.map((v) => ({ ...v })),
    }
    if (index && !hasStory) await applyLegacyIndex(p, index, base!, touched.keys)
  } else if (hasStory) p = emptyProject(base)
  else if (index) p = await legacyProject(index, raw, base)
  else if (base) p = { ...base, chapters: [], entities: [], volumes: base.volumes.map((v) => ({ ...v })) }
  else throw new Error('No story.md found. Pick a story folder or a zip saved by Takuri.')

  const ctx: ReadContext = {
    p,
    raw,
    base,
    partial,
    fresh: hasStory && !partial,
    touched,
    adopted: [],
    claims: new Map(opts.claims),
    links: [],
    povs: [],
    warnings: [],
    unreadable: [],
    contents: !hasStory && index && !partial ? await legacyContents(index) : undefined,
  }
  const paths = [...raw.keys()]
    .filter((k) => k.endsWith('.md'))
    .toSorted((a, b) => rank(a) - rank(b) || (a < b ? -1 : 1))
  for (const path of paths) {
    const text = await asText(raw.get(path)!)
    const reason = recordKind(path) || FIXED_FILES.has(path) ? unreadableReason(text) : null
    if (reason) {
      ctx.unreadable.push(path)
      ctx.warnings.push(`${path}, ${reason}, so it was left untouched`)
      continue
    }
    const { data, body } = parseFrontmatter(text)
    await readRecord(ctx, path, data, body, text)
  }
  await finish(ctx)
  return {
    project: ctx.p,
    adopted: ctx.adopted,
    touched,
    legacy: !hasStory && !!index,
    warnings: ctx.warnings,
    unreadable: ctx.unreadable,
  }
}

/** Builds a story from its files (see `readStory`) and gives any new project a fresh id. */
export async function filesToProject(
  raw: Map<string, FileData>,
  base?: Project,
  opts: { partial?: boolean } = {},
): Promise<Project> {
  const { project } = await readStory(raw, { base, partial: opts.partial })
  project.id ||= uid('prj')
  return project
}
