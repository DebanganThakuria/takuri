# Takuri

A free, local-first writing studio for long fiction, built with web novels and
fantasy series in mind. No account, no server, no subscription, no tracking:
your stories are plain Markdown files in a folder on your own computer.

> A _takuri_ (টাকুৰী) is the hand spindle used in Assam to spin Eri silk: loose
> fibre goes in, one long thread comes out. Takuri does the same for a story.

![Your shelf](docs/screenshots/shelf.png)

## Start

Takuri runs in Chrome, Edge, Brave, Arc, Opera or Vivaldi, which can save to a
folder on your disk. (Firefox and Safari cannot, so Takuri explains that and
stops rather than risk your work.)

**With Homebrew** (macOS or Linux):

```bash
brew install debanganthakuria/takuri/takuri
takuri                   # opens Takuri in your Chromium browser
```

**Without installing anything:** download `Takuri.html` from the
[latest release](https://github.com/DebanganThakuria/takuri/releases/latest)
and double-click it. Or build it yourself:

```bash
npm ci
npm run build:single     # writes release/Takuri.html
```

**For development** (Node.js 22 or newer):

```bash
make install             # exact, locked dependencies
make dev                 # http://localhost:5173
make help                # every command
```

On first run Takuri asks where to keep your stories, for example
`Documents/Takuri`. Each story becomes a folder of Markdown files there, saved
whenever you pause typing. Back it up, sync it with any cloud drive, or put it
under git.

## What is inside

| Area            | What it does                                                                                                                                                                                                                                             |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Shelf**       | Your stories as books, "continue where you left off", new stories from templates (blank, web serial, three acts), import and export.                                                                                                                     |
| **Dashboard**   | Daily goal ring, streak, 14-day rhythm and 20-week heatmap, manuscript progress, release schedule, loose threads (unpaid foreshadowing, `> TODO:` notes, characters offstage too long).                                                                  |
| **Write**       | Markdown editor with volumes and chapters, `[[wiki links]]` to codex entries with autocomplete, smart quotes, scene breaks, focus mode, typewriter scrolling, sprints, preview, snapshots you can restore, "Copy for posting" and "Copy context for AI". |
| **Board**       | A corkboard of characters, places, chapters, events and notes joined by labelled, coloured threads. Click a card to open, recolour or remove it.                                                                                                         |
| **Timeline**    | Your own calendar and eras, rows per character or storyline, events and spans you can drag, zoom, and a chronological list.                                                                                                                              |
| **Codex**       | Characters, locations, items, factions and lore, with portraits, facts, aliases, tags, notes, a name generator, and "Appearances & links".                                                                                                               |
| **Progression** | Power systems with tiers and stats; each character's growth chapter by chapter, charted against rivals.                                                                                                                                                  |
| **Atlas**       | A hex tile map maker: pick watercolour tiles from a palette and click or drag to paint; the map grows as you paint. Swap or remove any tile, mark places that glow and link to the codex, and trace character journeys.                                  |
| **Plot**        | Outline of every chapter, arcs across chapters, and plants and payoffs.                                                                                                                                                                                  |
| **Everywhere**  | ⌘K search across everything, undo and redo, an ⓘ guide on every screen (or press `?`), eight themes that meet WCAG AA contrast, works on phones and tablets.                                                                                             |

Every delete asks first. Takuri makes no network requests.

## Working with AI

Your story folder is the interface: an AI agent (Claude Code, Codex, Cursor and
others) can read and edit it directly. Each story folder holds an `AGENTS.md`
that explains the format. Takuri picks up the agent's changes within a few
seconds, with an Undo button, and never overwrites a file changed outside it.
New Markdown files need no id; Takuri adopts them.

For chat assistants, "Copy context for AI" on a chapter or codex entry copies a
compact brief, and the story bible summarises the whole world.

The full layout is in [docs/FILE-FORMAT.md](docs/FILE-FORMAT.md).

## Writing conventions

| Text                                 | Meaning                                                      |
| ------------------------------------ | ------------------------------------------------------------ |
| `[[Name]]` or `[[Name\|shown text]]` | Link to a codex entry; ⌘-click opens it.                     |
| `> TODO: …`                          | Note to self, listed on the dashboard, removed from exports. |
| `%% … %%`                            | Hidden comment, removed from preview and exports.            |
| `* * *`                              | Scene break.                                                 |

## Screenshots

|                                                              |                                                    |
| ------------------------------------------------------------ | -------------------------------------------------- |
| ![Story dashboard](docs/screenshots/home.png)                | ![Write](docs/screenshots/write.png)               |
| ![Dashboard in Sepia Night](docs/screenshots/home-night.png) | ![Board](docs/screenshots/board.png)               |
| ![Timeline](docs/screenshots/timeline.png)                   | ![Progression](docs/screenshots/progression.png)   |
| ![Hex map](docs/screenshots/atlas.png)                       | ![Plants and payoffs](docs/screenshots/plants.png) |
| ![Phone](docs/screenshots/mobile-write.png)                  |                                                    |

## Development

| Command            | What it does                                                                             |
| ------------------ | ---------------------------------------------------------------------------------------- |
| `make check`       | lint (no warnings), formatting, types, unit tests                                        |
| `make e2e`         | Playwright tests in a real browser (`PW_CHANNEL=chrome` uses installed Chrome)           |
| `make coverage`    | unit tests with coverage                                                                 |
| `make monkey`      | the seeded random UI fuzzer, long run: 10 seeds of 1,000 actions                         |
| `make perf`        | speed, idle and typing CPU, memory leak and long-session budgets on a 210,000-word novel |
| `make screenshots` | regenerate the README screenshots from the sample story                                  |
| `make release`     | the single-file `release/Takuri.html`                                                    |

The end-to-end suite covers every screen in every theme, a crawler that clicks
every control, every setting, every delete confirmation, disk storage, phone
layouts, accessibility checks and the single-file build. It also breaks the
story folder under a running app (deleted, damaged, duplicated and moved files,
failing writes, lost permission, a cleared cache) and fuzzes the interface with
seeded random actions; a failing seed replays exactly.

- How it is built: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- How to contribute: [CONTRIBUTING.md](CONTRIBUTING.md)
- Security: [SECURITY.md](SECURITY.md)

## Tech

React 19, TypeScript, Vite, zustand and immer, CodeMirror 6, React Flow,
marked and DOMPurify, JSZip, idb-keyval. Fonts are bundled (Figtree, Fraunces,
Literata, Newsreader, Atkinson Hyperlegible Next, JetBrains Mono; SIL OFL).

## Licence

[MIT](LICENSE). Bundled fonts are under the SIL Open Font License; map tiles
are Paperhex by RobbinBanks under CC BY 4.0 (see [ASSETS.md](ASSETS.md)).
