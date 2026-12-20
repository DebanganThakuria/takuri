// The library folder: one subfolder per story, named after its title, and a
// .trash folder that deleted stories are moved into.

import { slugify } from '../util'
import { INDEX_FILE, LEGACY_INDEX_FILE } from './format/common'
import { STORY_FILE } from './format/paths'
import { copyDir, entries, fileExists, hasFile, names, removeFile, writeFile } from './fs'
import type { DirHandle } from './handles'

/** Where deleted stories go, inside the library folder. */
const TRASH_DIR = '.trash'

/** `name`, or name-2, name-3... whichever `taken` does not hold (ignoring case, as macOS and Windows do). */
export function unusedName(name: string, taken: Set<string>) {
  const lower = new Set([...taken].map((t) => t.toLowerCase()))
  let out = name
  for (let n = 2; lower.has(out.toLowerCase()); n++) out = `${name}-${n}`
  return out
}

/** A folder name for `title` that no entry in `taken` uses yet: the slug, then slug-2, slug-3... */
export function uniqueSlug(title: string, taken: Set<string>) {
  return unusedName(slugify(title), taken)
}

const two = (n: number) => String(n).padStart(2, '0')

/** A moment as `yyyy-mm-dd-hhmm` in local time, for trash folder names. */
const trashStamp = (at: Date) =>
  `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}-${two(at.getHours())}${two(at.getMinutes())}`

/** The folder a deleted story is moved to: `<slug>-<yyyy-mm-dd-hhmm>` in local time. */
export function trashName(slug: string, at: Date) {
  return `${slug}-${trashStamp(at)}`
}

/**
 * Moves one file of a story to `<story>/.trash/<yyyy-mm-dd-hhmm>/<its path>`, byte for byte: written there first,
 * removed from its place only after. A file already trashed under that name in the same minute gets a `-2` folder.
 */
export async function trashStoryFile(story: FileSystemDirectoryHandle, path: string, file: Blob, at = new Date()) {
  let folder = `${TRASH_DIR}/${trashStamp(at)}`
  for (let n = 2; await fileExists(story, `${folder}/${path}`); n++) folder = `${TRASH_DIR}/${trashStamp(at)}-${n}`
  await writeFile(story, `${folder}/${path}`, file)
  await removeFile(story, path)
}

/** Whether a folder holds a story: story.md, or the index of an older version. */
async function isStoryFolder(dir: FileSystemDirectoryHandle) {
  return (await hasFile(dir, STORY_FILE)) || (await hasFile(dir, INDEX_FILE)) || (await hasFile(dir, LEGACY_INDEX_FILE))
}

/** The story folders in the library, by name. Hidden folders (such as .trash) are skipped. */
export async function listStoryFolders(root: DirHandle) {
  const out: string[] = []
  for await (const h of entries(root)) {
    if (h.kind !== 'directory' || h.name.startsWith('.')) continue
    if (await isStoryFolder(h as FileSystemDirectoryHandle)) out.push(h.name)
  }
  return out.toSorted()
}

/** Makes a new, empty story folder named after `title` and returns its name. */
export async function createStoryFolder(root: DirHandle, title: string) {
  const name = uniqueSlug(title, await names(root))
  await root.getDirectoryHandle(name, { create: true })
  return name
}

/**
 * Moves a story folder into `.trash/<slug>-<date>/`. The browser cannot move
 * folders, so the files are copied first and the original removed only after.
 * Returns the path of the copy.
 */
export async function moveToTrash(root: DirHandle, folder: string, at = new Date()) {
  const src = await root.getDirectoryHandle(folder)
  const trash = await root.getDirectoryHandle(TRASH_DIR, { create: true })
  const name = unusedName(trashName(folder, at), await names(trash))
  await copyDir(src, await trash.getDirectoryHandle(name, { create: true }))
  await root.removeEntry(folder, { recursive: true })
  return `${TRASH_DIR}/${name}`
}

/** Copies a story folder into another library, under a name not yet used there. */
export async function copyStoryFolder(from: DirHandle, folder: string, to: DirHandle) {
  const name = unusedName(folder, await names(to))
  await copyDir(await from.getDirectoryHandle(folder), await to.getDirectoryHandle(name, { create: true }))
  return name
}
