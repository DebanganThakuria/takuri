import { useDeferredValue } from 'react'
import { useStore } from '../../lib/store'

/** A chapter as it is now, trailing typing slightly, so that a keystroke never waits for what is worked out. */
export function useLaggingChapter(id: string) {
  return useDeferredValue(useStore((s) => s.project?.chapters.find((c) => c.id === id)))
}
