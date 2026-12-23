import { execFile } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { promisify } from 'node:util'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport, getDefaultEnvironment } from '@modelcontextprotocol/sdk/client/stdio.js'
import type { Page } from '@playwright/test'
import { App, expect, test as base } from './fixtures'

/**
 * What the assistant specs share: a scripted MCP client that runs the built takuri-mcp with a configuration
 * folder of its own, and the steps that pair the app with it.
 */

export const BRIDGE = resolve('release/takuri-mcp.mjs')

/** Whether nothing listens on `port`; with 0, finds one that is free. */
export const freePort = (port = 0) =>
  new Promise<number | null>((done) => {
    const server = createServer()
    server.once('error', () => done(null))
    server.listen(port, '127.0.0.1', () => {
      const free = (server.address() as { port: number }).port
      server.close(() => done(free))
    })
  })

/** takuri-mcp as an AI app would run it, with a configuration folder of its own. */
export class Agent {
  readonly config = mkdtempSync(join(tmpdir(), 'takuri-e2e-'))
  readonly port: number
  #client: Client | null = null

  constructor(port: number) {
    this.port = port
  }

  get env() {
    const own = { XDG_CONFIG_HOME: this.config, TAKURI_MCP_PORT: String(this.port) }
    return { ...getDefaultEnvironment(), ...own }
  }

  /** What `takuri-mcp pair` prints, with any `options`. */
  async pairingOutput(...options: string[]) {
    return (await promisify(execFile)(process.execPath, [BRIDGE, 'pair', ...options], { env: this.env })).stdout
  }

  async code() {
    return /(?:[0-9a-f]{4}-){7}[0-9a-f]{4}/.exec(await this.pairingOutput())![0]
  }

  /** The running takuri-mcp's process id. */
  get pid() {
    return (this.#client!.transport as StdioClientTransport).pid!
  }

  async start() {
    this.#client = new Client({ name: 'e2e', version: '1' })
    await this.#client.connect(new StdioClientTransport({ command: process.execPath, args: [BRIDGE], env: this.env }))
  }

  async stop() {
    await this.#client?.close()
    this.#client = null
  }

  /** Calls a tool; `data` is what a call that worked gave, `error` why one did not. */
  async call(name: string, input: Record<string, unknown> = {}) {
    const { content, isError } = await this.#client!.callTool({ name, arguments: input })
    const [{ text }] = content as { text: string }[]
    return isError ? { error: text, data: undefined } : { error: undefined, data: JSON.parse(text) }
  }

  async prompts() {
    return (await this.#client!.listPrompts()).prompts
  }

  /** The words of a ready-made job, as the writer's AI app would send them. */
  async prompt(name: string, given: Record<string, string> = {}) {
    const { messages } = await this.#client!.getPrompt({ name, arguments: given })
    return (messages[0].content as { text: string }).text
  }

  async tools() {
    return (await this.#client!.listTools()).tools
  }
}

export const test = base.extend<{ agent: Agent }>({
  // Playwright reads a fixture's dependencies from this pattern, here none.
  // oxlint-disable-next-line no-empty-pattern
  agent: async ({}, use) => {
    base.skip(!existsSync(BRIDGE), 'run `npm run build:mcp` first')
    const agent = new Agent((await freePort())!)
    await use(agent)
    await agent.stop()
    rmSync(agent.config, { recursive: true, force: true })
  },
})

/** Enters a pairing code in Settings > Assistant. */
export async function enterCode(page: Page, code: string) {
  await page.getByRole('textbox', { name: 'Pairing code' }).fill(code)
  await page.getByRole('button', { name: 'Pair', exact: true }).click()
}

export const state = (page: Page) => page.locator('.settings .assistant-state strong')

/** The sample story open, takuri-mcp running and the app paired with it. */
export async function connected(app: App, agent: Agent) {
  await app.openSample()
  await app.page.evaluate((port) => window.__takuri!.setAssistantPort(port), agent.port)
  await agent.start()
  await app.go('#/settings/assistant')
  await enterCode(app.page, await agent.code())
  await expect(state(app.page)).toHaveText('Connected')
  return (await agent.call('get_story')).data.storyId as string
}

/** Losing takuri-mcp is noted by the browser on the console; that is expected here, and nothing else. */
export const forgiveRefusedSockets = (errors: string[]) =>
  errors.splice(0, errors.length, ...errors.filter((e) => !/WebSocket connection to 'ws:\/\/127\.0\.0\.1/.test(e)))

export { expect }
