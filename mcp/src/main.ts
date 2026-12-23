#!/usr/bin/env node
// takuri-mcp: lets an AI agent work on the story open in Takuri. In server mode stdout carries MCP and nothing
// else; notes go to stderr, and never hold the pairing code or anything from a story.

import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { version } from '../../package.json'
import { PORT, importKey, readCode } from '../../src/lib/assistant/protocol'
import { Bridge } from './bridge'
import { SecretError, loadSecret, replaceSecret, secretFile, watchSecret } from './secret'
import { createMcpServer } from './server'

const HELP = `takuri-mcp lets an AI agent work on the story that is open in Takuri.

  takuri-mcp               serve MCP on stdin and stdout (your AI app runs this)
  takuri-mcp pair          print the pairing code to paste into Takuri
  takuri-mcp pair --new    replace the code; every Takuri must be paired again
  takuri-mcp --version
  takuri-mcp --help
`

const log = (note: string) => console.error(`takuri-mcp: ${note}`)

/** The port to use: the fixed one, or for tests the one in TAKURI_MCP_PORT. */
const port = () => Number(process.env.TAKURI_MCP_PORT) || PORT

function pair(fresh: boolean) {
  const file = secretFile()
  const code = fresh ? replaceSecret(file) : loadSecret(file)
  process.stdout.write(`Pairing code:

    ${code}

In Takuri, open Settings > Assistant, paste the code and press Pair. You do this once.
The code is kept in ${file}. Share it with nobody.
`)
  if (fresh) process.stdout.write('Connections made with the old code are closed.\n')
}

async function serve() {
  const file = secretFile()
  // Fails here, where the reason can be read, rather than at every connection.
  loadSecret(file)
  const options = {
    port: port(),
    loadKey: () => importKey(readCode(loadSecret(file))!),
    watchKey: (changed: () => void) => watchSecret(file, changed),
  }
  const bridge = new Bridge(options, log)
  const server = createMcpServer((name, input, signal) => bridge.call(name, input, signal))
  let stopping = false
  const stop = async () => {
    if (stopping) return
    stopping = true
    // Closing the server cancels the calls still running.
    await server.close()
    await bridge.close()
    process.exit(0)
  }
  // The client has gone when stdin ends or stdout breaks.
  process.stdin.on('end', stop)
  process.stdout.on('error', stop)
  process.on('SIGINT', stop)
  process.on('SIGTERM', stop)
  await server.connect(new StdioServerTransport())
}

async function main([command, option]: string[]) {
  if (command === undefined) return serve()
  if (command === 'pair' && (option === undefined || option === '--new')) return pair(option === '--new')
  if (command === '--version') return void process.stdout.write(`${version}\n`)
  if (command === '--help') return void process.stdout.write(HELP)
  process.stderr.write(HELP)
  process.exitCode = 2
}

main(process.argv.slice(2)).catch((err: unknown) => {
  log(err instanceof SecretError ? err.message : String((err as Error).stack ?? err))
  process.exit(1)
})
