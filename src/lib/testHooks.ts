import { setTestPort, useConnection } from './assistant/connection'
import { library } from './storage/state'
import { useStore } from './store'

/** What development builds expose on `window.__takuri` for end-to-end tests. */
interface TestHooks {
  useStore: typeof useStore
  /** The library folder in use and the story folders found in it. */
  library: typeof library
  /** Points the assistant connection at a test's takuri-mcp. */
  setAssistantPort: typeof setTestPort
  /** The state of the assistant connection, to put screens in a state without a takuri-mcp. */
  useConnection: typeof useConnection
}

declare global {
  interface Window {
    __takuri?: TestHooks
  }
}

/** Exposes the store to end-to-end tests. Called only in development builds. */
export function installTestHooks() {
  window.__takuri = { useStore, library, setAssistantPort: setTestPort, useConnection }
}
