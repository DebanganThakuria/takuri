import type { Project } from './types'
import { blankProject, newChapter, newVolume } from './actions'
import { varrowMap } from './atlas/sampleMap'
import { addSampleCodex, type SampleCast, type SampleChapters } from './sampleCodex'
import { CHAPTER_ONE, CHAPTER_THREE_OUTLINE, CHAPTER_TWO } from './sampleProse'
import { smarten, today, toISODate, uid } from './util'

/** A chapter in volume `vol` at `order`, with extra fields filled in. */
const mk = (vol: string, order: number, title: string, extra: object) =>
  Object.assign(newChapter(vol, order, title), extra)

/** Two volumes and six chapters in different states; returns the five the rest of the sample refers to. */
function addChapters(p: Project): SampleChapters {
  const v1 = p.volumes[0]
  v1.title = 'Volume One: Cinders'
  const v2 = newVolume('Volume Two: Blaze', 1)
  p.volumes.push(v2)
  const c1 = p.chapters[0]
  Object.assign(c1, {
    title: 'The Girl Who Forgot Her Mother',
    body: smarten(CHAPTER_ONE),
    status: 'revised',
    synopsis: 'Sefa burns her mother’s face to survive the Hollowed. Oduya recruits her.',
    wordGoal: 2500,
  })
  const c2 = mk(v1.id, 1, 'Lanterns at Dusk', {
    body: smarten(CHAPTER_TWO),
    status: 'draft',
    synopsis: 'The Archive. Tamsin. The tiers of Kindling.',
  })
  const c3 = mk(v1.id, 2, 'Trial of Ash', {
    body: CHAPTER_THREE_OUTLINE,
    status: 'outline',
    synopsis: 'Sefa vs Corvin. The crown answers.',
  })
  const c4 = mk(v1.id, 3, 'The Northless Compass', {
    status: 'outline',
    synopsis: 'Tamsin’s compass points at the Isle of Gloam.',
  })
  const c5 = mk(v1.id, 4, 'Saltmere', { status: 'idea', synopsis: 'Flight through the marshes. Oduya is taken.' })
  const c6 = mk(v2.id, 0, 'What the Fire Keeps', {
    status: 'idea',
    synopsis: 'Sefa learns the Hollow Queen was once a kindler.',
  })
  p.chapters.push(c2, c3, c4, c5, c6)
  const d = new Date()
  ;[c1, c2, c3, c4, c5].forEach((c, i) => {
    const r = new Date(d)
    r.setDate(d.getDate() + i * 2 - 2)
    c.releaseDate = toISODate(r)
  })
  return { c1, c2, c3, c4, c5 }
}

/** The sample board: who wants what, with threads between the cards. */
function addBoard(p: Project, cast: SampleCast) {
  const { sefa, oduya, tamsin, corvin, queen, crown } = cast
  const board = p.boards[0]
  board.name = 'Who wants what'
  const card = (id: string, x: number, y: number) => {
    const c = { id: uid('card'), ref: { type: 'entity' as const, id }, x, y }
    board.cards.push(c)
    return c.id
  }
  const kS = card(sefa.id, 420, 260)
  const kO = card(oduya.id, 60, 80)
  const kT = card(tamsin.id, 80, 430)
  const kC = card(corvin.id, 800, 80)
  const kQ = card(queen.id, 820, 460)
  const kCr = card(crown.id, 1180, 260)
  const note = {
    id: uid('card'),
    ref: { type: 'note' as const },
    x: -300,
    y: 300,
    text: 'Twist: Oduya trained the Hollow Queen. Reveal in Volume Two.',
    color: '#E3B04B',
  }
  board.cards.push(note)
  const th = (from: string, to: string, label: string, color: string, style: 'solid' | 'dashed' | 'dotted' = 'solid') =>
    board.threads.push({ id: uid('th'), from, to, label, color, style })
  th(kO, kS, 'mentors', '#E3B04B')
  th(kT, kS, 'anchor', '#4DB3A0')
  th(kC, kS, 'rivals', '#C46FB0', 'dashed')
  th(kQ, kS, 'hunts', '#8D7BE0')
  th(kQ, kO, 'former student', '#8D7BE0', 'dotted')
  th(kC, kCr, 'heir to', '#C46FB0')
  th(kQ, kCr, 'wants', '#D9616B', 'dashed')
  th(note.id, kO, 'secret', '#E3B04B', 'dotted')
}

/** The sample calendar, lanes and events. */
function addTimeline(p: Project, chapters: SampleChapters, cast: SampleCast) {
  const { c1, c3, c5 } = chapters
  const { sefa, oduya, tamsin, corvin, queen } = cast
  p.calendar = {
    unit: 'Year',
    eras: [
      { id: uid('era'), name: 'Age of Lanterns', start: 270, color: '#E3B04B' },
      { id: uid('era'), name: 'The Ashfall', start: 300, color: '#D9616B' },
    ],
  }
  const lWorld = p.lanes[0]
  lWorld.name = 'The world'
  lWorld.color = '#B98A5E'
  const lSefa = { id: uid('lane'), name: 'Sefa', color: '#D9616B' }
  const lCorvin = { id: uid('lane'), name: 'Corvin', color: '#C46FB0' }
  const lQueen = { id: uid('lane'), name: 'The Hollow Queen', color: '#8D7BE0' }
  p.lanes.push(lSefa, lCorvin, lQueen)
  const ev = (laneId: string, start: number, title: string, summary = '', extra: object = {}) =>
    p.events.push({ id: uid('ev'), laneId, start, title, summary, entityIds: [], ...extra })
  ev(lWorld.id, 274, 'The Lantern Archive opens', 'The Order begins bottling memories in Emberfall.')
  ev(lWorld.id, 292, 'Oduya’s best student vanishes', '', { entityIds: [oduya.id] })
  ev(lQueen.id, 298, 'Gloamspire rises', 'A tower grows out of the sea overnight.', { end: 300 })
  ev(lWorld.id, 300, 'The Ashfall begins', 'Ash falls on Varrow and never stops.', { end: 304 })
  ev(lSefa.id, 301, 'Sefa born', '', { entityIds: [sefa.id] })
  ev(lCorvin.id, 300, 'Corvin born', '', { entityIds: [corvin.id] })
  ev(lSefa.id, 318, 'Hollowed on the roof', 'Sefa burns her mother’s face.', {
    chapterId: c1.id,
    entityIds: [sefa.id, tamsin.id],
  })
  ev(lSefa.id, 318.3, 'Trial of Ash', '', { chapterId: c3.id, entityIds: [sefa.id, corvin.id] })
  ev(lCorvin.id, 316, 'Burns his father', 'Gives up his last memory of the old king.', { entityIds: [corvin.id] })
  ev(lQueen.id, 318.6, 'Takes Oduya', '', { chapterId: c5.id, entityIds: [queen.id, oduya.id] })
}

/** The sample arcs and plants. */
function addPlot(p: Project, chapters: SampleChapters) {
  const { c1, c3, c4 } = chapters
  p.arcs = [
    {
      id: uid('arc'),
      name: 'Sefa learns the price',
      color: '#D9616B',
      summary: 'From spending herself carelessly to choosing what to lose.',
      beats: [
        { id: uid('b'), title: 'Burns something precious to survive', note: '', chapterId: c1.id, done: true },
        { id: uid('b'), title: 'Refuses to burn Tamsin', note: '', chapterId: c3.id, done: false },
        { id: uid('b'), title: 'Burns a stranger’s memory, hates herself', note: 'Blaze tier', done: false },
        { id: uid('b'), title: 'Chooses to remember instead of win', note: 'Volume climax', done: false },
      ],
    },
    {
      id: uid('arc'),
      name: 'The Queen’s origin',
      color: '#8D7BE0',
      summary: 'Slow reveal that the Hollow Queen was Oduya’s student.',
      beats: [
        { id: uid('b'), title: 'Oduya’s missing finger', note: '', chapterId: c1.id, done: true },
        { id: uid('b'), title: 'A bottled memory in the Archive with the Queen’s young face', note: '', done: false },
      ],
    },
  ]
  p.plants = [
    {
      id: uid('pl'),
      title: 'Oduya’s missing finger',
      note: 'She burned it off to stop her student.',
      plantedIn: c1.id,
      importance: 'critical',
    },
    {
      id: uid('pl'),
      title: 'Northless never points north',
      note: 'It points at whatever Tamsin has forgotten.',
      plantedIn: c4.id,
      importance: 'major',
    },
    {
      id: uid('pl'),
      title: 'Sefa’s reflection feels like a stranger',
      note: '',
      plantedIn: c1.id,
      paidIn: c3.id,
      importance: 'minor',
    },
  ]
}

/** A little writing history so the dashboard has something to show. */
function writingLog(): Record<string, number> {
  const log: Record<string, number> = {}
  for (let i = 1; i < 30; i++) {
    const day = new Date()
    day.setDate(day.getDate() - i)
    if ((i * 7) % 5 === 0) continue
    log[toISODate(day)] = 600 + ((i * 397) % 2100)
  }
  log[today()] = 420
  return log
}

/** The welcome sample: The Ashen Crown, a short story with a codex, a board, a timeline, a map and a plot. */
export function sampleProject(): Project {
  const p = blankProject('The Ashen Crown')
  p.subtitle = 'Book One of the Kindling Cycle'
  p.author = 'You'
  p.genre = 'Progression fantasy'
  p.synopsis =
    'An orphan who can burn her own memories into fire is taken in by an order of archivists, just as the Hollow Queen begins collecting the kingdom’s past.'
  p.dailyGoal = 2000

  const kindling = {
    id: uid('ps'),
    name: 'Kindling',
    stats: ['Will', 'Memory', 'Control'],
    tiers: [
      { id: uid('t'), name: 'Spark', color: '#E3B04B', description: 'Can light a candle by burning a trivial memory.' },
      { id: uid('t'), name: 'Flicker', color: '#E8875B', description: 'Sustained flame. Small memories, small fires.' },
      {
        id: uid('t'),
        name: 'Flame',
        color: '#D9616B',
        description: 'Combat-grade fire. Chooses which memory to spend.',
      },
      { id: uid('t'), name: 'Blaze', color: '#C46FB0', description: 'Can burn memories that are not their own.' },
      { id: uid('t'), name: 'Pyre', color: '#8D7BE0', description: 'Shapes fire into lasting constructs.' },
      {
        id: uid('t'),
        name: 'Phoenix',
        color: '#5A9FD6',
        description: 'Legend. Said to remember everything they burn.',
      },
    ],
  }
  p.powerSystems = [kindling]

  const chapters = addChapters(p)
  const cast = addSampleCodex(p, chapters, kindling.id)
  addBoard(p, cast)
  addTimeline(p, chapters, cast)
  p.maps = [varrowMap({ emberfall: cast.emberfall.id, saltmere: cast.saltmere.id, gloam: cast.gloam.id }, cast.sefa.id)]
  addPlot(p, chapters)
  p.writingLog = writingLog()
  return p
}
