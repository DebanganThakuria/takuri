import { produce, type Draft } from 'immer'
import type { Edit } from './anchor'
import { reapply, revert } from './changes'
import type { PowerSystem, Arc, Board, Chapter, Entity, EntityKind, Plant, Project, TimelineEvent } from './types'
import { onBeforeFlush, useStore } from './store'
import { newChapter, newEntity, newLane, newVolume } from './model'
import { SWATCHES, countWords, now, today, uid } from './util'
import { forgetEntity } from './atlas/tileMap'
import { scanMentions, wordsOf } from './cache'
import { resolve, restore, setBody, type Resolution } from './suggestions'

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
  S().update((d) => removeEntity(d, id))
  if (e) undoToast(`Deleted ${e.name}`)
}

/** Takes a codex entry out of a draft, with every reference to it. */
export function removeEntity(d: Draft<Project>, id: string) {
  d.entities = d.entities.filter((x) => x.id !== id)
  for (const b of d.boards)
    removeBoardCards(
      b,
      b.cards.filter((c) => c.ref.type === 'entity' && c.ref.id === id).map((c) => c.id),
    )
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
  for (const x of d.entities) {
    if (x.parentId === id) x.parentId = undefined
    if (x.memberIds?.includes(id)) x.memberIds = x.memberIds.filter((m) => m !== id)
  }
}

/** Takes cards off a board in a draft, cutting their threads. */
export function removeBoardCards(b: Draft<Board>, cardIds: readonly string[]) {
  const gone = new Set(cardIds)
  b.cards = b.cards.filter((c) => !gone.has(c.id))
  b.threads = b.threads.filter((t) => !gone.has(t.from) && !gone.has(t.to))
}

/** Takes a timeline lane and its events out of a draft. */
export function removeLane(d: Draft<Project>, id: string) {
  d.lanes = d.lanes.filter((l) => l.id !== id)
  d.events = d.events.filter((e) => e.laneId !== id)
}

/** Show a toast that offers to undo the last change. */
export function undoToast(text: string) {
  S().toast(text, { action: { label: 'Undo', run: () => S().undo() } })
}

/** Add a chapter at the end of a volume (the last one by default) and return it. */
export function addChapter(volumeId?: string, title?: string) {
  let id = ''
  S().update((d) => void (id = appendChapter(d, volumeId, title).id))
  return S().project!.chapters.find((c) => c.id === id)!
}

/** Adds an empty chapter to a draft, at the end of a volume (the last one by default, made if there is none). */
export function appendChapter(d: Draft<Project>, volumeId?: string, title?: string) {
  const vid = volumeId ?? d.volumes[d.volumes.length - 1]?.id ?? appendVolume(d, 'Volume One').id
  // After the last one, which after a deletion is further on than the count.
  const order = Math.max(-1, ...d.chapters.filter((c) => c.volumeId === vid).map((c) => c.order)) + 1
  const chapter = newChapter(vid, order, title ?? `Chapter ${d.chapters.length + 1}`)
  d.chapters.push(chapter)
  return chapter
}

/** Add a volume after the last one and return it. */
export function addVolume(title?: string) {
  let id = ''
  S().update((d) => void (id = appendVolume(d, title).id))
  return S().project!.volumes.find((v) => v.id === id)!
}

/** Adds a volume to a draft, after the last one. */
export function appendVolume(d: Draft<Project>, title?: string) {
  const volume = newVolume(title ?? `Volume ${d.volumes.length + 1}`, d.volumes.length)
  d.volumes.push(volume)
  return volume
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
    setBody(c, body)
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

/** Where a chapter can be put: next to another one, or at the end of a volume. */
export type ChapterSpot = { chapterId: string; side: 'before' | 'after' } | { volumeId: string }

/** Moves a chapter in a draft and renumbers the volumes it touches. Does nothing if the chapter or its spot is gone. */
export function moveChapter(d: Draft<Project>, id: string, spot: ChapterSpot) {
  const moving = d.chapters.find((c) => c.id === id)
  const beside = 'chapterId' in spot ? d.chapters.find((c) => c.id === spot.chapterId) : undefined
  const volumeId = 'volumeId' in spot ? spot.volumeId : beside?.volumeId
  if (!moving || moving === beside || !d.volumes.some((v) => v.id === volumeId)) return
  const others = (vid: string) =>
    d.chapters.filter((c) => c.volumeId === vid && c !== moving).toSorted((a, b) => a.order - b.order)

  others(moving.volumeId).forEach((c, i) => (c.order = i))
  const list = others(volumeId!)
  const at = beside && 'side' in spot ? list.indexOf(beside) + (spot.side === 'after' ? 1 : 0) : list.length
  list.splice(at, 0, moving)
  moving.volumeId = volumeId!
  list.forEach((c, i) => (c.order = i))
}

/** Delete a chapter and clear its board cards, events and plants; offers Undo. */
export function deleteChapter(id: string) {
  const c = S().project?.chapters.find((x) => x.id === id)
  S().update((d) => removeChapter(d, id))
  if (c) undoToast(`Deleted ${c.title}`)
}

/** Takes a chapter out of a draft, with every reference to it. */
export function removeChapter(d: Draft<Project>, id: string) {
  d.chapters = d.chapters.filter((x) => x.id !== id)
  for (const b of d.boards)
    removeBoardCards(
      b,
      b.cards.filter((x) => x.ref.type === 'chapter' && x.ref.id === id).map((x) => x.id),
    )
  for (const ev of d.events) if (ev.chapterId === id) ev.chapterId = undefined
  for (const pl of d.plants) {
    if (pl.plantedIn === id) pl.plantedIn = undefined
    if (pl.paidIn === id) pl.paidIn = undefined
  }
}

/** Save a snapshot of a chapter's text that the writer can restore later. */
export function takeSnapshot(id: string, label?: string) {
  S().update((d) => {
    const c = d.chapters.find((x) => x.id === id)
    if (c) addSnapshot(c, label)
  })
}

/** Saves a chapter's text in a draft, unless the newest snapshot already holds it. */
function addSnapshot(c: Draft<Chapter>, label?: string) {
  if (c.snapshots[0]?.body === c.body) return
  c.snapshots.unshift({ id: uid('snap'), at: now(), label: label ?? `${countWords(c.body)} words`, body: c.body })
  c.snapshots = c.snapshots.slice(0, 40)
}

/** What the writer did about suggestions: the text afterwards, and what left the chapter or came back. */
export interface Review {
  body: string
  /** Exactly what changed in the text, when that is known. */
  edits?: Edit[]
  resolved?: Resolution
  /** Set when a resolution is being undone. */
  restored?: Resolution
  /** Takes a snapshot of the text first, under this label. */
  snapshot?: string
}

function writeReview(c: Draft<Chapter>, { body, edits, resolved, restored, snapshot }: Review) {
  if (snapshot) addSnapshot(c, snapshot)
  if (resolved) resolve(c, resolved, body, edits)
  if (restored) restore(c, restored, body)
  c.updatedAt = now()
}

/** Accepts or rejects suggestions, as one undo step of the writer's. */
export function reviewChapter(chapterId: string, review: Review) {
  // Words the assistant proposed are not words the writer wrote today.
  flushWordLog()
  S().update((d) => {
    const c = d.chapters.find((x) => x.id === chapterId)
    if (c) writeReview(c, review)
  })
}

/** Whether two chapters read the same and hold the same suggestions. */
const reviewedAlike = (a: Chapter, b: Chapter) =>
  a.body === b.body &&
  a.title === b.title &&
  a.synopsis === b.synopsis &&
  a.suggestions.length === b.suggestions.length &&
  a.suggestions.every((s) => b.suggestions.some((x) => x.id === s.id))

/**
 * Follows the editor's own undo or redo of a review. When the writer's last step (or next redo) gives just
 * that, it is that step which is undone (or redone), so both histories stay as one.
 */
export function followReview(chapterId: string, review: Review) {
  const { project, past, future, undo, redo } = S()
  const c = project?.chapters.find((x) => x.id === chapterId)
  if (!project || !c) return
  const wanted = produce(c, (d) => writeReview(d, review))
  const gives = (result: Project) => {
    const x = result.chapters.find((y) => y.id === chapterId)
    return !!x && reviewedAlike(x, wanted)
  }
  const last = past.at(-1)
  if (last && gives(revert(project, last).value)) undo()
  else if (future[0] && gives(reapply(project, future[0]).value)) redo()
  else reviewChapter(chapterId, review)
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
    lanes: [newLane('Main plot', '#E8875B')],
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
    p.lanes.push(newLane('Protagonist', '#D9616B'))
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
