import type { Locator } from '@playwright/test'
import { expect, test, type App } from './fixtures'

/** Dragging a chapter asks before the story changes, wherever chapters can be dragged. */

const chapters = async (app: App) => {
  const p = await app.project()
  const volume = new Map(p.volumes.map((v) => [v.id, v.order]))
  return p.chapters
    .toSorted((a, b) => volume.get(a.volumeId)! - volume.get(b.volumeId)! || a.order - b.order)
    .map((c) => c.id)
}

const dragSecondToFirst = (first: Locator, second: Locator) =>
  second.dragTo(first, { sourcePosition: { x: 12, y: 8 }, targetPosition: { x: 12, y: 4 } })

const places: { name: string; route: string; item: string }[] = [
  { name: 'the manuscript list', route: '#/write', item: '.ch-row' },
  { name: 'the plot outline', route: '#/plot', item: '.ocard' },
]

for (const { name, route, item } of places) {
  test(`dragging a chapter in ${name} asks first`, async ({ app, page }) => {
    await app.openSample()
    await app.go(route)
    const rows = page.locator(item)
    const dialog = page.locator('.modal.confirm')
    const before = await chapters(app)

    await dragSecondToFirst(rows.nth(0), rows.nth(1))
    await expect(dialog).toContainText('It goes from chapter 2 to chapter 1.')
    await dialog.getByRole('button', { name: 'Cancel' }).click()
    await expect(dialog).toHaveCount(0)
    expect(await chapters(app)).toEqual(before)

    await dragSecondToFirst(rows.nth(0), rows.nth(1))
    await dialog.getByRole('button', { name: 'Move chapter' }).click()
    await expect.poll(() => chapters(app)).toEqual([before[1], before[0], ...before.slice(2)])
  })
}

test('a chapter dropped back in its own place asks nothing', async ({ app, page }) => {
  await app.openSample()
  await app.go('#/write')
  const rows = page.locator('.ch-row')
  await rows.nth(1).dragTo(rows.nth(0), { sourcePosition: { x: 12, y: 8 }, targetPosition: { x: 12, y: 26 } })
  await expect(page.locator('.ch-row.dragging')).toHaveCount(0)
  await expect(page.locator('.modal.confirm')).toHaveCount(0)
})
