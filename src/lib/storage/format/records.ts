// Reading one file of a story into the project being built. Each kind of file
// updates its part of the project; links by name are resolved at the end.

import type { Chapter, ChapterStatus, Entity, EntityKind, Project } from '../../types'
import { ENTITY_KINDS } from '../../types'
import { newChapter, newEntity, orderedChapters } from '../../model'
import { now, pickColor, uid } from '../../util'
import { fileToDataURL, list, readTime, str, type FileData } from './common'
import { historyFromFront } from './history'
import { entryCalled, linked, named, titled } from './links'
import type { Touched } from './read'
import { DIR_KIND, LOG_FILE, PLANTS_FILE, STORY_FILE, TIMELINE_FILE, recordKind, suggestionsKey } from './paths'
import { mapFileKind, readTileMap } from './mapRecord'
import { readStoryFile, withIds } from './story'
import { readSuggestions } from './suggestions'

/** State shared by the readers of one call to `readStory`. */
export interface ReadContext {
  p: Project
  raw: Map<string, FileData>
  base?: Project
  partial: boolean
  /** A full read of format takuri/2: collections come only from files. */
  fresh: boolean
  touched: Touched
  adopted: { path: string; id: string }[]
  /** The file that holds each record id, so a second file with the same id is not read as a second record. */
  claims: Map<string, string>
  links: { e: Entity; data: Record<string, unknown> }[]
  povs: { c: Chapter; name: string; id: unknown }[]
  contents?: Record<string, unknown>
  /** Problems found in files that were still read, each naming its file; shown to the person once. */
  warnings: string[]
  /** Files that could not be read at all; they are kept out of the story and never written or removed. */
  unreadable: string[]
}

const STATUSES: ChapterStatus[] = ['idea', 'outline', 'draft', 'revised', 'final']

/** Makes ids with a prefix, for records adopted from files without one. */
const make = (prefix: string) => () => uid(prefix)

/** An image referenced from front matter: loaded when present, `keep` when the path is set but not in these files. */
async function image(ctx: ReadContext, v: unknown, keep: string | undefined) {
  if (typeof v !== 'string' || !v) return undefined
  const f = ctx.raw.get(v)
  return f ? fileToDataURL(v, f) : keep
}

/** Replaces the record with the same id, or adds it. */
function upsert<T extends { id: string }>(items: T[], item: T) {
  const at = items.findIndex((x) => x.id === item.id)
  return at >= 0 ? items.map((x, i) => (i === at ? item : x)) : [...items, item]
}

/** The record's id from front matter, or a new one (and the file is noted as adopted). */
function idFor(ctx: ReadContext, path: string, data: Record<string, unknown>, newId: () => string) {
  if (typeof data.id === 'string' && data.id) return data.id
  const id = newId()
  ctx.adopted.push({ path, id })
  return id
}

function readChapter(ctx: ReadContext, path: string, data: Record<string, unknown>, body: string) {
  const { p } = ctx
  const name = path.split('/')[1]
  const id = typeof data.id === 'string' && data.id ? data.id : undefined
  const prev = id ? (p.chapters.find((c) => c.id === id) ?? ctx.base?.chapters.find((c) => c.id === id)) : undefined
  let volTitle = typeof data.volume === 'string' ? data.volume : undefined
  const fileVol = Number(name.match(/^(\d+)-/)?.[1] ?? 1) - 1
  const numbered = p.volumes.find((v) => v.order === fileVol)
  // A title two volumes share is settled by the id beside it, else by the number in the file name.
  const shared = volTitle ? p.volumes.filter((v) => v.title === volTitle) : []
  let vol = volTitle
    ? (shared.find((v) => v.id === data.volume_id) ?? shared.find((v) => v === numbered) ?? shared[0])
    : numbered
  if (!vol) {
    volTitle ??= `Volume ${fileVol + 1}`
    vol = { id: uid('vol'), title: volTitle, order: p.volumes.length }
    p.volumes.push(vol)
    ctx.touched.keys.add('volumes')
  }
  const c: Chapter = prev ? { ...prev } : newChapter(vol.id, 0)
  c.id = id ?? idFor(ctx, path, data, () => c.id)
  c.volumeId = vol.id
  c.title = str(
    data.title,
    name
      .replace(/^\d+-\d+-/, '')
      .replace(/\.md$/, '')
      .replace(/-/g, ' '),
  )
  const fileOrder = Number(name.match(/^\d+-(\d+)-/)?.[1] ?? 0)
  c.order = (typeof data.order === 'number' ? data.order : fileOrder || 999) - 1
  if (typeof data.status === 'string' && STATUSES.includes(data.status as ChapterStatus))
    c.status = data.status as ChapterStatus
  c.synopsis = str(data.synopsis, c.synopsis ?? '')
  c.wordGoal = data.word_goal ? Number(data.word_goal) : undefined
  c.releaseDate = data.release ? String(data.release) : undefined
  c.povId = undefined
  const changed = !prev || prev.body.trim() !== body.trim()
  if (changed) c.body = body
  const updated = readTime(data.updated, NaN)
  c.createdAt = readTime(data.created, c.createdAt)
  if (!Number.isFinite(updated)) c.updatedAt = changed ? now() : c.updatedAt
  else c.updatedAt = prev && changed && updated <= prev.updatedAt ? now() : updated
  c.snapshots = ctx.fresh ? [] : (c.snapshots ?? [])
  c.suggestions = ctx.fresh ? [] : (c.suggestions ?? [])
  if (typeof data.pov === 'string') ctx.povs.push({ c, name: data.pov, id: data.pov_id })
  ctx.touched.chapters.push(c.id)
  p.chapters = upsert(p.chapters, c)
}

function readEntity(ctx: ReadContext, path: string, data: Record<string, unknown>, body: string) {
  const { p } = ctx
  const parts = path.split('/')
  const kind = DIR_KIND[parts[1]]
  const id = typeof data.id === 'string' && data.id ? data.id : undefined
  const prev = id ? (p.entities.find((e) => e.id === id) ?? ctx.base?.entities.find((e) => e.id === id)) : undefined
  const name = str(data.name, parts[2].replace(/\.md$/, '').replace(/-/g, ' '))
  const e: Entity = prev ? { ...prev } : newEntity(kind, name)
  e.id = id ?? idFor(ctx, path, data, () => e.id)
  e.kind = ENTITY_KINDS.includes(data.kind as EntityKind) ? (data.kind as EntityKind) : kind
  e.name = name
  e.aliases = list<unknown>(data.aliases).map(String)
  e.summary = str(data.summary)
  e.role = data.role ? String(data.role) : undefined
  if (typeof data.status === 'string') e.status = data.status as Entity['status']
  else if (prev) e.status = undefined
  e.tags = list<unknown>(data.tags).map(String)
  e.color = typeof data.color === 'string' ? data.color : e.color || pickColor(name)
  e.fields =
    data.facts && typeof data.facts === 'object'
      ? Object.entries(data.facts as Record<string, unknown>).map(([key, value]) => ({ key, value: str(value) }))
      : []
  if (!prev || prev.body.trim() !== body.trim()) e.body = body
  e.progression ??= []
  e.history ??= []
  e.createdAt = readTime(data.created, e.createdAt)
  e.updatedAt = readTime(data.updated, now())
  ctx.links.push({ e, data })
  ctx.touched.entities.push(e.id)
  p.entities = upsert(p.entities, e)
}

function readSnapshot(ctx: ReadContext, path: string, data: Record<string, unknown>, body: string) {
  const chapterId = str(data.chapter, path.split('/')[1])
  const c = ctx.p.chapters.find((x) => x.id === chapterId)
  if (!c) return
  const snap = {
    id: idFor(ctx, path, data, () => uid('snap')),
    at: readTime(data.at, now()),
    label: str(data.label),
    body,
  }
  c.snapshots = upsert(c.snapshots ?? [], snap).toSorted((a, b) => b.at - a.at)
  if (!ctx.touched.chapters.includes(c.id)) ctx.touched.chapters.push(c.id)
}

/**
 * A chapter's suggestions file. One whose chapter is not in the story, or whose chapter another file already
 * covers, is left alone rather than lost.
 */
function readSuggestionsFile(ctx: ReadContext, path: string, data: Record<string, unknown>) {
  const chapterId = str(data.chapter, path.split('/')[1].replace(/\.md$/, ''))
  const c = ctx.p.chapters.find((x) => x.id === chapterId)
  const owner = ctx.claims.get(suggestionsKey(chapterId))
  const problem = !c
    ? 'its chapter is not in this story'
    : owner && owner !== path
      ? `it is for the same chapter as ${owner}`
      : null
  if (problem) {
    ctx.unreadable.push(path)
    return void ctx.warnings.push(`${path}, ${problem}, so it was left untouched`)
  }
  ctx.claims.set(suggestionsKey(chapterId), path)
  c!.suggestions = readSuggestions(data.suggestions, `${path}, suggestions`, ctx.warnings)
  ctx.touched.suggestions.push(chapterId)
}

/** Why a record file must be left alone: its id is held by another file, or by a record of another kind. */
function clashWith(ctx: ReadContext, kind: string, path: string, id: unknown) {
  if (typeof id !== 'string' || !id) return null
  const owner = ctx.claims.get(id)
  if (owner && owner !== path) return `it has the same id as ${owner}`
  if (
    (kind === 'entity' && ctx.p.chapters.some((c) => c.id === id)) ||
    (kind === 'chapter' && ctx.p.entities.some((e) => e.id === id))
  )
    return 'its id belongs to a record of another kind, so it is probably in the wrong folder'
  ctx.claims.set(id, path)
  return null
}

/** Applies one Markdown file of a story folder to the project being read. */
export async function readRecord(
  ctx: ReadContext,
  path: string,
  data: Record<string, unknown>,
  body: string,
  text = '',
) {
  const { p, touched } = ctx
  const kind = recordKind(path)
  const clash = kind && kind !== 'snapshot' ? clashWith(ctx, kind, path, data.id) : null
  if (clash) {
    ctx.unreadable.push(path)
    return void ctx.warnings.push(`${path}, ${clash}, so it was left untouched`)
  }
  if (path === STORY_FILE) return readStoryFile(ctx, data, body)
  if (path === LOG_FILE) {
    p.writingLog = data.days && typeof data.days === 'object' ? (data.days as Record<string, number>) : {}
    return void touched.keys.add('writingLog')
  }
  if (path === TIMELINE_FILE) {
    p.lanes = withIds(list(data.lanes), 'lane', { color: '#E8875B', name: 'Row' })
    p.events = withIds(list(data.events), 'ev', { title: 'Event', summary: '', start: 0, entityIds: [] })
    touched.keys.add('lanes').add('events')
    return
  }
  if (path === PLANTS_FILE) {
    p.plants = withIds(list(data.plants), 'pl', { title: 'Plant', note: '', importance: 'major' })
    return void touched.keys.add('plants')
  }
  if (kind === 'chapter') return readChapter(ctx, path, data, body)
  if (kind === 'entity') return readEntity(ctx, path, data, body)
  if (kind === 'snapshot') return readSnapshot(ctx, path, data, body)
  if (kind === 'suggestions') return readSuggestionsFile(ctx, path, data)
  if (kind === 'board') {
    const id = idFor(ctx, path, data, make('brd'))
    const b = { ...data, id, name: str(data.name, 'Board'), cards: list(data.cards), threads: list(data.threads) }
    p.boards = upsert(p.boards, b as Project['boards'][number])
    return void touched.keys.add('boards')
  }
  if (kind === 'arc') {
    const id = idFor(ctx, path, data, make('arc'))
    const beats = withIds(list(data.beats), 'beat', { title: 'Beat', note: '', done: false })
    const a = { ...data, id, name: str(data.name, 'Arc'), color: str(data.color, '#E8875B'), summary: body, beats }
    p.arcs = upsert(p.arcs, a as Project['arcs'][number])
    return void touched.keys.add('arcs')
  }
  const mapKind = kind === 'map' ? mapFileKind(text, data) : null
  if (mapKind === 'unreadable') {
    ctx.unreadable.push(path)
    return void ctx.warnings.push(`${path}, this map file could not be read and was left untouched`)
  }
  if (mapKind === 'tiles') {
    const { map, warnings } = readTileMap(text)
    ctx.warnings.push(...warnings.map((w) => `${path}, ${w}`))
    if (!map) return void ctx.unreadable.push(path)
    map.id = idFor(ctx, path, data, make('map'))
    p.maps = upsert(p.maps, map)
    return void touched.keys.add('maps')
  }
  if (kind === 'map') {
    const id = idFor(ctx, path, data, make('map'))
    const base = ctx.base?.maps.find((m) => m.id === id)
    const keep = base?.kind === 'image' ? base.image : undefined
    const m = {
      ...data,
      kind: 'image',
      id,
      name: str(data.name, 'Map'),
      pins: list(data.pins),
      journeys: list(data.journeys),
    }
    p.maps = upsert(p.maps, { ...m, image: await image(ctx, data.image, keep) } as Project['maps'][number])
    return void touched.keys.add('maps')
  }
  if (kind === 'world') {
    const id = idFor(ctx, path, data, make('ps'))
    const s = { ...data, id, name: str(data.name, 'Power system'), tiers: list(data.tiers), stats: list(data.stats) }
    p.powerSystems = upsert(p.powerSystems, s as Project['powerSystems'][number])
    return void touched.keys.add('powerSystems')
  }
}

/** The entries a list of member names stands for, each id beside the list used once. */
function membersOf(p: Project, names: unknown[], beside: unknown) {
  const ids = new Set(list<unknown>(beside))
  return names.flatMap((name) => {
    if (typeof name !== 'string') return []
    const id = p.entities.find((x) => ids.has(x.id) && entryCalled(x, name))?.id
    ids.delete(id)
    return linked(p.entities, name, id, entryCalled)?.id ?? []
  })
}

/** Resolves links by name, loads entity images, orders records, and tidies chapter positions. */
export async function finish(ctx: ReadContext) {
  const { p } = ctx
  if (!ctx.partial && ctx.contents) sortByContents(p, ctx.contents)
  const chapters = orderedChapters(p)
  for (const { e, data } of ctx.links) {
    const keep = ctx.base?.entities.find((x) => x.id === e.id)?.image
    e.image = await image(ctx, data.image, keep)
    e.parentId = linked(p.entities, data.parent, data.parent_id, entryCalled)?.id
    e.memberIds = Array.isArray(data.members) ? membersOf(p, data.members, data.member_ids) : undefined
    const sys = linked(p.powerSystems, data.power_system, data.power_system_id, named)
    e.powerSystemId = sys?.id
    e.progression = list<Record<string, unknown>>(data.progression).map((step, i) => {
      const tier = linked(sys?.tiers ?? [], step.tier, step.tier_id, named)
      return {
        id: str(step.id) || e.progression[i]?.id || uid('pr'),
        chapterId: linked(chapters, step.chapter, step.chapter_id, titled)?.id,
        label: step.label ? String(step.label) : undefined,
        tier: tier && sys!.tiers.indexOf(tier),
        stats: (step.stats as Record<string, number>) ?? {},
        note: step.note ? String(step.note) : undefined,
      }
    })
    e.history = historyFromFront(data.history, p, `The history of ${e.name}`, ctx.warnings)
  }
  for (const { c, name, id } of ctx.povs) c.povId = linked(p.entities, name, id, entryCalled)?.id
  for (const v of p.volumes) {
    p.chapters
      .filter((c) => c.volumeId === v.id)
      .toSorted((a, b) => a.order - b.order)
      .forEach((c, i) => (c.order = i))
  }
}

/** Puts records in the order story.md lists them; records it does not list go last. */
function sortByContents(p: Project, contents: Record<string, unknown>) {
  const sort = <T extends { id: string }>(items: T[], key: string) => {
    const ids = list<string>(contents[key])
    const at = (id: string) => {
      const i = ids.indexOf(id)
      return i < 0 ? ids.length : i
    }
    return items.toSorted((a, b) => at(a.id) - at(b.id))
  }
  p.chapters = sort(p.chapters, 'chapters')
  p.entities = sort(p.entities, 'codex')
  p.boards = sort(p.boards, 'boards')
  p.arcs = sort(p.arcs, 'arcs')
  p.maps = sort(p.maps, 'maps')
  p.powerSystems = sort(p.powerSystems, 'world')
}
