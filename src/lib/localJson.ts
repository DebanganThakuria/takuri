/** A JSON value kept in this browser's localStorage, or null when it is missing or unreadable. */
export function readLocalJson(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null')
  } catch {
    return null
  }
}
