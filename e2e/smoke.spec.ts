import { expect, test } from './fixtures'

// The journey of a new writer, from an empty browser to a saved story.
test('a new story, from the welcome screen to the shelf', async ({ app, page }) => {
  await app.open()
  await expect(page.locator('.welcome')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe('sepia')

  await test.step('create a web serial', async () => {
    await page.getByRole('button', { name: 'Start a new story' }).click()
    await page.fill('#np-title', 'Smoke Test Novel')
    await page.fill('#np-author', 'Tester')
    await page.click('.cover-swatch[aria-label="Moss"]')
    await page.click('.tpl:has-text("Web serial")')
    await page.getByRole('button', { name: 'Create story' }).click()
    await expect(page.locator('.dash-hero')).toBeVisible()
    const p = await app.project()
    expect(p).toMatchObject({ title: 'Smoke Test Novel', author: 'Tester', coverTheme: 'moss' })
    expect(p.chapters).toHaveLength(3)
    expect(p.chapters.every((c) => c.releaseDate)).toBe(true)
    expect(p.powerSystems).toHaveLength(1)
    expect(p.arcs[0].beats).toHaveLength(5)
    expect(await page.locator('.dash-card').count()).toBeGreaterThanOrEqual(7)
  })

  await test.step('add a character in the codex', async () => {
    await page.click('a.rail-item:has-text("Codex")')
    await page.click('.page-actions button:has-text("New character")')
    await page.fill('input[aria-label="Name"]', 'Mira Vale')
    await expect.poll(async () => (await app.project()).entities.map((e) => e.name)).toContain('Mira Vale')
  })

  await test.step('write with smart quotes, a link and a note', async () => {
    await page.click('a.rail-item:has-text("Write")')
    await expect(page.locator('.cm-chapter-title')).toBeVisible()
    await page.click('.cm-content')
    await expect(page.locator('.cm-content')).toBeFocused()
    await page.keyboard.type('Rain fell on the "old" city.\n\n> TODO: add a villain\nKael met ', { delay: 2 })
    await page.keyboard.type('[[Mir')
    await expect(page.locator('.cm-tooltip-autocomplete')).toBeVisible()
    // The editor takes no Enter for the list's first 75 ms, so that nobody picks a name they had no time to see.
    await page.waitForTimeout(150)
    await page.keyboard.press('Enter')
    await page.keyboard.type(' at dawn.', { delay: 2 })
    await expect
      .poll(async () => (await app.project()).chapters.find((c) => c.title === 'Chapter 1')!.body, { timeout: 4000 })
      .toContain('[[Mira Vale]] at dawn.')
    const body = (await app.project()).chapters.find((c) => c.title === 'Chapter 1')!.body
    expect(body).toContain('“old”')
    expect(body).toContain('> TODO: add a villain\nKael')
    await expect
      .poll(async () => Object.values((await app.project()).writingLog).reduce((a, b) => a + b, 0), { timeout: 4000 })
      .toBeGreaterThanOrEqual(8)
  })

  await test.step('the inspector knows who is in the scene', async () => {
    await page.click('.insp-tabs button:has-text("In scene")')
    await expect(page.locator('.cast-row:has-text("Mira Vale")')).toHaveCount(1)
    await page.click('.insp-tabs button:has-text("Details")')
    await page.getByRole('button', { name: 'Copy context for AI' }).click()
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain('Mira Vale')
  })

  await test.step('deleting a chapter asks first', async () => {
    await page.locator('.ch-row').last().click({ button: 'right' })
    await page.click('.menu button:has-text("Delete chapter")')
    await app.confirm()
    expect((await app.project()).chapters).toHaveLength(2)
  })

  await test.step('pin cards to the board', async () => {
    await page.click('a.rail-item:has-text("Board")')
    await page.click('.board-bar button:has-text("Add to board")')
    await page.locator('.picker .pal-item:has-text("Mira Vale")').click()
    await page.locator('.picker .pal-item:has-text("Chapter 1")').click()
    await page.click('.picker button[aria-label="Close"]')
    expect((await app.project()).boards[0].cards).toHaveLength(2)
  })

  await test.step('add a timeline event', async () => {
    await page.click('a.rail-item:has-text("Timeline")')
    await page.click('.toolbar button:has-text("Event")')
    await page.fill('[aria-label="Event title"]', 'The storm')
    await expect.poll(async () => (await app.project()).events.map((e) => e.title)).toContain('The storm')
  })

  await test.step('the plot outline lists chapters', async () => {
    await page.click('a.rail-item:has-text("Plot")')
    await expect(page.locator('.ocard')).toHaveCount(2)
  })

  await test.step('switch theme from the command palette', async () => {
    await page.keyboard.press('ControlOrMeta+k')
    await page.fill('.pal-search input', 'Sepia Night')
    await page.keyboard.press('Enter')
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'sepia-night')
  })

  await test.step('the story switcher and shelf', async () => {
    await page.click('.rail-logo')
    await expect(page.locator('.sw-item:has-text("Smoke Test Novel")')).toHaveCount(1)
    await page.click('.sw-foot button:has-text("All stories")')
    await expect(page.locator('.continue-card:has-text("Smoke Test Novel")')).toBeVisible()
    await page.click('.continue-card button:has-text("Continue writing")')
    await expect(page.locator('.cm-content')).toBeVisible()
    expect(page.url()).toContain('#/write/')
  })

  await test.step('everything survives a reload', async () => {
    await page.keyboard.press('ControlOrMeta+s')
    await expect.poll(() => page.evaluate(() => window.__takuri!.useStore.getState().saveState)).toBe('saved')
    await page.reload()
    await expect(page.locator('.cm-content')).toBeVisible()
    const p = await app.project()
    expect(p.title).toBe('Smoke Test Novel')
    expect(p.chapters).toHaveLength(2)
    expect(p.boards[0].cards).toHaveLength(2)
  })
})

test('the sample story opens and a story can be deleted from the shelf', async ({ app, page }) => {
  await app.openSample()
  expect((await app.project()).title).toBe('The Ashen Crown')
  await page.click('.rail-logo')
  await page.click('.sw-foot button:has-text("All stories")')
  await expect(page.locator('.book-item')).toHaveCount(1)
  await page.locator('.book-item button[aria-label^="Options"]').click()
  await page.click('.menu button:has-text("Delete story")')
  await app.confirm()
  await expect(page.locator('.welcome')).toBeVisible()
})
