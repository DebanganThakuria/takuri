import { lazy, Suspense, useEffect } from 'react'
import { useStore } from '../lib/store'
import { onScreenChange, useRoute } from '../lib/router'
import { Rail } from '../components/Rail'
import { CommandPalette } from '../components/CommandPalette'
import { ConfirmHost, Toasts } from '../components/ui'
import { GuideSheet } from '../components/guide/GuideSheet'
import { ErrorBoundary } from '../components/ErrorBoundary'
import { Skeleton } from '../components/Skeleton'
import { SaveProblem } from '../components/SaveIndicator'
import { Reconnect, Unsupported } from '../features/storage/Gate'
import { Library } from '../features/library/Library'
import { Home } from '../features/home/Home'
import { useAppearance } from './useAppearance'
import { useAssistant } from './useAssistant'
import { useShortcuts } from './useShortcuts'

const Write = lazy(() => import('../features/write/Write').then((m) => ({ default: m.Write })))
const BoardView = lazy(() => import('../features/board/Board').then((m) => ({ default: m.BoardView })))
const Timeline = lazy(() => import('../features/timeline/Timeline').then((m) => ({ default: m.Timeline })))
const Codex = lazy(() => import('../features/codex/Codex').then((m) => ({ default: m.Codex })))
const Atlas = lazy(() => import('../features/atlas/Atlas').then((m) => ({ default: m.Atlas })))
const Plot = lazy(() => import('../features/plot/Plot').then((m) => ({ default: m.Plot })))
const SettingsView = lazy(() => import('../features/settings/Settings').then((m) => ({ default: m.Settings })))

/** The screen for a route inside an open story. */
function storyPage(view: string, a?: string, b?: string) {
  switch (view) {
    case 'write':
      return <Write chapterId={a} />
    case 'board':
      return <BoardView boardId={a} />
    case 'timeline':
      return <Timeline />
    case 'codex':
      return <Codex kind={a} id={b} />
    case 'atlas':
      return <Atlas mapId={a} />
    case 'plot':
      return <Plot tab={a} />
    case 'settings':
      return <SettingsView section={a} />
    default:
      return <Home />
  }
}

/** Overlays every screen shares: the command palette, toasts and confirmations. */
function Overlays() {
  return (
    <>
      <CommandPalette />
      <Toasts />
      <ConfirmHost />
      <GuideSheet />
    </>
  )
}

/** The app shell: the library when no story is open, otherwise the rail and the routed screen. */
export function App() {
  const ready = useStore((s) => s.ready)
  const storage = useStore((s) => s.storage)
  const project = useStore((s) => s.project)
  const focus = useStore((s) => s.focusMode)
  const route = useRoute()
  useAppearance()
  useShortcuts()
  useAssistant()
  useEffect(() => {
    void useStore.getState().init()
    // Ask the browser not to evict the cache when disk space runs low.
    void navigator.storage?.persist?.().catch(() => undefined)
  }, [])
  // Leaving a screen saves what was written on it.
  useEffect(() => onScreenChange(() => void useStore.getState().flush()), [])

  if (!ready) return <div className="boot" />
  if (storage === 'unsupported') return <Unsupported />
  if (storage === 'reconnect') return <Reconnect />

  if (!project) {
    return (
      <>
        {route[0] === 'settings' ? (
          <div className="app no-rail">
            <main className="main">
              <ErrorBoundary resetKey={route.join('/')}>
                <Suspense fallback={<Skeleton />}>
                  <SettingsView section={route[1]} />
                </Suspense>
              </ErrorBoundary>
            </main>
          </div>
        ) : (
          <ErrorBoundary resetKey="library">
            <Library />
          </ErrorBoundary>
        )}
        <Overlays />
      </>
    )
  }

  const [screen = 'home', a, b] = route
  return (
    <div className={`app ${focus ? 'focus' : ''}`}>
      <Rail active={screen} />
      <main className="main" key={screen}>
        <ErrorBoundary resetKey={route.join('/')}>
          <Suspense fallback={<Skeleton />}>{storyPage(screen, a, b)}</Suspense>
        </ErrorBoundary>
      </main>
      <SaveProblem />
      <Overlays />
    </div>
  )
}
