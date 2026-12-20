import { useState } from 'react'
import { Plus } from 'lucide-react'
import { useStore } from '../../lib/store'
import { addChapter, orderedChapters } from '../../lib/actions'
import { fmtNum, plural } from '../../lib/util'
import { wordsOf } from '../../lib/cache'
import { OutlineCard } from './OutlineCard'

/** Every chapter as a card, by volume; drag cards to reorder. */
export function Outline() {
  const p = useStore((s) => s.project)!
  const update = useStore((s) => s.update)
  const [drag, setDrag] = useState<{ id: string; over?: string } | null>(null)
  const volumes = p.volumes.toSorted((a, b) => a.order - b.order)
  const drop = (targetId: string) => {
    if (!drag || drag.id === targetId) return setDrag(null)
    update((d) => {
      const moving = d.chapters.find((c) => c.id === drag.id)!
      const target = d.chapters.find((c) => c.id === targetId)!
      const list = d.chapters
        .filter((c) => c.volumeId === target.volumeId && c.id !== moving.id)
        .toSorted((a, b) => a.order - b.order)
      const idx = list.findIndex((c) => c.id === target.id)
      list.splice(idx, 0, moving)
      const oldVol = moving.volumeId
      moving.volumeId = target.volumeId
      list.forEach((c, i) => (c.order = i))
      d.chapters
        .filter((c) => c.volumeId === oldVol)
        .toSorted((a, b) => a.order - b.order)
        .forEach((c, i) => (c.order = i))
    })
    setDrag(null)
  }
  const numbers = new Map(orderedChapters(p).map((c, i) => [c.id, i + 1]))
  return (
    <div className="outline">
      {volumes.map((v) => {
        const list = p.chapters.filter((c) => c.volumeId === v.id).toSorted((a, b) => a.order - b.order)
        return (
          <section key={v.id} className="outline-vol">
            <h2 className="outline-vol-title">
              {v.title}
              <span className="faint small">
                {plural(list.length, 'chapter')} · {fmtNum(list.reduce((s, c) => s + wordsOf(c), 0))} words
              </span>
            </h2>
            <div className="outline-grid">
              {list.map((c) => {
                return (
                  <OutlineCard
                    key={c.id}
                    c={c}
                    n={numbers.get(c.id)!}
                    p={p}
                    dragging={drag?.id === c.id}
                    over={drag?.over === c.id}
                    onDragStart={() => setDrag({ id: c.id })}
                    onDragOver={() => drag && drag.over !== c.id && setDrag({ ...drag, over: c.id })}
                    onDrop={() => drop(c.id)}
                    onDragEnd={() => setDrag(null)}
                  />
                )
              })}
              <button className="outline-add" onClick={() => addChapter(v.id)}>
                <Plus /> Add chapter
              </button>
            </div>
          </section>
        )
      })}
    </div>
  )
}
