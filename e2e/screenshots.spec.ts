// Regenerates the README screenshots in docs/screenshots from the sample story.
// Opt-in, because it overwrites tracked images: `make screenshots` or `TAKURI_SCREENSHOTS=1 npx playwright test screenshots`.
import type { Page } from '@playwright/test'
import type { ThemeId } from '../src/lib/types'
import { settle, test, type SampleIds } from './fixtures'

const DIR = 'docs/screenshots'

/** One README image: where to go, and what to click once there. */
interface Shot {
  file: string
  hash: (ids: SampleIds) => string
  theme?: ThemeId
  shelf?: boolean
  prepare?: (page: Page) => Promise<void>
}

const SHOTS: Shot[] = [
  { file: 'shelf', hash: () => '#/', shelf: true },
  { file: 'home', hash: () => '#/' },
  { file: 'home-night', hash: () => '#/', theme: 'sepia-night' },
  { file: 'write', hash: (i) => `#/write/${i.chapter}` },
  { file: 'board', hash: () => '#/board' },
  { file: 'timeline', hash: () => '#/timeline' },
  {
    file: 'progression',
    hash: (i) => `#/codex/character/${i.character}`,
    prepare: (page) => page.locator('.ent-tabs button:has-text("Progression")').click(),
  },
  { file: 'atlas', hash: (i) => `#/atlas/${i.map}` },
  { file: 'plants', hash: () => '#/plot/plants' },
]

test.skip(!process.env.TAKURI_SCREENSHOTS, 'set TAKURI_SCREENSHOTS=1 to regenerate the README screenshots')

for (const shot of SHOTS) {
  test(shot.file, async ({ app, page }) => {
    const ids = await app.openSample()
    if (shot.theme)
      await page.evaluate((t) => window.__takuri!.useStore.getState().setSettings({ theme: t }), shot.theme)
    if (shot.shelf) await page.evaluate(() => window.__takuri!.useStore.getState().closeProject())
    await app.go(shot.hash(ids))
    await shot.prepare?.(page)
    await page.evaluate(() => window.__takuri!.useStore.setState({ toasts: [] }))
    await settle(page)
    // Let the tile art and fonts finish loading before the picture is taken.
    await page.evaluate(() => document.fonts.ready)
    await page.waitForLoadState('networkidle')
    await page.screenshot({ path: `${DIR}/${shot.file}.png` })
  })
}
