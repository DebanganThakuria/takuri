// A relay: a takuri-mcp that found the port taken and sends its calls through the one that holds it.

import { WebSocket } from 'ws'
import {
  HANDSHAKE_TIMEOUT_MS,
  MAX_MESSAGE_BYTES,
  clientHandshake,
  parseMessage,
  refused,
  type HandshakeStep,
  type ToolResult,
} from '../../src/lib/assistant/protocol'
import { Calls } from './calls'
import type { PeerOptions } from './hub'

const HUB_LOST =
  'The takuri-mcp that was passing this call on stopped. It may or may not have been applied, so read the story first.'

/** A connection to the hub. */
export interface Relay {
  call: (name: string, input: object, signal?: AbortSignal) => Promise<ToolResult>
  /** Resolves when the hub is gone. */
  closed: Promise<void>
  close: () => void
}

/** Why the program on the port did not let this relay in. */
function refusalOf(port: number, step: Extract<HandshakeStep, { failed: string }>) {
  if (step.failed === 'version')
    return `Port ${port} is held by another version of takuri-mcp. Restart your AI apps so that all run the same one.`
  if (step.failed === 'code') return `Port ${port} is held by a program that does not know this pairing code.`
  return `Port ${port} is held by a program that is not takuri-mcp.`
}

/** Connects to the hub on `port` and proves the secret. Rejects with the reason when that fails. */
export async function connectRelay({ port, loadKey, handshakeTimeoutMs, callTimeoutMs }: PeerOptions): Promise<Relay> {
  const handshake = clientHandshake('relay', await loadKey())
  const socket = new WebSocket(`ws://127.0.0.1:${port}`, { maxPayload: MAX_MESSAGE_BYTES })
  const calls = new Calls((text) => socket.send(text), callTimeoutMs)
  const closed = new Promise<void>((resolve) => void socket.once('close', () => resolve()))
  const relay: Relay = {
    call: (name, input, signal) =>
      socket.readyState === WebSocket.OPEN ? calls.make(name, input, signal) : Promise.resolve(refused(HUB_LOST)),
    closed,
    close: () => socket.terminate(),
  }
  return new Promise((resolve, reject) => {
    let ready = false
    const fail = (reason: string) => {
      socket.terminate()
      reject(new Error(reason))
    }
    const timer = setTimeout(
      () => fail(refusalOf(port, { failed: 'protocol' })),
      handshakeTimeoutMs ?? HANDSHAKE_TIMEOUT_MS,
    )
    // One message at a time: a proof takes a moment, and the next message must wait for it.
    let last = Promise.resolve()
    socket.on('error', () => socket.terminate())
    socket.on('open', () => socket.send(JSON.stringify(handshake.hello)))
    socket.on('message', (data) => {
      const message = parseMessage(String(data))
      const handle = async () => {
        if (ready) {
          if (message?.type === 'result') calls.settle(message.id, message.result)
          else socket.terminate()
          return
        }
        const step = await handshake.answer(message)
        if ('failed' in step) return fail(refusalOf(port, step))
        if ('send' in step) return socket.send(JSON.stringify(step.send))
        ready = true
        clearTimeout(timer)
        resolve(relay)
      }
      last = last.then(handle).catch(() => void socket.terminate())
    })
    void closed.then(() => {
      clearTimeout(timer)
      calls.failAll(HUB_LOST)
      reject(new Error(refusalOf(port, { failed: 'protocol' })))
    })
  })
}
