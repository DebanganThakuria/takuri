import { create } from 'zustand'
import type { GuideId } from '../../lib/guides'

interface GuideState {
  open: GuideId | null
  show: (id: GuideId) => void
  close: () => void
}

/** Which screen's guide is open, if any. */
export const useGuide = create<GuideState>((set) => ({
  open: null,
  show: (id) => set({ open: id }),
  close: () => set({ open: null }),
}))

/** The guide for the screen at a route: '#/write/…' → 'write', the shelf when no story is open. */
export function guideForRoute(view: string | undefined, storyOpen: boolean): GuideId {
  if (!storyOpen && view !== 'settings') return 'shelf'
  const views: GuideId[] = ['write', 'board', 'timeline', 'codex', 'atlas', 'plot', 'settings']
  return views.find((v) => v === view) ?? 'home'
}
