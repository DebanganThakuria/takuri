import type { Page } from '@playwright/test'
import { clickNth, collect, fingerprint, locate, restore, saveSnapshot, stubPickers } from './crawl'
import { expect, test, type App } from './fixtures'
import { SCREENS } from './screens'

/**
 * Nothing is deleted without asking. On every screen, and inside every menu a
 * control opens, each control labelled Delete, Remove or Cut must either:
 *  - open the confirmation dialog, and leave the story untouched on Escape, or
 *  - be a chip (a tag, alias or person on an event) whose removal offers Undo
 *    (a chip may also ask first).
 */

const DESTRUCTIVE = /^(delete|remove|cut)\b/i

/** Chips: removing one edits a field, and the toast offers Undo instead of a dialog. */
const isChip = (page: Page, tag: string, index: number) =>
  page
    .locator(`[data-crawl-${tag}="${index}"]`)
    .evaluate((el) => !!el.closest('.tag, .person-chip, .member-row, .stops li'))

for (const screen of SCREENS.filter((s) => !s.scope)) {
  test(`deletes ask first: ${screen.name}`, async ({ app, page }) => {
    test.setTimeout(240_000)
    const ids = await app.openSample()
    await stubPickers(page)
    await saveSnapshot(page)
    const checked: string[] = []

    await restore(app, screen, ids)
    const snapshot = await fingerprint(page)
    const labels = await collect(page, undefined, 'a', true)
    for (let i = 0; i < labels.length; i++) {
      await restore(app, screen, ids)
      if (DESTRUCTIVE.test(labels[i])) {
        const index = await locate(page, undefined, 'a', true, labels, i)
        if (index < 0) continue
        const chip = await isChip(page, 'a', index)
        if ((await clickNth(page, undefined, 'a', true, labels, i)) === null) continue
        await expectSafe(app, page, labels[i], snapshot, chip)
        checked.push(labels[i])
        continue
      }
      // Not destructive itself: look inside the menu it opens, if any.
      const opened = await clickNth(page, undefined, 'a', true, labels, i)
      if (!opened || !(await page.locator('.menu').count())) continue
      const items = await collect(page, '.menu', 'b', true)
      for (let j = 0; j < items.length; j++) {
        if (!DESTRUCTIVE.test(items[j])) continue
        await restore(app, screen, ids)
        if ((await clickNth(page, undefined, 'a', true, labels, i)) === null) break
        if ((await clickNth(page, '.menu', 'b', true, items, j)) === null) continue
        await expectSafe(app, page, `${labels[i]} > ${items[j]}`, snapshot, false)
        checked.push(items[j])
      }
    }
    test.info().annotations.push({ type: 'checked', description: checked.join(', ') || 'nothing destructive here' })
  })
}

async function expectSafe(app: App, page: Page, label: string, snapshot: string, chip: boolean) {
  const asks = await page.locator('.modal.confirm').isVisible()
  if (chip && !asks) {
    await expect(page.locator('.toast', { hasText: 'Undo' }).last(), `"${label}" offers Undo`).toBeVisible()
    return
  }
  await expect(page.locator('.modal.confirm'), `"${label}" asks first`).toBeVisible()
  await app.dismiss()
  expect(await fingerprint(page), `"${label}" changed nothing after Escape`).toBe(snapshot)
}

test('confirming deletes the character', async ({ app, page }) => {
  const ids = await app.openSample()
  const before = (await app.project()).entities.length
  await app.go(`#/codex/character/${ids.character}`)
  await page.getByRole('button', { name: 'More actions' }).click()
  await page
    .locator('.menu')
    .getByText(/^Delete/)
    .click()
  await app.confirm()
  await expect.poll(async () => (await app.project()).entities.length).toBe(before - 1)
})

test('confirming deletes the timeline event', async ({ app, page }) => {
  await app.openSample()
  const before = (await app.project()).events.length
  await app.go('#/timeline')
  await page.locator('.tl-ev').first().click()
  await page.locator('.tl-panel').getByRole('button', { name: 'Delete' }).click()
  await app.confirm()
  await expect.poll(async () => (await app.project()).events.length).toBe(before - 1)
})

test('confirming deletes the map', async ({ app, page }) => {
  const ids = await app.openSample()
  await app.go(`#/atlas/${ids.map}`)
  await page.getByRole('button', { name: 'Map options' }).click()
  await page.locator('.menu').getByText('Delete map').click()
  await app.confirm()
  await expect.poll(async () => (await app.project()).maps.length).toBe(0)
})
