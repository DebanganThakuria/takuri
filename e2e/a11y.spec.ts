import { AxeBuilder } from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, settle, test } from './fixtures'

// Automated accessibility checks with axe-core on every main screen, in a
// light and a dark theme. Serious and critical problems fail the test.

/**
 * The minimap is decorative. CodeMirror's scroller holds a focusable text box,
 * which axe does not count, so its "scrollable region" warning is a false alarm.
 */
const axe = (page: Page) => new AxeBuilder({ page }).exclude('.react-flow__minimap').exclude('.cm-scroller')

const SCREENS = [
  '#/',
  '#/write',
  '#/board',
  '#/timeline',
  '#/codex/character',
  '#/atlas',
  '#/plot/arcs',
  '#/settings/appearance',
  '#/settings/writing',
  '#/settings/data',
]

for (const theme of ['sepia', 'sepia-night', 'salt', 'wine', 'rosewater', 'hearth', 'dusk', 'meadow'] as const) {
  for (const hash of SCREENS) {
    test(`${theme} ${hash}`, async ({ app, page }) => {
      await app.openSample()
      await page.evaluate(
        (t) => window.__takuri!.useStore.getState().setSettings({ theme: t, reduceMotion: true }),
        theme,
      )
      await app.go(hash)
      await settle(page)
      const { violations } = await axe(page).analyze()
      const serious = violations
        .filter((v) => v.impact === 'serious' || v.impact === 'critical')
        .map(
          (v) =>
            `${v.id} (${v.nodes.length}): ${v.help} → ${v.nodes
              .slice(0, 3)
              .map((n) => n.target.join(' '))
              .join(' | ')}`,
        )
      expect(serious).toEqual([])
    })
  }
}

test('the shelf and the welcome screen', async ({ app, page }) => {
  await app.open()
  let { violations } = await axe(page).analyze()
  expect(
    violations
      .filter((v) => v.impact === 'serious' || v.impact === 'critical')
      .map(
        (v) =>
          `${v.id}: ${v.nodes
            .map((n) => n.target.join(' '))
            .slice(0, 3)
            .join(' | ')}`,
      ),
  ).toEqual([])
  await page.getByRole('button', { name: /sample/i }).click()
  await expect(page.locator('.dash-hero')).toBeVisible()
  await page.evaluate(() => window.__takuri!.useStore.getState().closeProject())
  await app.go('#/')
  ;({ violations } = await axe(page).analyze())
  expect(
    violations
      .filter((v) => v.impact === 'serious' || v.impact === 'critical')
      .map(
        (v) =>
          `${v.id}: ${v.nodes
            .map((n) => n.target.join(' '))
            .slice(0, 3)
            .join(' | ')}`,
      ),
  ).toEqual([])
})
