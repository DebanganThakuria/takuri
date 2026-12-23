// The tools an AI agent can call: names, descriptions and input schemas. Pure data, with no imports of the app,
// because the bridge (a Node program) bundles this file to tell agents what Takuri offers.

import type { ObjectSchema, Schema } from './jsonSchema'

/** A tool as an agent sees it. */
export interface ToolDefinition {
  name: string
  title: string
  description: string
  input: ObjectSchema
  /** The tool changes nothing. */
  readOnly: boolean
  /** The tool removes things; Takuri asks the writer first. */
  destructive: boolean
}

/** Kinds of records `delete_item` removes. */
export const DELETABLE = [
  'entry',
  'progress',
  'history',
  'event',
  'lane',
  'arc',
  'beat',
  'plant',
  'board',
  'card',
  'thread',
  'map',
  'journey',
  'chapter',
] as const

const object = (properties: Record<string, Schema>, required: string[] = []): ObjectSchema => ({
  type: 'object',
  properties,
  required,
  additionalProperties: false,
})
const text = (description: string, maxLength = 200): Schema => ({ type: 'string', description, maxLength })
/** A title: the field that holds it is one line, and so are the lists and exports it appears in. */
const titleText = (description: string): Schema => ({
  ...text(`${description} One line.`),
  minLength: 1,
  pattern: '^[^\\r\\n\\u2028\\u2029]*$',
})
const id = (description: string) => text(description, 64)
const oneOf = (description: string, values: readonly string[]): Schema => ({
  type: 'string',
  description,
  enum: values,
})
const list = (description: string, items: Schema, maxItems: number): Schema => ({
  type: 'array',
  description,
  items,
  maxItems,
})
const integer = (description: string, minimum: number, maximum: number): Schema => ({
  type: 'integer',
  description,
  minimum,
  maximum,
})
const flag = (description: string): Schema => ({ type: 'boolean', description })

const cursor = text('The nextCursor of the previous page. Leave out for the first page.', 20)
const storyId = id('The storyId from get_story. The call is refused if the writer has since opened another story.')
const kind = oneOf('Kind of codex entry.', ['character', 'location', 'item', 'faction', 'lore'])
const color = { ...text('A colour as #RRGGBB.', 7), pattern: '^#[0-9a-fA-F]{6}$' }
const releaseDate = {
  ...text('Release date as yyyy-mm-dd; an empty string clears it.', 10),
  pattern: '^(\\d{4}-\\d{2}-\\d{2})?$',
}
const wordGoal = integer('Target word count; 0 clears it.', 0, 1_000_000)
const povId = id('Id of the point-of-view character; an empty string clears it.')
const col = integer('Hex column. Odd rows are shifted half a hex to the right.', -10_000, 10_000)
const row = integer('Hex row, increasing downwards.', -10_000, 10_000)
const coordinate: Schema = { type: 'number', minimum: -100_000, maximum: 100_000 }
const quote = {
  ...text('The passage, copied exactly from read_chapter.', 20_000),
  minLength: 1,
}
const prefix = text('The text immediately before the quote, when the quote alone appears more than once.', 500)
const suffix = text('The text immediately after the quote, when needed.', 500)

/** A tool that reads and changes nothing. */
const read = (name: string, title: string, description: string, input = object({})): ToolDefinition => ({
  name,
  title,
  description,
  input,
  readOnly: true,
  destructive: false,
})

/** A tool that changes the story: every call names the story it is meant for. */
const change = (
  name: string,
  title: string,
  description: string,
  properties: Record<string, Schema>,
  required: string[] = [],
): ToolDefinition => ({
  name,
  title,
  description,
  input: object({ storyId, ...properties }, ['storyId', ...required]),
  readOnly: false,
  destructive: false,
})

/** Every tool, reading tools first. */
export const TOOLS: readonly ToolDefinition[] = [
  read(
    'get_story',
    'Story overview',
    'Start here. The open story: its storyId (needed by every changing tool), title, synopsis, volumes, calendar, power systems and counts.',
  ),
  read(
    'list_chapters',
    'List chapters',
    'Chapters in reading order with their status, synopsis, point of view and word count.',
    object({ volumeId: id('Only this volume.'), cursor }),
  ),
  read(
    'read_chapter',
    'Read a chapter',
    'The text of one chapter in Markdown, in pages. The prose is the writer’s: change it only by suggesting.',
    object({ chapterId: id('From list_chapters.'), cursor }, ['chapterId']),
  ),
  read(
    'search_chapters',
    'Search the chapters',
    'Find words in the chapter texts, ignoring case, with the surrounding text of each match.',
    object({ query: { ...text('The words to find.'), minLength: 2 }, cursor }, ['query']),
  ),
  read(
    'get_writer_place',
    'Where the writer is',
    'The screen the writer is on, the chapter or entry open there, and the text they have selected. Use it when they say "this" or "here".',
  ),
  read(
    'list_entries',
    'List codex entries',
    'Characters, locations, items, factions and lore, with their one-line summaries.',
    object({ kind, query: text('Only entries whose name, alias, tag or summary contains this.'), cursor }),
  ),
  read(
    'get_entry',
    'Read a codex entry',
    'One codex entry in full: facts, notes, relationships, progression and, for a character or item, its history of places or holders. Long notes come in pages.',
    object({ entryId: id('From list_entries.'), cursor }, ['entryId']),
  ),
  read(
    'where_is_everyone',
    'Where is everyone',
    'As of one chapter: where every character is and who holds every item. An item a character holds is where they are. “unknown” means nothing is recorded; do not guess.',
    object({ chapterId: id('From list_chapters.'), cursor }, ['chapterId']),
  ),
  read(
    'find_mentions',
    'Find mentions of an entry',
    'The chapters that name or link a codex entry, with the passages where they do.',
    object({ entryId: id('From list_entries.'), cursor }, ['entryId']),
  ),
  read(
    'get_timeline',
    'Read the timeline',
    'The timeline’s lanes, eras and events in time order.',
    object({
      laneId: id('Only this lane.'),
      entryId: id('Only events involving this codex entry.'),
      chapterId: id('Only events shown in this chapter.'),
      cursor,
    }),
  ),
  read(
    'get_plot',
    'Read the plot',
    'Story arcs with their beats, or plants (setups that must pay off).',
    object({ section: oneOf('Which to read.', ['arcs', 'plants']), cursor }, ['section']),
  ),
  read(
    'get_board',
    'Read the boards',
    'Without boardId, the list of boards. With it, that board’s cards and the threads between them.',
    object({ boardId: id('From the list of boards.'), cursor }),
  ),
  read(
    'get_map',
    'Read the maps',
    'Without mapId, the list of maps. With it, that map’s places, labels, rivers, roads, journeys and painted hexes.',
    object({ mapId: id('From the list of maps.'), cursor }),
  ),
  read(
    'list_suggestions',
    'List suggestions',
    'The suggestions and notes the writer has not yet accepted or rejected. out_of_date means the writer changed what it was about.',
    object({ chapterId: id('Only this chapter.'), cursor }),
  ),
  read('list_tiles', 'List map tiles', 'The tiles paint_map can use, with the layer each one is painted on.'),

  change(
    'save_entry',
    'Create or update a codex entry',
    'Without entryId, creates an entry (kind and name required). With it, changes only the fields given.',
    {
      entryId: id('The entry to change.'),
      kind: { ...kind, description: 'Kind of a new entry; an entry cannot change kind.' },
      name: { ...text('Name.'), minLength: 1 },
      aliases: list('All other names; replaces the list.', text('An alias.'), 30),
      summary: text('One-line hook shown on cards.', 1000),
      notes: text('Free-form Markdown notes; replaces them all, so read every page with get_entry first.', 20_000),
      appendNotes: text('Markdown added after the notes there are.', 20_000),
      role: text('A character’s role, such as Mentor.'),
      status: oneOf('A character’s status.', ['alive', 'dead', 'missing', 'unknown']),
      tags: list('All tags; replaces the list.', text('A tag.', 60), 30),
      facts: list(
        'Facts to set by key, such as age. An empty value removes that fact; others stay.',
        object({ key: { ...text('Fact name.', 100), minLength: 1 }, value: text('Fact value.', 1000) }, [
          'key',
          'value',
        ]),
        50,
      ),
      parentId: id('Id of the location this is inside or a character is from; an empty string clears it.'),
      memberIds: list('All members of a faction; replaces the list.', id('An entry id.'), 200),
      powerSystemId: id('A character’s power system, from get_story; an empty string clears it.'),
      color,
    },
  ),
  change(
    'record_progress',
    'Record a character’s progress',
    'Adds a step to a character’s progression, or changes the step named by progressId. The character needs a power system (set it with save_entry).',
    {
      entryId: id('The character.'),
      progressId: id('A step to change, from get_entry.'),
      chapterId: id('The chapter where it happens; an empty string clears it.'),
      label: text('A short label for the chart.'),
      tier: integer('Tier index from the power system in get_story; -1 clears it.', -1, 1000),
      stats: list(
        'Stat values to set; others stay.',
        object(
          {
            name: { ...text('A stat of the power system.', 100), minLength: 1 },
            value: { type: 'number', minimum: -1_000_000_000, maximum: 1_000_000_000 },
          },
          ['name', 'value'],
        ),
        30,
      ),
      note: text('What changed.', 2000),
    },
    ['entryId'],
  ),
  change(
    'record_history',
    'Record where characters are and who holds items',
    'Each record holds from its chapter on: a character moving (placeId), or an item changing hands (holderId, or lost). An item a character holds moves with them, so record only the hand-over. With recordId, changes that record.',
    {
      records: {
        ...list(
          'Moves and hand-overs.',
          object(
            {
              entryId: id('The character or item.'),
              recordId: id('A record to change, from get_entry.'),
              chapterId: id('The chapter it holds from.'),
              placeId: id('For a character: the location; an empty string if nobody knows.'),
              holderId: id('For an item: a character, faction or location; an empty string if nobody knows.'),
              lost: flag('For an item: it is lost.'),
              date: {
                ...coordinate,
                type: ['number', 'null'],
                description: 'Story date in calendar units; null clears it.',
              },
              note: text('How or why.', 1000),
            },
            ['entryId'],
          ),
          50,
        ),
        minItems: 1,
      },
    },
    ['records'],
  ),
  change(
    'save_power_system',
    'Create or update a power system',
    'Levels and stats that characters progress through. Tiers can be added and renamed, not removed or reordered.',
    {
      powerSystemId: id('The system to change; leave out to create one.'),
      name: { ...text('Name.'), minLength: 1 },
      addStats: list('Stat names to add.', { ...text('A stat.', 100), minLength: 1 }, 20),
      tiers: list(
        'Tiers to rename (with tierId) or to add after the last one (without).',
        object({
          tierId: id('From get_story.'),
          name: { ...text('Tier name.', 100), minLength: 1 },
          description: text('What the tier means.', 1000),
          color,
        }),
        50,
      ),
    },
  ),
  change(
    'create_volume',
    'Create a volume',
    'Adds a volume after the last one.',
    { title: titleText('Volume title.') },
    ['title'],
  ),
  change(
    'create_chapter',
    'Create an empty chapter',
    'Adds an empty chapter for outlining. The writer writes the text.',
    {
      volumeId: id('Where to add it; the last volume by default.'),
      title: titleText('Chapter title.'),
      status: oneOf('Idea by default.', ['idea', 'outline']),
      povId,
      releaseDate,
      wordGoal,
    },
  ),
  change(
    'update_chapter',
    'Change a chapter’s details',
    'Sets status, point of view, release date or word goal. Titles, synopses and text are the writer’s: suggest changes to them instead.',
    {
      chapterId: id('From list_chapters.'),
      status: oneOf('Writing status.', ['idea', 'outline', 'draft', 'revised', 'final']),
      povId,
      releaseDate,
      wordGoal,
    },
    ['chapterId'],
  ),
  change(
    'suggest_edits',
    'Suggest changes to the prose',
    'Proposes changes the writer accepts or rejects in Takuri; nothing changes until then. Several small fixes, or one rewrite of a passage the writer asked for, per call. Keep their voice, change as little as needed and say why.',
    {
      chapterId: id('From list_chapters.'),
      kind: oneOf('fix for small corrections; rewrite for a passage the writer asked you to redo.', ['fix', 'rewrite']),
      edits: {
        ...list(
          'The changes. Each quote must be found exactly once.',
          object(
            {
              quote,
              prefix,
              suffix,
              replacement: text('What the quote should become; empty to cut it.', 20_000),
              reason: { ...text('Why, in a sentence.', 500), minLength: 1 },
            },
            ['quote', 'replacement', 'reason'],
          ),
          50,
        ),
        minItems: 1,
      },
    },
    ['chapterId', 'kind', 'edits'],
  ),
  change(
    'leave_notes',
    'Leave editor’s notes',
    'Comments for the writer on a passage or on the chapter as a whole: pacing, continuity, questions. Notes never change the text.',
    {
      chapterId: id('From list_chapters.'),
      notes: {
        ...list(
          'The notes.',
          object(
            {
              note: { ...text('What you want the writer to know.', 2000), minLength: 1 },
              quote: { ...quote, description: 'The passage it is about; leave out for the whole chapter.' },
              prefix,
              suffix,
            },
            ['note'],
          ),
          30,
        ),
        minItems: 1,
      },
    },
    ['chapterId', 'notes'],
  ),
  change(
    'suggest_title_or_synopsis',
    'Suggest a title or synopsis',
    'Proposes a new title, synopsis or both for a chapter. Match the shape and naming of the other chapters. Call again to offer an alternative.',
    {
      chapterId: id('From list_chapters.'),
      title: titleText('The proposed title.'),
      synopsis: { ...text('The proposed synopsis.', 2000), minLength: 1 },
      reason: { ...text('Why, in a sentence.', 500), minLength: 1 },
    },
    ['chapterId', 'reason'],
  ),
  change(
    'withdraw_suggestions',
    'Withdraw suggestions',
    'Takes back suggestions and notes you made that the writer has not yet acted on.',
    { suggestionIds: { ...list('From list_suggestions.', id('A suggestion id.'), 100), minItems: 1 } },
    ['suggestionIds'],
  ),
  change('save_lane', 'Create or update a timeline lane', 'A lane is one row of the timeline.', {
    laneId: id('The lane to change; leave out to create one.'),
    name: { ...text('Name.'), minLength: 1 },
    color,
  }),
  change(
    'save_event',
    'Create or update a timeline event',
    'Without eventId, creates an event (title, start and laneId required). With it, changes only the fields given.',
    {
      eventId: id('The event to change.'),
      title: { ...text('Title.'), minLength: 1 },
      summary: text('What happens.', 2000),
      start: { ...coordinate, description: 'When, in the story’s calendar units; decimals allowed.' },
      end: {
        type: ['number', 'null'],
        minimum: -100_000,
        maximum: 100_000,
        description: 'When it ends; null for a single moment.',
      },
      laneId: id('From get_timeline.'),
      chapterId: id('The chapter that shows it; an empty string if offstage.'),
      entryIds: list('Everyone and everything involved; replaces the list.', id('A codex entry id.'), 50),
    },
  ),
  change(
    'save_arc',
    'Create or update a story arc and its beats',
    'Without arcId, creates an arc (name required). Beats with a beatId are changed; beats without are added at the end.',
    {
      arcId: id('The arc to change.'),
      name: { ...text('Name.'), minLength: 1 },
      summary: text('What the arc is about.', 2000),
      beats: list(
        'Beats to add or change.',
        object({
          beatId: id('From get_plot.'),
          title: { ...text('What happens.'), minLength: 1 },
          note: text('Notes.', 2000),
          chapterId: id('Where it happens; an empty string if not placed yet.'),
          done: flag('Whether it is written.'),
        }),
        50,
      ),
    },
  ),
  change(
    'save_plant',
    'Create or update a plant',
    'A setup that must pay off later. Without plantId, creates one (title required).',
    {
      plantId: id('The plant to change.'),
      title: { ...text('The detail planted.'), minLength: 1 },
      note: text('How it should pay off.', 2000),
      plantedIn: id('Chapter where it is planted; an empty string clears it.'),
      paidIn: id('Chapter where it pays off; an empty string clears it.'),
      importance: oneOf('Major by default.', ['minor', 'major', 'critical']),
    },
  ),
  change(
    'save_board',
    'Create or change a board',
    'Without boardId, creates a board (name required). Adds or changes cards and the threads that tie them.',
    {
      boardId: id('The board to change.'),
      name: { ...text('Name.'), minLength: 1 },
      cards: list(
        'Cards to add (without cardId) or change.',
        object({
          cardId: id('A card to change.'),
          key: text('A name of your own for a new card, for threads in this call to refer to.', 64),
          type: oneOf('What a new card pins; note holds its own text.', ['entity', 'chapter', 'event', 'note']),
          refId: id('The codex entry, chapter or event a new card pins.'),
          text: text('The text of a note card.', 2000),
          x: coordinate,
          y: coordinate,
          color,
        }),
        50,
      ),
      threads: list(
        'Threads to add (without threadId) or change.',
        object({
          threadId: id('A thread to change.'),
          from: id('Card id, or the key of a card added in this call.'),
          to: id('Card id, or the key of a card added in this call.'),
          label: text('How they are tied, such as mentors.', 100),
          style: oneOf('Line style.', ['solid', 'dashed', 'dotted']),
          color,
        }),
        50,
      ),
    },
  ),
  change(
    'save_map',
    'Create or rename a map',
    'Without mapId, creates an empty hex map.',
    {
      mapId: id('The map to rename.'),
      name: { ...text('Name.'), minLength: 1 },
    },
    ['name'],
  ),
  change(
    'paint_map',
    'Paint hexes',
    'Sets or clears the terrain and feature of hexes. Tile ids come from list_tiles. Large areas take several calls.',
    {
      mapId: id('From get_map.'),
      cells: {
        ...list(
          'Hexes to paint.',
          object(
            {
              col,
              row,
              terrain: text('Id of a terrain tile; an empty string clears the terrain.', 64),
              feature: text('Id of a feature tile; an empty string clears the feature.', 64),
            },
            ['col', 'row'],
          ),
          500,
        ),
        minItems: 1,
      },
    },
    ['mapId', 'cells'],
  ),
  change(
    'annotate_map',
    'Mark places, labels, rivers and roads',
    'Puts codex locations and text labels on hexes, and rivers and roads along hex sides.',
    {
      mapId: id('From get_map.'),
      places: list(
        'Locations to mark (with col and row; marking again moves it) or to unmark (remove).',
        object({ locationId: id('A codex location.'), col, row, remove: flag('Take its marker off the map.') }, [
          'locationId',
        ]),
        100,
      ),
      labels: list(
        'Labels to put on hexes; an empty text removes the label.',
        object({ col, row, text: text('The label.', 100) }, ['col', 'row', 'text']),
        100,
      ),
      edges: list(
        'Rivers and roads on hex sides.',
        object(
          {
            col,
            row,
            side: oneOf('Which side of the hex.', ['e', 'ne', 'nw', 'w', 'sw', 'se']),
            kind: oneOf('What runs there.', ['river', 'road']),
            present: flag('False removes it.'),
          },
          ['col', 'row', 'side', 'kind', 'present'],
        ),
        500,
      ),
    },
    ['mapId'],
  ),
  change(
    'save_journey',
    'Create or change a journey',
    'A character’s route through marked places on a map. Without journeyId, starts one (characterId required).',
    {
      mapId: id('From get_map.'),
      journeyId: id('The journey to change.'),
      characterId: id('Who travels.'),
      stops: list('The whole route; replaces the stops.', id('A location marked on the map.'), 200),
      addStops: list('Stops added at the end.', id('A location marked on the map.'), 200),
    },
    ['mapId'],
  ),
  {
    ...change(
      'delete_item',
      'Delete something',
      'Asks the writer in Takuri to confirm, and waits up to two minutes for the answer. A chapter can go only while it is empty.',
      {
        type: oneOf('What it is.', DELETABLE),
        id: id('Its id, from the matching read tool.'),
      },
      ['type', 'id'],
    ),
    destructive: true,
  },
]
