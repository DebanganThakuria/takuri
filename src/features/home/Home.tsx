import { useMemo } from 'react'
import { Flame, ImagePlus, PenLine, Plus, Waypoints } from 'lucide-react'
import { useNow } from '../../lib/hooks'
import { useStore } from '../../lib/store'
import { routeHref, go } from '../../lib/router'
import { addChapter, orderedChapters } from '../../lib/actions'
import { totalWords } from '../../lib/cache'
import { fmtNum, toISODate, plural } from '../../lib/util'
import { InlineText } from '../../components/ui'
import { BookCover } from '../../components/BookCover'
import { ArcsCard } from './cards/ArcsCard'
import { ContinueCard } from './cards/ContinueCard'
import { LooseThreads } from './cards/LooseThreads'
import { Manuscript } from './cards/Manuscript'
import { OnStage } from './cards/OnStage'
import { Recent } from './cards/Recent'
import { Releases } from './cards/Releases'
import { Rhythm } from './cards/Rhythm'
import { TimelineGlimpse } from './cards/TimelineGlimpse'
import { GoalRing } from './GoalRing'
import { stagger } from './stagger'
import { streakOf } from './streak'
import '../../styles/home.css'
import { GuideButton } from '../../components/guide/GuideButton'

/** The story's home: everything at a glance the moment it opens. */
export function Home() {
  const p = useStore((s) => s.project)!
  const update = useStore((s) => s.update)
  const chapters = useMemo(() => orderedChapters(p), [p])
  const total = totalWords(p.chapters)
  const now = useNow()
  const todayWords = p.writingLog[toISODate(now)] ?? 0
  const streak = streakOf(p.writingLog, now)
  const last = useMemo(() => p.chapters.toSorted((a, b) => b.updatedAt - a.updatedAt)[0], [p.chapters])
  const started = new Date(p.createdAt).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
  const hour = now.getHours()
  const greet = hour < 5 ? 'Writing late' : hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'

  return (
    <div className="page dash">
      <div className="page-inner">
        <header className="dash-hero" style={stagger(0)}>
          <div className="dash-side">
            <a className="dash-cover" href={routeHref('settings', 'story')} title="Change the cover">
              <BookCover
                seed={p.id}
                title={p.title}
                subtitle={p.subtitle}
                author={p.author}
                image={p.cover}
                theme={p.coverTheme}
                width={150}
              />
              <span className="dash-cover-hint">
                <ImagePlus size={14} /> Cover
              </span>
            </a>
            <section className="dash-today panel" aria-label="Today">
              <div className="card-title">
                <Flame size={16} /> Today
              </div>
              <GoalRing value={todayWords} goal={p.dailyGoal} />
              <div className="today-meta">
                <div>
                  <strong>{fmtNum(todayWords)}</strong> of{' '}
                  <input
                    className="goal-input"
                    type="number"
                    min={50}
                    step={50}
                    value={p.dailyGoal}
                    aria-label="Daily word goal"
                    onChange={(e) =>
                      update((d) => void (d.dailyGoal = Math.max(50, Number(e.target.value) || 0)), 'goal')
                    }
                  />{' '}
                  words
                </div>
                <div className="faint small">{streak ? `${plural(streak, 'day')} streak` : 'Start a streak today'}</div>
              </div>
            </section>
          </div>
          <div className="dash-id">
            <div className="faint small">
              {greet}. {streak > 1 ? `${streak} days in a row.` : 'Every word counts.'}
            </div>
            <InlineText
              className="ghost-input display dash-title"
              value={p.title}
              onChange={(v) => update((d) => void (d.title = v), 'title')}
              ariaLabel="Story title"
            />
            <InlineText
              className="ghost-input dash-sub"
              value={p.subtitle}
              placeholder="Add a subtitle or series name"
              onChange={(v) => update((d) => void (d.subtitle = v), 'subtitle')}
              ariaLabel="Subtitle"
            />
            <InlineText
              multiline
              className="ghost-input dash-premise"
              value={p.synopsis}
              placeholder="What is this story about? One or two sentences."
              onChange={(v) => update((d) => void (d.synopsis = v.replace(/\n/g, ' ')), 'synopsis')}
              ariaLabel="Premise"
            />
            <p className="dash-meta faint small">
              {[
                p.genre,
                p.author && `by ${p.author}`,
                `${fmtNum(total)} words`,
                plural(chapters.length, 'chapter'),
                plural(p.volumes.length, 'volume'),
                `begun ${started}`,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
            <div className="dash-actions">
              <GuideButton id="home" />
              {last ? (
                <a className="btn btn-primary btn-lg" href={routeHref('write', last.id)}>
                  <PenLine /> Continue writing
                </a>
              ) : null}
              <button className="btn btn-lg" onClick={() => go('write', addChapter().id)}>
                <Plus /> New chapter
              </button>
              <a className="btn btn-ghost btn-lg hide-sm" href={routeHref('board')}>
                <Waypoints /> Board
              </a>
            </div>
          </div>
        </header>

        <div className="dash-grid">
          <ContinueCard p={p} />
          <Rhythm p={p} now={now} />
          <Manuscript p={p} />
          <OnStage p={p} />
          <Releases p={p} />
          <LooseThreads p={p} />
          <ArcsCard p={p} />
          <Recent p={p} />
          <TimelineGlimpse p={p} />
        </div>
      </div>
    </div>
  )
}
