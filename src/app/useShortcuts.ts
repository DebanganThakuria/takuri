import { useEffect } from 'react'
import { useStore } from '../lib/store'
import { go } from '../lib/router'
import { isTextTarget } from '../lib/util'
import { guideForRoute, useGuide } from '../components/guide/guideStore'
import { NAV } from './nav'

function onKeyDown(e: KeyboardEvent) {
  const mod = e.metaKey || e.ctrlKey
  const st = useStore.getState()
  if (mod && e.key.toLowerCase() === 'k') {
    e.preventDefault()
    st.setPalette(!st.paletteOpen)
  } else if (mod && e.key.toLowerCase() === 's') {
    e.preventDefault()
    void st.flush().then(() => {
      const { saveState, saveProblem } = useStore.getState()
      if (saveState === 'saved') st.toast('Saved to disk', { tone: 'success' })
      else st.toast(`Not saved yet. ${saveProblem?.reason ?? ''}`.trim(), { tone: 'warn' })
    })
  } else if (mod && e.key === '\\') {
    e.preventDefault()
    st.setFocusMode(!st.focusMode)
  } else if (mod && e.key.toLowerCase() === 'z' && !isTextTarget(e.target)) {
    e.preventDefault()
    if (e.shiftKey) st.redo()
    else st.undo()
  } else if (mod && e.key.toLowerCase() === 'y' && !isTextTarget(e.target)) {
    e.preventDefault()
    st.redo()
  } else if (e.altKey && !mod && /^Digit[1-7]$/.test(e.code) && st.project && !isTextTarget(e.target)) {
    // ⌥1–7 jumps between the views in the rail. ⌘1–9 belongs to the browser's tabs.
    e.preventDefault()
    const view = NAV[Number(e.code.slice(5)) - 1].id
    go(view === 'home' ? '' : view)
  } else if (e.key === '?' && !mod && !isTextTarget(e.target)) {
    // ? opens the guide for the screen in front of the writer.
    e.preventDefault()
    const view = location.hash.replace(/^#\/?/, '').split('/')[0] || undefined
    useGuide.getState().show(guideForRoute(view, !!st.project))
  } else if (e.key === 'Escape' && st.focusMode && !st.paletteOpen) {
    st.setFocusMode(false)
  }
}

/** Global keyboard shortcuts: palette, save, focus mode, undo/redo and screen jumps. */
export function useShortcuts() {
  useEffect(() => {
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])
}
