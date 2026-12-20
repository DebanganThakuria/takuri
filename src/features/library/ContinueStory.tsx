import { ArrowRight } from 'lucide-react'
import type { ProjectMeta } from '../../lib/store'
import { relTime } from '../../lib/util'
import { BookCover } from '../../components/BookCover'

/** The most recent story, large, with its last chapter and ways back in. */
export function ContinueStory({
  story,
  onOpen,
}: {
  story: ProjectMeta
  onOpen: (id: string, chapter?: string) => void
}) {
  return (
    <div className="continue-card panel">
      <button className="continue-book" onClick={() => onOpen(story.id)}>
        <span aria-hidden="true" style={{ display: 'contents' }}>
          <BookCover
            seed={story.id}
            title={story.title}
            subtitle={story.subtitle}
            author={story.author}
            image={story.cover}
            theme={story.coverTheme}
            width={118}
          />
        </span>
        <span className="sr-only">Open {story.title}</span>
      </button>
      <div className="continue-text">
        <div className="faint small">Continue where you left off</div>
        <h2 className="display">{story.title}</h2>
        {story.last ? (
          <>
            <div className="continue-chapter small">{story.last.title}</div>
            {story.last.excerpt && <p className="continue-excerpt">{story.last.excerpt}</p>}
          </>
        ) : (
          <p className="muted small">{story.subtitle}</p>
        )}
        <div className="row" style={{ marginTop: 'auto', paddingTop: '0.9rem', flexWrap: 'wrap' }}>
          <button className="btn btn-primary" onClick={() => onOpen(story.id, story.last?.id)}>
            Continue writing <ArrowRight />
          </button>
          <button className="btn btn-ghost" onClick={() => onOpen(story.id)}>
            Story dashboard
          </button>
          <span className="spacer" />
          <span className="faint small">edited {relTime(story.updatedAt)}</span>
        </div>
      </div>
    </div>
  )
}
