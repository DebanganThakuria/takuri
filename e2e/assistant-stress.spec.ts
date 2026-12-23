import type { Page } from '@playwright/test'
import { TOOLS } from '../src/lib/assistant/schemas'
import type { Schema } from '../src/lib/assistant/jsonSchema'
import { connected, forgiveRefusedSockets, test, expect, type Agent } from './agent'
import { installFaults, savedEventually, setFaults } from './chaos'
import { stubPickers } from './crawl'
import type { App } from './fixtures'
import { Rng, act, expectStoryHolds } from './monkey'
import { validateProject } from './validate'

/**
 * The assistant under stress. Monkey runs call tools with random good and bad input while the UI monkey clicks
 * and types; chaos runs break the link, the page, the story or the disk in the middle of a call. Throughout,
 * the assistant must never change prose, a title or a synopsis, the app must not throw, and the story must stay
 * well formed. Monkey runs replay from their seed; `MONKEY=long` runs more and longer ones.
 */

const LONG = process.env.MONKEY === 'long'
const STEPS = LONG ? 1000 : 120
const SEEDS = LONG ? Array.from({ length: 10 }, (_, i) => 2001 + i) : [11, 22]

/** What the page saw the assistant do: how many changes it made, and any it must not have. */
interface Watch {
  changes: number
  broke: string[]
}

/**
 * Watches the store from inside the page. A change is the assistant's when its call stack comes through the
 * assistant's code or its revert, so the writer's own typing and accepting are not counted against it.
 */
function watchAssistant(page: Page) {
  return page.evaluate(() => {
    Error.stackTraceLimit = 100
    const watch: Watch = { changes: 0, broke: [] }
    ;(window as unknown as { watch: Watch }).watch = watch
    window.__takuri!.useStore.subscribe(({ project }, { project: was }) => {
      if (!project || !was || project === was || project.id !== was.id) return
      if (!/\/lib\/assistant\/|revertAssistant/.test(new Error().stack!)) return
      watch.changes++
      if (project.title !== was.title || project.synopsis !== was.synopsis) watch.broke.push('story title or synopsis')
      for (const old of was.chapters) {
        const now = project.chapters.find((c) => c.id === old.id)
        if (!now) {
          if (old.body.trim() || old.synopsis.trim()) watch.broke.push(`removed written chapter ${old.title}`)
        } else if (now.body !== old.body || now.title !== old.title || now.synopsis !== old.synopsis)
          watch.broke.push(`changed the words of chapter ${old.title}`)
      }
    })
  })
}

const watched = (page: Page) => page.evaluate(() => (window as unknown as { watch: Watch }).watch)

/** Ids and words of the open story to make calls from, by the kind of record. */
function sample(page: Page) {
  return page.evaluate(() => {
    const p = window.__takuri!.useStore.getState().project
    if (!p) return null
    // oxlint-disable-next-line unicorn/consistent-function-scoping -- runs inside the page
    const ids = (items: { id: string }[]) => items.map((x) => x.id)
    const of = (kind: string) => ids(p.entities.filter((e) => e.kind === kind))
    const maps = p.maps.flatMap((m) => (m.kind === 'tiles' ? m.journeys : []))
    return {
      story: p.id,
      bodies: p.chapters.map((c) => ({ id: c.id, body: c.body })),
      ids: {
        chapter: ids(p.chapters),
        volume: ids(p.volumes),
        entry: ids(p.entities),
        character: of('character'),
        location: of('location'),
        lane: ids(p.lanes),
        event: ids(p.events),
        arc: ids(p.arcs),
        beat: ids(p.arcs.flatMap((a) => a.beats)),
        plant: ids(p.plants),
        board: ids(p.boards),
        card: ids(p.boards.flatMap((b) => b.cards)),
        thread: ids(p.boards.flatMap((b) => b.threads)),
        map: ids(p.maps),
        journey: ids(maps),
        system: ids(p.powerSystems),
        tier: ids(p.powerSystems.flatMap((s) => s.tiers)),
        progress: ids(p.entities.flatMap((e) => e.progression ?? [])),
        history: ids(p.entities.flatMap((e) => e.history ?? [])),
        suggestion: ids(p.chapters.flatMap((c) => c.suggestions)),
      },
    }
  })
}
type Sample = NonNullable<Awaited<ReturnType<typeof sample>>>

/** Which records an id-taking property names, where its own name does not say. */
const ID_OF: Record<string, keyof Sample['ids']> = {
  refId: 'entry',
  povId: 'character',
  characterId: 'character',
  parentId: 'location',
  placeId: 'location',
  locationId: 'location',
  stops: 'location',
  addStops: 'location',
  holderId: 'character',
  memberIds: 'entry',
  entryIds: 'entry',
  plantedIn: 'chapter',
  paidIn: 'chapter',
  from: 'card',
  to: 'card',
  powerSystemId: 'system',
  recordId: 'history',
  suggestionIds: 'suggestion',
}

/** A value for `schema`, mostly a fitting one: real ids, quotes from the chapter, values near the limits. */
function value(rng: Rng, story: Sample, schema: Schema, name: string, chapter: Sample['bodies'][number]): unknown {
  const type = Array.isArray(schema.type) ? (rng.next() < 0.8 ? schema.type[0] : schema.type[1]) : schema.type
  if (schema.enum) return rng.pick(schema.enum)
  if (type === 'null') return null
  if (type === 'boolean') return rng.next() < 0.5
  if (type === 'array') {
    const length = 1 + rng.int(3)
    return Array.from({ length }, () => value(rng, story, schema.items!, name, chapter))
  }
  if (type === 'object') {
    const out: Record<string, unknown> = {}
    for (const [key, child] of Object.entries(schema.properties!))
      if (schema.required?.includes(key) || rng.next() < 0.35) out[key] = value(rng, story, child, key, chapter)
    return out
  }
  if (type === 'integer' || type === 'number') return rng.int(12) - 2
  if (name === 'storyId') return rng.next() < 0.95 ? story.story : 'another-story'
  if (name === 'chapterId') return rng.next() < 0.6 ? chapter.id : rng.pick([...story.ids.chapter, ''])
  const kind = ID_OF[name] ?? (/^(\w+?)Id$/.exec(name)?.[1] as keyof Sample['ids'] | undefined)
  if (kind && story.ids[kind]?.length && rng.next() < 0.85) return rng.pick(story.ids[kind])
  if (name === 'id') return rng.pick(Object.values(story.ids).flat())
  if (name === 'quote' && rng.next() < 0.85 && chapter.body) {
    const at = rng.int(chapter.body.length)
    return chapter.body.slice(at, at + 4 + rng.int(60))
  }
  if (name === 'color') return rng.pick(['#aa3355', 'red'])
  if (name === 'releaseDate') return rng.pick(['2027-01-31', '', 'soon'])
  return rng.pick([rng.text(), 'Sefa Marrow', 'grass', 'x'.repeat(1 + rng.int(300))])
}

/** A random call: usually one that fits its schema, sometimes one broken in some way. */
function randomCall(rng: Rng, story: Sample) {
  const tool = rng.pick(TOOLS)
  const chapter = rng.pick(story.bodies)
  const input = value(rng, story, tool.input, '', chapter) as Record<string, unknown>
  // delete_item's type and id only make sense together.
  if (tool.name === 'delete_item') {
    const ids = story.ids[input.type as keyof Sample['ids']]
    if (ids?.length) input.id = rng.pick(ids)
  }
  const roll = rng.next()
  const keys = Object.keys(input)
  if (roll < 0.04) return { name: 'no_such_tool', input }
  if (roll < 0.08 && keys.length) delete input[rng.pick(keys)]
  else if (roll < 0.12 && keys.length) input[rng.pick(keys)] = rng.pick([null, 7, [], {}, '', 'x'.repeat(30_000)])
  else if (roll < 0.14) input.surprise = true
  return { name: tool.name, input }
}

/** Fails on a tool that broke inside the app rather than refusing, which the app only warns about. */
function collectFailures(page: Page) {
  const failures: string[] = []
  page.on('console', (m) => m.text().startsWith('The assistant tool') && failures.push(m.text()))
  return failures
}

for (const seed of SEEDS) {
  test(`assistant monkey, seed ${seed}, ${STEPS} steps`, async ({ app, page, agent, pageErrors }) => {
    test.setTimeout(LONG ? 1_800_000 : 240_000)
    const failures = collectFailures(page)
    page.on('dialog', (d) => void d.dismiss())
    await connected(app, agent)
    const ids = await app.sampleIds()
    await watchAssistant(page)
    await stubPickers(page)
    await app.go(`#/write/${ids.chapter}`)

    const rng = new Rng(seed)
    const trail: string[] = []
    const running = new Set<Promise<void>>()
    let story = (await sample(page))!
    let answered = 0
    // Calls wait behind a delete question, so one left open for long is turned down.
    let asked = 0
    for (let n = 1; n <= STEPS; n++) {
      let what: string
      if (rng.next() < 0.45) {
        // With the story closed, calls still name the last one, and must be refused.
        story = (await sample(page)) ?? story
        const { name, input } = randomCall(rng, story)
        what = `call ${name} ${JSON.stringify(input).slice(0, 200)}`
        const done: Promise<void> = agent
          .call(name, input)
          .then(
            (r) => {
              if (!r.error) answered++
              else if (r.error.startsWith('Takuri could not')) failures.push(`${name}: ${r.error}`)
            },
            // A delete the writer never answers outlasts the client's patience.
            (err) => void (name === 'delete_item' || failures.push(`${name}: ${String(err)}`)),
          )
          .finally(() => running.delete(done))
        running.add(done)
        // Half the calls overlap what the writer does next.
        if (rng.next() < 0.5) await Promise.race([done, page.waitForTimeout(500)])
      } else {
        what = await act({ page, rng, ids }).catch((err) => `action threw: ${String(err).split('\n')[0]}`)
      }
      asked = (await page.getByRole('alertdialog').count()) ? asked + 1 : 0
      if (asked > 5) await page.keyboard.press('Escape')
      trail.push(`${n}. ${what}`)
      const problems = [
        ...((await page.locator('.oops').count()) ? ['crash screen'] : []),
        ...pageErrors.splice(0),
        ...failures.splice(0),
        ...(await watched(page)).broke,
      ]
      if (problems.length)
        throw new Error(
          `assistant monkey seed ${seed} failed at step ${n}:\n${problems.join('\n')}\n${trail.slice(-12).join('\n')}`,
        )
    }
    // Any question still open is turned down, so the calls behind it run.
    while (running.size) {
      await page.keyboard.press('Escape')
      await page.waitForTimeout(200)
    }
    const { changes, broke } = await watched(page)
    expect(broke).toEqual([])
    // The run is only worth something if calls got through and changed the story.
    expect(answered, 'calls that worked').toBeGreaterThan(STEPS / 20)
    expect(changes, 'changes by the assistant').toBeGreaterThan(3)
    await expectStoryHolds(app, seed)
    forgiveRefusedSockets(pageErrors)
  })
}

/** Chapter bodies, which no chaos below may change. */
const bodies = async (app: App) => (await app.project()).chapters.map((c) => c.body)

/** The sample story connected, with a delete waiting for the writer's answer. */
async function asking(app: App, agent: Agent) {
  const storyId = await connected(app, agent)
  const entry = (await app.project()).entities[0]
  const before = await bodies(app)
  const call = agent.call('delete_item', { storyId, type: 'entry', id: entry.id }).then(
    (r) => r.error ?? 'deleted',
    (err) => String(err),
  )
  const dialog = app.page.getByRole('alertdialog')
  await expect(dialog).toContainText(entry.name)
  return { storyId, entry, before, call, dialog }
}

/** Calls of one kind sent all at once, each settled to what became of it. */
const burst = (agent: Agent, storyId: string, count: number) =>
  Array.from({ length: count }, (_, i) =>
    agent.call('save_entry', { storyId, kind: 'lore', name: `Burst ${i}` }).then(
      (r) => r.error ?? 'saved',
      (err) => String(err),
    ),
  )

/** The story is whole, saved, and holds its prose as it was. */
async function unharmed(app: App, before: string[]) {
  await savedEventually(app)
  const project = await app.project()
  expect(validateProject(project)).toEqual([])
  expect(project.chapters.map((c) => c.body)).toEqual(before)
  const lore = project.entities.filter((e) => e.name.startsWith('Burst ')).map((e) => e.name)
  expect(new Set(lore).size, 'no call ran twice').toBe(lore.length)
}

/** The app is back with the assistant, and a change goes through. */
async function worksAgain(app: App, agent: Agent, storyId: string) {
  await expect
    .poll(
      async () => {
        // Looking at the tab again is what makes a waiting app try at once.
        await app.page.evaluate(() => window.dispatchEvent(new Event('focus')))
        return app.page.evaluate(() => window.__takuri!.useConnection.getState().status)
      },
      { timeout: 40_000, intervals: [500] },
    )
    .toBe('connected')
  expect((await agent.call('create_volume', { storyId, title: 'Afterwards' })).error).toBeUndefined()
}

test('takuri-mcp killed while the writer is asked: the question goes and nothing is deleted', async ({
  app,
  agent,
  pageErrors,
}) => {
  const { storyId, entry, before, call, dialog } = await asking(app, agent)
  process.kill(agent.pid, 'SIGKILL')
  await expect(dialog).toHaveCount(0)
  expect(await call).not.toBe('deleted')
  expect((await app.project()).entities.map((e) => e.id)).toContain(entry.id)
  await agent.stop()
  await agent.start()
  await worksAgain(app, agent, storyId)
  await unharmed(app, before)
  forgiveRefusedSockets(pageErrors)
})

test('takuri-mcp killed in a burst of changes leaves each one whole or not made', async ({
  app,
  agent,
  pageErrors,
}) => {
  const storyId = await connected(app, agent)
  const before = await bodies(app)
  const calls = burst(agent, storyId, 40)
  await calls[0]
  process.kill(agent.pid, 'SIGKILL')
  expect(await Promise.all(calls)).toContain('saved')
  await unharmed(app, before)
  await agent.stop()
  await agent.start()
  await worksAgain(app, agent, storyId)
  forgiveRefusedSockets(pageErrors)
})

for (const moment of ['while the writer is asked', 'in a burst of changes'] as const)
  test(`the app reloaded ${moment} comes back whole`, async ({ app, page, agent, pageErrors }) => {
    let storyId: string
    let before: string[]
    let calls: Promise<string>[]
    if (moment === 'in a burst of changes') {
      storyId = await connected(app, agent)
      before = await bodies(app)
      calls = burst(agent, storyId, 40)
      await calls[0]
    } else {
      const asked = await asking(app, agent)
      ;({ storyId, before } = asked)
      calls = [asked.call]
    }
    await page.reload()
    await expect.poll(() => page.evaluate(() => !!window.__takuri?.useStore.getState().project)).toBe(true)
    await page.evaluate((port) => window.__takuri!.setAssistantPort(port), agent.port)
    expect(await Promise.all(calls)).not.toContain('deleted')
    await worksAgain(app, agent, storyId)
    await unharmed(app, before)
    forgiveRefusedSockets(pageErrors)
  })

test('the story switched while the writer is asked: neither story loses anything', async ({ app, page, agent }) => {
  const { storyId, entry, before, call, dialog } = await asking(app, agent)
  await page.evaluate(async () => {
    const st = window.__takuri!.useStore.getState()
    // A copy, so that the same ids are there to be hit by mistake.
    await st.addProject({ ...structuredClone(st.project!), id: 'other-story', title: 'Other' })
    await window.__takuri!.useStore.getState().openProject('other-story')
  })
  if (await dialog.count()) await dialog.getByRole('button', { name: 'Delete' }).click()
  expect(await call).toContain('switched stories')
  expect((await agent.call('create_volume', { storyId, title: 'Stray' })).error).toContain('switched stories')
  for (const story of ['other-story', storyId]) {
    await page.evaluate((id) => window.__takuri!.useStore.getState().openProject(id), story)
    expect((await app.project()).entities.map((e) => e.id)).toContain(entry.id)
    expect((await app.project()).volumes.map((v) => v.title)).not.toContain('Stray')
    await unharmed(app, before)
  }
})

test('the story switched in a burst of changes: the rest are refused', async ({ app, page, agent }) => {
  const storyId = await connected(app, agent)
  const before = await bodies(app)
  const calls = burst(agent, storyId, 40)
  await calls[0]
  await page.evaluate(async () => {
    const st = window.__takuri!.useStore.getState()
    await st.addProject({ ...structuredClone(st.project!), id: 'other-story', title: 'Other', entities: [] })
    await window.__takuri!.useStore.getState().openProject('other-story')
  })
  for (const result of await Promise.all(calls)) expect(result).toMatch(/^saved$|switched stories/)
  expect((await app.project()).entities).toEqual([])
  await page.evaluate((id) => window.__takuri!.useStore.getState().openProject(id), storyId)
  await unharmed(app, before)
})

test('a disk that fails during an assistant change: the writer is told, and a retry saves it', async ({
  app,
  page,
  agent,
  pageErrors,
}) => {
  await installFaults(page)
  const storyId = await connected(app, agent)
  await app.saved()
  const before = await bodies(app)
  await setFaults(page, { failWrites: 'QuotaExceededError', failOn: 'write' })
  expect((await agent.call('save_entry', { storyId, kind: 'character', name: 'Ilsa Venn' })).error).toBeUndefined()
  await expect(page.locator('.save-problem')).toContainText('The disk is full', { timeout: 8000 })
  await setFaults(page, { failWrites: null })
  await unharmed(app, before)
  await page.reload()
  await expect.poll(() => page.evaluate(() => !!window.__takuri?.useStore.getState().project)).toBe(true)
  expect((await app.project()).entities.map((e) => e.name)).toContain('Ilsa Venn')
  forgiveRefusedSockets(pageErrors)
})
