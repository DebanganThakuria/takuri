import { expect, test } from './fixtures'

// Runs in the "phone" project (Pixel 7). Nothing may scroll sideways, and the
// main writing flow must work with a thumb.

const SCREENS = [
  '#/',
  '#/write',
  '#/board',
  '#/timeline',
  '#/codex/character',
  '#/atlas',
  '#/plot',
  '#/settings',
  '#/settings/writing',
]

for (const hash of SCREENS) {
  test(`fits the screen: ${hash}`, async ({ app, page }) => {
    await app.openSample()
    await app.go(hash)
    await app.expectHealthy()
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(overflow, 'sideways scroll in px').toBeLessThanOrEqual(1)
  })
}

test('the shelf fits and opens a story', async ({ app, page }) => {
  await app.openSample()
  await page.evaluate(() => window.__takuri!.useStore.getState().closeProject())
  await app.go('#/')
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1)
  await page.locator('.book-item').first().click()
  await expect(page.locator('.dash-hero')).toBeVisible()
})

test('writing works on a phone', async ({ app, page }) => {
  const ids = await app.openSample()
  await app.go(`#/write/${ids.chapter}`)
  await page.locator('.cm-content').click()
  await page.keyboard.press('ControlOrMeta+End')
  await page.keyboard.type('\n\nTyped on a phone.')
  await expect
    .poll(async () => (await app.project()).chapters[0].body, { timeout: 4000 })
    .toContain('Typed on a phone.')
})
