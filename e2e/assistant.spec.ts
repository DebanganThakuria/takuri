import { existsSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { Agent, connected, enterCode, expect, forgiveRefusedSockets, freePort, state, test } from './agent'
import type { App } from './fixtures'

/**
 * The assistant end to end: a scripted MCP client talks to the built takuri-mcp, which talks to the app. Each
 * test has a configuration folder of its own, so the writer's real pairing code is never touched.
 */

const RELEASE = resolve('release/Takuri.html')
const FIXED_PORT = 47800

const names = (app: App) => app.project().then((p) => p.entities.map((e) => e.name))

test('pairs, reads a chapter, adds a character and reverts it', async ({ app, page, agent }) => {
  await agent.start()
  expect((await agent.tools()).map((t) => t.name)).toContain('read_chapter')
  expect((await agent.call('get_story')).error).toContain('Takuri is not connected')
  await agent.stop()

  const storyId = await connected(app, agent)
  const chapter = (await agent.call('list_chapters')).data.chapters[0]
  const read = (await agent.call('read_chapter', { chapterId: chapter.chapterId })).data
  expect((await app.project()).chapters[0].body).toContain(read.text.slice(0, 200))

  await app.go('#/codex/character')
  const added = await agent.call('save_entry', { storyId, kind: 'character', name: 'Ilsa Venn' })
  expect(added.error).toBeUndefined()
  await expect(page.locator('main').getByText('Ilsa Venn').first()).toBeVisible()

  await page.getByRole('button', { name: 'Assistant: Connected' }).click()
  const panel = page.getByRole('dialog', { name: 'Assistant' })
  await panel.getByRole('button', { name: /^Revert: .*Ilsa Venn/ }).click()
  await expect(panel.getByRole('button', { name: /^Reverted: .*Ilsa Venn/ })).toBeVisible()
  expect(await names(app)).not.toContain('Ilsa Venn')
  await page.keyboard.press('Escape')
  await expect(panel).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Assistant: Connected' })).toBeFocused()
})

test('suggests changes the writer accepts, and reverting a batch keeps what was accepted', async ({
  app,
  page,
  agent,
}) => {
  const storyId = await connected(app, agent)
  const chapterId = (await app.project()).chapters[0].id
  const chapter = async () => (await app.project()).chapters[0]
  await app.go(`#/write/${chapterId}`)
  await page.locator('.cm-content').click()
  await page.keyboard.press('ControlOrMeta+End')
  const before = (await chapter()).body

  // Suggestions arrive while the writer is typing at the end of the chapter.
  const typing = page.keyboard.type('She did not look back at the well, not once.', { delay: 20 })
  const suggested = await agent.call('suggest_edits', {
    storyId,
    chapterId,
    kind: 'fix',
    edits: [
      { quote: 'came down like snow', replacement: 'fell like snow', reason: 'Plainer.' },
      { quote: 'with an empty bucket', replacement: 'with an empty pail', reason: 'Older word.' },
    ],
  })
  await typing
  expect(suggested.error).toBeUndefined()
  const vague = await agent.call('suggest_edits', {
    storyId,
    chapterId,
    kind: 'fix',
    edits: [{ quote: 'She ', replacement: 'He ', reason: 'x' }],
  })
  expect(vague.error).toContain('times in the chapter')
  expect((await chapter()).body).toContain(before.trimEnd().slice(0, 200))
  expect((await chapter()).body).toContain('came down like snow')
  await page.keyboard.press('ControlOrMeta+Home')
  await expect(page.locator('.cm-content [data-suggestion]')).toHaveCount(2)

  await page.locator('.cm-content [data-suggestion]').first().click()
  await page
    .getByRole('dialog', { name: 'Suggestion' })
    .getByRole('button', { name: /^Accept/ })
    .click()
  expect((await chapter()).body).toContain('fell like snow')

  await page.getByRole('button', { name: 'Assistant: Connected' }).click()
  const panel = page.getByRole('dialog', { name: 'Assistant' })
  await panel.getByRole('button', { name: /^Revert: Suggested 2 fixes/ }).click()
  await expect(panel.getByRole('button', { name: /^Reverted: Suggested 2 fixes/ })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('.cm-content [data-suggestion]')).toHaveCount(0)
  const after = await chapter()
  expect(after.suggestions).toEqual([])
  expect(after.body).toContain('fell like snow')
  expect(after.body).toContain('with an empty bucket')
  expect(after.body).toContain('not once.')

  await agent.call('suggest_title_or_synopsis', { storyId, chapterId, title: 'Ash', reason: 'Short.' })
  await agent.call('leave_notes', { storyId, chapterId, notes: [{ note: 'A strong opening.' }] })
  const { suggestions } = (await agent.call('list_suggestions', { chapterId })).data
  expect(suggestions.map((s: { kind: string; status: string }) => [s.kind, s.status])).toEqual([
    ['title', 'open'],
    ['note', 'open'],
  ])
  const ids = suggestions.map((s: { suggestionId: string }) => s.suggestionId)
  expect((await agent.call('withdraw_suggestions', { storyId, suggestionIds: ids })).error).toBeUndefined()
  expect((await chapter()).suggestions).toEqual([])
})

test('offers ready-made jobs that lead to a suggestion', async ({ app, agent }) => {
  const storyId = await connected(app, agent)
  expect((await agent.prompts()).map((p) => p.name)).toContain('rewrite_selection')
  const chapter = (await app.project()).chapters[0]
  const job = await agent.prompt('line_edit', { chapter: chapter.title })
  expect(job).toContain(JSON.stringify(chapter.title))
  // Every tool the job names answers in the app.
  const named = new Set(job.match(/\b[a-z]+(_[a-z]+)+\b/g))
  const offered = (await agent.tools()).map((t) => t.name)
  expect([...named].filter((name) => !offered.includes(name))).toEqual([])
  const { chapterId } = (await agent.call('list_chapters')).data.chapters[0]
  expect((await agent.call('read_chapter', { chapterId })).error).toBeUndefined()
  const edits = [{ quote: 'came down like snow', replacement: 'fell like snow', reason: 'Plainer.' }]
  expect((await agent.call('suggest_edits', { storyId, chapterId, kind: 'fix', edits })).error).toBeUndefined()
  expect((await app.project()).chapters[0].body).toContain('came down like snow')
})

test('records who holds an item and answers where everyone is', async ({ app, agent }) => {
  const storyId = await connected(app, agent)
  const p = await app.project()
  const id = (name: string) => p.entities.find((e) => e.name === name)!.id
  const [first, second] = p.chapters.map((c) => c.id)
  const records = [
    { entryId: id('Sefa Marrow'), chapterId: first, placeId: id('Emberfall') },
    { entryId: id('The Ashen Crown'), chapterId: second, holderId: id('Sefa Marrow') },
  ]
  expect((await agent.call('record_history', { storyId, records })).error).toBeUndefined()
  const { entries } = (await agent.call('where_is_everyone', { chapterId: second })).data
  const crown = entries.find((e: { name: string }) => e.name === 'The Ashen Crown')
  expect(crown).toMatchObject({ at: 'holder', holder: 'Sefa Marrow', place: 'Emberfall' })
  expect((await agent.call('get_entry', { entryId: id('Sefa Marrow') })).data.history).toHaveLength(1)
})

test('deletes only what the writer confirms', async ({ app, page, agent }) => {
  const storyId = await connected(app, agent)
  const [first, second] = (await app.project()).entities
  const dialog = page.getByRole('alertdialog')

  const declined = agent.call('delete_item', { storyId, type: 'entry', id: first.id })
  await expect(dialog).toContainText(first.name)
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  expect((await declined).error).toContain('The writer kept it')

  const confirmed = agent.call('delete_item', { storyId, type: 'entry', id: second.id })
  await expect(dialog).toContainText(second.name)
  await dialog.getByRole('button', { name: 'Delete' }).click()
  expect((await confirmed).data).toEqual({ deleted: second.id })

  expect(await names(app)).toContain(first.name)
  expect(await names(app)).not.toContain(second.name)
})

test('a wrong code is reported and not retried', async ({ app, page, agent }) => {
  await app.openSample()
  await page.evaluate((port) => window.__takuri!.setAssistantPort(port), agent.port)
  await agent.start()
  await app.go('#/settings/assistant')
  await enterCode(page, '0000-1111-2222-3333-4444-5555-6666-7777')
  await expect(state(page)).toHaveText('Wrong pairing code')
  await enterCode(page, await agent.code())
  await expect(state(page)).toHaveText('Connected')
})

test('a new pairing code closes the connection made with the old one', async ({ app, page, agent }) => {
  const storyId = await connected(app, agent)
  await agent.pairingOutput('--new')
  await expect(state(page)).toHaveText('Wrong pairing code', { timeout: 20_000 })
  expect((await agent.call('create_volume', { storyId, title: 'Late' })).error).toContain('not connected')
  await enterCode(page, await agent.code())
  await expect(state(page)).toHaveText('Connected')
})

test('reconnects when takuri-mcp starts again', async ({ app, page, agent, pageErrors }) => {
  const storyId = await connected(app, agent)
  await agent.stop()
  await expect(state(page)).toHaveText('Waiting for the assistant')
  await agent.start()
  await expect(state(page)).toHaveText('Connected', { timeout: 40_000 })
  expect((await agent.call('create_volume', { storyId, title: 'After' })).error).toBeUndefined()
  forgiveRefusedSockets(pageErrors)
})

test('processes that start together agree on one code', async ({ agent }) => {
  const outputs = await Promise.all(Array.from({ length: 8 }, () => agent.pairingOutput()))
  expect(new Set(outputs).size).toBe(1)
})

// The browser's private file system, which stands in for the folder picker, is not available to file:// pages,
// so no story is open here; the agent hearing so shows that the call reached the app and came back.
test('Takuri.html opened from disk connects under its security policy', async ({ page, agent }) => {
  test.skip(!existsSync(RELEASE), 'run `npm run build:single` first')
  test.skip(!(await freePort(FIXED_PORT)), `port ${FIXED_PORT} is in use`)
  const blocked: string[] = []
  page.on('console', (m) => /Content Security Policy|Refused to/i.test(m.text()) && blocked.push(m.text()))
  const built = new Agent(FIXED_PORT)
  try {
    await built.start()
    await page.goto(`${pathToFileURL(RELEASE).href}#/settings/assistant`)
    await enterCode(page, await built.code())
    await expect(state(page)).toHaveText('Connected')
    expect((await built.call('get_story')).error).toContain('No story is open')
    expect(blocked).toEqual([])
  } finally {
    await built.stop()
    rmSync(built.config, { recursive: true, force: true })
    rmSync(agent.config, { recursive: true, force: true })
  }
})
