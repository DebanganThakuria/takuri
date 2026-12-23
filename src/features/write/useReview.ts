import { useMemo, useState, type RefObject } from 'react'
import type { EditorHandle } from '../../components/editor/Editor'
import { followReview, reviewChapter, type Review } from '../../lib/actions'
import { applyEdits } from '../../lib/anchor'
import { useStore } from '../../lib/store'
import { planAccept, planReject, type Resolution } from '../../lib/suggestions'
import type { Chapter } from '../../lib/types'

/** The open card: which suggestion, and whether the writer came to it by keyboard. */
export interface OpenCard {
  id: string
  focus: boolean
}

/**
 * Accepting, rejecting and looking at the suggestions of the chapter on screen. With the editor open every step
 * goes through it, so that its undo and the story's agree; without it (read mode) straight to the story.
 */
export function useReview(chapterId: string | undefined, editor: RefObject<EditorHandle | null>) {
  const [card, setCard] = useState<OpenCard | null>(null)
  const [compare, setCompare] = useState<string | null>(null)

  const actions = useMemo(() => {
    const chapter = (): Chapter | undefined => useStore.getState().project?.chapters.find((c) => c.id === chapterId)

    const commit = (c: Chapter, resolution: Resolution, edits: Review['edits'] = [], snapshot?: string) => {
      if (!resolution.suggestions.length) return
      if (editor.current) return editor.current.resolve(resolution, edits, snapshot)
      reviewChapter(c.id, { body: applyEdits(c.body, edits), edits, resolved: resolution, snapshot })
    }

    const close = () => {
      setCard(null)
      editor.current?.mark(null)
    }

    return {
      /** Accepts the suggestions `ids` that still hold; `replacement` is the writer's own wording of one. */
      accept(ids: string[], { replacement, snapshot }: { replacement?: string; snapshot?: string } = {}) {
        const c = chapter()
        if (!c) return
        close()
        // Planned against the text on screen, which is what the edits are made to.
        const { resolution, edits } = planAccept({ ...c, body: editor.current?.text() ?? c.body }, ids, replacement)
        commit(c, resolution, edits, snapshot)
      },
      reject(ids: string[]) {
        const c = chapter()
        if (!c) return
        close()
        commit(c, planReject(c, ids))
      },
      /** A step the editor made: its own accept or reject, or its undo or redo of one. */
      step(review: Review, undoing: boolean) {
        if (chapterId) (undoing ? followReview : reviewChapter)(chapterId, review)
      },
      /** Scrolls to where a suggestion is in the text. */
      show(id: string) {
        editor.current?.mark(id, true)
      },
      open(id: string, focus: boolean) {
        editor.current?.mark(id)
        setCard({ id, focus })
      },
      close,
      compare(id: string | null) {
        close()
        setCompare(id)
      },
    }
  }, [chapterId, editor])

  return useMemo(() => ({ ...actions, card, comparing: compare }), [actions, card, compare])
}

/** What `useReview` gives the parts of the writing screen. */
export type Reviewing = ReturnType<typeof useReview>
