import { expect, test } from './fixtures'
import {
  assistantPanel,
  BUSY_FIX,
  historyTab,
  LONG_FIX,
  SUGGESTED,
  suggestionCard,
  suggestLong,
  suggestSample,
  trackSample,
} from './screens'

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
  '#/settings/assistant',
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

test('the tracking screens fit once there is something in them', async ({ app, page }) => {
  const ids = await app.openSample()
  const fits = async () =>
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1)
  await app.go('#/codex/where')
  await trackSample(page)
  await fits()
  await app.go(`#/codex/item/${ids.item}`)
  await historyTab('Holders')(page)
  await expect(page.locator('.hist-row').first()).toBeVisible()
  await fits()
})

test('a fix in a long passage keeps its buttons on screen', async ({ app, page }) => {
  const ids = await app.openSample()
  await app.go(`#/write/${ids.chapter}`)
  const card = page.getByRole('dialog', { name: 'Suggestion' })
  for (const text of [LONG_FIX, BUSY_FIX]) {
    await suggestLong(page, text)
    await page.locator('.cm-content [data-suggestion]').click({ position: { x: 5, y: 5 } })
    await expect(card).toBeInViewport({ ratio: 1 })
    await expect(card.getByRole('button', { name: /^Accept/ })).toBeInViewport({ ratio: 1 })
    await expect(card.getByRole('button', { name: /^Reject/ })).toBeInViewport({ ratio: 1 })
    await page.keyboard.press('Escape')
  }
})

test('suggestions can be reviewed with a thumb', async ({ app, page }) => {
  const ids = await app.openSample()
  await app.go(`#/write/${ids.chapter}`)
  await suggestionCard(SUGGESTED.note.id)(page)
  const card = page.getByRole('dialog', { name: 'Suggestion' })
  await expect(card).toBeInViewport({ ratio: 1 })
  await card.getByRole('button', { name: /^Done/ }).click()

  await suggestSample(page)
  await page.locator('.write-bar button[title="Chapter details"]').click()
  const panel = page.getByRole('complementary', { name: 'Chapter details' })
  await panel.getByRole('button', { name: /^Review/ }).click()
  await expect(panel.getByRole('button', { name: /^Review/ })).toBeInViewport({ ratio: 1 })
  await panel.getByRole('button', { name: /^Compare/ }).click()
  const compare = page.getByRole('dialog', { name: 'Compare the rewrite' })
  await expect(compare).toBeInViewport({ ratio: 1 })
  const [written, suggested] = await Promise.all(
    [compare.getByRole('region'), compare.getByRole('textbox')].map(async (l) => (await l.boundingBox())!),
  )
  expect(suggested.y, 'stacked, not side by side').toBeGreaterThan(written.y + written.height)
  await compare.getByRole('button', { name: 'Close' }).click()

  // Showing a passage puts the panel out of its way.
  await panel
    .getByRole('button', { name: /^Show in text: fix/ })
    .first()
    .click()
  await expect(panel).toBeHidden()
  await expect(page.locator(`[data-suggestion="${SUGGESTED.fix.id}"]`)).toBeInViewport()
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1)
})

test('the rail and the Assistant panel fit once paired', async ({ app, page }) => {
  await app.openSample()
  await assistantPanel(page)
  await expect(page.locator('.modal')).toBeInViewport({ ratio: 1 })
  await page.getByRole('button', { name: 'Close' }).click()
  const rail = await page.locator('.rail').evaluate((el) => el.scrollWidth - el.clientWidth)
  expect(rail, 'rail overflow in px').toBeLessThanOrEqual(1)
  for (const item of await page.locator('.rail-item:visible').all()) await expect(item).toBeInViewport({ ratio: 1 })
})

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
