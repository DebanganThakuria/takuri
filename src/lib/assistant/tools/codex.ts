// The codex: reading entries and their mentions, and creating and changing entries, progression and power
// systems.

import type { Draft } from 'immer'
import { relationsOf } from '../../ai'
import { findEntityByName } from '../../actions'
import { mentionsOf, namesPattern } from '../../cache'
import { newEntity, orderedChapters } from '../../model'
import { isTracked } from '../../tracking'
import type { Entity, EntityKind, PowerSystem, ProgressEntry, Project } from '../../types'
import { now, SWATCHES, uid } from '../../util'
import { page, textPage } from '../page'
import { applyChange, assignGiven, find, ToolError, type Handler } from '../tool'
import { excerptAt } from './story'
import { historyRows } from './tracking'

const ENTRIES_PER_PAGE = 100
const NOTES_PER_PAGE = 8000
const CHAPTERS_PER_PAGE = 30
const EXCERPTS_PER_CHAPTER = 3

const findEntry = (p: Project, id: string) => find(p.entities, id, 'codex entry', 'list_entries')

/** An id with the name it stands for. */
const named = (p: Project, id: string) => ({ entryId: id, name: p.entities.find((e) => e.id === id)?.name })

function listEntries({ kind, query, cursor }: { kind?: EntityKind; query?: string; cursor?: string }, p: Project) {
  const q = query?.toLowerCase()
  const rows = p.entities
    .filter(
      (e) =>
        (!kind || e.kind === kind) &&
        (!q || [e.name, e.summary, ...e.aliases, ...e.tags].some((s) => s.toLowerCase().includes(q))),
    )
    .toSorted((a, b) => a.name.localeCompare(b.name))
    .map((e) => ({
      entryId: e.id,
      kind: e.kind,
      name: e.name,
      aliases: e.aliases,
      summary: e.summary,
      role: e.role,
      status: e.status,
    }))
  const { items, ...rest } = page(rows, cursor, ENTRIES_PER_PAGE)
  return { entries: items, ...rest }
}

function getEntry({ entryId, cursor }: { entryId: string; cursor?: string }, p: Project) {
  const e = findEntry(p, entryId)
  const system = p.powerSystems.find((s) => s.id === e.powerSystemId)
  const notes = textPage(e.body, cursor, NOTES_PER_PAGE)
  return {
    entryId: e.id,
    kind: e.kind,
    name: e.name,
    aliases: e.aliases,
    summary: e.summary,
    role: e.role,
    status: e.status,
    tags: e.tags,
    color: e.color,
    facts: e.fields,
    parent: e.parentId ? named(p, e.parentId) : undefined,
    inside: p.entities.filter((x) => x.parentId === e.id).map((x) => named(p, x.id)),
    members: e.memberIds?.map((id) => named(p, id)),
    powerSystem: system && { powerSystemId: system.id, name: system.name },
    progression: e.progression.map((step) => ({
      progressId: step.id,
      chapterId: step.chapterId,
      chapter: p.chapters.find((c) => c.id === step.chapterId)?.title,
      label: step.label,
      tier: step.tier,
      tierName: step.tier === undefined ? undefined : system?.tiers[step.tier]?.name,
      stats: step.stats,
      note: step.note,
    })),
    history: isTracked(e) ? historyRows(p, e) : undefined,
    relationships: relationsOf(p, e.id).map(({ label, name, from }) => ({
      from: from ? e.name : name,
      label,
      to: from ? name : e.name,
    })),
    notes: notes.text,
    nextCursor: notes.nextCursor,
  }
}

function findMentions({ entryId, cursor }: { entryId: string; cursor?: string }, p: Project) {
  const e = findEntry(p, entryId)
  // Very short names match too much to be looked for in prose; a [[link]] still counts.
  const pattern = namesPattern([e.name, ...e.aliases].map((n) => n.trim()).filter((n) => n.length > 2))
  const rows = orderedChapters(p).flatMap((c, i) => {
    if (!mentionsOf(p, c).some((x) => x.id === e.id)) return []
    const found = pattern ? [...c.body.matchAll(pattern)] : []
    const excerpts = found.slice(0, EXCERPTS_PER_CHAPTER).map((m) => excerptAt(c.body, m.index, m[0].length))
    return [{ chapterId: c.id, number: i + 1, title: c.title, count: found.length, excerpts }]
  })
  const { items, ...rest } = page(rows, cursor, CHAPTERS_PER_PAGE)
  return { chapters: items, ...rest }
}

interface EntryInput {
  entryId?: string
  kind?: EntityKind
  name?: string
  aliases?: string[]
  summary?: string
  notes?: string
  appendNotes?: string
  role?: string
  status?: Entity['status']
  tags?: string[]
  facts?: { key: string; value: string }[]
  parentId?: string
  memberIds?: string[]
  powerSystemId?: string
  color?: string
}

/** Refuses a name or alias another entry already answers to. */
function checkNames(p: Project, names: string[], self?: string) {
  for (const name of names) {
    const other = findEntityByName(p, name)
    if (other && other.id !== self)
      throw new ToolError(
        `The entry ${other.name} (id "${other.id}") already answers to "${name.trim()}". Change that entry instead, or choose another name.`,
      )
  }
}

/** Refuses a parent that is not a location, or that would put the entry inside itself. */
function checkParent(p: Project, parentId: string, self?: string) {
  const parent = findEntry(p, parentId)
  if (parent.kind !== 'location')
    throw new ToolError(`${parent.name} is a ${parent.kind}; a parent must be a location.`)
  for (let at: Entity | undefined = parent; at; at = p.entities.find((e) => e.id === at!.parentId))
    if (at.id === self) throw new ToolError(`${parent.name} is this entry or inside it, so it cannot be the parent.`)
}

function checkEntry(p: Project, input: EntryInput, kind: EntityKind, self?: string) {
  if (input.notes !== undefined && input.appendNotes !== undefined)
    throw new ToolError('Give notes (replace) or appendNotes (add), not both.')
  checkNames(p, [...(input.name ? [input.name] : []), ...(input.aliases ?? [])], self)
  if (kind !== 'character' && [input.role, input.status, input.powerSystemId].some((v) => v !== undefined))
    throw new ToolError(`role, status and powerSystemId are for characters; this entry is a ${kind}.`)
  if (input.memberIds && kind !== 'faction') throw new ToolError(`Only a faction has members; this entry is a ${kind}.`)
  for (const id of input.memberIds ?? []) findEntry(p, id)
  if (input.parentId) checkParent(p, input.parentId, self)
  if (input.powerSystemId) find(p.powerSystems, input.powerSystemId, 'power system', 'get_story')
}

/** Sets or removes (empty value) facts by key. */
function setFacts(e: Draft<Entity>, facts: { key: string; value: string }[]) {
  for (const { key, value } of facts) {
    const at = e.fields.findIndex((f) => f.key.toLowerCase() === key.toLowerCase())
    if (!value) {
      if (at >= 0) e.fields.splice(at, 1)
    } else if (at >= 0) e.fields[at].value = value
    else e.fields.push({ key, value })
  }
}

function writeEntry(e: Draft<Entity>, input: EntryInput) {
  const { name, summary, notes, appendNotes, role, status, color } = input
  // A list an agent sends may repeat itself; the codex never does.
  const [aliases, tags, memberIds] = [input.aliases, input.tags, input.memberIds].map((l) => l && [...new Set(l)])
  assignGiven<Entity>(e, { name, aliases, summary, body: notes, role, status, tags, color, memberIds })
  if (appendNotes) e.body = e.body.trim() ? `${e.body.trimEnd()}\n\n${appendNotes}` : appendNotes
  if (input.facts) setFacts(e, input.facts)
  if (input.parentId !== undefined) e.parentId = input.parentId || undefined
  if (input.powerSystemId !== undefined) e.powerSystemId = input.powerSystemId || undefined
  e.updatedAt = now()
}

function saveEntry(input: EntryInput, p: Project) {
  if (input.entryId) {
    const old = findEntry(p, input.entryId)
    if (input.kind && input.kind !== old.kind)
      throw new ToolError(`An entry cannot change kind; ${old.name} is a ${old.kind}.`)
    checkEntry(p, input, old.kind, old.id)
    const changed = applyChange(`Updated ${input.name ?? old.name}`, (d) =>
      writeEntry(
        d.entities.find((e) => e.id === old.id)!,
        input,
      ),
    )
    return { entryId: old.id, changed }
  }
  if (!input.kind || !input.name?.trim()) throw new ToolError('A new entry needs a kind and a name.')
  checkEntry(p, input, input.kind)
  const entry = newEntity(input.kind, input.name)
  applyChange(`Added ${input.name}`, (d) => {
    d.entities.push(entry)
    writeEntry(d.entities[d.entities.length - 1], input)
  })
  return { entryId: entry.id, changed: true }
}

interface ProgressInput {
  entryId: string
  progressId?: string
  chapterId?: string
  label?: string
  tier?: number
  stats?: { name: string; value: number }[]
  note?: string
}

function checkProgress(p: Project, input: ProgressInput) {
  const e = findEntry(p, input.entryId)
  const system = p.powerSystems.find((s) => s.id === e.powerSystemId)
  if (!system)
    throw new ToolError(
      `${e.name} has no power system. Set powerSystemId with save_entry first (get_story lists the systems).`,
    )
  if (input.progressId) find(e.progression, input.progressId, 'progression step', 'get_entry')
  if (input.chapterId) find(p.chapters, input.chapterId, 'chapter', 'list_chapters')
  if (input.tier !== undefined && input.tier >= system.tiers.length)
    throw new ToolError(`${system.name} has ${system.tiers.length} tiers, numbered from 0.`)
  const unknown = input.stats?.find((s) => !system.stats.includes(s.name))
  if (unknown)
    throw new ToolError(`${system.name} has no stat "${unknown.name}"; its stats are: ${system.stats.join(', ')}.`)
  return e
}

function writeProgress(step: Draft<ProgressEntry>, { chapterId, label, tier, stats, note }: ProgressInput) {
  assignGiven<ProgressEntry>(step, { label, note })
  if (chapterId !== undefined) step.chapterId = chapterId || undefined
  if (tier !== undefined) step.tier = tier < 0 ? undefined : tier
  if (stats) step.stats = { ...step.stats, ...Object.fromEntries(stats.map((s) => [s.name, s.value])) }
}

function recordProgress(input: ProgressInput, p: Project) {
  const { id, name } = checkProgress(p, input)
  const progressId = input.progressId ?? uid('pr')
  const changed = applyChange(`Recorded progress for ${name}`, (d) => {
    const e = d.entities.find((x) => x.id === id)!
    if (!input.progressId) e.progression.push({ id: progressId, stats: {} })
    writeProgress(
      e.progression.find((x) => x.id === progressId)!,
      input,
    )
    e.updatedAt = now()
  })
  return { progressId, changed }
}

interface SystemInput {
  powerSystemId?: string
  name?: string
  addStats?: string[]
  tiers?: { tierId?: string; name?: string; description?: string; color?: string }[]
}

function writeSystem(system: Draft<PowerSystem>, { name, addStats, tiers }: SystemInput) {
  assignGiven<PowerSystem>(system, { name })
  for (const stat of addStats ?? []) if (!system.stats.includes(stat)) system.stats.push(stat)
  for (const { tierId, ...patch } of tiers ?? []) {
    const old = system.tiers.find((t) => t.id === tierId)
    if (old) assignGiven(old, patch)
    else
      system.tiers.push({
        id: uid('t'),
        name: patch.name!,
        description: patch.description ?? '',
        color: patch.color ?? SWATCHES[system.tiers.length % SWATCHES.length],
      })
  }
}

function savePowerSystem(input: SystemInput, p: Project) {
  const old = input.powerSystemId ? find(p.powerSystems, input.powerSystemId, 'power system', 'get_story') : undefined
  if (!old && !input.name) throw new ToolError('A new power system needs a name.')
  for (const tier of input.tiers ?? []) {
    if (tier.tierId) find(old?.tiers ?? [], tier.tierId, 'tier', 'get_story')
    else if (!tier.name) throw new ToolError('A new tier needs a name.')
  }
  const powerSystemId = old?.id ?? uid('ps')
  const changed = applyChange(`${old ? 'Updated' : 'Added'} the power system ${input.name ?? old!.name}`, (d) => {
    if (!old) d.powerSystems.push({ id: powerSystemId, name: '', stats: [], tiers: [] })
    writeSystem(
      d.powerSystems.find((s) => s.id === powerSystemId)!,
      input,
    )
  })
  return { powerSystemId, changed }
}

/** The handlers of the codex tools. */
export const codexTools = {
  list_entries: listEntries,
  get_entry: getEntry,
  find_mentions: findMentions,
  save_entry: saveEntry,
  record_progress: recordProgress,
  save_power_system: savePowerSystem,
} satisfies Record<string, Handler>
