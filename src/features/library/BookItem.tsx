import { Ellipsis } from 'lucide-react'
import type { ProjectMeta } from '../../lib/store'
import { fmtNum, plural, relTime } from '../../lib/util'
import { BookCover } from '../../components/BookCover'

/** One story on the shelf: its cover, counts and an options button. */
export function BookItem({
  story,
  onOpen,
  onOptions,
}: {
  story: ProjectMeta
  onOpen: () => void
  onOptions: (anchor: HTMLElement) => void
}) {
  return (
    <div className="book-item">
      <button className="book-open" onClick={onOpen}>
        <span aria-hidden="true" style={{ display: 'contents' }}>
          <BookCover
            seed={story.id}
            title={story.title}
            subtitle={story.subtitle}
            author={story.author}
            image={story.cover}
            theme={story.coverTheme}
            width={150}
          />
        </span>
        <span className="sr-only">Open {story.title}</span>
      </button>
      <div className="book-caption">
        <div className="grow" style={{ minWidth: 0 }}>
          <div className="book-name truncate">{story.title}</div>
          <div className="faint tiny truncate">
            {fmtNum(story.words)} words · {plural(story.chapters, 'chapter')} · {relTime(story.updatedAt)}
          </div>
        </div>
        <button
          className="icon-btn sm"
          aria-label={`Options for ${story.title}`}
          onClick={(e) => onOptions(e.currentTarget)}
        >
          <Ellipsis />
        </button>
      </div>
    </div>
  )
}
