import type { Edge, Node } from '@xyflow/react'
import type { BoardCard, Project, Settings, Thread } from '../../lib/types'

type ThreadStyle = Settings['threadStyle']

/** What each React Flow card node carries. */
type CardData = { card: BoardCard; project: Project }
/** A board card as a React Flow node. */
export type CardFlowNode = Node<CardData, 'card'>
/** What each React Flow thread edge carries. */
type ThreadData = { thread: Thread; mode: ThreadStyle }
/** A board thread as a React Flow edge. */
export type ThreadFlowEdge = Edge<ThreadData, 'thread'>

/**
 * Threads as React Flow edges. Each end attaches to the side of its card that
 * faces the other card, so threads never loop around the card they leave.
 */
export function threadEdges(
  threads: Thread[],
  nodes: CardFlowNode[],
  selectedId: string | null,
  mode: ThreadStyle,
): ThreadFlowEdge[] {
  const pos = new Map(
    nodes.map((n) => [
      n.id,
      { x: n.position.x + (n.measured?.width ?? 230) / 2, y: n.position.y + (n.measured?.height ?? 110) / 2 },
    ]),
  )
  return threads.map((t) => {
    const a = pos.get(t.from)
    const b = pos.get(t.to)
    let sh = 'r'
    let th = 'l'
    if (a && b) {
      const dx = b.x - a.x
      const dy = b.y - a.y
      if (Math.abs(dx) > Math.abs(dy) * 1.2) {
        sh = dx > 0 ? 'r' : 'l'
        th = dx > 0 ? 'l' : 'r'
      } else {
        sh = dy > 0 ? 'b' : 't'
        th = dy > 0 ? 't' : 'b'
      }
    }
    return {
      id: t.id,
      source: t.from,
      target: t.to,
      sourceHandle: sh,
      targetHandle: th,
      type: 'thread',
      selected: t.id === selectedId,
      data: { thread: t, mode },
    }
  })
}
