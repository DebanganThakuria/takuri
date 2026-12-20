import type { Page } from '@playwright/test'
import { collect } from './crawl'
import { settle, type SampleIds } from './fixtures'

/** A small seeded random source (mulberry32), so a run replays exactly from its seed. */
export class Rng {
  private state: number

  constructor(seed: number) {
    this.state = seed >>> 0
  }

  /** The next number in [0, 1). */
  next() {
    this.state = (this.state + 0x6d2b79f5) >>> 0
    let t = this.state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }

  /** A whole number in [0, n). */
  int(n: number) {
    return Math.floor(this.next() * n)
  }

  /** A random item of a non-empty list. */
  pick<T>(items: readonly T[]): T {
    return items[this.int(items.length)]
  }

  /** An item chosen with odds proportional to its weight. */
  weighted<T extends { weight: number }>(items: readonly T[]): T {
    let roll = this.next() * items.reduce((sum, i) => sum + i.weight, 0)
    return items.find((i) => (roll -= i.weight) < 0) ?? items[items.length - 1]
  }

  /** A short string of letters, digits, spaces and the characters Markdown and YAML care about. */
  text() {
    const alphabet = 'abc xyz ABC 019 [[]] ---:#*_%>`"\'\\{}|~é漢\n'
    return Array.from({ length: 1 + this.int(24) }, () => alphabet[this.int(alphabet.length)]).join('')
  }
}

/** What an action needs: the page, the random source and the sample story's ids. */
interface Ctx {
  page: Page
  rng: Rng
  ids: SampleIds
}

/** One kind of random action; `run` returns a short description for the replay log, or null when there was nothing to act on. */
interface Action {
  name: string
  weight: number
  run: (ctx: Ctx) => Promise<string | null>
}

/** Surfaces dragged and clicked at random points: the board, its cards, the map and the timeline. */
const SURFACES = '.react-flow__pane, .react-flow__node, .map-canvas > svg, .tl-canvas'
const KEYS = [
  'Escape',
  'Enter',
  'Backspace',
  'Tab',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'ControlOrMeta+z',
  'ControlOrMeta+Shift+z',
  'ControlOrMeta+k',
  'Alt+Digit1',
  'Alt+Digit2',
  'Alt+Digit3',
  'Alt+Digit4',
  'Alt+Digit5',
  'Alt+Digit6',
  'Alt+Digit7',
  'Shift+?',
]
const THEMES = ['sepia', 'sepia-night', 'salt', 'wine', 'rosewater', 'hearth', 'dusk', 'meadow']
/** Controls that would end the story under test; clicking them proves nothing. */
const LEAVES_STORY = /^Delete\b|^Change library folder/

/** A random point inside a random visible surface, or null when none is showing. */
async function surfacePoint({ page, rng }: Ctx) {
  const boxes = await page.locator(SURFACES).evaluateAll((els) =>
    els
      .filter((el) => el.checkVisibility())
      .map((el) => el.getBoundingClientRect())
      .filter((b) => b.width > 8 && b.height > 8)
      .map((b) => ({ x: b.x, y: b.y, width: b.width, height: b.height })),
  )
  if (!boxes.length) return null
  const b = rng.pick(boxes)
  const at = () => ({ x: b.x + 2 + rng.next() * (b.width - 4), y: b.y + 2 + rng.next() * (b.height - 4) })
  return at
}

const ACTIONS: Action[] = [
  {
    name: 'click a control',
    weight: 30,
    async run({ page, rng }) {
      const labels = await collect(page, undefined, 'm', false)
      const choices = labels.map((label, i) => ({ label, i })).filter((c) => !LEAVES_STORY.test(c.label))
      if (!choices.length) return null
      const { label, i } = rng.pick(choices)
      await page
        .locator(`[data-crawl-m="${i}"]`)
        .click({ timeout: 1500, button: rng.next() < 0.1 ? 'right' : 'left' })
        .catch(() => undefined)
      return `click "${label}"`
    },
  },
  {
    name: 'click a surface',
    weight: 10,
    async run(ctx) {
      const at = await surfacePoint(ctx)
      if (!at) return null
      const { x, y } = at()
      await ctx.page.mouse.click(x, y, { button: ctx.rng.next() < 0.15 ? 'right' : 'left' })
      return `click surface at ${Math.round(x)},${Math.round(y)}`
    },
  },
  {
    name: 'drag on a surface',
    weight: 10,
    async run(ctx) {
      const at = await surfacePoint(ctx)
      if (!at) return null
      const from = at()
      const to = at()
      await ctx.page.mouse.move(from.x, from.y)
      await ctx.page.mouse.down()
      await ctx.page.mouse.move(to.x, to.y, { steps: 6 })
      await ctx.page.mouse.up()
      return `drag ${Math.round(from.x)},${Math.round(from.y)} to ${Math.round(to.x)},${Math.round(to.y)}`
    },
  },
  {
    name: 'type text',
    weight: 15,
    async run({ page, rng }) {
      if (!(await page.evaluate(() => document.activeElement?.matches('input, textarea, [contenteditable="true"]')))) {
        const editor = page.locator('.cm-content')
        if (await editor.count())
          await editor
            .first()
            .click({ timeout: 1500 })
            .catch(() => undefined)
      }
      const text = rng.text()
      await page.keyboard.type(text, { delay: 0 })
      return `type ${JSON.stringify(text)}`
    },
  },
  {
    name: 'press a key',
    weight: 15,
    async run({ page, rng }) {
      const key = rng.pick(KEYS)
      await page.keyboard.press(key)
      return `press ${key}`
    },
  },
  {
    name: 'answer a dialog',
    weight: 8,
    async run({ page, rng }) {
      const dialog = page.locator('.modal').last()
      if (!(await dialog.count())) return null
      const wipes = (await dialog.locator('.btn-danger-solid').allInnerTexts()).some((t) => /story/i.test(t))
      if (rng.next() < 0.5 || wipes) await page.keyboard.press('Escape')
      else
        await dialog
          .locator('.modal-foot .btn')
          .last()
          .click({ timeout: 1500 })
          .catch(() => undefined)
      return 'answer dialog'
    },
  },
  {
    name: 'switch theme',
    weight: 3,
    async run({ page, rng }) {
      const theme = rng.pick(THEMES)
      await page.evaluate((t) => window.__takuri!.useStore.getState().setSettings({ theme: t as never }), theme)
      return `theme ${theme}`
    },
  },
  {
    name: 'resize',
    weight: 3,
    async run({ page, rng }) {
      const size = rng.pick([
        { width: 1440, height: 900 },
        { width: 390, height: 844 },
        { width: 820, height: 1180 },
      ])
      await page.setViewportSize(size)
      return `resize ${size.width}x${size.height}`
    },
  },
  {
    name: 'go to a route',
    weight: 6,
    async run({ page, rng, ids }) {
      const route = rng.pick([
        '',
        `write/${ids.chapter}`,
        'board',
        'timeline',
        `codex/character/${ids.character}`,
        `codex/location/${ids.location}`,
        `atlas/${ids.map}`,
        'plot',
        'plot/arcs',
        'plot/plants',
        'settings/appearance',
        'settings/data',
        'nowhere/at/all',
      ])
      await page.evaluate((r) => (location.hash = `#/${r}`), route)
      return `go #/${route}`
    },
  },
]

/** Performs one random action (trying another when there is nothing to act on) and returns what it was. */
export async function act(ctx: Ctx) {
  for (let attempt = 0; attempt < 8; attempt++) {
    const what = await ctx.rng.weighted(ACTIONS).run(ctx)
    if (what === null) continue
    await settle(ctx.page).catch(() => undefined)
    return what
  }
  return 'nothing to do'
}
