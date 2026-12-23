import { useMemo } from 'react'
import { ArrowLeft, ChevronLeft, ChevronRight, MapPin } from 'lucide-react'
import { useStore } from '../../lib/store'
import { go, routeHref } from '../../lib/router'
import { orderedChapters } from '../../lib/model'
import { describeState, everyoneAt, type State } from '../../lib/tracking'
import type { Entity, Project } from '../../lib/types'
import { Avatar } from '../../components/ui'
import { GuideButton } from '../../components/guide/GuideButton'

type Row = { entity: Entity; state: State }

const placeOf = (state: State) => ('placeId' in state ? state.placeId : undefined)
const holderOf = (state: State) => (state.at === 'holder' ? state.holderId : undefined)

/** A link to an entry, with its avatar. */
function Who({ entity }: { entity: Entity }) {
  return (
    <a className="where-who" href={routeHref('codex', entity.kind, entity.id)}>
      <Avatar entity={entity} size={24} radius={7} />
      <span>{entity.name}</span>
    </a>
  )
}

/** One place: the characters there, what each carries, and what lies there. */
function Place({ place, rows }: { place: Entity; rows: Row[] }) {
  const here = rows.filter((r) => placeOf(r.state) === place.id)
  const characters = here.filter((r) => r.entity.kind === 'character')
  const lying = here.filter((r) => r.state.at === 'place' && r.entity.kind === 'item')
  return (
    <section className="panel where-place" aria-label={place.name}>
      <h3>
        <a href={routeHref('codex', 'location', place.id)}>{place.name}</a>
      </h3>
      <ul>
        {characters.map(({ entity }) => (
          <li key={entity.id}>
            <Who entity={entity} />
            <span className="where-carries">
              {here
                .filter((r) => holderOf(r.state) === entity.id)
                .map((r) => (
                  <a key={r.entity.id} className="chip" href={routeHref('codex', 'item', r.entity.id)}>
                    {r.entity.name}
                  </a>
                ))}
            </span>
          </li>
        ))}
        {lying.map(({ entity }) => (
          <li key={entity.id}>
            <Who entity={entity} />
            <span className="faint tiny">lies here</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Every item with who holds it, or what else is known of it. */
function Holdings({ p, rows }: { p: Project; rows: Row[] }) {
  return (
    <section className="panel where-list">
      <h2 className="section-title">Who holds what</h2>
      <ul>
        {rows.map(({ entity, state }) => {
          const holder = p.entities.find((e) => e.id === holderOf(state))
          const place = state.at === 'holder' ? p.entities.find((e) => e.id === state.placeId) : undefined
          return (
            <li key={entity.id}>
              <Who entity={entity} />
              <span className="small muted">
                {holder ? (
                  <>
                    Held by <a href={routeHref('codex', holder.kind, holder.id)}>{holder.name}</a>
                    {place && `, in ${place.name}`}
                  </>
                ) : (
                  (describeState(p, entity, state) ?? 'Not known')
                )}
              </span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** Where every character is and who holds every item, as of the chapter picked. */
export function WhereView({ chapterId }: { chapterId?: string }) {
  const p = useStore((s) => s.project)!
  const chapters = useMemo(() => orderedChapters(p), [p])
  // Without a chapter in the address: the furthest one with any text.
  const chapter = chapters.find((c) => c.id === chapterId) ?? chapters.findLast((c) => c.body.trim()) ?? chapters.at(0)
  const rows = useMemo(() => (chapter ? everyoneAt(p, chapter.id) : []), [p, chapter])
  const index = chapter ? chapters.indexOf(chapter) : -1
  const places = p.entities
    .filter((e) => rows.some((r) => placeOf(r.state) === e.id))
    .toSorted((a, b) => a.name.localeCompare(b.name))
  const characters = rows.filter((r) => r.entity.kind === 'character')
  const unplaced = characters.filter((r) => !placeOf(r.state))
  const items = rows.filter((r) => r.entity.kind === 'item')
  const show = (i: number) => go('codex', 'where', chapters[i].id)

  return (
    <div className="page">
      <div className="page-inner where">
        <a className="btn btn-ghost btn-sm" href={routeHref('codex', 'character')}>
          <ArrowLeft /> Codex
        </a>
        <header className="page-head">
          <div className="grow">
            <div className="title-row">
              <h1 className="display page-title">Where is everyone</h1>
              <GuideButton id="codex" />
            </div>
            <p className="muted page-sub">As the reader knows it by the chapter you pick.</p>
          </div>
          {chapter && (
            <div className="row where-pick">
              <button
                className="icon-btn"
                aria-label="Previous chapter"
                disabled={!index}
                onClick={() => show(index - 1)}
              >
                <ChevronLeft />
              </button>
              <select
                className="select"
                aria-label="Chapter"
                value={chapter.id}
                onChange={(e) => go('codex', 'where', e.target.value)}
              >
                {chapters.map((c, i) => (
                  <option key={c.id} value={c.id}>
                    {i + 1}. {c.title}
                  </option>
                ))}
              </select>
              <button
                className="icon-btn"
                aria-label="Next chapter"
                disabled={index === chapters.length - 1}
                onClick={() => show(index + 1)}
              >
                <ChevronRight />
              </button>
            </div>
          )}
        </header>
        {p.entities.every((e) => !e.history.length) && (
          <div className="empty panel">
            <MapPin />
            <p>
              Nothing is tracked yet. Open a character and record a move under Whereabouts, or an item and record a
              hand-over under Holders.
            </p>
          </div>
        )}
        {places.length > 0 && (
          <div className="where-places">
            {places.map((place) => (
              <Place key={place.id} place={place} rows={rows} />
            ))}
          </div>
        )}
        <div className="where-rest">
          {unplaced.length > 0 && (
            <section className="panel where-list">
              <h2 className="section-title">Whereabouts not known</h2>
              <ul>
                {unplaced.map(({ entity, state }) => (
                  <li key={entity.id}>
                    <Who entity={entity} />
                    <span className="small muted">{describeState(p, entity, state)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {items.length > 0 && <Holdings p={p} rows={items} />}
        </div>
      </div>
    </div>
  )
}
