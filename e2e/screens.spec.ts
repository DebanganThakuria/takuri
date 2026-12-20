import { expect, test } from './fixtures'
import { SCREENS } from './screens'

const THEMES = ['sepia', 'sepia-night', 'salt', 'wine', 'rosewater', 'hearth', 'dusk', 'meadow'] as const

test.describe('every screen renders', () => {
  for (const screen of SCREENS) {
    test(screen.name, async ({ app, page }) => {
      const ids = await app.openSample()
      if (screen.shelf) await page.evaluate(() => window.__takuri!.useStore.getState().closeProject())
      await app.go(screen.hash(ids))
      await screen.prepare?.(page)
      await app.expectHealthy()
      const text = await page
        .locator(screen.scope ?? 'body')
        .first()
        .innerText()
      expect(text.trim().length).toBeGreaterThan(20)
    })
  }
})

test('the chapter heading is typeset at the top of the editor', async ({ app, page }) => {
  const ids = await app.openSample()
  await app.go(`#/write/${ids.chapter}`)
  await page.locator('.cm-scroller').evaluate((el) => (el.scrollTop = 0))
  await expect(page.locator('.cm-chapter-title')).toBeVisible()
})

test('every theme renders the main screens', async ({ app, page }) => {
  const ids = await app.openSample()
  for (const theme of THEMES) {
    await page.evaluate((t) => window.__takuri!.useStore.getState().setSettings({ theme: t }), theme)
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
    for (const hash of [
      '#/',
      `#/write/${ids.chapter}`,
      '#/board',
      '#/timeline',
      '#/codex/character',
      `#/atlas/${ids.map}`,
      '#/plot',
      '#/settings',
    ]) {
      await app.go(hash)
      await app.expectHealthy()
    }
  }
})

test('⌥1–7 switch between views', async ({ app, page }) => {
  await app.openSample()
  const views = ['', 'write', 'board', 'timeline', 'codex', 'atlas', 'plot']
  for (const [i, view] of views.entries()) {
    await page.locator('main').click({ position: { x: 5, y: 5 } })
    await page.keyboard.press(`Alt+Digit${i + 1}`)
    await expect.poll(() => page.evaluate(() => location.hash.split('/')[1] ?? '')).toBe(view)
    await app.expectHealthy()
  }
})
