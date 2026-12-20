import type { CSSProperties } from 'react'
import {
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  getSmoothStepPath,
  getStraightPath,
  type EdgeProps,
} from '@xyflow/react'
import type { ThreadFlowEdge } from './flow'

/** A thread between two cards, drawn in the chosen style with its label at the midpoint. */
export function ThreadEdge(props: EdgeProps<ThreadFlowEdge>) {
  const { id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data, selected } = props
  const t = data!.thread
  const args = { sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition }
  const [path, lx, ly] =
    data!.mode === 'straight'
      ? getStraightPath(args)
      : data!.mode === 'step'
        ? getSmoothStepPath({ ...args, borderRadius: 18 })
        : getBezierPath({ ...args, curvature: 0.35 })
  const dash = t.style === 'dashed' ? '9 7' : t.style === 'dotted' ? '1.5 7' : undefined
  return (
    <>
      <path
        d={path}
        fill="none"
        stroke={t.color}
        strokeOpacity={selected ? 0.35 : 0.14}
        strokeWidth={selected ? 12 : 8}
        strokeLinecap="round"
      />
      <BaseEdge
        id={id}
        path={path}
        style={{ stroke: t.color, strokeWidth: selected ? 3 : 2.2, strokeDasharray: dash, strokeLinecap: 'round' }}
        interactionWidth={24}
      />
      {t.label && (
        <EdgeLabelRenderer>
          <div
            className={`thread-label ${selected ? 'sel' : ''}`}
            style={{ transform: `translate(-50%, -50%) translate(${lx}px, ${ly}px)`, '--c': t.color } as CSSProperties}
          >
            {t.label}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  )
}
