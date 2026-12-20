# Architecture

Takuri is a single-page React app with no server. Everything it needs ships in
the bundle (code, fonts, tile art), it makes no network requests, and a story's
copy of record is a folder of Markdown files on the writer's disk.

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
    store.ts            zustand store: open story, settings, undo, save state
    actions.ts, model.ts  domain operations and record helpers
    cache.ts            memoised word counts and mention scans
    atlas/              hex maths, pathfinding, the tile catalogue, map actions
    storage/            everything about disk (see below)
    guides.ts           the text of every screen's guide
  styles/               design tokens (eight themes) and per-screen CSS
e2e/                    Playwright tests
```

`src/lib` never imports from `src/features` or `src/components`.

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
2. The store records an undo step. Edits with the same `tag` within 1.5 s
   merge into one step (typing a paragraph is one undo, not hundreds).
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
- Outside edits (an AI agent, a synced folder) are merged in record by record,
  with an Undo toast.
- A failed write keeps the change in the cache and retries every 5 s; the rail
  shows "Not saved" with the reason.
- A file Takuri cannot read (empty, binary, front matter cut off or broken, or
  an id that another file or kind of record already has) is warned about and
  never overwritten; the record it stood for is saved under another name.
- When a chapter changes outside Takuri while the writer has typed into it,
  the writer's text stays and the other version becomes a snapshot.
- Deleting a story moves its files to `<library>/.trash/`.

## Security

- No network: built pages carry a Content Security Policy (added at build time
  in `vite.config.ts`, with hashes for inline scripts).
- Markdown is rendered through DOMPurify; the only inline style kept is a wiki
  link's validated hex colour.
- File paths are generated from slugified names; the browser's file API cannot
  leave the chosen folder.

## Testing

| Layer                                                                                                                                    | Tool                                                | Where                          |
| ---------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- | ------------------------------ |
| Logic, file format, storage                                                                                                              | Vitest (jsdom, fake IndexedDB, an in-memory folder) | `src/**/*.test.ts`             |
| Components                                                                                                                               | React Testing Library                               | `src/components/**/*.test.tsx` |
| Every screen, every control, settings, deletes, storage, guides, phone layouts, accessibility (axe, all themes), the single-file build   | Playwright                                          | `e2e/`                         |
| Breaking the storage under a running app: deleted, damaged, duplicated and moved files, failing writes, lost permission, a cleared cache | Playwright                                          | `e2e/chaos.spec.ts`            |
| Seeded random clicks, drags, typing and keys; the story must stay well formed and read back from disk (long run: `make monkey`)          | Playwright (3 seeds quick, 10 long)                 | `e2e/monkey.spec.ts`           |
| Performance budgets on a 210,000-word novel at 6x CPU slowdown; idle and typing CPU, leaks over 20 laps, a 3 minute session              | Playwright, opt-in (`make perf`)                    | `e2e/perf.spec.ts`             |

End-to-end tests replace the folder picker with the browser's private file
system, which has the same API, so they exercise real disk reads and writes.
