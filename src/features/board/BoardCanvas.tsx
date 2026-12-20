import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ReactFlow,
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  ConnectionMode,
  useNodesState,
  useReactFlow,
  type Connection,
  type Viewport,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import { Plus, StickyNote, X } from 'lucide-react'
import { Spot } from '../../components/Spot'
import { readLocalJson } from '../../lib/localJson'
import { useStore } from '../../lib/store'
import { go } from '../../lib/router'
import { undoToast } from '../../lib/actions'
import type { Board, BoardCard, Thread } from '../../lib/types'
import { SWATCHES, uid } from '../../lib/util'
import { useMenu, confirmAction } from '../../components/ui'
import { BoardBar } from './BoardBar'
import { boardMenuItems } from './boardMenu'
import { cardColor } from './cards'
import { CardNode } from './CardNode'
import { threadEdges, type CardFlowNode, type ThreadFlowEdge } from './flow'
import { Picker } from './Picker'
import { ThreadEdge } from './ThreadEdge'
import { ThreadPanel } from './ThreadPanel'

const nodeTypes = { card: CardNode }
const edgeTypes = { thread: ThreadEdge }

/** Where the board's viewport is remembered between visits. */
const vpKey = (id: string) => `takuri:vp:${id}`

/** A small random offset, so cards added in a row do not stack exactly. */
const jitter = () => Math.round((Math.random() - 0.5) * 80)

/** The board itself: cards, threads, the toolbar, and the panels for adding cards and editing threads. */
export function BoardCanvas({ board }: { board: Board }) {
  const p = useStore((s) => s.project)!
  const settings = useStore((s) => s.settings)
  const update = useStore((s) => s.update)
  const rf = useReactFlow()
  const menu = useMenu()
  const [picker, setPicker] = useState(false)
  const [selEdge, setSelEdge] = useState<string | null>(null)

  const toNodes = useCallback(
    (prev?: CardFlowNode[]): CardFlowNode[] =>
      board.cards.map((c) => ({
        id: c.id,
        type: 'card',
        position: { x: c.x, y: c.y },
        data: { card: c, project: p },
        selected: prev?.find((n) => n.id === c.id)?.selected,
      })),
    [board.cards, p],
  )
  const [nodes, setNodes, onNodesChange] = useNodesState<CardFlowNode>(toNodes())
  useEffect(() => {
    setNodes((prev) => toNodes(prev))
  }, [toNodes, setNodes])

  const edges = useMemo(
    () => threadEdges(board.threads, nodes, selEdge, settings.threadStyle),
    [board.threads, nodes, selEdge, settings.threadStyle],
  )

  const patchBoard = (fn: (b: Board) => void, tag?: string) =>
    update((d) => {
      const b = d.boards.find((x) => x.id === board.id)
      if (b) fn(b as Board)
    }, tag)

  const onConnect = (c: Connection) => {
    if (!c.source || !c.target || c.source === c.target) return
    const from = board.cards.find((x) => x.id === c.source)
    const t: Thread = {
      id: uid('th'),
      from: c.source,
      to: c.target,
      label: '',
      color: from ? cardColor(p, from) : SWATCHES[0],
      style: 'solid',
    }
    patchBoard((b) => void b.threads.push(t))
    setSelEdge(t.id)
  }

  const addCard = (ref: BoardCard['ref'], extra: Partial<BoardCard> = {}, at?: { x: number; y: number }) => {
    const center = at ?? rf.screenToFlowPosition({ x: window.innerWidth / 2, y: window.innerHeight / 2 })
    const card: BoardCard = {
      id: uid('card'),
      ref,
      x: center.x - 110 + jitter(),
      y: center.y - 40 + jitter(),
      ...extra,
    }
    if (settings.boardSnap) {
      card.x = Math.round(card.x / 20) * 20
      card.y = Math.round(card.y / 20) * 20
    }
    patchBoard((b) => void b.cards.push(card))
    return card
  }

  const removeCards = async (ids: string[]) => {
    if (!ids.length) return
    if (
      !(await confirmAction(
        ids.length === 1 ? 'Remove this card from the board?' : `Remove ${ids.length} cards from the board?`,
        {
          message: 'Its threads are cut too. The codex entry or chapter itself is not deleted.',
          confirmLabel: 'Remove',
        },
      ))
    )
      return
    const set = new Set(ids)
    patchBoard((b) => {
      b.cards = b.cards.filter((c) => !set.has(c.id))
      b.threads = b.threads.filter((t) => !set.has(t.from) && !set.has(t.to))
    })
    undoToast(ids.length === 1 ? 'Removed card from board' : `Removed ${ids.length} cards`)
  }

  const boardMenu = (el: HTMLElement) => menu.openAt(el, boardMenuItems(p, board))

  const selectedThread = board.threads.find((t) => t.id === selEdge)
  const savedVp = useMemo(() => readLocalJson(vpKey(board.id)) as Viewport | null, [board.id])

  return (
    <div className="board">
      <BoardBar
        board={board}
        onRename={(v) => patchBoard((b) => void (b.name = v), 'boardname')}
        onMenu={boardMenu}
        onNote={() => addCard({ type: 'note' }, { text: '', color: '#E3B04B' })}
        onAdd={() => setPicker(true)}
      />
      <div className="board-canvas">
        <ReactFlow<CardFlowNode, ThreadFlowEdge>
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          edgeTypes={edgeTypes}
          onNodesChange={onNodesChange}
          onConnect={onConnect}
          connectionMode={ConnectionMode.Loose}
          defaultViewport={savedVp ?? undefined}
          fitView={!savedVp}
          fitViewOptions={{ padding: 0.2, maxZoom: 1 }}
          minZoom={0.15}
          maxZoom={2.5}
          snapToGrid={settings.boardSnap}
          snapGrid={[20, 20]}
          deleteKeyCode={['Backspace', 'Delete']}
          onBeforeDelete={async ({ nodes: ns, edges: es }) => {
            if (!ns.length && !es.length) return false
            const what = ns.length
              ? ns.length === 1
                ? 'this card'
                : `${ns.length} cards`
              : es.length === 1
                ? 'this thread'
                : `${es.length} threads`
            return confirmAction(`Remove ${what} from the board?`, {
              message: ns.length
                ? 'Threads attached to it are cut too. Codex entries and chapters are not deleted.'
                : 'You can undo right after.',
              confirmLabel: 'Remove',
            })
          }}
          onDelete={({ nodes: ns, edges: es }) => {
            // One undo step for cards and their threads together.
            const cardIds = new Set(ns.map((n) => n.id))
            const edgeIds = new Set(es.map((e) => e.id))
            if (!cardIds.size && !edgeIds.size) return
            patchBoard((b) => {
              b.cards = b.cards.filter((c) => !cardIds.has(c.id))
              b.threads = b.threads.filter((t) => !edgeIds.has(t.id) && !cardIds.has(t.from) && !cardIds.has(t.to))
            })
            if (cardIds.size)
              undoToast(cardIds.size === 1 ? 'Removed card from board' : `Removed ${cardIds.size} cards`)
            setSelEdge(null)
          }}
          onNodeDragStop={(_, __, dragged) =>
            patchBoard((b) => {
              for (const n of dragged) {
                const c = b.cards.find((x) => x.id === n.id)
                if (c) {
                  c.x = Math.round(n.position.x)
                  c.y = Math.round(n.position.y)
                }
              }
            })
          }
          onEdgeClick={(_, e) => setSelEdge(e.id)}
          onPaneClick={() => setSelEdge(null)}
          onNodeDoubleClick={(_, n) => {
            const c = n.data.card
            if (c.ref.type === 'entity') {
              const e = p.entities.find((x) => x.id === c.ref.id)
              if (e) go('codex', e.kind, e.id)
            } else if (c.ref.type === 'chapter') go('write', c.ref.id)
            else if (c.ref.type === 'event') go('timeline')
          }}
          onPaneContextMenu={(e) => {
            const at = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY })
            menu.open(e, [
              {
                label: 'Add note here',
                icon: <StickyNote />,
                run: () => addCard({ type: 'note' }, { text: '', color: '#E3B04B' }, { x: at.x + 110, y: at.y + 40 }),
              },
              { label: 'Add card…', icon: <Plus />, run: () => setPicker(true) },
            ])
          }}
          onNodeContextMenu={(e, n) =>
            menu.open(e, [{ label: 'Remove from board', icon: <X />, run: () => removeCards([n.id]) }])
          }
          onMoveEnd={(_, vp) => localStorage.setItem(vpKey(board.id), JSON.stringify(vp))}
        >
          <Background variant={BackgroundVariant.Dots} gap={22} size={1.6} color="var(--grid-dot)" />
          <Controls showInteractive={false} position="bottom-left" />
          {settings.boardMinimap && (
            <MiniMap
              pannable
              zoomable
              position="bottom-right"
              nodeColor={(n) => cardColor(p, (n as CardFlowNode).data.card)}
              nodeBorderRadius={8}
              maskColor="color-mix(in srgb, var(--bg) 70%, transparent)"
            />
          )}
        </ReactFlow>
        {board.cards.length === 0 && (
          <div className="board-empty">
            <Spot kind="board" />
            <h3 className="display">An empty corkboard</h3>
            <p className="muted">
              Add characters, places, chapters or notes, then drag from the edge of one card to another to tie a thread.
            </p>
            <button className="btn btn-primary" onClick={() => setPicker(true)}>
              <Plus /> Add to board
            </button>
          </div>
        )}
        {selectedThread && (
          <ThreadPanel
            thread={selectedThread}
            p={p}
            board={board}
            onChange={(patch) =>
              patchBoard((b) => {
                const t = b.threads.find((x) => x.id === selectedThread.id)
                if (t) Object.assign(t, patch)
              }, `thread:${selectedThread.id}`)
            }
            onDelete={async () => {
              if (
                !(await confirmAction('Cut this thread?', {
                  message: 'You can undo right after.',
                  confirmLabel: 'Cut thread',
                }))
              )
                return
              patchBoard((b) => void (b.threads = b.threads.filter((x) => x.id !== selectedThread.id)))
              setSelEdge(null)
            }}
            onClose={() => setSelEdge(null)}
          />
        )}
        {picker && <Picker board={board} onClose={() => setPicker(false)} onAdd={(ref) => addCard(ref)} />}
      </div>
      {menu.node}
    </div>
  )
}
