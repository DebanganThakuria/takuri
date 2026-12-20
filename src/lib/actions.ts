import type { Draft } from 'immer'
import type {
  PowerSystem,
  Arc,
  Board,
  Chapter,
  Entity,
  EntityKind,
  Plant,
  Project,
  TimelineEvent,
  Volume,
} from './types'
import { onBeforeFlush, useStore } from './store'
import { newChapter, newEntity, newVolume } from './model'
import { SWATCHES, countWords, now, today, uid } from './util'
import { forgetEntity } from './atlas/tileMap'
import { scanMentions, wordsOf } from './cache'

export { KIND_META, chapterNumber, newChapter, newEntity, newVolume, orderedChapters } from './model'

const S = () => useStore.getState()

/** Add a codex entry of `kind` to the story and return it. */
export function addEntity(kind: EntityKind, name?: string, extra?: Partial<Entity>) {
  const e = newEntity(kind, name, extra)
  S().update((d) => {
    d.entities.push(e)
  })
  return e
}

/** Change fields of a codex entry; edits with the same `tag` merge into one undo step. */
export function patchEntity(id: string, patch: Partial<Entity>, tag?: string) {
  S().update(
    (d) => {
      const e = d.entities.find((x) => x.id === id)
      if (!e) return
      Object.assign(e, patch, { updatedAt: now() })
    },
    tag ?? `entity:${id}:${Object.keys(patch).join(',')}`,
  )
}

/** Delete a codex entry and take it off boards, events, maps, chapters and other entries; offers Undo. */
export function deleteEntity(id: string) {
  const e = S().project?.entities.find((x) => x.id === id)
  S().update((d) => {
    d.entities = d.entities.filter((x) => x.id !== id)
    for (const b of d.boards) {
      const gone = new Set(b.cards.filter((c) => c.ref.type === 'entity' && c.ref.id === id).map((c) => c.id))
      b.cards = b.cards.filter((c) => !gone.has(c.id))
      b.threads = b.threads.filter((t) => !gone.has(t.from) && !gone.has(t.to))
    }
    for (const ev of d.events) ev.entityIds = ev.entityIds.filter((x) => x !== id)
    for (const m of d.maps) {
      if (m.kind === 'tiles') {
        forgetEntity(m, id)
        continue
      }
      m.journeys = m.journeys.filter((j) => j.entityId !== id)
      for (const p of m.pins) if (p.locationId === id) p.locationId = undefined
    }
    for (const c of d.chapters) if (c.povId === id) c.povId = undefined
    for (const x of d.entities) if (x.parentId === id) x.parentId = undefined
  })
  if (e) undoToast(`Deleted ${e.name}`)
}

/** Show a toast that offers to undo the last change. */
export function undoToast(text: string) {
  S().toast(text, { action: { label: 'Undo', run: () => S().undo() } })
}

/** Add a chapter at the end of a volume (the last one by default) and return it. */
export function addChapter(volumeId?: string, title?: string) {
  const p = S().project!
  let vid = volumeId ?? p.volumes[p.volumes.length - 1]?.id
  let vol: Volume | undefined
  if (!vid) {
    vol = newVolume('Volume One', 0)
    vid = vol.id
  }
  const order = p.chapters.filter((c) => c.volumeId === vid).length
  const n = p.chapters.length + 1
  const ch = newChapter(vid, order, title ?? `Chapter ${n}`)
  S().update((d) => {
    if (vol) d.volumes.push(vol)
    d.chapters.push(ch)
  })
  return ch
}

/** Add a volume after the last one and return it. */
export function addVolume(title?: string) {
  const p = S().project!
  const v = newVolume(title ?? `Volume ${p.volumes.length + 1}`, p.volumes.length)
  S().update((d) => {
    d.volumes.push(v)
  })
  return v
}

/** Change fields of a chapter; edits with the same `tag` merge into one undo step. */
export function patchChapter(id: string, patch: Partial<Chapter>, tag?: string) {
  S().update(
    (d) => {
      const c = d.chapters.find((x) => x.id === id)
      if (!c) return
      Object.assign(c, patch, { updatedAt: now() })
    },
    tag ?? `chapter:${id}:${Object.keys(patch).join(',')}`,
  )
}

// Words written today are counted once per pause in typing, not on every
// keystroke: counting a long chapter on each key is what made typing slow.
let logBase: { id: string; words: number } | null = null
let logTimer: ReturnType<typeof setTimeout> | undefined

/** Set a chapter's text. Cheap enough to call on every keystroke. */
export function setChapterBody(id: string, body: string) {
  const st = S()
  const chapters = st.project?.chapters
  const i = chapters ? chapters.findIndex((x) => x.id === id) : -1
  if (!chapters || i < 0 || chapters[i].body === body) return
  if (logBase && logBase.id !== id) flushWordLog()
  logBase ??= { id, words: wordsOf(chapters[i]) }
  st.update((d) => {
    const c = d.chapters[i]
    c.body = body
    c.updatedAt = now()
  }, `body:${id}`)
  if (logTimer) clearTimeout(logTimer)
  logTimer = setTimeout(flushWordLog, 1200)
}

onBeforeFlush(() => flushWordLog())

/** Add words written since the last pause to today's total. */
export function flushWordLog() {
  if (logTimer) clearTimeout(logTimer)
  logTimer = undefined
  const base = logBase
  logBase = null
  if (!base) return
  const c = S().project?.chapters.find((x) => x.id === base.id)
  if (!c) return
  const n = wordsOf(c)
  const delta = n - base.words
  if (delta <= 0 && !(c.status === 'idea' && n > 50)) return
  // Not an undo step of its own: undoing the typing restores the old total too.
  S().update(
    (d) => {
      if (delta > 0) {
        const k = today()
        d.writingLog[k] = (d.writingLog[k] ?? 0) + delta
      }
      const x = d.chapters.find((y) => y.id === base.id)
      if (x && x.status === 'idea' && n > 50) x.status = 'draft'
    },
    undefined,
    { history: false },
  )
}

/** Delete a chapter and clear its board cards, events and plants; offers Undo. */
export function deleteChapter(id: string) {
  const c = S().project?.chapters.find((x) => x.id === id)
  S().update((d) => {
    d.chapters = d.chapters.filter((x) => x.id !== id)
    for (const b of d.boards) {
      const gone = new Set(b.cards.filter((x) => x.ref.type === 'chapter' && x.ref.id === id).map((x) => x.id))
      b.cards = b.cards.filter((x) => !gone.has(x.id))
      b.threads = b.threads.filter((t) => !gone.has(t.from) && !gone.has(t.to))
    }
    for (const ev of d.events) if (ev.chapterId === id) ev.chapterId = undefined
    for (const pl of d.plants) {
      if (pl.plantedIn === id) pl.plantedIn = undefined
      if (pl.paidIn === id) pl.paidIn = undefined
    }
  })
  if (c) undoToast(`Deleted ${c.title}`)
}

/** Save a snapshot of a chapter's text that the writer can restore later. */
export function takeSnapshot(id: string, label?: string) {
  S().update((d) => {
    const c = d.chapters.find((x) => x.id === id)
    if (!c) return
    if (c.snapshots[0]?.body === c.body) return
    c.snapshots.unshift({ id: uid('snap'), at: now(), label: label ?? `${countWords(c.body)} words`, body: c.body })
    c.snapshots = c.snapshots.slice(0, 40)
  })
}

/** A new, empty board. */
export function newBoard(name: string): Board {
  return { id: uid('brd'), name, cards: [], threads: [] }
}

/** A new timeline event on a lane, not yet added to the story. */
export function newEvent(laneId: string, start: number, title = 'New event'): TimelineEvent {
  return { id: uid('ev'), title, summary: '', start, laneId, entityIds: [] }
}

/** A new story arc with no beats, not yet added to the story. */
export function newArc(name: string, color: string): Arc {
  return { id: uid('arc'), name, color, summary: '', beats: [] }
}

/** A new plant (a setup waiting for its payoff), not yet added to the story. */
export function newPlant(title: string): Plant {
  return { id: uid('pl'), title, note: '', importance: 'major' }
}

/** Find an entity by name or alias, case-insensitive. Used by [[wiki links]]. */
export function findEntityByName(p: Project, name: string): Entity | undefined {
  const n = name.trim().toLowerCase()
  return p.entities.find((e) => e.name.toLowerCase() === n || e.aliases.some((a) => a.toLowerCase() === n))
}

/** Entities linked or named in a text (one pass over the text). */
export function mentionsIn(p: Project, text: string): Entity[] {
  return scanMentions(p.entities, text)
}

/** A new story with one volume, one chapter, one board and one timeline lane. */
export function blankProject(title: string): Project {
  const t = now()
  const vol = newVolume('Volume One', 0)
  const ch = newChapter(vol.id, 0, 'Chapter 1')
  return {
    id: uid('prj'),
    title,
    subtitle: '',
    author: '',
    genre: 'Fantasy',
    synopsis: '',
    createdAt: t,
    updatedAt: t,
    dailyGoal: 1500,
    writingLog: {},
    volumes: [vol],
    chapters: [ch],
    entities: [],
    boards: [newBoard('Plot board')],
    lanes: [{ id: uid('lane'), name: 'Main plot', color: '#E8875B' }],
    events: [],
    maps: [],
    arcs: [],
    plants: [],
    powerSystems: [],
    calendar: { unit: 'Year', eras: [] },
  }
}

/** A power system with the default stats and tiers. */
export function defaultPowerSystem(): PowerSystem {
  const names = ['Initiate', 'Adept', 'Expert', 'Master', 'Grandmaster', 'Legend']
  return {
    id: uid('ps'),
    name: 'Power levels',
    stats: ['Strength', 'Skill', 'Will'],
    tiers: names.map((n, i) => ({ id: uid('t'), name: n, color: SWATCHES[i % SWATCHES.length], description: '' })),
  }
}

/** Gives every progress entry on a character of system `sysId` the tier number `to` returns for its old one. */
function remapTiers(d: Draft<Project>, sysId: string, to: (tier: number) => number | undefined) {
  for (const e of d.entities)
    if (e.powerSystemId === sysId)
      for (const step of e.progression) if (step.tier !== undefined) step.tier = to(step.tier)
}

/** Removes tier `at` of a power system; progress entries at that tier lose it and later tiers move down. */
export function removeTier(d: Draft<Project>, sysId: string, at: number) {
  d.powerSystems.find((s) => s.id === sysId)?.tiers.splice(at, 1)
  remapTiers(d, sysId, (t) => (t === at ? undefined : t > at ? t - 1 : t))
}

/** Moves tier `from` of a power system to position `to`; progress entries keep pointing at the same tiers. */
export function moveTier(d: Draft<Project>, sysId: string, from: number, to: number) {
  const tiers = d.powerSystems.find((s) => s.id === sysId)?.tiers
  if (!tiers) return
  tiers.splice(to, 0, ...tiers.splice(from, 1))
  const lo = Math.min(from, to)
  const hi = Math.max(from, to)
  remapTiers(d, sysId, (t) => (t === from ? to : t >= lo && t <= hi ? t + (from < to ? -1 : 1) : t))
}

/** The ways a new story can start. */
export type StoryTemplate = 'blank' | 'serial' | 'acts'

/** An unticked outline beat. */
const beat = (title: string) => ({ id: uid('b'), title, note: '', done: false })

/** A new story, optionally scaffolded for a web serial or a three-act novel. */
export function templateProject(kind: StoryTemplate, title: string): Project {
  const p = blankProject(title)
  if (kind === 'serial') {
    p.genre = 'Web serial'
    p.dailyGoal = 2000
    p.volumes[0].title = 'Arc One'
    p.chapters = []
    const start = new Date()
    for (let i = 0; i < 3; i++) {
      const c = newChapter(p.volumes[0].id, i, `Chapter ${i + 1}`)
      const d = new Date(start)
      d.setDate(start.getDate() + 1 + i * 2)
      c.releaseDate = d.toISOString().slice(0, 10)
      p.chapters.push(c)
    }
    p.powerSystems = [defaultPowerSystem()]
    p.lanes.push({ id: uid('lane'), name: 'Protagonist', color: '#D9616B' })
    p.arcs = [
      {
        ...newArc('Arc One', '#E8875B'),
        summary: 'The first arc of the serial.',
        beats: ['Hook', 'Inciting incident', 'First breakthrough', 'Arc climax', 'Cliffhanger'].map(beat),
      },
    ]
  } else if (kind === 'acts') {
    p.genre = 'Novel'
    p.volumes = ['Act I', 'Act II', 'Act III'].map((t, i) => newVolume(t, i))
    p.chapters = p.volumes.map((v, i) => newChapter(v.id, 0, `Chapter ${i + 1}`))
    p.arcs = [
      {
        ...newArc('Main plot', '#E8875B'),
        summary: 'The spine of the story.',
        beats: [
          'Opening image',
          'Inciting incident',
          'First plot point',
          'Midpoint',
          'All is lost',
          'Climax',
          'Resolution',
        ].map(beat),
      },
    ]
  }
  return p
}
