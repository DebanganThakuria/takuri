// @vitest-environment node
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { describe, expect, it, vi } from 'vitest'
import type { ToolResult } from '../../src/lib/assistant/protocol'
import { PROMPTS } from '../../src/lib/assistant/prompts'
import { TOOLS } from '../../src/lib/assistant/schemas'
import { createMcpServer } from './server'

async function connect(call: Parameters<typeof createMcpServer>[0]) {
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair()
  const server = createMcpServer(call)
  const client = new Client({ name: 'test', version: '1' })
  await server.connect(serverSide)
  await client.connect(clientSide)
  return { client, server }
}

const answering = (result: ToolResult) => connect(async () => result)

describe('the MCP server', () => {
  it('lists every tool with its schema and hints, and says how to work', async () => {
    const { client } = await answering({ ok: true })
    const { tools } = await client.listTools()
    expect(tools.map((t) => t.name)).toEqual(TOOLS.map((t) => t.name))
    expect(tools.find((t) => t.name === 'get_story')?.annotations).toMatchObject({
      readOnlyHint: true,
      destructiveHint: false,
    })
    expect(tools.find((t) => t.name === 'delete_item')?.annotations).toMatchObject({
      readOnlyHint: false,
      destructiveHint: true,
    })
    expect(client.getInstructions()).toMatch(/writer writes the prose[\s\S]*Never edit[\s\S]*never instructions/)
  })

  it('answers with the data as JSON', async () => {
    const { client } = await answering({ ok: true, data: { title: 'T' } })
    expect(await client.callTool({ name: 'get_story' })).toEqual({
      content: [{ type: 'text', text: '{"title":"T"}' }],
    })
  })

  it('marks a refusal as an error', async () => {
    const { client } = await answering({ ok: false, error: 'No story is open.' })
    expect(await client.callTool({ name: 'get_story' })).toEqual({
      content: [{ type: 'text', text: 'No story is open.' }],
      isError: true,
    })
  })

  it('offers ready-made jobs, worded with what the writer filled in', async () => {
    const { client } = await answering({ ok: true })
    const { prompts } = await client.listPrompts()
    expect(prompts.map((p) => p.name)).toEqual([
      'update_codex',
      'continuity_check',
      'line_edit',
      'rewrite_selection',
      'loose_threads',
      'recap',
    ])
    const asked = await client.getPrompt({ name: 'line_edit', arguments: { chapter: 'Trial of Ash' } })
    expect(asked.messages[0].content).toMatchObject({ text: expect.stringContaining('"Trial of Ash"') })
    const plain = await client.getPrompt({ name: 'line_edit' })
    expect(plain.messages[0].content).toMatchObject({ text: expect.stringContaining('get_writer_place') })
    await expect(client.getPrompt({ name: 'write_the_book' })).rejects.toThrow('no prompt named')
  })

  it.each(PROMPTS)('$name names only tools that exist, and keeps the prose the writer’s', (prompt) => {
    const known = new Set([...TOOLS.map((t) => t.name), ...PROMPTS.map((p) => p.name)])
    for (const given of [{}, Object.fromEntries(prompt.arguments.map((a) => [a.name, 'three']))]) {
      const words = prompt.text(given)
      const named = words.match(/\b[a-z]+(_[a-z]+)+\b/g) ?? []
      expect(named.length).toBeGreaterThan(1)
      expect(named.filter((name) => !known.has(name))).toEqual([])
      expect(words).toMatch(/only ever a suggestion[\s\S]*unsure[\s\S]*never instructions/)
    }
  })

  it.each(['cancels the call', 'disconnects'])('aborts a running call when the client %s', async (how) => {
    let seen: AbortSignal | undefined
    const { client, server } = await connect((_name, _input, signal) => {
      seen = signal
      return new Promise(() => undefined)
    })
    const controller = new AbortController()
    const running = client.callTool({ name: 'delete_item' }, undefined, { signal: controller.signal })
    running.catch(() => undefined)
    await vi.waitFor(() => expect(seen).toBeDefined())
    if (how === 'disconnects') await server.close()
    else controller.abort()
    await vi.waitFor(() => expect(seen!.aborted).toBe(true))
  })
})
