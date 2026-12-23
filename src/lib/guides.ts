/**
 * The short how-to shown behind the ⓘ button on each screen. Plain data, so
 * the wording lives in one place and stays consistent.
 */

/** The screens that have a guide. */
export type GuideId = 'shelf' | 'home' | 'write' | 'board' | 'timeline' | 'codex' | 'atlas' | 'plot' | 'settings'

interface Guide {
  title: string
  /** One sentence: what this screen is for. */
  intro: string
  /** How to do the main things, one per line. */
  steps: { title: string; body: string }[]
  /** Shortcuts that matter on this screen. */
  keys?: [keys: string, action: string][]
}

/** The text of every screen's guide. */
export const GUIDES: Record<GuideId, Guide> = {
  shelf: {
    title: 'Your shelf',
    intro: 'Every story you are writing, as a book on a shelf.',
    steps: [
      {
        title: 'Start a story',
        body: 'Choose “New story”, give it a title, and pick a template: blank, web serial or three acts.',
      },
      { title: 'Pick up where you left off', body: '“Continue writing” opens the chapter you last worked on.' },
      {
        title: 'Copy, back up or delete',
        body: 'Use the ⋯ on a book. Deleting asks first, then moves the story to .trash in your Takuri folder.',
      },
      {
        title: 'Bring a story in',
        body: 'Import a zip or backup, or open a story folder from anywhere. Takuri copies it into your Takuri folder.',
      },
      {
        title: 'Where stories live',
        body: 'Each story is a folder of Markdown files inside the Takuri folder you chose. Back it up or sync it.',
      },
    ],
  },
  home: {
    title: 'Story dashboard',
    intro: 'Your story at a glance: progress, rhythm, cast and what needs attention.',
    steps: [
      { title: 'Set a daily goal', body: 'Click the goal under “Today” to change it. The ring fills as you write.' },
      { title: 'Keep a streak', body: 'Write any words on a day to keep it. The heatmap shows the last 20 weeks.' },
      { title: 'Follow loose threads', body: 'Notes you leave with “> TODO:” in chapters gather here.' },
      { title: 'Edit the basics', body: 'Click the title, subtitle or premise to edit them in place.' },
    ],
  },
  write: {
    title: 'Writing',
    intro: 'A calm Markdown editor for your chapters. Everything saves as you pause.',
    steps: [
      {
        title: 'Organise chapters',
        body: 'Add volumes and chapters on the left. Drag to reorder; right-click for more.',
      },
      {
        title: 'Link your world',
        body: 'Type [[ and a name to link a character, place or item. ⌘-click a link to open it.',
      },
      {
        title: 'Leave yourself notes',
        body: 'Start a line with “> TODO:” for a note, or wrap text in %% … %% to hide it from exports.',
      },
      { title: 'See who is in the scene', body: 'The panel on the right lists everyone mentioned in this chapter.' },
      { title: 'Keep versions', body: 'Take a snapshot before a big rewrite; restore it any time.' },
      {
        title: 'Review suggestions',
        body: 'What an assistant proposes is marked in the text: click a mark, or open the Review tab. Nothing changes until you accept, and ⌘ Z takes an answer back.',
      },
      {
        title: 'Weigh a rewrite',
        body: '“Compare” sets it beside your passage, where you can edit it before accepting.',
      },
    ],
    keys: [
      ['⌘ F', 'Find in chapter'],
      ['F8 / ⇧ F8', 'Next or previous suggestion'],
      ['⌥ Enter', 'Open the suggestion at the cursor'],
      ['⌘ ⌥ ↑ / ↓', 'Previous or next chapter'],
      ['⌘ \\', 'Focus mode'],
      ['* * *', 'Scene break'],
    ],
  },
  board: {
    title: 'Board',
    intro: 'A corkboard for ideas: cards for characters, places and chapters, joined by threads.',
    steps: [
      { title: 'Add cards', body: '“Add to board” pins codex entries, chapters or events. “Note” adds a free card.' },
      {
        title: 'Draw a thread',
        body: 'Drag from the edge of one card to another. Click a thread to label or recolour it.',
      },
      { title: 'Arrange', body: 'Drag cards around. Scroll or pinch to zoom; drag empty space to pan.' },
      { title: 'More than one board', body: 'Use the board menu at the top left to add, rename or switch boards.' },
    ],
    keys: [['Backspace', 'Remove the selected cards or threads (asks first)']],
  },
  timeline: {
    title: 'Timeline',
    intro: 'When things happen in your world, on rows for each character or thread.',
    steps: [
      {
        title: 'Add an event',
        body: 'Double-click a row, or use “+ Event”. Give it a start and, if it lasts, an end.',
      },
      { title: 'Move events', body: 'Drag an event along its row, or onto another row.' },
      {
        title: 'Link to the story',
        body: 'In the event panel, add the people involved and the chapter where it is shown.',
      },
      { title: 'Read it as a list', body: 'Switch to the list view for a chronological outline grouped by era.' },
    ],
    keys: [['⌘ scroll', 'Zoom the timeline']],
  },
  codex: {
    title: 'Codex',
    intro: 'Everything in your world: characters, places, items, factions and lore.',
    steps: [
      { title: 'Add an entry', body: 'Pick a kind at the top, then “New”. The name ideas button suggests names.' },
      {
        title: 'Describe it',
        body: 'Add a summary, facts, tags and aliases. Aliases count as mentions while you write.',
      },
      {
        title: 'Track growth',
        body: 'For characters, the Progression tab records tiers and stats chapter by chapter.',
      },
      {
        title: 'Keep track',
        body: 'Under Whereabouts (characters) or Holders (items), record a move or a hand-over from the chapter where it happens.',
      },
      {
        title: 'Ask where everyone is',
        body: '“Where is everyone” shows who is in which place and who holds what, as of any chapter.',
      },
      { title: 'See where it appears', body: '“Appearances & links” shows every chapter that mentions the entry.' },
    ],
  },
  atlas: {
    title: 'Atlas',
    intro: 'Hex maps of your world, painted from tiles, with places and the journeys characters take.',
    steps: [
      { title: 'Add a map', body: 'Use “New map” and give it a name. The map grows as you paint.' },
      {
        title: 'Paint',
        body: 'Pick a tile in the palette, then click or drag on the map. Drag fast and no hex is skipped. One drag is one undo step.',
      },
      {
        title: 'Change a tile',
        body: 'Choose “No brush (edit)”, then click a hex to swap or remove its tiles, add a label, or draw a river or road.',
      },
      {
        title: 'Mark places',
        body: 'Click a hex and choose “Mark as a place” to link it to a location in the codex. Marked places glow.',
      },
      {
        title: 'Trace a journey',
        body: '“Start a journey for” a character, then add places as stops. The path is drawn between them.',
      },
    ],
    keys: [['Esc', 'Put the brush down']],
  },
  plot: {
    title: 'Plot',
    intro: 'The shape of your story: an outline, arcs across chapters, and promises to keep.',
    steps: [
      { title: 'Outline', body: 'Every chapter as a card with its status and synopsis, by volume.' },
      { title: 'Arcs', body: 'Each arc is a row across chapters. Double-click a cell to add a beat.' },
      { title: 'Plants and payoffs', body: 'Note what you foreshadow and where it pays off, so nothing is forgotten.' },
    ],
  },
  settings: {
    title: 'Settings',
    intro: 'Make Takuri yours: themes, fonts, writing behaviour and where your stories are saved.',
    steps: [
      { title: 'Look and feel', body: 'Choose one of eight themes and the interface font and size.' },
      { title: 'The page', body: 'Pick the writing font, text size, line spacing and page width.' },
      {
        title: 'Your files',
        body: 'Under “Files, sync & AI”, see your Takuri folder and this story’s folder, move to another folder, or export copies.',
      },
      { title: 'World rules', body: 'Define power systems, tiers, stats and the calendar your timeline uses.' },
      {
        title: 'AI assistant',
        body: 'Under “Assistant”, pair an AI app such as Claude with Takuri. It works through Takuri, so there is no need to let it into your story folder.',
      },
    ],
  },
}
