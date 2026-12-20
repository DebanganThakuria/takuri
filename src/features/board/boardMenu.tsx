import { Copy, Plus, Trash, Waypoints } from 'lucide-react'
import { useStore } from '../../lib/store'
import { go } from '../../lib/router'
import { newBoard } from '../../lib/actions'
import type { Board, Project } from '../../lib/types'
import { uid } from '../../lib/util'
import { confirmAction, type MenuItem } from '../../components/ui'

/** The board switcher menu: every board, then new, duplicate and delete. */
export function boardMenuItems(p: Project, board: Board): MenuItem[] {
  const { update } = useStore.getState()
  return [
    ...p.boards.map((b) => ({ label: b.name, icon: <Waypoints />, run: () => go('board', b.id) })),
    { sep: true, label: '' },
    {
      label: 'New board',
      icon: <Plus />,
      run: () => {
        const b = newBoard(`Board ${p.boards.length + 1}`)
        update((d) => void d.boards.push(b))
        go('board', b.id)
      },
    },
    {
      label: 'Duplicate board',
      icon: <Copy />,
      run: () => {
        const b: Board = { ...JSON.parse(JSON.stringify(board)), id: uid('brd'), name: `${board.name} copy` }
        update((d) => void d.boards.push(b))
        go('board', b.id)
      },
    },
    {
      label: 'Delete board',
      icon: <Trash />,
      danger: true,
      disabled: p.boards.length === 1 ? 'A story needs at least one board' : undefined,
      run: async () => {
        if (
          !(await confirmAction(`Delete the board “${board.name}”?`, {
            message: `Its ${board.cards.length} cards and ${board.threads.length} threads are removed. Codex entries and chapters stay.`,
            confirmLabel: 'Delete board',
          }))
        )
          return
        update((d) => void (d.boards = d.boards.filter((b) => b.id !== board.id)))
        go('board')
      },
    },
  ]
}
