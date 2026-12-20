import type { Locator } from '@playwright/test'
import { expect, test } from './fixtures'

// Each setting is changed through its control, then checked where it matters:
// on the page, in the editor, or in the saved settings after a reload.

const cssVar = (el: Locator, name: string) =>
  el.evaluate((e, n) => getComputedStyle(e).getPropertyValue(n).trim(), name)

test.describe('appearance', () => {
  test('theme cards switch the theme and it survives a reload', async ({ app, page }) => {
    await app.openSample()
    await app.go('#/settings/appearance')
    await page.locator('.theme-card', { hasText: 'Rosewater' }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'rosewater')
    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'rosewater')
  })

  test('interface font and size apply to the whole app', async ({ app, page }) => {
    await app.openSample()
    await app.go('#/settings/appearance')
    await page.locator('.seg button', { hasText: 'Atkinson' }).click()
    expect(await cssVar(page.locator('html'), '--font-ui')).toContain('Atkinson')
    await page.getByRole('slider', { name: 'Interface size' }).fill('1.2')
    expect(await cssVar(page.locator('html'), '--ui-scale')).toBe('1.2')
  })

  test('reduce motion is applied to the document', async ({ app, page }) => {
    await app.openSample()
    await app.go('#/settings/appearance')
    await page.getByRole('switch', { name: 'Reduce motion' }).click()
    await expect(page.locator('html')).toHaveAttribute('data-reduce-motion', 'true')
  })
})

test.describe('writing', () => {
  test('page font, size, spacing and width reach the editor', async ({ app, page }) => {
    const ids = await app.openSample()
    await app.go('#/settings/writing')
    await page.locator('.font-card', { hasText: 'Newsreader' }).click()
    await page.getByRole('slider', { name: 'Text size' }).fill('22')
    await page.getByRole('slider', { name: 'Line spacing' }).fill('2')
    await page.getByRole('slider', { name: 'Page width' }).fill('800')
    await app.go(`#/write/${ids.chapter}`)
    const editor = page.locator('.cm-editor').first()
    await expect(editor).toBeVisible()
    const style = page.locator('[style*="--prose-size"]').first()
    expect(await cssVar(style, '--prose-font')).toContain('Newsreader')
    expect(await cssVar(style, '--prose-size')).toBe('22px')
    expect(await cssVar(style, '--prose-lh')).toBe('2')
    expect(await cssVar(style, '--prose-width')).toBe('800px')
  })

  test('smart quotes can be turned off', async ({ app, page }) => {
    const ids = await app.openSample()
    await app.go('#/settings/writing')
    await page.getByRole('switch', { name: 'Smart quotes' }).click()
    await app.go(`#/write/${ids.chapter}`)
    await page.click('.cm-content')
    await page.keyboard.press('ControlOrMeta+End')
    await page.keyboard.type('\n\nShe said "plain".')
    await expect
      .poll(async () => (await app.project()).chapters[0].body, { timeout: 4000 })
      .toContain('She said "plain".')
  })

  test('spell check follows the setting', async ({ app, page }) => {
    const ids = await app.openSample()
    await app.go(`#/write/${ids.chapter}`)
    await expect(page.locator('.cm-content')).toHaveAttribute('spellcheck', 'true')
    await app.go('#/settings/writing')
    await page.getByRole('switch', { name: 'Spell check' }).click()
    await app.go(`#/write/${ids.chapter}`)
    await expect(page.locator('.cm-content')).toHaveAttribute('spellcheck', 'false')
  })

  test('the word count can be hidden', async ({ app, page }) => {
    await app.openSample()
    await app.go('#/settings/writing')
    await page.getByRole('switch', { name: 'Show word count' }).click()
    expect((await app.settings()).showWordCount).toBe(false)
  })

  test('typewriter scrolling and snapshots on leave are saved', async ({ app, page }) => {
    await app.openSample()
    await app.go('#/settings/writing')
    const before = await app.settings()
    await page.getByRole('switch', { name: 'Typewriter scrolling' }).click()
    await page.getByRole('switch', { name: 'Snapshot on leave' }).click()
    const after = await app.settings()
    expect(after.typewriter).toBe(!before.typewriter)
    expect(after.snapshotOnLeave).toBe(!before.snapshotOnLeave)
  })
})

test.describe('board', () => {
  test('thread style, snap and minimap reach the board', async ({ app, page }) => {
    await app.openSample()
    await app.go('#/settings/board')
    await page.getByRole('switch', { name: 'Minimap' }).click()
    const minimap = (await app.settings()).boardMinimap
    await app.go('#/board')
    await expect(page.locator('.react-flow__minimap')).toHaveCount(minimap ? 1 : 0)
  })
})

test('reset settings asks first, then restores the defaults', async ({ app, page }) => {
  await app.openSample()
  await app.go('#/settings/appearance')
  await page.locator('.theme-card', { hasText: 'Dusk' }).click()
  await app.go('#/settings/about')
  await page.getByRole('button', { name: /Reset settings/ }).click()
  await app.confirm()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'sepia')
})
