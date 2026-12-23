import { create } from 'zustand'
import { produce, type Draft } from 'immer'
import type { Project, Settings } from './types'
import { adoptStrays } from './model'
import { changesNothing, compose, diff, reapply, revert, type Change, type Conflict } from './changes'
import { debounce, now, uid } from './util'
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
  /** A new toast takes the place of any other of its group. */
  group?: 'assistant'
}

/** One change the assistant made to the open story, which can be taken back. */
export interface AssistantEntry {
  id: string
  at: number
  /** What it did, in a few words ("Added Ilsa Venn"). */
  summary: string
  change: Change
  reverted: boolean
}

/** The outcome of reverting an assistant change. */
interface Reverted {
  ok: boolean
  /** What stands in the way; when `ok`, what a forced revert still had to leave in place. */
  conflicts: Conflict[]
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
  /** The writer's undo and redo steps. */
  past: Change[]
  future: Change[]
  /** The assistant's changes to the open story, newest first. */
  activity: AssistantEntry[]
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
  /** Changes the story for the assistant, outside the writer's undo history. Null when `fn` changed nothing. */
  applyAssistant: (fn: (d: Draft<Project>) => void, summary: string) => AssistantEntry | null
  /** Takes one assistant change back. With conflicts nothing changes unless `force` is set. */
  revertAssistant: (id: string, opts?: { force?: boolean }) => Reverted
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
const ACTIVITY_LIMIT = 200

/** The story marked as changed now. */
const touched = (p: Project) =>
  produce(p, (d) => {
    d.updatedAt = now()
  })

/**
 * The first of `steps` (next one first) that still changes the story when applied, with the story it gives and
 * the steps after it. Steps overtaken by later changes are passed over, so undo and redo never seem stuck.
 */
function nextStep(project: Project, steps: Change[], apply: typeof reapply) {
  for (const [i, step] of steps.entries()) {
    const value = adoptStrays(apply(project, step).value)
    if (!changesNothing(diff(project, value))) return { step, value, rest: steps.slice(i + 1) }
  }
  return null
}

/** Reverts an assistant change whatever was done since, saying so when something still had to stay. */
export function revertAnyway(id: string) {
  const st = useStore.getState()
  if (st.revertAssistant(id, { force: true }).conflicts.length)
    st.toast('Reverted, but what you wrote or built on it is kept.')
}

/** Reverts an assistant change from its toast, asking before it overwrites anything done since. */
function revertFromToast(id: string) {
  const st = useStore.getState()
  if (st.revertAssistant(id).conflicts.length)
    st.toast('You have changed some of that since.', {
      tone: 'warn',
      action: { label: 'Revert anyway', run: () => revertAnyway(id) },
    })
}

/** The app's store: the open story, settings, undo history, assistant changes, save state and toasts. */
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
  activity: [],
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
    const next = touched(changed)
    const last = past.at(-1)
    if (opts?.history === false) {
      // Part of the step before it, so undoing that step takes this back too.
      const merged = last && compose(last, project, next)
      set({ project: next, past: merged ? [...past.slice(0, -1), merged] : past, saveState: 'dirty' })
      saveSoon()
      return
    }
    // Coalesce rapid edits with the same tag (typing) into a single undo step; `untimed` has no time limit (a paint stroke).
    const coalesce = tag && tag === lastTag && (opts?.untimed || now() - lastTagAt < 1500)
    const merged = coalesce && last ? compose(last, project, next) : undefined
    set({
      project: next,
      past: merged ? [...past.slice(0, -1), merged] : [...past.slice(-HISTORY_LIMIT), diff(project, next)],
      future: [],
      lastTag: tag ?? null,
      lastTagAt: now(),
      saveState: 'dirty',
    })
    saveSoon()
  },

  undo() {
    const { past, project, future } = get()
    if (!project) return
    const found = nextStep(project, past.toReversed(), revert)
    if (!found) return set({ past: [] })
    set({
      project: found.value,
      past: found.rest.toReversed(),
      future: [found.step, ...future],
      lastTag: null,
      saveState: 'dirty',
    })
    saveSoon()
  },

  redo() {
    const { past, project, future } = get()
    if (!project) return
    const found = nextStep(project, future, reapply)
    if (!found) return set({ future: [] })
    set({
      project: found.value,
      past: [...past, found.step],
      future: found.rest,
      lastTag: null,
      saveState: 'dirty',
    })
    saveSoon()
  },

  applyAssistant(fn, summary) {
    const { project, activity } = get()
    if (!project) return null
    const changed = produce(project, fn)
    if (changed === project || changesNothing(diff(project, changed))) return null
    const next = touched(changed)
    const entry = { id: uid('act'), at: now(), summary, change: diff(project, next), reverted: false }
    set({ project: next, activity: [entry, ...activity].slice(0, ACTIVITY_LIMIT), saveState: 'dirty' })
    saveSoon()
    const action = { label: 'Revert', run: () => revertFromToast(entry.id) }
    get().toast(summary, { tone: 'success', group: 'assistant', action })
    return entry
  },

  revertAssistant(id, opts) {
    const { project, activity } = get()
    const entry = activity.find((x) => x.id === id && !x.reverted)
    if (!project || !entry) return { ok: false, conflicts: [] }
    const { value, conflicts } = revert(project, entry.change, opts)
    if (conflicts.length && !opts?.force) return { ok: false, conflicts }
    set({
      project: touched(adoptStrays(value)),
      activity: activity.map((x) => (x === entry ? { ...x, reverted: true } : x)),
      saveState: 'dirty',
    })
    saveSoon()
    return { ok: true, conflicts }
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
    set({
      project: migrate(loaded.project),
      past: [],
      future: [],
      activity: [],
      saveState: dirty ? 'dirty' : 'saved',
    })
    watchStory(id)
    warnToast(loaded.warnings)
    if (dirty) saveSoon()
  },

  closeProject() {
    void get().flush()
    unwatchStory()
    localStorage.removeItem(LAST_KEY)
    set({ project: null, past: [], future: [], activity: [] })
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
      set({ project: null, past: [], future: [], activity: [], saveState: 'saved', saveProblem: null })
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
    const staying = opts?.group ? get().toasts.filter((t) => t.group !== opts.group) : get().toasts
    set({ toasts: [...staying, { id, text, ...opts }] })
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
