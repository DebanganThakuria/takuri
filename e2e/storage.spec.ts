import { disk, expect, test, writeOutside } from './fixtures'

/**
 * Stories live on disk. The folder picker is replaced by a folder in the
 * browser's private file system (see fixtures.ts), which the tests read back
 * directly to check what Takuri wrote.
 */

test('the first run asks for a folder before anything else', async ({ app, page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Choose where Takuri keeps your stories' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Start a new story' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /sample/i })).toHaveCount(0)
  await page.evaluate(() => (location.hash = '#/write'))
  await expect(page.locator('.rail')).toHaveCount(0)
  await app.chooseFolder()
  await expect(page.getByRole('button', { name: 'Start a new story' })).toBeVisible()
  await expect(page.locator('.library-folder')).toContainText('Takuri')
})

test('line breaks in the premise on the home page are kept', async ({ app, page }) => {
  await app.openSample()
  await app.saved()
  await page.evaluate(() => (location.hash = '#/'))
  const premise = page.getByRole('textbox', { name: 'Premise' })
  await premise.fill('From the diary.\n\nI first saw him on a train.')
  await premise.press('End')
  await premise.press('Enter')
  await premise.pressSequentially('He took three almonds.')
  const text = 'From the diary.\n\nI first saw him on a train.\nHe took three almonds.'
  await expect(premise).toHaveValue(text)
  await expect.poll(async () => (await disk(page))['the-ashen-crown/story.md'], { timeout: 5000 }).toContain(text)
  await app.saved()
  await page.reload()
  await expect(premise).toHaveValue(text)
})

test('a pause writes the story to disk in the new layout', async ({ app, page }) => {
  const ids = await app.openSample()
  await app.saved()
  await app.type(ids.chapter, '\n\nWritten to disk.')
  await expect(page.locator('.save-state')).toContainText(/Saving|Saved to disk/)
  await expect
    .poll(async () => Object.entries(await disk(page)).find(([, t]) => t.includes('Written to disk.'))?.[0], {
      timeout: 5000,
    })
    .toMatch(/^the-ashen-crown\/chapters\/01-01-the-girl-who-forgot-her-mother\.md$/)
  await app.saved()
  await expect(page.locator('.save-state')).toContainText('Saved to disk')
  const files = Object.keys(await disk(page))
  for (const f of [
    'story.md',
    'writing-log.md',
    'timeline.md',
    'plot/plants.md',
    'AGENTS.md',
    'STORY-BIBLE.md',
    'codex/characters/sefa-marrow.md',
  ])
    expect(files).toContain(`the-ashen-crown/${f}`)
  for (const dir of ['boards/', 'plot/arcs/', 'maps/', 'world/'])
    expect(
      files.some((f) => f.startsWith(`the-ashen-crown/${dir}`)),
      dir,
    ).toBe(true)
  expect(files.some((f) => f.endsWith('.json'))).toBe(false)
  const story = (await disk(page))['the-ashen-crown/story.md']
  expect(story).toContain('format: takuri/2')
  expect(story).toContain('title: The Ashen Crown')
})

test('a reload restores the story from disk, even with the browser cache cleared', async ({ app, page }) => {
  const ids = await app.openSample()
  await app.type(ids.chapter, '\n\nKept on disk.')
  await expect
    .poll(async () => Object.values(await disk(page)).some((t) => t.includes('Kept on disk.')), { timeout: 5000 })
    .toBe(true)
  await app.saved()
  await page.evaluate(
    () =>
      new Promise((done) => {
        const req = indexedDB.deleteDatabase('keyval-store')
        for (const event of ['success', 'error', 'blocked']) req.addEventListener(event, done)
      }),
  )
  await page.reload()
  // The cache held the folder too, so Takuri asks for it again and reads the shelf from disk.
  await app.chooseFolder()
  await page.locator('.book-item', { hasText: 'The Ashen Crown' }).click()
  await expect(page.locator('.dash-hero')).toBeVisible()
  await app.go(`#/write/${ids.chapter}`)
  await expect(page.locator('.cm-content')).toContainText('Kept on disk.')
})

test('an outside edit to a chapter file shows up in the editor, with Undo', async ({ app, page }) => {
  const ids = await app.openSample()
  await page.evaluate((id) => (location.hash = `#/write/${id}`), ids.chapter)
  await expect(page.locator('.cm-content')).toBeVisible()
  await app.saved()
  const path = 'the-ashen-crown/chapters/01-01-the-girl-who-forgot-her-mother.md'
  const before = (await disk(page))[path]
  expect(before).toContain(`id: ${ids.chapter}`)
  await writeOutside(page, `Takuri/${path}`, before.trimEnd() + '\n\nAn agent added this line.\n')
  await expect(page.locator('.cm-content')).toContainText('An agent added this line.', { timeout: 8000 })
  await expect(page.locator('.toast', { hasText: 'Updated from folder' })).toBeVisible()
  await page.locator('.toast', { hasText: 'Updated from folder' }).getByRole('button', { name: 'Undo' }).click()
  await expect(page.locator('.cm-content')).not.toContainText('An agent added this line.')
})

test('a folder saved by an older version (takuri.json) is migrated', async ({ app, page }) => {
  await page.goto('/')
  const t = Date.UTC(2026, 0, 1)
  await writeOutside(
    page,
    'Takuri/old-story/takuri.json',
    JSON.stringify({
      format: 'takuri/1',
      id: 'prj_legacy',
      title: 'Old Story',
      subtitle: '',
      author: 'Someone',
      genre: 'Fantasy',
      synopsis: 'From before.',
      createdAt: t,
      updatedAt: t,
      dailyGoal: 1500,
      writingLog: {},
      volumes: [{ id: 'vol_old', title: 'Volume One', order: 0 }],
      boards: [{ id: 'brd_old', name: 'Plot board', cards: [], threads: [] }],
      lanes: [{ id: 'lane_old', name: 'Main plot', color: '#E8875B' }],
      events: [],
      maps: [],
      arcs: [],
      plants: [],
      powerSystems: [],
      calendar: { unit: 'Year', eras: [] },
      manifest: { chapters: ['ch_old'], entities: [] },
    }),
  )
  await writeOutside(
    page,
    'Takuri/old-story/chapters/01-01-the-start.md',
    '---\nid: ch_old\ntitle: The Start\nvolume: Volume One\norder: 1\nstatus: draft\n---\n\nIt began in the old format.\n',
  )
  await app.chooseFolder()
  await page.locator('.book-item', { hasText: 'Old Story' }).click()
  await expect(page.locator('.dash-hero')).toBeVisible()
  await expect
    .poll(async () => Object.keys(await disk(page)).toSorted(), { timeout: 8000 })
    .not.toContain('old-story/takuri.json')
  const files = await disk(page)
  expect(files['old-story/story.md']).toContain('id: prj_legacy')
  expect(files['old-story/chapters/01-01-the-start.md']).toContain('It began in the old format.')
  expect(files['old-story/boards/plot-board.md']).toContain('id: brd_old')
  expect((await app.project()).chapters[0].body).toContain('It began in the old format.')
})

test('stories kept only in this browser move into the folder', async ({ app, page }) => {
  await page.goto('/')
  await page.evaluate(async () => {
    // Runs in the page, where the dev server serves the app's own modules.
    const samplePath = '/src/lib/sample.ts'
    const cachePath = '/src/lib/storage/cache.ts'
    const S = (await import(/* @vite-ignore */ samplePath)) as typeof import('../src/lib/sample')
    const C = (await import(/* @vite-ignore */ cachePath)) as typeof import('../src/lib/storage/cache')
    const p = S.sampleProject()
    await C.cacheProject(p)
    await C.cacheIndex([{ id: p.id, title: p.title, subtitle: '', updatedAt: p.updatedAt, words: 0, chapters: 1 }])
  })
  await app.chooseFolder()
  await expect(page.locator('.toast', { hasText: 'Moved 1 story' })).toBeVisible()
  await expect(page.locator('.book-item', { hasText: 'The Ashen Crown' })).toBeVisible()
  expect(Object.keys(await disk(page))).toContain('the-ashen-crown/story.md')
})

test('deleting a story moves its folder to .trash', async ({ app, page }) => {
  await app.openSample()
  await app.saved()
  await app.go('#/settings/data')
  await page.getByRole('button', { name: /^Delete / }).click()
  await app.confirm()
  await expect(page.locator('.welcome')).toBeVisible()
  const files = Object.keys(await disk(page))
  expect(files.some((f) => f.startsWith('the-ashen-crown/'))).toBe(false)
  expect(files.some((f) => /^\.trash\/the-ashen-crown-\d{4}-\d{2}-\d{2}-\d{4}\/story\.md$/.test(f))).toBe(true)
})

test('browsers without folder access get a clear explanation', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as Record<string, unknown>
    delete w.showDirectoryPicker
    delete (Window.prototype as unknown as Record<string, unknown>).showDirectoryPicker
  })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Takuri needs a browser that can save to a folder' })).toBeVisible()
  await expect(page.locator('.gate')).toContainText('Chrome, Edge, Brave, Arc, Opera or Vivaldi')
  await expect(page.locator('.library, .rail')).toHaveCount(0)
})

test('after a restart, Takuri asks to reconnect to the folder', async ({ app, page }) => {
  await app.openSample()
  await app.saved()
  // The browser forgets permission between sessions; a click on Reconnect asks again.
  await page.addInitScript(() => {
    const proto = FileSystemHandle.prototype as unknown as Record<string, unknown>
    let granted = false
    proto.queryPermission = async () => (granted ? 'granted' : 'prompt')
    proto.requestPermission = async () => {
      granted = true
      return 'granted'
    }
  })
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Reconnect to your Takuri folder' })).toBeVisible()
  await expect(page.locator('.rail, .library')).toHaveCount(0)
  await page.getByRole('button', { name: 'Reconnect' }).click()
  await expect(page.locator('.dash-hero')).toBeVisible()
  expect((await app.project()).title).toBe('The Ashen Crown')
})
