/** Keyboard shortcuts and writing conventions, with the right modifier names for this platform. */
export function Shortcuts() {
  const mac = navigator.platform.includes('Mac')
  const mod = mac ? '⌘' : 'Ctrl'
  const alt = mac ? '⌥' : 'Alt'
  const rows: [string, string][] = [
    [`${mod} K`, 'Search and commands'],
    ['?', 'How this screen works'],
    [`${mod} S`, 'Save now (Takuri also saves as you type)'],
    [`${mod} \\`, 'Focus mode'],
    [`${alt} 1 … ${alt} 7`, 'Home, Write, Board, Timeline, Codex, Atlas, Plot'],
    [`${mod} Z / ${mod} ⇧ Z`, 'Undo / redo (outside text fields)'],
    [`${mod} F`, 'Find in chapter'],
    [`${mod} ⌥ ↑ / ${mod} ⌥ ↓`, 'Previous / next chapter'],
    ['[[', 'Link a codex entry while writing'],
    [`${mod} click a link`, 'Open the linked codex entry'],
    ['* * *', 'Scene break'],
    ['> TODO: …', 'Leave yourself a note (shows on Home)'],
    ['%% … %%', 'Hidden comment, left out of exports'],
    ['Backspace', 'Remove selected cards or threads on the board'],
    [`${mod} scroll`, 'Zoom the timeline'],
    ['Double-click', 'Add an event on a timeline row, or a beat in the arcs grid'],
  ]
  return (
    <section className="set-card panel">
      <h2>Shortcuts and conventions</h2>
      <div className="shortcuts">
        {rows.map(([k, v]) => (
          <div key={k} className="shortcut">
            <span className="kbd">{k}</span>
            <span>{v}</span>
          </div>
        ))}
      </div>
    </section>
  )
}
