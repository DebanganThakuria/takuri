import { produce } from 'immer'
import { confirmAction } from '../../components/ui'
import { chapterNumber, moveChapter, type ChapterSpot } from '../../lib/actions'
import { useStore } from '../../lib/store'

/** Moves a dragged chapter to where it was dropped, once the writer confirms. Dropped back in its place, it asks nothing. */
export async function dropChapter(id: string, spot: ChapterSpot) {
  const { project, update } = useStore.getState()
  const chapter = project?.chapters.find((c) => c.id === id)
  if (!project || !chapter) return
  const after = produce(project, (d) => moveChapter(d, id, spot))
  const volumeId = after.chapters.find((c) => c.id === id)!.volumeId
  const from = chapterNumber(project, id)
  const to = chapterNumber(after, id)
  const changesVolume = volumeId !== chapter.volumeId
  if (from === to && !changesVolume) return

  const place = from === to ? `It stays chapter ${from}` : `It goes from chapter ${from} to chapter ${to}`
  const volume = changesVolume ? `, in ${project.volumes.find((v) => v.id === volumeId)!.title}` : ''
  const ok = await confirmAction(`Move “${chapter.title}”?`, {
    message: `${place}${volume}.`,
    confirmLabel: 'Move chapter',
    tone: 'primary',
  })
  if (ok) update((d) => moveChapter(d, id, spot))
}
