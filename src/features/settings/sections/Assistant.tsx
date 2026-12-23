import { useState, type FormEvent } from 'react'
import { Bot, Copy } from 'lucide-react'
import { ConnectionState } from '../../../components/assistant/ConnectionState'
import { confirmAction } from '../../../components/ui'
import { copyText } from '../../../lib/ai'
import { forget, pair, useConnection } from '../../../lib/assistant/connection'
import { useStore } from '../../../lib/store'
import '../../../styles/assistant.css'

/** What each AI app is told to run. Apps that are not listed ask for the same two things. */
const CLIENTS = [
  {
    name: 'Claude Desktop',
    where: 'Settings > Developer > Edit Config. Add this, then quit and reopen Claude.',
    config: `{
  "mcpServers": {
    "takuri": { "command": "takuri-mcp", "args": [] }
  }
}`,
  },
  {
    name: 'Claude Code',
    where: 'Run once in a terminal.',
    config: 'claude mcp add --scope user takuri -- takuri-mcp',
  },
  {
    name: 'Any other app with MCP support',
    where: 'Add a local server of the “stdio” kind with these.',
    config: `command: takuri-mcp
arguments: none`,
  },
]

/** The field for the pairing code. */
function PairForm() {
  const [code, setCode] = useState('')
  const [invalid, setInvalid] = useState(false)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const accepted = await pair(code)
    setInvalid(!accepted)
    if (accepted) setCode('')
  }
  return (
    <section className="set-card panel">
      <h2>Pair</h2>
      <p className="muted set-intro">
        Print the code with <code>takuri-mcp pair</code> in a terminal and paste it here. You do this once.
      </p>
      <form className="pair-row" onSubmit={submit}>
        <input
          className="input"
          aria-label="Pairing code"
          aria-invalid={invalid}
          placeholder="Pairing code"
          autoComplete="off"
          spellCheck={false}
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />
        <button className="btn btn-primary" type="submit">
          Pair
        </button>
      </form>
      {invalid && (
        <p className="pair-error small" role="alert">
          That is not a pairing code. It is 32 letters and digits, printed by takuri-mcp pair.
        </p>
      )}
    </section>
  )
}

/** What to put in each AI app so that it runs takuri-mcp. */
function ClientSetup() {
  const toast = useStore((s) => s.toast)
  const copy = async (name: string, config: string) => {
    if (await copyText(config)) toast(`Copied the setup for ${name}`, { tone: 'success' })
  }
  return (
    <section className="set-card panel">
      <h2>Set up your AI app</h2>
      <p className="muted set-intro">
        Your AI app runs a small program, <code>takuri-mcp</code>. Homebrew installs it with Takuri. Without Homebrew,
        download <code>takuri-mcp.mjs</code> from the latest release: it needs Node 22 or newer, so use{' '}
        <code>node</code> as the command and the file’s full path as the argument, and{' '}
        <code>node /path/to/takuri-mcp.mjs pair</code> to print the code. If an app cannot find <code>takuri-mcp</code>,
        give the full path that <code>which takuri-mcp</code> prints.
      </p>
      {CLIENTS.map(({ name, where, config }) => (
        <div key={name} className="client-setup">
          <div className="row">
            <div className="grow">
              <h3>{name}</h3>
              <div className="faint small">{where}</div>
            </div>
            <button className="btn btn-sm" aria-label={`Copy the setup for ${name}`} onClick={() => copy(name, config)}>
              <Copy /> Copy
            </button>
          </div>
          <pre>{config}</pre>
        </div>
      ))}
    </section>
  )
}

/** Removes the pairing once the writer confirms. */
async function forgetPairing() {
  const sure = await confirmAction('Forget the pairing?', {
    message: 'The assistant is disconnected. To connect again you enter the pairing code anew.',
    confirmLabel: 'Forget',
  })
  if (sure) await forget()
}

/** The AI assistant: what it is, what it shares, the link to it and how to set an AI app up. */
export function Assistant() {
  const { paired, status } = useConnection()
  return (
    <>
      <section className="set-card panel">
        <h2>
          <Bot size={18} /> AI assistant
        </h2>
        <p className="muted set-intro">
          Let an AI app such as Claude answer questions about your story, keep its codex, timeline, plot, boards and
          maps, and edit like a proofreader: changes to your prose are suggestions you accept or reject. It works only
          while Takuri is open, and every change it makes to your world can be reverted for as long as the story stays
          open. Your AI app also lists ready-made jobs from Takuri, such as a line edit or a recap.
        </p>
        <p className="privacy-note">
          <strong>What leaves this computer.</strong> The chapters, notes and other story text your assistant reads are
          sent to the company behind the AI app you use, under that company’s terms. Takuri itself still sends nothing
          anywhere.
        </p>
      </section>
      {paired && (
        <section className="set-card panel">
          <h2>Connection</h2>
          <ConnectionState />
          <p style={{ marginTop: '0.8rem' }}>
            <button className="btn btn-sm btn-ghost btn-danger" onClick={forgetPairing}>
              Forget the pairing
            </button>
          </p>
        </section>
      )}
      <ClientSetup />
      {(!paired || status === 'wrong-code') && <PairForm />}
    </>
  )
}
