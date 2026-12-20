import { Ellipsis, Plus, StickyNote } from 'lucide-react'
import { useStore } from '../../lib/store'
import type { Board } from '../../lib/types'
import { InlineText } from '../../components/ui'
import { GuideButton } from '../../components/guide/GuideButton'

/** The board toolbar: name, board menu, thread style, and adding notes or cards. */
export function BoardBar({
  board,
  onRename,
  onMenu,
  onNote,
  onAdd,
}: {
  board: Board
  onRename: (name: string) => void
  onMenu: (anchor: HTMLElement) => void
  onNote: () => void
  onAdd: () => void
}) {
  const threadStyle = useStore((s) => s.settings.threadStyle)
  return (
    <div className="toolbar board-bar">
      <InlineText className="ghost-input board-name" value={board.name} onChange={onRename} ariaLabel="Board name" />
      <button className="icon-btn" title="Switch or manage boards" onClick={(e) => onMenu(e.currentTarget)}>
        <Ellipsis />
      </button>
      <GuideButton id="board" />
      <span className="spacer" />
      <div className="seg hide-sm" title="Thread style">
        {(['silk', 'straight', 'step'] as const).map((m) => (
          <button
            key={m}
            className={threadStyle === m ? 'on' : ''}
            onClick={() => useStore.getState().setSettings({ threadStyle: m })}
          >
            {m === 'silk' ? 'Curved' : m === 'straight' ? 'Straight' : 'Angled'}
          </button>
        ))}
      </div>
      <button className="btn" onClick={onNote}>
        <StickyNote /> <span className="hide-sm">Note</span>
      </button>
      <button className="btn btn-primary" onClick={onAdd}>
        <Plus /> Add to board
      </button>
    </div>
  )
}
