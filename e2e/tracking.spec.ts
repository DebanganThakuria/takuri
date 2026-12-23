import { disk, expect, test } from './fixtures'

test('the writer records who is where and who holds what, and asks for a chapter', async ({ app, page }) => {
  const ids = await app.openSample()
  const p = await app.project()
  const [emberfall, archive] = ['Emberfall', 'Lantern Archive'].map((n) => p.entities.find((e) => e.name === n)!.id)
  const item = p.entities.find((e) => e.id === ids.item)!
  const [first, second, third] = p.chapters.map((c) => c.id)
  const rows = page.locator('.hist-row')

  await app.go(`#/codex/character/${ids.character}`)
  await page.getByRole('button', { name: 'Whereabouts' }).click()
  await page.getByRole('button', { name: 'Record a move' }).click()
  await rows.first().getByLabel('Place').selectOption(emberfall)
  await page.getByRole('button', { name: 'Record a move' }).click()
  await expect(rows.nth(1).getByLabel('From chapter')).toHaveValue(second)
  await rows.nth(1).getByLabel('From chapter').selectOption(third)
  await rows.nth(1).getByLabel('Place').selectOption(archive)
  await rows.nth(1).getByLabel('Note').fill('Taken to be trained')

  await app.go(`#/codex/item/${ids.item}`)
  await page.getByRole('button', { name: 'Holders' }).click()
  await page.getByRole('button', { name: 'Record a hand-over' }).click()
  await rows.first().getByLabel('Holder').selectOption(ids.character)

  await page.getByRole('link', { name: 'Where is everyone' }).click()
  const pick = page.getByRole('combobox', { name: 'Chapter', exact: true })
  await pick.selectOption(second)
  const here = page.getByRole('region', { name: 'Emberfall' })
  await expect(here).toContainText('Sefa Marrow')
  await expect(here).toContainText(item.name)
  await page.getByRole('button', { name: 'Next chapter' }).click()
  await expect(page.getByRole('region', { name: 'Lantern Archive' })).toContainText(item.name)
  await expect(here).toHaveCount(0)

  // Deleting a chapter keeps its record; undo brings it back into force.
  await page.evaluate((id) => {
    window.__takuri!.useStore.getState().update((d) => void (d.chapters = d.chapters.filter((c) => c.id !== id)))
  }, first)
  await app.go(`#/codex/item/${ids.item}`)
  await page.getByRole('button', { name: 'Holders' }).click()
  await expect(rows.first().getByLabel('From chapter')).toContainText('A deleted chapter')
  await page.keyboard.press('ControlOrMeta+z')
  await expect(rows.first().getByLabel('From chapter')).toHaveValue(first)

  await app.saved()
  const files = await disk(page)
  const sefa = Object.entries(files).find(([path]) => path.endsWith('codex/characters/sefa-marrow.md'))![1]
  expect(sefa).toContain('place: Lantern Archive')
  expect(sefa).toContain('note: Taken to be trained')
  await page.reload()
  await app.go(`#/codex/character/${ids.character}`)
  await page.getByRole('button', { name: 'Whereabouts' }).click()
  await expect(rows).toHaveCount(2)
})
