import type { Page } from '@playwright/test'
import { disk, expect, test, type App } from './fixtures'
import { BUSY_FIX, COMMA_FIX, LONG_FIX, LONG_PARAGRAPH, SUGGESTED, suggestLong, suggestSample } from './screens'

/** The writer reviewing what an assistant suggested about the first chapter. */

const { fix, second, rewrite, note, title, synopsis, outdated } = SUGGESTED

const UNDO = 'ControlOrMeta+z'
const REDO = 'ControlOrMeta+Shift+z'

const mark = (page: Page, id: string) => page.locator(`.cm-content [data-suggestion="${id}"]`)
const card = (page: Page) => page.getByRole('dialog', { name: 'Suggestion' })
const panel = (page: Page) => page.getByRole('complementary', { name: 'Chapter details' })
const reviewTab = (page: Page) => panel(page).getByRole('button', { name: /^Review/ })

const chapter = async (app: App) => (await app.project()).chapters[0]
const open = async (app: App) => (await chapter(app)).suggestions.map((s) => s.id)

/** The sample with suggestions, its first chapter open, the cursor at the start of the text. */
async function reviewing(app: App) {
  const ids = await app.openSample()
  await app.go(`#/write/${ids.chapter}`)
  await suggestSample(app.page)
  await expect(mark(app.page, fix.id)).toBeVisible()
  return (await chapter(app)).body
}

/** Takes focus out of the editor and the page's controls, so that keys reach the app. */
const leaveEditor = (page: Page) => page.evaluate(() => (document.activeElement as HTMLElement).blur())

test('a fix is accepted from its card, and undo brings back the text and the suggestion', async ({ app, page }) => {
  const body = await reviewing(app)
  const accepted = body.replace(fix.quote, fix.text)
  await expect(reviewTab(page)).toContainText('6')
  await expect(mark(page, outdated.id)).toHaveCount(0)

  await mark(page, fix.id).click()
  await expect(card(page)).toContainText('It reads better.')
  await card(page)
    .getByRole('button', { name: /^Accept/ })
    .click()
  await expect(card(page)).toHaveCount(0)
  await expect(mark(page, fix.id)).toHaveCount(0)
  expect((await chapter(app)).body).toBe(accepted)

  // In the editor, where the card left the writer.
  await page.keyboard.press(UNDO)
  await expect(mark(page, fix.id)).toHaveText(fix.quote)
  expect((await chapter(app)).body).toBe(body)
  await page.keyboard.press(REDO)
  await expect(mark(page, fix.id)).toHaveCount(0)
  expect((await chapter(app)).body).toBe(accepted)
  expect(await open(app)).not.toContain(fix.id)
})

test('a fix in a long passage shows only what changes, in a card beside it', async ({ app, page }) => {
  const ids = await app.openSample()
  await app.go(`#/write/${ids.chapter}`)
  const change = card(page).locator('.sugg-change')

  await suggestLong(page, LONG_FIX)
  await mark(page, 'sug_long').click()
  await expect(change.locator('del')).toHaveText(['removed came down', 'removed practised'])
  await expect(change.locator('ins')).toHaveText(['added fell', 'added rehearsed'])
  expect((await change.textContent())!.length).toBeLessThan(LONG_PARAGRAPH.length / 2)
  const passage = (await mark(page, 'sug_long').boundingBox())!
  const box = (await card(page).boundingBox())!
  expect(box.y >= passage.y + passage.height || box.y + box.height <= passage.y).toBe(true)
  await expect(card(page).getByRole('button', { name: /^Accept/ })).toBeInViewport({ ratio: 1 })

  await page.keyboard.press('Escape')
  await suggestLong(page, COMMA_FIX)
  await mark(page, 'sug_long').click()
  await expect(change.locator('del')).toHaveText('removed ,comma')
  await expect(change.locator('ins')).toHaveCount(0)

  // Taller than it may be: the change scrolls and the buttons stay.
  await page.keyboard.press('Escape')
  await page.setViewportSize({ width: 1440, height: 520 })
  await suggestLong(page, BUSY_FIX)
  await mark(page, 'sug_long').click({ position: { x: 5, y: 5 } })
  await expect(card(page)).toBeInViewport({ ratio: 1 })
  expect((await card(page).boundingBox())!.height).toBeLessThanOrEqual(520 * 0.6 + 1)
  await expect(card(page).getByRole('button', { name: /^Accept/ })).toBeInViewport({ ratio: 1 })
  expect(
    await card(page)
      .locator('.sugg-body')
      .evaluate((el) => el.scrollHeight > el.clientHeight),
  ).toBe(true)
  await card(page)
    .getByRole('button', { name: /^Accept/ })
    .click()
  expect((await chapter(app)).body).toContain(BUSY_FIX)
})

test('undo inside and outside the editor stay one history', async ({ app, page }) => {
  const body = await reviewing(app)
  const accepted = body.replace(fix.quote, fix.text)
  await reviewTab(page).click()
  const accept = panel(page).getByRole('button', { name: `Accept fix: ${fix.quote}` })

  await accept.click()
  await leaveEditor(page)
  await page.keyboard.press(UNDO)
  await expect(accept).toBeVisible()
  expect((await chapter(app)).body).toBe(body)
  await mark(page, rewrite.id).waitFor()
  await page.locator('.cm-content').focus()
  await page.keyboard.press(REDO)
  await expect(accept).toHaveCount(0)
  expect((await chapter(app)).body).toBe(accepted)
  await page.keyboard.press(UNDO)
  await expect(accept).toBeVisible()
  await leaveEditor(page)
  await page.keyboard.press(REDO)
  await expect(accept).toHaveCount(0)
  expect((await chapter(app)).body).toBe(accepted)
  await page.locator('.cm-content').focus()
  await page.keyboard.press(UNDO)
  await expect(accept).toBeVisible()
  expect((await chapter(app)).body).toBe(body)
})

test('accepting leaves the cursor and the page where they were', async ({ app, page }) => {
  await page.setViewportSize({ width: 1440, height: 500 })
  await reviewing(app)
  await page.locator('.cm-content').click()
  await page.keyboard.press('ControlOrMeta+End')
  await reviewTab(page).click()
  const scroller = page.locator('.cm-scroller')
  const before = await scroller.evaluate((el) => el.scrollTop)
  await panel(page)
    .getByRole('button', { name: `Accept fix: ${fix.quote}` })
    .click()
  expect(await scroller.evaluate((el) => el.scrollTop)).toBe(before)
  await page.locator('.cm-content').focus()
  await page.keyboard.type('Z')
  expect((await chapter(app)).body.trimEnd()).toMatch(/followed\.\s*Z$|followed\.Z$/)
})

test('writing beside a suggestion keeps it; writing inside puts it out of date', async ({ app, page }) => {
  await reviewing(app)
  await mark(page, fix.id).click({ position: { x: 1, y: 8 } })
  await page.keyboard.press('Home')
  await page.keyboard.type('Then, ')
  await expect(mark(page, fix.id)).toHaveText(fix.quote)
  await mark(page, fix.id).click()
  await page.keyboard.type('X')
  await expect(mark(page, fix.id)).toHaveCount(0)
  await reviewTab(page).click()
  const stale = panel(page).locator('.sugg.outdated')
  await expect(stale).toHaveCount(2)
  await expect(stale.filter({ hasText: 'behind her' })).toContainText('Out of date')
  await expect(stale.getByRole('button', { name: /^Accept/ })).toHaveCount(0)
  await page.locator('.cm-content').focus()
  await page.keyboard.press(UNDO)
  await expect(mark(page, fix.id)).toHaveText(fix.quote)
})

test('a note is dismissed and a rewrite rejected, each undone', async ({ app, page }) => {
  const body = await reviewing(app)
  await mark(page, note.id).click()
  await expect(card(page)).toContainText(note.text)
  await expect(card(page).getByRole('button', { name: /^Accept/ })).toHaveCount(0)
  await card(page).getByRole('button', { name: /^Done/ }).click()
  await expect(mark(page, note.id)).toHaveCount(0)
  await page.keyboard.press(UNDO)
  await expect(mark(page, note.id)).toBeVisible()

  await reviewTab(page).click()
  await panel(page)
    .getByRole('button', { name: /^Reject rewrite/ })
    .click()
  await expect(mark(page, rewrite.id)).toHaveCount(0)
  await leaveEditor(page)
  await page.keyboard.press(UNDO)
  await expect(mark(page, rewrite.id)).toBeVisible()
  expect((await chapter(app)).body).toBe(body)

  await panel(page).getByRole('button', { name: 'Reject all' }).click()
  await expect(panel(page)).toContainText('Nothing to review')
  await leaveEditor(page)
  await page.keyboard.press(UNDO)
  await expect(panel(page).locator('.sugg')).toHaveCount(7)
})

test('a rewrite is compared, edited and accepted exactly as typed', async ({ app, page }) => {
  const body = await reviewing(app)
  await mark(page, rewrite.id).click()
  await card(page)
    .getByRole('button', { name: /^Compare/ })
    .click()
  const compare = page.getByRole('dialog', { name: 'Compare the rewrite' })
  await expect(compare.getByRole('region', { name: 'As written' })).toHaveText(rewrite.quote)
  const mine = 'Dark hair, "that" much she\'d swear to.'
  await compare.getByRole('textbox').fill(mine)
  await compare.getByRole('button', { name: 'Accept' }).click()
  await expect(compare).toHaveCount(0)
  expect((await chapter(app)).body).toBe(body.replace(rewrite.quote, mine))
  await leaveEditor(page)
  await page.keyboard.press(UNDO)
  expect((await chapter(app)).body).toBe(body)
})

test('all fixes are accepted in one step after a snapshot', async ({ app, page }) => {
  const body = await reviewing(app)
  await reviewTab(page).click()
  await panel(page).getByRole('button', { name: 'Accept all fixes (2)' }).click()
  const after = await chapter(app)
  expect(after.body).toBe(body.replace(fix.quote, fix.text).replace(second.quote, second.text))
  expect(after.snapshots.map((s) => [s.label, s.body])).toContainEqual(['Before accepting all fixes', body])
  await leaveEditor(page)
  await page.keyboard.press(UNDO)
  expect((await chapter(app)).body).toBe(body)
  expect(await open(app)).toEqual(expect.arrayContaining([fix.id, second.id]))
})

test('title and synopsis suggestions are answered beside the details', async ({ app, page }) => {
  await reviewing(app)
  const before = await chapter(app)
  await panel(page)
    .getByRole('button', { name: `Accept title: ${before.title.slice(0, 40)}` })
    .click()
  await expect(page.getByRole('textbox', { name: 'Chapter title' })).toHaveValue(title.text)
  await panel(page)
    .getByRole('button', { name: /^Reject synopsis/ })
    .click()
  expect((await chapter(app)).synopsis).toBe(before.synopsis)
  expect(await open(app)).not.toContain(synopsis.id)
  await page.locator('.cm-content').focus()
  await page.keyboard.press(UNDO)
  await page.keyboard.press(UNDO)
  expect(await open(app)).toEqual(expect.arrayContaining([title.id, synopsis.id]))
  await expect(page.getByRole('textbox', { name: 'Chapter title' })).toHaveValue(before.title)
})

test('suggestions can be walked and answered from the keyboard', async ({ app, page }) => {
  const body = await reviewing(app)
  await page.locator('.cm-content').focus()
  await page.keyboard.press('ControlOrMeta+Home')
  await page.keyboard.press('F8')
  await expect(card(page)).toContainText(rewrite.text)
  await expect(card(page).getByRole('button', { name: /^Accept/ })).toBeFocused()
  await page.keyboard.press('F8')
  await expect(card(page).locator('ins')).toHaveText(/said/)
  await page.keyboard.press('Shift+F8')
  await expect(card(page)).toContainText(rewrite.text)
  await expect(card(page).getByRole('button', { name: /^Accept/ })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(card(page)).toHaveCount(0)
  await expect(page.locator('.cm-content')).toBeFocused()
  await page.keyboard.press('Alt+Enter')
  await expect(card(page).getByRole('button', { name: /^Accept/ })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('.cm-content')).toBeFocused()
  expect((await chapter(app)).body).toBe(body.replace(rewrite.quote, rewrite.text))
})

test('suggestions are saved apart from the chapter and survive a reload', async ({ app, page }) => {
  const body = await reviewing(app)
  await page.evaluate(() => window.__takuri!.useStore.getState().update((d) => void (d.subtitle += ' ')))
  await app.saved()
  const file = async () => Object.entries(await disk(page)).find(([path]) => path.includes('/suggestions/'))?.[1]
  // Replaced, not edited, by the fixture: typing is what makes the chapter itself need saving.
  await app.type((await chapter(app)).id, ' ')
  await app.saved()
  expect(await file()).toContain(rewrite.text)
  const chapterFile = Object.entries(await disk(page)).find(([path]) => path.includes('/chapters/01-01-'))![1]
  expect(chapterFile).not.toContain(rewrite.text)

  const { id } = await chapter(app)
  await page.reload()
  await app.go(`#/write/${id}`)
  await expect(mark(page, fix.id)).toBeVisible()
  expect((await chapter(app)).body.trim()).toBe(body.trim())
  await reviewTab(page).click()
  await panel(page).getByRole('button', { name: 'Reject all' }).click()
  await app.saved()
  expect(await file()).toBeUndefined()
})

test('suggestions can be accepted while reading', async ({ app, page }) => {
  const body = await reviewing(app)
  await page.locator('.write-bar button[title="Read"]').click()
  await reviewTab(page).click()
  await panel(page)
    .getByRole('button', { name: `Accept fix: ${fix.quote}` })
    .click()
  expect((await chapter(app)).body).toBe(body.replace(fix.quote, fix.text))
  await page.keyboard.press(UNDO)
  expect((await chapter(app)).body).toBe(body)
})
