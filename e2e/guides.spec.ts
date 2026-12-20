import { expect, test } from './fixtures'

// Every screen has an ⓘ guide; ? opens the guide for the screen in front.

const SCREENS: [
  name: string,
  hash: (ids: { chapter: string; map: string; character: string }) => string,
  title: string,
][] = [
  ['dashboard', () => '#/', 'Story dashboard'],
  ['write', (i) => `#/write/${i.chapter}`, 'Writing'],
  ['board', () => '#/board', 'Board'],
  ['timeline', () => '#/timeline', 'Timeline'],
  ['codex list', () => '#/codex/character', 'Codex'],
  ['codex entry', (i) => `#/codex/character/${i.character}`, 'Codex'],
  ['atlas', (i) => `#/atlas/${i.map}`, 'Atlas'],
  ['plot', () => '#/plot', 'Plot'],
  ['settings', () => '#/settings', 'Settings'],
]

for (const [name, hash, title] of SCREENS) {
  test(`the ⓘ button explains the ${name}`, async ({ app, page }) => {
    const ids = await app.openSample()
    await app.go(hash(ids))
    await page.locator('.guide-btn').first().click()
    const dialog = page.getByRole('dialog')
    await expect(dialog).toContainText(title)
    await expect(dialog.locator('.guide-steps li').first()).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
  })
}

test('? opens the guide for the current screen, but not while typing', async ({ app, page }) => {
  const ids = await app.openSample()
  await app.go('#/board')
  await page.locator('main').click({ position: { x: 5, y: 5 } })
  await page.keyboard.press('?')
  await expect(page.getByRole('dialog')).toContainText('Board')
  await page.keyboard.press('Escape')
  await app.go(`#/write/${ids.chapter}`)
  await page.locator('.cm-content').click()
  await page.keyboard.press('?')
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('the shelf has its own guide', async ({ app, page }) => {
  await app.openSample()
  await page.evaluate(() => window.__takuri!.useStore.getState().closeProject())
  await app.go('#/')
  await page.locator('.guide-btn').click()
  await expect(page.getByRole('dialog')).toContainText('Your shelf')
})
