import type { CSSProperties } from 'react'
import { routeHref } from '../../lib/router'
import { patchChapter } from '../../lib/actions'
import type { Chapter, ChapterStatus, Project } from '../../lib/types'
import { fmtNum } from '../../lib/util'
import { wordsOf } from '../../lib/cache'
import { AutoTextarea, Avatar, useMenu } from '../../components/ui'
import { STATUS_META } from '../../lib/model'

/** One chapter in the outline: number, status, synopsis, POV and words, with a menu. */
export function OutlineCard({
  c,
  n,
  p,
  dragging,
  over,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
}: {
  c: Chapter
  n: number
  p: Project
  dragging: boolean
  over: boolean
  onDragStart: () => void
  onDragOver: () => void
  onDrop: () => void
  onDragEnd: () => void
}) {
  const pov = p.entities.find((e) => e.id === c.povId)
  const words = wordsOf(c)
  const menu = useMenu()
  return (
    <article
      className={`ocard ${dragging ? 'dragging' : ''} ${over ? 'over' : ''}`}
      style={{ '--c': STATUS_META[c.status].color } as CSSProperties}
      draggable
      onDragStart={(e) => {
        if ((e.target as HTMLElement).closest('textarea,input')) return e.preventDefault()
        onDragStart()
      }}
      onDragOver={(e) => {
        e.preventDefault()
        onDragOver()
      }}
      onDrop={onDrop}
      onDragEnd={onDragEnd}
    >
      <div className="ocard-top">
        <span className="ocard-n">{n}</span>
        <button
          className="ocard-status"
          onClick={(e) =>
            menu.openAt(
              e.currentTarget,
              (Object.keys(STATUS_META) as ChapterStatus[]).map((s) => ({
                label: STATUS_META[s].label,
                icon: (
                  <span
                    style={{
                      width: 10,
                      height: 10,
                      borderRadius: 5,
                      background: STATUS_META[s].color,
                      display: 'inline-block',
                    }}
                  />
                ),
                run: () => patchChapter(c.id, { status: s }),
              })),
            )
          }
        >
          {STATUS_META[c.status].label}
        </button>
        <span className="spacer" />
        {pov && <Avatar entity={pov} size={22} radius={7} />}
      </div>
      <a className="ocard-title" href={routeHref('write', c.id)}>
        {c.title}
      </a>
      <AutoTextarea
        className="ocard-syn"
        value={c.synopsis}
        placeholder="What happens here?"
        onChange={(v) => patchChapter(c.id, { synopsis: v })}
        ariaLabel="Synopsis"
      />
      <div className="ocard-foot faint tiny">
        {words ? `${fmtNum(words)} words` : 'Not started'}
        {c.wordGoal ? ` · goal ${fmtNum(c.wordGoal)}` : ''}
        {c.releaseDate ? ` · out ${c.releaseDate}` : ''}
      </div>
      {menu.node}
    </article>
  )
}
