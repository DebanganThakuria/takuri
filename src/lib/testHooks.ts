import { library } from './storage/state'
import { useStore } from './store'

/** What development builds expose on `window.__takuri` for end-to-end tests. */
interface TestHooks {
  useStore: typeof useStore
  /** The library folder in use and the story folders found in it. */
  library: typeof library
}

declare global {
  interface Window {
    __takuri?: TestHooks
  }
}

/** Exposes the store to end-to-end tests. Called only in development builds. */
export function installTestHooks() {
  window.__takuri = { useStore, library }
}
