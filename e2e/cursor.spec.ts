import { expect, test } from './fixtures'

/** Moving the cursor about the visible text leaves the page where it is, even for a writer who had the old typewriter scrolling on. */

const PARAGRAPHS = Array.from({ length: 80 }, (_, i) => `Paragraph ${i + 1}. ${'The ferry was late again. '.repeat(6)}`)

test('the page stays still when the cursor moves', async ({ app, page }) => {
  await page.addInitScript(() => localStorage.setItem('takuri:settings', JSON.stringify({ typewriter: true })))
  const { chapter } = await app.openSample()
  await page.evaluate(
    ({ id, body }) => {
      const s = window.__takuri!.useStore.getState()
      s.update((p) => void (p.chapters.find((c) => c.id === id)!.body = body))
    },
    { id: chapter, body: PARAGRAPHS.join('\n\n') },
  )
  await app.go(`#/write/${chapter}`)
  const scroller = page.locator('.cm-scroller')
  const scrolled = () => scroller.evaluate((el) => el.scrollTop)
  const box = (await scroller.boundingBox())!
  const x = box.x + box.width / 2
  const middle = box.y + box.height / 2

  await page.mouse.move(x, middle)
  await page.mouse.wheel(0, -3000)
  await expect.poll(scrolled).toBeGreaterThan(0)
  await page.mouse.click(x, middle)
  // Two frames, so that a scroll the click asked for has happened.
  const still = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  await still()
  const before = await scrolled()

  for (const y of [middle - 200, middle + 200]) {
    await page.mouse.click(x, y)
    await still()
    expect(await scrolled()).toBe(before)
  }

  await page.mouse.move(x, middle - 150)
  await page.mouse.down()
  await page.mouse.move(x, middle + 150, { steps: 5 })
  await page.mouse.up()
  await still()
  expect(await scrolled()).toBe(before)

  await page.mouse.click(x, middle - 200)
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowDown')
  await still()
  expect(await scrolled()).toBe(before)

  await page.keyboard.type('Now')
  await still()
  expect(await scrolled()).toBe(before)
})
