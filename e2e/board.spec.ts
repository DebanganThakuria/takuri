import { expect, test } from './fixtures'

test.describe('card toolbar', () => {
  test('appears above a clicked card and recolours it', async ({ app, page }) => {
    await app.openSample()
    await app.go('#/board')
    const card = page.locator('.react-flow__node').first()
    await card.click()
    const toolbar = page.locator('.card-toolbar')
    await expect(toolbar).toBeVisible()
    await toolbar.getByRole('button', { name: 'Colour #5A9FD6' }).click()
    const id = await card.getAttribute('data-id')
    await expect.poll(async () => (await app.project()).boards[0].cards.find((c) => c.id === id)?.color).toBe('#5A9FD6')
    await page.locator('.react-flow__pane').click({ position: { x: 20, y: 20 } })
    await expect(toolbar).toHaveCount(0)
  })

  test('opens what the card pins', async ({ app, page }) => {
    await app.openSample()
    await app.go('#/board')
    const entityCard = page.locator('.react-flow__node:has(.avatar)').first()
    await entityCard.click()
    await page.locator('.card-toolbar').getByRole('link', { name: 'Open' }).click()
    await expect.poll(() => page.evaluate(() => location.hash)).toMatch(/^#\/codex\//)
  })

  test('removing a card asks first', async ({ app, page }) => {
    await app.openSample()
    await app.go('#/board')
    const before = (await app.project()).boards[0].cards.length
    await page.locator('.react-flow__node').first().click()
    await page.locator('.card-toolbar').getByRole('button', { name: 'Remove from board' }).click()
    await app.dismiss()
    expect((await app.project()).boards[0].cards).toHaveLength(before)
    await page.locator('.react-flow__node').first().click()
    await page.locator('.card-toolbar').getByRole('button', { name: 'Remove from board' }).click()
    await app.confirm()
    await expect.poll(async () => (await app.project()).boards[0].cards.length).toBe(before - 1)
  })
})
