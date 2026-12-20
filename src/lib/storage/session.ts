// The library folder's life: first choice, reconnecting after a restart,
// reading the shelf from disk, moving browser-only stories in, and changing
// to another folder.

import type { ProjectMeta } from '../meta'
import { metaOf } from '../meta'
import { useStore } from '../store'
import { plural, uid } from '../util'
import { cacheIndex, cacheProject, cachedIndex, cachedProject, uncacheProject } from './cache'
import { parseFrontmatter, readTime } from './format/common'
import { STORY_FILE } from './format/paths'
import {
  folderSupported,
  hasPermission,
  loadLibraryHandle,
  pickDirectory,
  saveLibraryHandle,
  type DirHandle,
} from './handles'
import { copyStoryFolder, listStoryFolders } from './library'
import { library, resetLibrary } from './state'
import { createStory } from './stories'
import { StoryFolder, serial } from './sync'

/** Where Takuri stands with the library folder. */
export type StorageStatus = 'checking' | 'unsupported' | 'choose' | 'reconnect' | 'ready'

/** The id and save time in a story.md, read without loading the story. */
async function readHead(dir: FileSystemDirectoryHandle) {
  try {
    const text = await (await (await dir.getFileHandle(STORY_FILE)).getFile()).text()
    const { data } = parseFrontmatter(text)
    return typeof data.id === 'string' ? { id: data.id, updated: readTime(data.updated, 0) } : null
  } catch {
    return null
  }
}

/** One story folder as a shelf card. Reuses the cached card when story.md has not changed. */
async function scanFolder(root: DirHandle, name: string, cached: Map<string, ProjectMeta>) {
  const dir = await root.getDirectoryHandle(name)
  const head = await readHead(dir)
  const known = head ? cached.get(head.id) : undefined
  if (head && known && known.folder === name && known.updatedAt === head.updated && !library.folders.has(head.id))
    return known
  const state = new StoryFolder(dir)
  const base = head ? await cachedProject(head.id) : null
  const p = { ...(await state.read(base ?? undefined)).project }
  // Two folders with the same story (a copy made outside Takuri): the second becomes a story of its own.
  if (!p.id || library.folders.has(p.id)) p.id = uid('prj')
  library.states.set(name, state)
  await cacheProject(p)
  return metaOf(p, name)
}

/**
 * Reads the shelf from the library folder and caches it. Stories that were
 * only in this browser (from before Takuri saved to disk) are written into
 * the library, each in its own folder, and the writer is told.
 */
export async function refreshLibrary() {
  const root = library.root
  if (!root) return
  const cachedList = await cachedIndex()
  const cached = new Map(cachedList.map((m) => [m.id, m]))
  const metas: ProjectMeta[] = []
  library.folders.clear()
  await serial(async () => {
    for (const name of await listStoryFolders(root)) {
      try {
        const meta = await scanFolder(root, name, cached)
        library.folders.set(meta.id, name)
        metas.push({ ...meta, folder: name })
      } catch (err) {
        console.warn(`Could not read the story in ${name}`, err)
      }
    }
  })
  let moved = 0
  let failed = 0
  for (const m of cachedList) {
    if (library.folders.has(m.id)) continue
    // Was on disk, now gone: deleted outside Takuri, so it leaves the shelf too.
    if (m.folder) {
      await uncacheProject(m.id)
      continue
    }
    const p = await cachedProject(m.id)
    if (!p) continue
    try {
      metas.push(metaOf(p, await createStory(p)))
      moved++
    } catch (err) {
      console.warn(`Could not write ${m.title} to the library`, err)
      metas.push(m)
      failed++
    }
  }
  const shelf = metas.toSorted((a, b) => b.updatedAt - a.updatedAt)
  await cacheIndex(shelf)
  useStore.setState({ projects: shelf })
  const { toast } = useStore.getState()
  if (moved)
    toast(`Moved ${plural(moved, 'story', 'stories')} from this browser into your folder.`, { tone: 'success' })
  if (failed)
    toast(`Could not move ${plural(failed, 'story', 'stories')} into your folder. They stay in this browser for now.`, {
      tone: 'warn',
    })
}

/** Starts using `root` as the library and reads its shelf. */
async function openLibrary(root: DirHandle) {
  resetLibrary(root)
  useStore.setState({ storage: 'ready', libraryName: root.name })
  await refreshLibrary()
}

const setStatus = (storage: StorageStatus) => useStore.setState({ storage })

/** Finds the library folder chosen last time. Sets the storage status: unsupported, choose, reconnect or ready. */
export async function startLibrary() {
  if (!folderSupported()) return setStatus('unsupported')
  const h = await loadLibraryHandle().catch(() => null)
  if (!h) return setStatus('choose')
  useStore.setState({ libraryName: h.name })
  if (!(await hasPermission(h).catch(() => false))) {
    library.pending = h
    return setStatus('reconnect')
  }
  await openLibrary(h)
}

/** The first-run step: asks for the library folder and starts using it. False when cancelled. */
export async function chooseLibrary() {
  const h = await pickDirectory('takuri-library')
  if (!h) return false
  if (!(await hasPermission(h, true))) {
    useStore.getState().toast('Takuri needs permission to save in that folder.', { tone: 'warn' })
    return false
  }
  await saveLibraryHandle(h)
  await openLibrary(h)
  return true
}

/** Asks the browser for permission to the remembered library folder again (needs a click). */
export async function reconnectLibrary() {
  const h = library.root ?? library.pending ?? (await loadLibraryHandle())
  if (!h || !(await hasPermission(h, true))) return false
  if (library.root === h) return true
  await openLibrary(h)
  return true
}

/** Copies every story into a newly chosen folder and makes it the library. The old folder is left as it was. */
export async function changeLibrary() {
  const from = library.root
  const to = await pickDirectory('takuri-library')
  if (!from || !to) return false
  const { toast } = useStore.getState()
  if (await from.isSameEntry(to)) {
    toast('That is already your Takuri folder.')
    return false
  }
  if (!(await hasPermission(to, true))) {
    toast('Takuri needs permission to save in that folder.', { tone: 'warn' })
    return false
  }
  await useStore.getState().flush()
  const names = await serial(() => listStoryFolders(from))
  for (const name of names) await serial(() => copyStoryFolder(from, name, to))
  await saveLibraryHandle(to)
  await openLibrary(to)
  const open = useStore.getState().project?.id
  if (open) await useStore.getState().openProject(open)
  toast(`Copied ${plural(names.length, 'story', 'stories')} to ${to.name}. The old folder was left as it was.`, {
    tone: 'success',
  })
  return true
}
