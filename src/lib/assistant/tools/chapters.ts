// Outlining: empty volumes and chapters, and the details of chapters. Nothing here writes a chapter's text,
// or the title or synopsis of a chapter that exists: those are the writer's words.

import { appendChapter, appendVolume } from '../../actions'
import type { Chapter, ChapterStatus, Project } from '../../types'
import { now } from '../../util'
import { applyChange, assignGiven, find, ToolError, type Handler } from '../tool'

interface Details {
  status?: ChapterStatus
  povId?: string
  releaseDate?: string
  wordGoal?: number
}

function checkPov(p: Project, povId?: string) {
  if (!povId) return
  const e = find(p.entities, povId, 'codex entry', 'list_entries')
  if (e.kind !== 'character') throw new ToolError(`${e.name} is a ${e.kind}; a point of view must be a character.`)
}

/** Sets the details given; an empty string or zero clears one. */
function setDetails(c: Chapter, { status, povId, releaseDate, wordGoal }: Details) {
  assignGiven(c, { status, wordGoal: wordGoal || undefined })
  if (povId !== undefined) c.povId = povId || undefined
  if (releaseDate !== undefined) c.releaseDate = releaseDate || undefined
  if (wordGoal === 0) c.wordGoal = undefined
}

function createVolume({ title }: { title: string }) {
  let volumeId = ''
  applyChange(`Added the volume ${title}`, (d) => void (volumeId = appendVolume(d, title).id))
  return { volumeId }
}

function createChapter({ volumeId, title, ...details }: Details & { volumeId?: string; title?: string }, p: Project) {
  if (volumeId) find(p.volumes, volumeId, 'volume', 'get_story')
  checkPov(p, details.povId)
  let chapterId = ''
  applyChange(title ? `Added the chapter ${title}` : 'Added an empty chapter', (d) => {
    const chapter = appendChapter(d, volumeId, title)
    setDetails(chapter, details)
    chapterId = chapter.id
  })
  return { chapterId }
}

function updateChapter({ chapterId, ...details }: Details & { chapterId: string }, p: Project) {
  const c = find(p.chapters, chapterId, 'chapter', 'list_chapters')
  if (!Object.values(details).some((v) => v !== undefined && v !== null))
    throw new ToolError('Give at least one of status, povId, releaseDate or wordGoal.')
  checkPov(p, details.povId)
  const changed = applyChange(`Updated the details of ${c.title}`, (d) => {
    const chapter = d.chapters.find((x) => x.id === chapterId)!
    setDetails(chapter, details)
    chapter.updatedAt = now()
  })
  return { chapterId, changed }
}

/** The handlers of the outlining tools. */
export const chapterTools = {
  create_volume: createVolume,
  create_chapter: createChapter,
  update_chapter: updateChapter,
} satisfies Record<string, Handler>
