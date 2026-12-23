// One story folder on disk. Remembers what Takuri last read or wrote there, so
// a save never overwrites or deletes a file another program changed since,
// and so changes made outside Takuri can be found and merged.

import type { Project } from '../types'
import { INDEX_FILE, LEGACY_INDEX_FILE, parseFrontmatter, type FileData } from './format/common'
import { GENERATED_FILES, recordKind, recordPaths } from './format/paths'
import { keepUnsavedText } from './merge'
import { readStory, type ReadResult } from './format/read'
import { projectToFiles } from './format/write'
import { readTree, removeFile, writeFile } from './fs'
import { trashStoryFile } from './library'

const isText = (path: string) => path.endsWith('.md') || path.endsWith('.json')

let chain: Promise<unknown> = Promise.resolve()
/** Runs disk work one job at a time, so a poll never interleaves with a save. */
export function serial<T>(fn: () => Promise<T>): Promise<T> {
  const run = chain.then(fn, fn)
  chain = run.catch(() => undefined)
  return run
}

/** Reads every file of a folder: text for Markdown and JSON, files for the rest. */
export async function readFiles(dir: FileSystemDirectoryHandle) {
  const tree = await readTree(dir)
  const raw = new Map<string, FileData>()
  for (const [path, f] of tree) raw.set(path, isText(path) ? await f.text() : f)
  return { tree, raw }
}

/** What a save did: files written, files left alone because they changed outside Takuri, and files it must not overwrite. */
interface WriteResult {
  written: number
  conflicts: string[]
  /** Files Takuri could not read; the story's own data for them is not saved until they are fixed or removed. */
  blocked: string[]
}

/** A story's folder and what Takuri knows about the files in it. */
export class StoryFolder {
  /** Text Takuri last read from or wrote to each file. */
  private readonly known = new Map<string, string>()
  /** Modification time of each file when Takuri last read or wrote it. */
  private readonly mtimes = new Map<string, number>()
  /** Files without an id that were read and given one; removed once written under their own name. */
  private readonly adopted = new Map<string, string>()
  /** Files that could not be read; never written over or removed. */
  private unreadable = new Set<string>()

  readonly dir: FileSystemDirectoryHandle

  constructor(dir: FileSystemDirectoryHandle) {
    this.dir = dir
  }

  /** Reads the whole story. Files that had no id are tidied up by the next `write`. */
  async read(base?: Project): Promise<ReadResult> {
    const { tree, raw } = await readFiles(this.dir)
    this.known.clear()
    this.mtimes.clear()
    for (const [path, f] of tree) {
      this.mtimes.set(path, f.lastModified)
      const text = raw.get(path)
      if (typeof text === 'string') this.known.set(path, text)
    }
    const result = await readStory(raw, { base })
    this.unreadable = new Set(result.unreadable)
    for (const a of result.adopted) this.adopted.set(a.path, a.id)
    return result
  }

  /**
   * Writes the story. Unchanged files are skipped. With `force`, every file is
   * written and outside changes are not checked (only for a new, empty folder).
   */
  async write(p: Project, force = false): Promise<WriteResult> {
    const files = projectToFiles(p, this.unreadable)
    const pathOf = recordPaths(p, this.unreadable)
    const tree = await readTree(this.dir)
    const outside = (path: string) => {
      const f = tree.get(path)
      const seen = this.mtimes.get(path)
      return !!f && (seen === undefined || f.lastModified > seen)
    }
    const result: WriteResult = { written: 0, conflicts: [], blocked: [] }
    for (const [path, data] of files) {
      if (this.unreadable.has(path)) {
        result.blocked.push(path)
        continue
      }
      if (typeof data === 'string') {
        if (!force && tree.has(path) && this.known.get(path) === data && !outside(path)) continue
        // Generated files are always rewritten; anything else changed outside is read first, never overwritten.
        if (!force && outside(path) && !GENERATED_FILES.has(path)) {
          result.conflicts.push(path)
          continue
        }
      } else if (!force && tree.get(path)?.size === data.size) continue
      this.mtimes.set(path, await writeFile(this.dir, path, data))
      if (typeof data === 'string') this.known.set(path, data)
      result.written++
    }
    // Files of records renamed or deleted in Takuri, and originals of adopted files. A deleted record's file
    // goes to the story's .trash; a renamed or adopted one was already rewritten under its new name.
    for (const [path, file] of tree) {
      if (files.has(path) || !recordKind(path) || outside(path) || this.unreadable.has(path)) continue
      const { data } = parseFrontmatter(await file.text())
      const adopted = this.adopted.get(path)
      let stale: boolean
      let deleted: boolean
      if (recordKind(path) === 'suggestions') {
        // None are left, or the chapter they were for has gone; only the latter deletes anything.
        stale = true
        deleted = !p.chapters.some((c) => c.id === data.chapter)
      } else {
        stale = typeof data.id === 'string' ? pathOf.get(data.id) !== path : !!adopted && pathOf.has(adopted)
        deleted = typeof data.id === 'string' && !pathOf.has(data.id)
      }
      if (!stale) continue
      if (deleted) {
        await trashStoryFile(this.dir, path, file)
        this.mtimes.delete(path)
        this.known.delete(path)
      } else await this.remove(path)
    }
    for (const [path, id] of this.adopted) if (pathOf.has(id)) this.adopted.delete(path)
    // An older index goes only once every file of the new format is safely written.
    if (!result.conflicts.length && !result.blocked.length)
      for (const path of [INDEX_FILE, LEGACY_INDEX_FILE]) if (tree.has(path) && !outside(path)) await this.remove(path)
    return result
  }

  private async remove(path: string) {
    await removeFile(this.dir, path)
    this.mtimes.delete(path)
    this.known.delete(path)
  }

  /** Files changed by another program since Takuri last read or wrote them. */
  async changes(current: Project): Promise<string[]> {
    const tree = await readTree(this.dir)
    const changed: string[] = []
    let expected: Map<string, FileData> | null = null
    for (const [path, f] of tree) {
      if (!(path.endsWith('.md') || path === INDEX_FILE || path === LEGACY_INDEX_FILE) || GENERATED_FILES.has(path))
        continue
      const seen = this.mtimes.get(path)
      if (seen !== undefined && f.lastModified <= seen) continue
      const text = await f.text()
      this.mtimes.set(path, f.lastModified)
      let before = this.known.get(path)
      if (before === undefined) {
        expected ??= projectToFiles(current)
        const e = expected.get(path)
        before = typeof e === 'string' ? e : undefined
      }
      if (before !== text) changed.push(path)
      else this.known.set(path, text)
    }
    return changed
  }

  /** Reads the given changed files and merges them into a copy of `current`. */
  async readChanged(paths: string[], current: Project): Promise<ReadResult> {
    const tree = await readTree(this.dir)
    const raw = new Map<string, FileData>()
    const before = new Map<string, string | undefined>()
    for (const path of paths) {
      const f = tree.get(path)
      if (!f) continue
      const text = await f.text()
      raw.set(path, text)
      before.set(path, this.known.get(path))
      this.known.set(path, text)
      this.mtimes.set(path, f.lastModified)
    }
    const claims = new Map<string, string>()
    for (const [id, path] of recordPaths(current, this.unreadable)) if (tree.has(path)) claims.set(id, path)
    const result = await readStory(raw, { base: current, partial: true, claims })
    keepUnsavedText(result, current, raw, before)
    for (const path of paths) this.unreadable.delete(path)
    for (const path of result.unreadable) this.unreadable.add(path)
    for (const a of result.adopted) this.adopted.set(a.path, a.id)
    return result
  }
}
