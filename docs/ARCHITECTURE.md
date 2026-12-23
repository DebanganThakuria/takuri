# Architecture

Takuri is a single-page React app with no server. Everything it needs ships in
the bundle (code, fonts, tile art), it makes no network requests, and a story's
copy of record is a folder of Markdown files on the writer's disk. The one
connection it can open is to `takuri-mcp` on the same computer, once the writer
pairs an AI assistant (see [The assistant](#the-assistant)).

## Principles

- **The writer's disk is the source of truth.** Browser storage (IndexedDB) is
  only a cache so screens appear instantly.
- **Plain files.** Markdown with YAML front matter, readable by people, git and
  AI agents. See [FILE-FORMAT.md](FILE-FORMAT.md).
- **One immutable story in memory.** Edits produce a new object; undo, saving
  and caching all build on that.
- **Fast on weak machines.** Work scales with what changed, not with the size
  of the book.

## Layout

```
src/
  main.tsx              boot: fonts, styles, dev-only test hooks
  app/                  the shell: App (routing), useAppearance, useShortcuts, nav
  features/<screen>/    one folder per screen
    library/            the shelf, new story dialog, import
    home/               the story dashboard and its cards
    write/              chapter tree, editor, preview, inspector, snapshots
    board/              React Flow board, cards, threads, card toolbar
    timeline/           visual timeline, list view, event panel
    codex/              entries, profile, progression, links
    atlas/              maps
    plot/               outline, arcs, plants and payoffs
    settings/           settings sections
    storage/            first-run folder choice, reconnect, unsupported browser
  components/           shared UI used by several screens
    ui/                 Modal, menus, confirm dialog, prompt, toasts, inputs
    editor/             CodeMirror editor and one file per extension
    guide/              the ⓘ guide button and sheet
  lib/                  no React (except the store)
    types.ts            the data model
    tracking.ts         where a character is and who holds an item, as of a chapter
    anchor.ts           finding a quoted passage again in a text that has moved on
    suggestions.ts      where each suggestion stands, and what accepting or rejecting does
    wordDiff.ts         what a suggestion changes, word by word, for showing it
    store.ts            zustand store: open story, settings, undo, assistant changes, save state
    changes.ts          change sets: what differs between two versions, taken back or made again
    assistant/          the assistant: tools, the protocol and the app's connection
    actions.ts, model.ts  domain operations and record helpers
    cache.ts            memoised word counts and mention scans
    atlas/              hex maths, pathfinding, the tile catalogue, map actions
    storage/            everything about disk (see below)
    guides.ts           the text of every screen's guide
  styles/               design tokens (eight themes) and per-screen CSS
mcp/                    takuri-mcp, the Node program between AI agents and the app
e2e/                    Playwright tests
```

`src/lib` never imports from `src/features` or `src/components`. `mcp/` imports
only the pure parts of `src/lib/assistant` (`schemas.ts`, `prompts.ts`,
`jsonSchema.ts`, `protocol.ts`), so it carries no browser code.

## Data flow

```
view  ──update(draft => …, tag)──▶  store (immer)  ──▶  new Project
                                       │                 │
                                  undo history      700 ms after the last edit
                                                          │
                                         IndexedDB cache ◀┴▶ story folder on disk
```

1. A screen calls `useStore.getState().update((draft) => …, tag)`. immer
   produces a new immutable `Project`.
2. The store records an undo step: only what differs, by record id. Edits
   with the same `tag` within 1.5 s merge into one step (typing a paragraph is
   one undo, not hundreds). Changes by the assistant are kept apart, so the
   writer's undo leaves them in place and each can be reverted on its own.
   A revert the writer forces over their own later edit still merges a list of
   names that repeats one (a journey's stops), so what they added stays.
3. 700 ms after the last edit, and on screen change, story switch, hidden tab
   and page hide, the save runs: cache first, then the changed files on disk.
4. Screens re-render only where their data changed. Expensive derived values
   (word counts, who is mentioned where) are cached in `WeakMap`s keyed by the
   immutable records, so an unchanged chapter is never re-counted.

## Storage (`src/lib/storage`)

| Module                                          | Job                                                                                                                                                  |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `format/`                                       | Project to files and back (`write.ts`, `read.ts`, `records.ts`, `story.ts`), paths, legacy `takuri.json`, generated files, zip and manuscript export |
| `handles.ts`                                    | browser support, folder picker, permission, the stored library handle                                                                                |
| `library.ts`                                    | listing story folders, folder names, moving to `.trash`                                                                                              |
| `sync.ts`                                       | one story folder: a one-job-at-a-time write queue and the outside-change guard                                                                       |
| `stories.ts`                                    | open, save, create, trash, import; polling for outside edits                                                                                         |
| `session.ts`                                    | start-up, first folder choice, reconnect, changing the library                                                                                       |
| `cache.ts`, `merge.ts`, `errors.ts`, `state.ts` | the IndexedDB cache, merging outside edits, save failures, runtime state                                                                             |

Safety rules the storage layer keeps:

- A save never overwrites or deletes a file that changed outside Takuri since
  it was last read (modification-time guard).
- Outside edits (the writer's own editor, a synced folder) are merged in record
  by record, with an Undo toast.
- A failed write keeps the change in the cache and retries every 5 s; the rail
  shows "Not saved" with the reason.
- A file Takuri cannot read (empty, binary, front matter cut off or broken, or
  an id that another file or kind of record already has) is warned about and
  never overwritten; the record it stood for is saved under another name.
- When a chapter changes outside Takuri while the writer has typed into it,
  the writer's text stays and the other version becomes a snapshot.
- Deleting a story moves its files to `<library>/.trash/`.

## Tracking

An entry's `history` says, from a chapter on, where a character is or who holds
an item. `lib/tracking.ts` answers for any chapter by reading order, knows
nothing before the first record, and works out that an item held by a character
is wherever that character is, so it is never stored twice. Deleting a chapter,
place or holder leaves the records that name it: they are shown as such, say
nothing they cannot, and come back into force when the delete is undone.

## Suggestions

The assistant never changes prose, a title or a synopsis. It adds a
`Suggestion` to the chapter, saved apart in `suggestions/<chapter-id>.md` so
chapter files hold only the writer's words, and left out of counts, exports,
search and anything copied for an AI.

- **Anchoring** (`lib/anchor.ts`): the exact quoted text with the text before
  and after it. The quote with its context must occur once; failing that, the
  quote must occur once with its context intact on one side. Otherwise the
  suggestion is out of date: listed, not marked, and it cannot be applied.
  Nothing is matched approximately.
- **Writing beside one** does not lose it: `setBody` refreshes the context of
  every passage an edit left alone. That context counts as kept up by Takuri,
  so it never makes a Revert or an undo see a conflict.
- **Accepting** replaces exactly the quoted text, as one step of the writer's
  undo history. Accept all takes a snapshot first.
- **Showing one** compares the two texts word by word (`lib/wordDiff.ts`, a
  bounded Myers diff) and shortens what did not change. When little of the old
  text survives, both are shown whole. The card beside a passage caps its
  height, scrolls the change and keeps its buttons in view.
- **Two undo histories, one result.** With the editor open, accepting and
  rejecting are transactions of the editor
  (`components/editor/review.ts`), carrying what left the chapter as an effect
  its undo can invert. The screen writes each step to the story; the editor's
  undo or redo of one takes the story's own undo or redo step when that gives
  the same result. In the other direction, when the story changes back to what
  the editor's next undo or redo would give, the editor takes that step
  instead of replacing its text, so its history and the cursor stay right.

## The assistant

```
AI app ──MCP on stdio──▶ takuri-mcp ──WebSocket on 127.0.0.1:47800──▶ the open tab
                                                                         │
                                                   callTool ──▶ store ◀──┘
```

The app does all the work; `takuri-mcp` holds no story data and never reads the
story folder. It also offers ready-made jobs as MCP prompts: plain text that
names the tools to use, which the AI app sends as the writer's request.

| Module                            | Job                                                                                                           |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `src/lib/assistant/schemas.ts`    | every tool's name, description and input schema, shared with the bridge so agents see them before Takuri runs |
| `src/lib/assistant/prompts.ts`    | the ready-made jobs (MCP prompts), bundled by the bridge                                                      |
| `src/lib/assistant/registry.ts`   | `callTool`: input check, story id check, one call at a time, withdrawal                                       |
| `src/lib/assistant/tools/`        | the handlers, by area; changes go through `store.applyAssistant`                                              |
| `src/lib/assistant/confirm.ts`    | asks the writer before a delete; the app supplies the dialog (`app/useAssistant.ts`)                          |
| `src/lib/assistant/protocol.ts`   | port, limits, messages and both sides' proofs, shared with the bridge                                         |
| `src/lib/assistant/connection.ts` | pairing and the app's connection: a small state machine                                                       |
| `components/assistant/`           | the rail sign, the panel with Revert, the connection's state                                                  |
| `mcp/src/server.ts`               | the MCP server: lists the tools and prompts, passes calls on                                                  |
| `mcp/src/bridge.ts`               | hub when the port is free, else relay; takes over when the hub goes                                           |
| `mcp/src/hub.ts`, `relay.ts`      | the two ends between several `takuri-mcp` processes and the app                                               |
| `mcp/src/calls.ts`                | calls awaiting a result: answered once, never sent twice                                                      |
| `mcp/src/secret.ts`               | the pairing secret in `~/.config/takuri/mcp.json`                                                             |

Rules the connection keeps:

- Each side proves the pairing secret (HMAC-SHA-256 over both nonces and its
  role) before the other accepts anything. The hub proves itself first, so the
  app tells nothing to a program that only took the port.
- At most eight connections are in the handshake at once; a new one displaces
  the oldest, so holding them open cannot keep the app out.
- The hub watches the secret file. When `pair --new` replaces it (or it is
  removed), every connection is dropped: relays come back with the new code, and
  the app asks for it.
- One Takuri tab at a time. A newer one replaces the older, which does not
  reconnect until asked.
- A call whose connection is lost fails; it is never repeated, since a repeated
  change would apply twice. Cancelling it, or losing the connection, also closes
  the delete dialog it opened.
- Both ends speak `PROTOCOL_VERSION`; raise it when a message changes.

`npm run build:mcp` bundles `takuri-mcp` and its libraries, with their licences,
into `release/takuri-mcp.mjs`.

## Security

- No network: built pages carry a Content Security Policy (added at build time
  in `vite.config.ts`, with hashes for inline scripts). Its `connect-src` allows
  one socket besides the app's own files: `takuri-mcp` on this computer.
- Markdown is rendered through DOMPurify; the only inline style kept is a wiki
  link's validated hex colour.
- File paths are generated from slugified names; the browser's file API cannot
  leave the chosen folder.

## Testing

| Layer                                                                                                                                    | Tool                                                | Where                          |
| ---------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- | ------------------------------ |
| Logic, file format, storage                                                                                                              | Vitest (jsdom, fake IndexedDB, an in-memory folder) | `src/**/*.test.ts`             |
| takuri-mcp: handshake, secret file, hub, relay and takeover, MCP server                                                                  | Vitest (Node, real sockets on free ports)           | `mcp/src/*.test.ts`            |
| The assistant: a scripted MCP client through the built takuri-mcp into the app and `Takuri.html`                                         | Playwright                                          | `e2e/assistant.spec.ts`        |
| Components                                                                                                                               | React Testing Library                               | `src/components/**/*.test.tsx` |
| Every screen, every control, settings, deletes, storage, guides, phone layouts, accessibility (axe, all themes), the single-file build   | Playwright                                          | `e2e/`                         |
| Breaking the storage under a running app: deleted, damaged, duplicated and moved files, failing writes, lost permission, a cleared cache | Playwright                                          | `e2e/chaos.spec.ts`            |
| Seeded random clicks, drags, typing and keys; the story must stay well formed and read back from disk (long run: `make monkey`)          | Playwright (3 seeds quick, 10 long)                 | `e2e/monkey.spec.ts`           |
| Performance budgets on a 210,000-word novel at 6x CPU slowdown; idle and typing CPU, leaks over 20 laps, a 3 minute session              | Playwright, opt-in (`make perf`)                    | `e2e/perf.spec.ts`             |

End-to-end tests replace the folder picker with the browser's private file
system, which has the same API, so they exercise real disk reads and writes.
