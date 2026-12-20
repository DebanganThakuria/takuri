import {
  asBytes,
  asText,
  bytes,
  CH1,
  CH2,
  ENTRY,
  installFaults,
  LIBRARY,
  reloaded,
  savedEventually,
  setFaults,
  STORY,
  tamper,
  warning,
} from './chaos'
import { expect, test, type App } from './fixtures'

/**
 * Breaks the storage under a running app, one fault per test. The story is a folder
 * of files that other programs (and the writer's own mistakes) can change at any time.
 * After every fault: no crash screen, nothing the writer typed is lost, records Takuri
 * did not touch are byte for byte what they were, a file Takuri could not read is never
 * overwritten, the writer is told when something cannot be saved or read, and after a
 * reload the story reads back well formed.
 */

const FOLDER = STORY.slice(LIBRARY.length + 1)
/** A path inside the story folder, as `bytes` keys it. */
const at = (path: string) => `${FOLDER}/${path}`
/** The files of one record each, which a fault elsewhere must leave exactly as they were. */
const RECORD = /^[^/]+\/(chapters|codex|boards|maps|world|plot\/arcs)\//

/** Opens the sample story on its first chapter, with everything saved, and notes what is on disk. */
async function begin(app: App) {
  const ids = await app.openSample()
  await app.saved()
  await app.go(`#/write/${ids.chapter}`)
  return { ids, before: await bytes(app.page), chapters: (await app.project()).chapters.length }
}
type Start = Awaited<ReturnType<typeof begin>>

/** Waits for the save, then checks disk and a reload: typed text kept, other records untouched, story whole. */
async function recovered(app: App, start: Start, typed: string[], changed: string[] = []) {
  await savedEventually(app)
  const disk = await bytes(app.page)
  for (const text of typed) expect(disk[at(CH1)], `"${text}" is on disk`).toContain(text)
  for (const [path, was] of Object.entries(start.before))
    if (RECORD.test(path) && path !== at(CH1) && !changed.includes(path))
      expect(disk[path], `${path} is untouched`).toBe(was)
  const project = await reloaded(app)
  expect(project.chapters, 'chapters after reload').toHaveLength(start.chapters)
  for (const text of typed) expect(project.chapters[0].body).toContain(text)
  return disk
}

/** Seeded junk bytes, with NULs and every high value in them. */
const NOISE = Array.from({ length: 600 }, (_, i) => (i * 7919 + 13) % 256)

test.describe('files changed under a running story', () => {
  test('1. a deleted chapter file is written again', async ({ app, page }) => {
    const start = await begin(app)
    await tamper(page, CH2, { remove: true })
    await app.type(start.ids.chapter, ' typed one')
    const disk = await recovered(app, start, ['typed one'])
    expect(disk[at(CH2)]).toBe(start.before[at(CH2)])
  })

  test('2. a deleted codex entry file is written again', async ({ app, page }) => {
    const start = await begin(app)
    await tamper(page, ENTRY, { remove: true })
    await app.type(start.ids.chapter, ' typed two')
    const disk = await recovered(app, start, ['typed two'])
    expect(disk[at(ENTRY)]).toBe(start.before[at(ENTRY)])
  })

  test('3. a deleted story.md is written again', async ({ app, page }) => {
    const start = await begin(app)
    await tamper(page, 'story.md', { remove: true })
    await app.type(start.ids.chapter, ' typed three')
    const disk = await recovered(app, start, ['typed three'])
    expect(disk[at('story.md')]).toContain('title: The Ashen Crown')
  })

  test('4. a deleted story folder is made again, and the writer is told meanwhile', async ({ app, page }) => {
    const start = await begin(app)
    await tamper(page, '', { remove: true })
    await app.type(start.ids.chapter, ' typed four')
    await expect(page.locator('.save-problem')).toBeVisible({ timeout: 8000 })
    await recovered(app, start, ['typed four'])
  })

  test('12. junk files in every folder are ignored and left alone', async ({ app, page }) => {
    const start = await begin(app)
    const folders = new Set(Object.keys(start.before).map((p) => p.split('/').slice(1, -1).join('/')))
    const junk: Record<string, string> = {}
    for (const dir of folders)
      for (const [name, data] of [
        ['.DS_Store', [0, 0, 0, 1]],
        ['cover.png', NOISE],
        ['notes.txt', 'remember the milk'],
      ] as const) {
        await tamper(page, `${dir}/${name}`.replace(/^\//, ''), { write: typeof data === 'string' ? data : [...data] })
        junk[at(`${dir}/${name}`.replace(/^\//, ''))] = typeof data === 'string' ? data : String.fromCharCode(...data)
      }
    await app.type(start.ids.chapter, ' typed twelve')
    const disk = await recovered(app, start, ['typed twelve'])
    for (const [path, was] of Object.entries(junk)) expect(disk[path], path).toBe(was)
  })
})

/** Ways to damage one chapter file so that Takuri cannot make sense of it. */
const UNREADABLE: Record<string, (text: string) => string | number[]> = {
  '5. broken YAML front matter': (t) => t.replace(/^---\n/, '---\nbroken: [unclosed\n'),
  '6b. a file cut off inside its front matter': (t) => t.slice(0, 40),
  '7. random binary bytes': () => NOISE,
  '8. a file emptied to zero bytes': () => '',
}

test.describe('a file Takuri cannot read', () => {
  for (const [name, damage] of Object.entries(UNREADABLE))
    test(`${name} is warned about and never overwritten`, async ({ app, page }) => {
      const start = await begin(app)
      const damaged = damage(asText(start.before[at(CH2)]))
      await tamper(page, CH2, { write: damaged })
      await expect(warning(page)).toBeVisible({ timeout: 8000 })
      await app.type(start.ids.chapter, ' typed damaged')
      const disk = await recovered(app, start, ['typed damaged'], [at(CH2)])
      const kept = typeof damaged === 'string' ? asBytes(damaged) : String.fromCharCode(...damaged)
      expect(disk[at(CH2)], 'the unreadable file').toBe(kept)
      const chapterTwo = start.before[at(CH2)].split('\n---\n')[1].trim().slice(0, 40)
      expect(
        Object.values(disk).some((text) => text.includes(chapterTwo)),
        'chapter two is still saved',
      ).toBe(true)
    })
})

test.describe('files that disagree with the story', () => {
  test('6. a chapter truncated mid-sentence by an outside edit is taken as an edit, with Undo', async ({
    app,
    page,
  }) => {
    const start = await begin(app)
    const text = asText(start.before[at(CH2)])
    const bodyAt = text.indexOf('\n---\n', 3) + 5
    const cut = text.slice(0, bodyAt + Math.floor((text.length - bodyAt) * 0.6))
    await tamper(page, CH2, { write: cut })
    await expect(page.locator('.toast', { hasText: 'Updated from folder' })).toBeVisible({ timeout: 8000 })
    await app.type(start.ids.chapter, ' typed six')
    await savedEventually(app)
    const project = await reloaded(app)
    expect(project.chapters[1].body.trim()).toBe(cut.slice(bodyAt).trim())
    expect(project.chapters[0].body).toContain('typed six')
  })

  test('9. a map with ragged grid rows is read with a warning, and keeps its other cells', async ({ app, page }) => {
    const start = await begin(app)
    const path = Object.keys(start.before)
      .find((p) => p.includes('/maps/'))!
      .slice(FOLDER.length + 1)
    const lines = asText(start.before[at(path)]).split('\n')
    const row = lines.findIndex((l) => l.startsWith('## Terrain')) + 3
    lines[row] = lines[row].replace(/\s*\S+\s*$/, '')
    await tamper(page, path, { write: lines.join('\n') })
    await expect(warning(page)).toBeVisible({ timeout: 8000 })
    await app.type(start.ids.chapter, ' typed nine')
    await recovered(app, start, ['typed nine'], [at(path)])
  })

  test('10. two files with the same id lose neither file', async ({ app, page }) => {
    const start = await begin(app)
    const copy = asText(start.before[at(CH2)]) + '\nTHE COPY SAYS THIS.\n'
    await tamper(page, 'chapters/01-03-lanterns-copy.md', { write: copy })
    await expect(warning(page)).toBeVisible({ timeout: 8000 })
    await app.type(start.ids.chapter, ' typed ten')
    const disk = await recovered(app, start, ['typed ten'], [at(CH2)])
    expect(Object.values(disk).some((text) => text.includes('THE COPY SAYS THIS.'))).toBe(true)
  })

  test('11. a chapter moved into the codex folder is warned about and not turned into an entry', async ({
    app,
    page,
  }) => {
    const start = await begin(app)
    const entries = (await app.project()).entities.length
    await tamper(page, CH2, { moveTo: `${STORY}/codex/characters/lanterns-at-dusk.md` })
    await expect(warning(page)).toBeVisible({ timeout: 8000 })
    await app.type(start.ids.chapter, ' typed eleven')
    const disk = await recovered(app, start, ['typed eleven'], [at('codex/characters/lanterns-at-dusk.md')])
    expect(disk[at('codex/characters/lanterns-at-dusk.md')]).toBe(start.before[at(CH2)])
    expect(disk[at(CH2)]).toBe(start.before[at(CH2)])
    expect((await app.project()).entities).toHaveLength(entries)
  })
})

test.describe('writes that fail', () => {
  for (const [name, patch] of [
    ['13a. opening a file for writing fails (disk full)', { failOn: 'create' }],
    ['13b. a write fails after two files were written', { failOn: 'write', allow: 2 }],
  ] as const)
    test(`${name}: nothing is half written, the writer is told, and a retry saves`, async ({ app, page }) => {
      await installFaults(page)
      const start = await begin(app)
      await setFaults(page, { failWrites: 'QuotaExceededError', ...patch })
      await app.type(start.ids.chapter, ' typed thirteen')
      await expect(page.locator('.save-problem')).toContainText('The disk is full', { timeout: 8000 })
      await expect(page.locator('.save-state')).toContainText('Not saved')
      const disk = await bytes(page)
      for (const [path, was] of Object.entries(start.before)) {
        if (!RECORD.test(path)) continue
        // The chapter is either as it was or whole with the new text; every other record is as it was.
        if (path === at(CH1))
          expect(disk[path].startsWith('---\n') && disk[path].length >= was.length, 'chapter whole').toBe(true)
        else expect(disk[path], path).toBe(was)
      }
      await setFaults(page, { failWrites: null })
      await recovered(app, start, ['typed thirteen'])
    })

  test('14. losing folder permission while typing keeps the text and offers Reconnect', async ({ app, page }) => {
    await installFaults(page)
    const start = await begin(app)
    await app.type(start.ids.chapter, ' before the loss')
    await setFaults(page, { permission: 'prompt' })
    await app.type(start.ids.chapter, ' after the loss')
    await expect(page.locator('.save-problem')).toContainText('permission', { timeout: 8000 })
    await page.locator('.save-problem').getByRole('button', { name: 'Reconnect' }).click()
    await recovered(app, start, ['before the loss', 'after the loss'])
  })
})

test('15. clearing the browser cache while a story is open loses nothing', async ({ app, page }) => {
  const start = await begin(app)
  await app.type(start.ids.chapter, ' typed before')
  await app.saved()
  await page.evaluate(
    () =>
      new Promise((done) => {
        const req = indexedDB.deleteDatabase('keyval-store')
        for (const event of ['success', 'error', 'blocked']) req.addEventListener(event, done)
      }),
  )
  await app.type(start.ids.chapter, ' typed after')
  await savedEventually(app)
  await page.reload()
  await app.chooseFolder()
  await page.locator('.book-item', { hasText: 'The Ashen Crown' }).click()
  await expect(page.locator('.dash-hero')).toBeVisible()
  const body = (await app.project()).chapters[0].body
  expect(body).toContain('typed before')
  expect(body).toContain('typed after')
  expect((await bytes(page))[at(CH1)]).toContain('typed after')
})

test('16. an outside edit to the chapter being typed in keeps both texts', async ({ app, page }) => {
  const start = await begin(app)
  await app.type(start.ids.chapter, ' WRITER-ONE')
  await tamper(page, CH1, { write: asText(start.before[at(CH1)]) + '\nOUTSIDE-LINE\n' })
  await expect(warning(page).first()).toBeVisible({ timeout: 8000 })
  await app.type(start.ids.chapter, ' WRITER-TWO')
  const disk = await recovered(app, start, ['WRITER-ONE', 'WRITER-TWO'])
  expect(
    Object.values(disk).some((text) => text.includes('OUTSIDE-LINE')),
    'the outside text is kept',
  ).toBe(true)
})
