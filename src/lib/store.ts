import { create } from 'zustand'
import { produce, type Draft } from 'immer'
import type { Project, Settings } from './types'
import { debounce, now } from './util'
import { metaOf, type ProjectMeta } from './meta'
import { loadSettings, storeSettings } from './settings'
import { migrate, migrateSkein } from './migrate'
import { cacheIndex, cacheProject, cachedIndex, uncacheProject, withMeta } from './storage/cache'
import { describeSaveError, type SaveProblem } from './storage/errors'
import type { StorageStatus } from './storage/session'
import { startLibrary } from './storage/session'
import {
  createStory,
  folderOf,
  loadStory,
  saveStory,
  trashStory,
  unwatchStory,
  warnToast,
  watchStory,
} from './storage/stories'

export { metaOf, excerptOf, type ProjectMeta } from './meta'
export { DEFAULT_SETTINGS, loadSettings } from './settings'

type SaveState = 'saved' | 'saving' | 'dirty' | 'error'

interface Toast {
  id: number
  text: string
  tone?: 'info' | 'success' | 'warn'
  action?: { label: string; run: () => void }
}

interface State {
  ready: boolean
  /** Where Takuri stands with the library folder; stories open only when it is 'ready'. */
  storage: StorageStatus
  /** Name of the library folder, once known. */
  libraryName: string | null
  projects: ProjectMeta[]
  project: Project | null
  settings: Settings
  saveState: SaveState
  /** Why the last save failed, and the fix to offer. */
  saveProblem: SaveProblem | null
  /** When the open story first had changes not yet on disk. */
  unsavedSince: number | null
  past: Project[]
  future: Project[]
  lastTag: string | null
  lastTagAt: number
  toasts: Toast[]
  paletteOpen: boolean
  focusMode: boolean
}

interface Actions {
  init: () => Promise<void>
  update: (fn: (d: Draft<Project>) => void, tag?: string, opts?: { history?: boolean; untimed?: boolean }) => void
  undo: () => void
  redo: () => void
  openProject: (id: string) => Promise<void>
  closeProject: () => void
  addProject: (p: Project) => Promise<void>
  deleteProject: (id: string) => Promise<void>
  setSettings: (patch: Partial<Settings>) => void
  toast: (text: string, opts?: Omit<Toast, 'id' | 'text'>) => void
  dismissToast: (id: number) => void
  setPalette: (open: boolean) => void
  setFocusMode: (on: boolean) => void
  flush: () => Promise<void>
}

const LAST_KEY = 'takuri:last'

let toastSeq = 1
let beforeFlush: (() => void) | null = null
/** Run before every flush to disk (used to settle the word log). */
export function onBeforeFlush(f: () => void) {
  beforeFlush = f
}
const HISTORY_LIMIT = 80

/** The app's store: the open story, settings, undo history, save state and toasts. */
export const useStore = create<State & Actions>((set, get) => ({
  ready: false,
  storage: 'checking',
  libraryName: null,
  projects: [],
  project: null,
  settings: loadSettings(),
  saveState: 'saved',
  saveProblem: null,
  unsavedSince: null,
  past: [],
  future: [],
  lastTag: null,
  lastTagAt: 0,
  toasts: [],
  paletteOpen: false,
  focusMode: false,

  async init() {
    await migrateSkein()
    set({ settings: loadSettings(), projects: (await cachedIndex()).filter((m) => m.folder) })
    await startLibrary()
    await openLastStory()
    set({ ready: true })
  },

  update(fn, tag, opts) {
    const { project, lastTag, lastTagAt, past } = get()
    if (!project) return
    const changed = produce(project, fn)
    if (changed === project) return
    const next = produce(changed, (d) => {
      d.updatedAt = now()
    })
    if (opts?.history === false) {
      set({ project: next, saveState: 'dirty' })
      saveSoon()
      return
    }
    // Coalesce rapid edits with the same tag (typing) into a single undo step; `untimed` has no time limit (a paint stroke).
    const coalesce = tag && tag === lastTag && (opts?.untimed || now() - lastTagAt < 1500)
    set({
      project: next,
      past: coalesce ? past : [...past.slice(-HISTORY_LIMIT), project],
      future: [],
      lastTag: tag ?? null,
      lastTagAt: now(),
      saveState: 'dirty',
    })
    saveSoon()
  },

  undo() {
    const { past, project, future } = get()
    if (!past.length || !project) return
    const prev = past[past.length - 1]
    set({ project: prev, past: past.slice(0, -1), future: [project, ...future], lastTag: null, saveState: 'dirty' })
    saveSoon()
  },

  redo() {
    const { past, project, future } = get()
    if (!future.length || !project) return
    const [next, ...rest] = future
    set({ project: next, past: [...past, project], future: rest, lastTag: null, saveState: 'dirty' })
    saveSoon()
  },

  async openProject(id) {
    await get().flush()
    const loaded = await loadStory(id)
    if (!loaded) {
      get().toast('That story could not be found in your Takuri folder.', { tone: 'warn' })
      return
    }
    localStorage.setItem(LAST_KEY, id)
    const dirty = loaded.dirty
    set({ project: migrate(loaded.project), past: [], future: [], saveState: dirty ? 'dirty' : 'saved' })
    watchStory(id)
    warnToast(loaded.warnings)
    if (dirty) saveSoon()
  },

  closeProject() {
    void get().flush()
    unwatchStory()
    localStorage.removeItem(LAST_KEY)
    set({ project: null, past: [], future: [] })
  },

  async addProject(p) {
    const folder = await createStory(p)
    const projects = withMeta(get().projects, metaOf(p, folder))
    await cacheIndex(projects)
    set({ projects })
  },

  async deleteProject(id) {
    if (get().project?.id === id) {
      // Drop pending saves first, or a late save would bring the story back.
      saveNow.flush()
      if (saving) await saving
      unwatchStory()
      localStorage.removeItem(LAST_KEY)
      set({ project: null, past: [], future: [], saveState: 'saved', saveProblem: null })
    }
    await trashStory(id)
    await uncacheProject(id)
    const projects = get().projects.filter((p) => p.id !== id)
    await cacheIndex(projects)
    set({ projects })
  },

  setSettings(patch) {
    const settings = { ...get().settings, ...patch }
    storeSettings(settings)
    set({ settings })
  },

  toast(text, opts) {
    const id = toastSeq++
    set({ toasts: [...get().toasts, { id, text, ...opts }] })
    setTimeout(() => get().dismissToast(id), opts?.action ? 7000 : 3800)
  },
  dismissToast(id) {
    set({ toasts: get().toasts.filter((t) => t.id !== id) })
  },
  setPalette(open) {
    set({ paletteOpen: open })
  },
  setFocusMode(on) {
    set({ focusMode: on })
  },

  async flush() {
    beforeFlush?.()
    saveNow.flush()
    await persist()
  },
}))

let saving: Promise<void> | null = null
let retry: ReturnType<typeof setTimeout> | undefined

/** Saves the open story: to the browser cache first, then to its folder on disk. */
async function persist() {
  for (let pending = saving; pending; pending = saving) await pending
  const { project, saveState } = useStore.getState()
  if (!project || saveState === 'saved') return
  clearTimeout(retry)
  useStore.setState({ saveState: 'saving' })
  saving = (async () => {
    try {
      await cacheProject(project)
      const folder = await saveStory(project)
      const projects = withMeta(useStore.getState().projects, metaOf(project, folder ?? folderOf(project.id)))
      await cacheIndex(projects)
      const stillSame = useStore.getState().project === project
      useStore.setState({ projects, saveState: stillSame ? 'saved' : 'dirty', saveProblem: null })
      if (!stillSame) saveSoon()
    } catch (err) {
      console.warn('Saving to disk failed; the change is kept in the browser and retried', err)
      useStore.setState({ saveState: 'error', saveProblem: describeSaveError(err) })
      retry = setTimeout(() => void persist(), 5000)
    } finally {
      saving = null
    }
  })()
  await saving
}

/** Opens the story that was open when Takuri was last closed, once the library is ready. */
export async function openLastStory() {
  const st = useStore.getState()
  const last = localStorage.getItem(LAST_KEY)
  if (st.storage === 'ready' && !st.project && last && st.projects.some((p) => p.id === last))
    await st.openProject(last)
}

/** Tries a failed save again now. */
export function retrySave() {
  return persist()
}

const saveNow = debounce(() => void persist(), 700)
function saveSoon() {
  saveNow()
}

// Remember when changes first went unsaved, so the indicator can warn after a while.
useStore.subscribe((s, prev) => {
  if (s.saveState === prev.saveState) return
  if (s.saveState === 'saved') useStore.setState({ unsavedSince: null })
  else if (s.unsavedSince === null) useStore.setState({ unsavedSince: now() })
})

if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', (e) => {
    const st = useStore.getState()
    if (!st.project || st.saveState === 'saved') return
    void st.flush()
    // Ask before leaving: the change is in the cache but not yet on disk.
    e.preventDefault()
  })
  window.addEventListener('pagehide', () => void useStore.getState().flush())
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void useStore.getState().flush()
  })
}
