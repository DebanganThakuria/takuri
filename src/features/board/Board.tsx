import { useEffect } from 'react'
import { ReactFlowProvider } from '@xyflow/react'
import { useStore } from '../../lib/store'
import { go } from '../../lib/router'
import { newBoard } from '../../lib/actions'
import { BoardCanvas } from './BoardCanvas'
import '../../styles/board.css'

/** The board screen: opens the chosen board, or the first, creating one if the story has none. */
export function BoardView({ boardId }: { boardId?: string }) {
  const p = useStore((s) => s.project)!
  const board = p.boards.find((b) => b.id === boardId) ?? p.boards[0]
  useEffect(() => {
    if (!board) {
      const b = newBoard('Plot board')
      useStore.getState().update((d) => void d.boards.push(b))
    } else if (board.id !== boardId) go('board', board.id)
  }, [board, boardId])
  if (!board) return null
  return (
    <ReactFlowProvider key={board.id}>
      <BoardCanvas board={board} />
    </ReactFlowProvider>
  )
}
