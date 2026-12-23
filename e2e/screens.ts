import type { Page } from '@playwright/test'
import { settle, type SampleIds } from './fixtures'

/**
 * One screen of the app as the button crawler and screen tests see it: where it
 * lives, and how to reach any state that needs a click (a tab, a menu, a panel).
 */
export interface Screen {
  name: string
  hash: (ids: SampleIds) => string
  /** Brings the screen into the state under test after navigating. */
  prepare?: (page: Page) => Promise<void>
  /** Restricts the crawl to controls inside this selector (dialogs, menus). */
  scope?: string
  /** The story is closed first, so the shelf is showing. */
  shelf?: boolean
  /** Also crawl the navigation rail (once is enough). */
  rail?: boolean
}

const click = (selector: string) => async (page: Page) => {
  await page.locator(selector).first().click()
  await settle(page)
}
const rightClick = (selector: string) => async (page: Page) => {
  await page.locator(selector).first().click({ button: 'right' })
  await settle(page)
}

export const SETTINGS_SECTIONS = [
  'appearance',
  'writing',
  'story',
  'world',
  'board',
  'data',
  'assistant',
  'shortcuts',
  'about',
] as const

/**
 * Gives two characters a move and an item two hand-overs, so the tracking screens have something to show. The
 * story is replaced, not edited, so that it reads the same each time.
 */
export async function trackSample(page: Page) {
  await page.evaluate(() => {
    window.__takuri!.useStore.setState((s) => {
      const p = s.project!
      const all = (kind: string) => p.entities.filter((e) => e.kind === kind)
      const [sefa, oduya] = all('character')
      const [emberfall, , archive] = all('location')
      const [crown] = all('item')
      const [one, two, three] = p.chapters
      const history = {
        [sefa.id]: [
          { id: 'hs_1', chapterId: one.id, placeId: emberfall.id, date: 318, note: 'Recruited at the well' },
          { id: 'hs_2', chapterId: three.id, placeId: archive.id },
        ],
        [oduya.id]: [{ id: 'hs_3', chapterId: one.id, placeId: emberfall.id }],
        [crown.id]: [
          { id: 'hs_4', chapterId: one.id, holderId: archive.id },
          { id: 'hs_5', chapterId: two.id, holderId: sefa.id, note: 'It answered her' },
        ],
      }
      const entities = p.entities.map((e) => (history[e.id] ? { ...e, history: history[e.id] } : e))
      return { project: { ...p, entities } }
    })
  })
  await settle(page)
}

/** An entry's Whereabouts or Holders tab, with records in it. */
export const historyTab = (label: 'Whereabouts' | 'Holders') => async (page: Page) => {
  await trackSample(page)
  await click(`.ent-tabs button:has-text("${label}")`)(page)
}

/** The passages of the sample's first chapter that `suggestSample` is about. */
export const SUGGESTED = {
  fix: { id: 'sug_fix', quote: 'said a voice behind her', text: 'a voice said behind her' },
  second: { id: 'sug_second', quote: 'She didn’t need to.', text: 'She did not need to.' },
  rewrite: {
    id: 'sug_rewrite',
    quote: 'Dark hair. She was sure of the dark hair.',
    text: 'Dark hair: of that much she was sure.',
  },
  note: { id: 'sug_note', quote: 'The fourth was missing entirely.', text: 'Does this pay off later?' },
  title: { id: 'sug_title', text: 'What the Fire Took' },
  synopsis: { id: 'sug_synopsis', text: 'To survive the Hollowed, Sefa burns her mother’s face.' },
  outdated: { id: 'sug_outdated', quote: 'a passage since rewritten', text: 'anything' },
}

/**
 * Puts two fixes, a rewrite, a note, a title, a synopsis and an out-of-date fix on the sample's first chapter,
 * as an assistant would have. The story is replaced, not edited, so that it reads the same each time.
 */
export async function suggestSample(page: Page) {
  await page.evaluate(async (suggested) => {
    // Runs in the page, where the dev server serves the app's own modules.
    const modulePath = '/src/lib/anchor.ts'
    const { anchorAt } = (await import(/* @vite-ignore */ modulePath)) as typeof import('../src/lib/anchor')
    window.__takuri!.useStore.setState((s) => {
      const p = s.project!
      const [first, ...rest] = p.chapters
      const suggestions = Object.entries(suggested).map(([name, about]) => {
        const kind = ({ second: 'fix', outdated: 'fix' } as Record<string, string>)[name] ?? name
        const quoted = 'quote' in about ? about.quote : first[name as 'title' | 'synopsis']
        const from = first.body.indexOf(quoted)
        const anchor =
          'quote' in about && from >= 0
            ? anchorAt(first.body, { from, to: from + quoted.length })
            : { quote: quoted, prefix: '', suffix: '' }
        return { ...about, ...anchor, kind: kind as 'fix', reason: 'It reads better.', at: 0 }
      })
      return { project: { ...p, chapters: [{ ...first, suggestions }, ...rest] } }
    })
  }, SUGGESTED)
  await settle(page)
}

const LONG_SENTENCES = [
  'The ash came down like snow on the square, and Sefa stood at the well with an empty bucket.',
  'Nobody had told her what burned in the night, and she did not mean to ask the men at the gate.',
  'Her mother used to say that a house keeps the smell of its last fire for a year.',
  'This one would keep it longer, she thought, long after the beams were cleared and the floor was swept.',
  'Across the square the baker was putting up his shutters although the morning had hardly begun.',
  'He saw her looking and turned his back with the care of a man who has practised it.',
  'She filled the bucket halfway, which was as much as she could carry without stopping.',
  'When she straightened, the voice behind her said her name as if it had every right to.',
]
/** A paragraph of real length, so that a fix quoting all of it cannot fit a card whole. */
export const LONG_PARAGRAPH = LONG_SENTENCES.join(' ')

/** Small fixes in a passage quoted whole, and a comma on its own. */
export const LONG_FIX = LONG_PARAGRAPH.replace('came down like', 'fell like').replace('practised', 'rehearsed')
export const COMMA_FIX = LONG_PARAGRAPH.replace(
  'This one would keep it longer, she',
  'This one would keep it longer she',
)
/** Nearly every sentence touched, so that the comparison is taller than the card may be. */
export const BUSY_FIX = LONG_SENTENCES.map((s) =>
  s.replace(/(\w+) (\w+)([.])$/, '$2 $1$3').replace(' the ', ' a '),
).join(' ')

/** Puts one suggestion about a long paragraph on the sample's first chapter, which that paragraph opens. */
export async function suggestLong(page: Page, text: string, kind: 'fix' | 'rewrite' = 'fix') {
  await page.evaluate(
    ([quote, replacement, as]) => {
      window.__takuri!.useStore.setState((s) => {
        const p = s.project!
        const [first, ...rest] = p.chapters
        const body = `${quote}\n\nShe did not turn round.\n`
        const suggestion = {
          id: 'sug_long',
          kind: as as 'fix',
          quote,
          prefix: '',
          suffix: '\n\nShe did not turn round.',
          text: replacement,
          reason: 'Tighter.',
          at: 0,
        }
        return { project: { ...p, chapters: [{ ...first, body, suggestions: [suggestion] }, ...rest] } }
      })
    },
    [LONG_PARAGRAPH, text, kind],
  )
  await settle(page)
}

/** The Review tab of a chapter with suggestions. */
export async function reviewTab(page: Page) {
  await suggestSample(page)
  await click('.insp-tabs button:has-text("Review")')(page)
}

/** A suggestion's card, opened from its mark in the text. */
export const suggestionCard = (id: string) => async (page: Page) => {
  await suggestSample(page)
  await click(`[data-suggestion="${id}"]`)(page)
}

/** The comparison of a rewrite, opened from the Review tab. */
export async function compareRewrite(page: Page) {
  await reviewTab(page)
  await click('.insp button[aria-label^="Compare"]')(page)
}

/** Shows the app as paired and connected, with a change by the assistant to list, without a takuri-mcp. */
export async function pairedAssistant(page: Page) {
  await page.evaluate(() => {
    const { useStore, useConnection } = window.__takuri!
    useConnection.setState({ paired: true, status: 'connected' })
    useStore.setState({ activity: [] })
    useStore.getState().applyAssistant((d) => void (d.subtitle += ' (revised)'), 'Revised the subtitle')
  })
  await settle(page)
}

/** The Assistant panel, opened from the rail. */
export async function assistantPanel(page: Page) {
  await pairedAssistant(page)
  await click('.assistant-rail')(page)
}

export const SCREENS: Screen[] = [
  { name: 'home', hash: () => '#/', rail: true },
  { name: 'write', hash: (i) => `#/write/${i.chapter}` },
  { name: 'write, read mode', hash: (i) => `#/write/${i.chapter}`, prepare: click('.write-bar button[title="Read"]') },
  {
    name: 'write, in scene',
    hash: (i) => `#/write/${i.chapter}`,
    prepare: click('.insp-tabs button:has-text("In scene")'),
  },
  { name: 'write, review', hash: (i) => `#/write/${i.chapter}`, prepare: reviewTab, scope: '.insp' },
  { name: 'write, suggested details', hash: (i) => `#/write/${i.chapter}`, prepare: suggestSample },
  {
    name: 'write, suggestion card',
    hash: (i) => `#/write/${i.chapter}`,
    prepare: suggestionCard(SUGGESTED.fix.id),
    scope: '.sugg-card',
  },
  { name: 'compare a rewrite', hash: (i) => `#/write/${i.chapter}`, prepare: compareRewrite, scope: '.modal' },
  { name: 'write, chapter menu', hash: (i) => `#/write/${i.chapter}`, prepare: rightClick('.ch-row') },
  { name: 'board', hash: () => '#/board' },
  { name: 'timeline', hash: () => '#/timeline' },
  { name: 'timeline, list', hash: () => '#/timeline', prepare: click('button[title="Chronological list"]') },
  { name: 'timeline, event panel', hash: () => '#/timeline', prepare: click('.tl-ev') },
  { name: 'codex list', hash: () => '#/codex/character' },
  { name: 'codex character', hash: (i) => `#/codex/character/${i.character}` },
  {
    name: 'codex progression',
    hash: (i) => `#/codex/character/${i.character}`,
    prepare: click('.ent-tabs button:has-text("Progression")'),
  },
  {
    name: 'codex appearances',
    hash: (i) => `#/codex/character/${i.character}`,
    prepare: click('.ent-tabs button:has-text("Appearances")'),
  },
  { name: 'codex location', hash: (i) => `#/codex/location/${i.location}` },
  { name: 'codex item', hash: (i) => `#/codex/item/${i.item}` },
  { name: 'codex faction', hash: (i) => `#/codex/faction/${i.faction}` },
  { name: 'codex lore', hash: (i) => `#/codex/lore/${i.lore}` },
  {
    name: 'codex whereabouts',
    hash: (i) => `#/codex/character/${i.character}`,
    prepare: historyTab('Whereabouts'),
  },
  { name: 'codex holders', hash: (i) => `#/codex/item/${i.item}`, prepare: historyTab('Holders') },
  { name: 'where is everyone', hash: () => '#/codex/where', prepare: trackSample },
  { name: 'atlas', hash: (i) => `#/atlas/${i.map}` },
  {
    name: 'atlas, tile picked',
    hash: (i) => `#/atlas/${i.map}`,
    prepare: click('.tile-palette button[aria-label="Tundra grass"]'),
  },
  {
    name: 'atlas, map menu',
    hash: (i) => `#/atlas/${i.map}`,
    prepare: click('button[title="Map options"]'),
    scope: '.menu',
  },
  {
    name: 'atlas, hex menu',
    hash: (i) => `#/atlas/${i.map}`,
    prepare: async (page) => {
      await page.locator('.map-canvas > svg').click({ position: { x: 40, y: 40 } })
      await settle(page)
    },
    scope: '.menu',
  },
  {
    name: 'atlas, place picker',
    hash: (i) => `#/atlas/${i.map}`,
    prepare: async (page) => {
      await page.locator('.map-canvas > svg').click({ position: { x: 40, y: 40 } })
      await page.locator('.menu').getByText('Mark as a place').click()
      await settle(page)
    },
    scope: '.modal',
  },
  {
    name: 'atlas, legacy map',
    hash: (i) => `#/atlas/${i.map}`,
    prepare: async (page) => {
      await page.evaluate(() => {
        const legacy = { kind: 'image' as const, id: 'map_legacy', name: 'Old chart', pins: [], journeys: [] }
        window.__takuri!.useStore.setState((s) => ({ project: { ...s.project!, maps: [...s.project!.maps, legacy] } }))
        location.hash = '#/atlas/map_legacy'
      })
      await settle(page)
    },
  },
  { name: 'plot outline', hash: () => '#/plot' },
  { name: 'plot arcs', hash: () => '#/plot/arcs' },
  { name: 'plot plants', hash: () => '#/plot/plants' },
  ...SETTINGS_SECTIONS.map((s): Screen => ({ name: `settings ${s}`, hash: () => `#/settings/${s}` })),
  { name: 'settings assistant, paired', hash: () => '#/settings/assistant', prepare: pairedAssistant },
  { name: 'assistant panel', hash: () => '#/', prepare: assistantPanel, scope: '.modal' },
  {
    name: 'command palette',
    hash: () => '#/',
    prepare: async (page) => {
      await page.keyboard.press('ControlOrMeta+k')
      await settle(page)
    },
    scope: '.palette',
  },
  { name: 'story switcher', hash: () => '#/', prepare: click('.rail-logo'), scope: '.switcher' },
  { name: 'shelf', hash: () => '#/', shelf: true },
  { name: 'new story dialog', hash: () => '#/', shelf: true, prepare: click('.book-new'), scope: '.modal' },
  {
    name: 'shelf book menu',
    hash: () => '#/',
    shelf: true,
    prepare: click('.book-item button[aria-label^="Options"]'),
    scope: '.menu',
  },
]
