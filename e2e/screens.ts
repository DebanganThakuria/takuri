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
  'shortcuts',
  'about',
] as const

export const SCREENS: Screen[] = [
  { name: 'home', hash: () => '#/', rail: true },
  { name: 'write', hash: (i) => `#/write/${i.chapter}` },
  { name: 'write, read mode', hash: (i) => `#/write/${i.chapter}`, prepare: click('.write-bar button[title="Read"]') },
  {
    name: 'write, in scene',
    hash: (i) => `#/write/${i.chapter}`,
    prepare: click('.insp-tabs button:has-text("In scene")'),
  },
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
