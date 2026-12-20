import { memo } from 'react'
import { Columns2, Eye, Maximize2, Minimize2, PanelLeft, PanelRight, PenLine, Type } from 'lucide-react'
import { useStore } from '../../lib/store'
import { patchChapter } from '../../lib/actions'
import { EDITOR_SIZE } from '../../lib/settings'
import { SprintButton } from '../../components/Sprint'
import { GuideButton } from '../../components/guide/GuideButton'

/** Sets the editor text size, kept within the range Settings offers. */
const setSize = (v: number) =>
  useStore.getState().setSettings({ editorSize: Math.min(EDITOR_SIZE.max, Math.max(EDITOR_SIZE.min, v)) })

/** Toolbar above the editor. Memoised: typing does not redraw it. */
export const WriteBar = memo(function WriteBar({
  chapterId,
  chapterNo,
  title,
  focus,
  treeOpen,
  inspOpen,
  setTreeOpen,
  setInspOpen,
}: {
  chapterId?: string
  chapterNo: number
  title: string
  focus: boolean
  treeOpen: boolean
  inspOpen: boolean
  setTreeOpen: (v: boolean) => void
  setInspOpen: (v: boolean) => void
}) {
  const settings = useStore((s) => s.settings)
  const mode = settings.editorMode
  const setMode = (m: typeof mode) => useStore.getState().setSettings({ editorMode: m })
  const size = settings.editorSize
  return (
    <div className="toolbar write-bar">
      {!focus && (
        <button
          className={`icon-btn ${treeOpen ? 'active' : ''}`}
          onClick={() => setTreeOpen(!treeOpen)}
          title="Chapters"
        >
          <PanelLeft />
        </button>
      )}
      {chapterId && (
        <div className="grow truncate write-crumb">
          <span className="faint small">{chapterNo} ·</span>{' '}
          <input
            className="ghost-input chapter-title-input"
            value={title}
            aria-label="Chapter title"
            onChange={(e) => patchChapter(chapterId, { title: e.target.value })}
          />
        </div>
      )}
      <div className="seg" role="group" aria-label="Editor mode">
        <button
          className={mode === 'write' ? 'on' : ''}
          onClick={() => setMode('write')}
          aria-pressed={mode === 'write'}
          title="Write"
        >
          <PenLine />
          <span className="hide-sm">Write</span>
        </button>
        <button
          className={`${mode === 'split' ? 'on' : ''} hide-sm`}
          onClick={() => setMode('split')}
          aria-pressed={mode === 'split'}
          title="Side by side"
        >
          <Columns2 />
        </button>
        <button
          className={mode === 'preview' ? 'on' : ''}
          onClick={() => setMode('preview')}
          aria-pressed={mode === 'preview'}
          title="Read"
        >
          <Eye />
          <span className="hide-sm">Read</span>
        </button>
      </div>
      <div className="text-size" role="group" aria-label={`Text size, ${size}px`}>
        <button
          className="icon-btn"
          title="Smaller text"
          disabled={size <= EDITOR_SIZE.min}
          onClick={() => setSize(size - 1)}
        >
          <span className="text-size-a small-a">A</span>
        </button>
        <button
          className="icon-btn"
          title="Larger text"
          disabled={size >= EDITOR_SIZE.max}
          onClick={() => setSize(size + 1)}
        >
          <span className="text-size-a">A</span>
        </button>
      </div>
      <SprintButton />
      <button
        className={`icon-btn hide-sm ${settings.typewriter ? 'active' : ''}`}
        title="Typewriter scrolling"
        onClick={() => useStore.getState().setSettings({ typewriter: !settings.typewriter })}
      >
        <Type />
      </button>
      <button
        className="icon-btn"
        title={focus ? 'Leave focus mode (Esc)' : 'Focus mode (⌘\\)'}
        onClick={() => useStore.getState().setFocusMode(!focus)}
      >
        {focus ? <Minimize2 /> : <Maximize2 />}
      </button>
      {!focus && (
        <button
          className={`icon-btn ${inspOpen ? 'active' : ''}`}
          onClick={() => setInspOpen(!inspOpen)}
          title="Chapter details"
        >
          <PanelRight />
        </button>
      )}
      <GuideButton id="write" />
    </div>
  )
})
