// The plot: story arcs with their beats, and plants waiting for a payoff.

import type { Draft } from 'immer'
import { newArc, newPlant } from '../../actions'
import type { Arc, Beat, Plant, Project } from '../../types'
import { SWATCHES, uid } from '../../util'
import { page } from '../page'
import { applyChange, assignGiven, find, ToolError, type Handler } from '../tool'

const ARCS_PER_PAGE = 20
const PLANTS_PER_PAGE = 100

const checkChapter = (p: Project, id?: string) => {
  if (id) find(p.chapters, id, 'chapter', 'list_chapters')
}

function getPlot({ section, cursor }: { section: 'arcs' | 'plants'; cursor?: string }, p: Project) {
  if (section === 'arcs') {
    const { items, ...rest } = page(p.arcs, cursor, ARCS_PER_PAGE)
    const arcs = items.map((a) => ({
      arcId: a.id,
      name: a.name,
      summary: a.summary,
      beats: a.beats.map((b) => ({ beatId: b.id, title: b.title, note: b.note, chapterId: b.chapterId, done: b.done })),
    }))
    return { arcs, ...rest }
  }
  const { items, ...rest } = page(p.plants, cursor, PLANTS_PER_PAGE)
  const plants = items.map(({ id, ...plant }) => ({ plantId: id, ...plant, waiting: !plant.paidIn }))
  return { plants, ...rest }
}

interface BeatInput {
  beatId?: string
  title?: string
  note?: string
  chapterId?: string
  done?: boolean
}

interface ArcInput {
  arcId?: string
  name?: string
  summary?: string
  beats?: BeatInput[]
}

function writeBeats(arc: Draft<Arc>, beats: BeatInput[]) {
  return beats.map(({ beatId, chapterId, ...patch }) => {
    let beat = arc.beats.find((b) => b.id === beatId)
    if (!beat) arc.beats.push((beat = { id: uid('b'), title: '', note: '', done: false }))
    assignGiven<Beat>(beat, patch)
    if (chapterId !== undefined) beat.chapterId = chapterId || undefined
    return beat.id
  })
}

function saveArc({ arcId, name, summary, beats = [] }: ArcInput, p: Project) {
  const old = arcId ? find(p.arcs, arcId, 'story arc', 'get_plot') : undefined
  if (!old && !name) throw new ToolError('A new arc needs a name.')
  for (const beat of beats) {
    if (beat.beatId) find(old?.beats ?? [], beat.beatId, 'beat of this arc', 'get_plot')
    else if (!beat.title) throw new ToolError('A new beat needs a title.')
    checkChapter(p, beat.chapterId)
  }
  const fresh = old ? undefined : newArc(name!, SWATCHES[p.arcs.length % SWATCHES.length])
  const id = old?.id ?? fresh!.id
  let beatIds: string[] = []
  const changed = applyChange(`${old ? 'Updated' : 'Added'} the arc ${name ?? old!.name}`, (d) => {
    if (fresh) d.arcs.push(fresh)
    const arc = d.arcs.find((a) => a.id === id)!
    assignGiven<Arc>(arc, { name, summary })
    beatIds = writeBeats(arc, beats)
  })
  return { arcId: id, beatIds, changed }
}

interface PlantInput {
  plantId?: string
  title?: string
  note?: string
  plantedIn?: string
  paidIn?: string
  importance?: Plant['importance']
}

function writePlant(plant: Draft<Plant>, { title, note, plantedIn, paidIn, importance }: PlantInput) {
  assignGiven<Plant>(plant, { title, note, importance })
  if (plantedIn !== undefined) plant.plantedIn = plantedIn || undefined
  if (paidIn !== undefined) plant.paidIn = paidIn || undefined
}

function savePlant(input: PlantInput, p: Project) {
  const old = input.plantId ? find(p.plants, input.plantId, 'plant', 'get_plot') : undefined
  if (!old && !input.title) throw new ToolError('A new plant needs a title.')
  checkChapter(p, input.plantedIn)
  checkChapter(p, input.paidIn)
  const fresh = old ? undefined : newPlant(input.title!)
  const plantId = old?.id ?? fresh!.id
  const changed = applyChange(`${old ? 'Updated' : 'Added'} the plant ${input.title ?? old!.title}`, (d) => {
    if (fresh) d.plants.push(fresh)
    writePlant(
      d.plants.find((x) => x.id === plantId)!,
      input,
    )
  })
  return { plantId, changed }
}

/** The handlers of the plot tools. */
export const plotTools = {
  get_plot: getPlot,
  save_arc: saveArc,
  save_plant: savePlant,
} satisfies Record<string, Handler>
