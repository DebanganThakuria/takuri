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
takuri-mcp pair          # only if you want an AI assistant, see below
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

| Area            | What it does                                                                                                                                                                                                                                                                              |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Shelf**       | Your stories as books, "continue where you left off", new stories from templates (blank, web serial, three acts), import and export.                                                                                                                                                      |
| **Dashboard**   | Daily goal ring, streak, 14-day rhythm and 20-week heatmap, manuscript progress, release schedule, loose threads (unpaid foreshadowing, `> TODO:` notes, characters offstage too long).                                                                                                   |
| **Write**       | Markdown editor with volumes and chapters, `[[wiki links]]` to codex entries with autocomplete, smart quotes, scene breaks, focus mode, typewriter scrolling, sprints, preview, snapshots you can restore, suggestions to accept or reject, "Copy for posting" and "Copy context for AI". |
| **Board**       | A corkboard of characters, places, chapters, events and notes joined by labelled, coloured threads. Click a card to open, recolour or remove it.                                                                                                                                          |
| **Timeline**    | Your own calendar and eras, rows per character or storyline, events and spans you can drag, zoom, and a chronological list.                                                                                                                                                               |
| **Codex**       | Characters, locations, items, factions and lore, with portraits, facts, aliases, tags, notes, a name generator, and "Appearances & links".                                                                                                                                                |
| **Progression** | Power systems with tiers and stats; each character's growth chapter by chapter, charted against rivals.                                                                                                                                                                                   |
| **Atlas**       | A hex tile map maker: pick watercolour tiles from a palette and click or drag to paint; the map grows as you paint. Swap or remove any tile, mark places that glow and link to the codex, and trace character journeys.                                                                   |
| **Plot**        | Outline of every chapter, arcs across chapters, and plants and payoffs.                                                                                                                                                                                                                   |
| **Everywhere**  | ⌘K search across everything, undo and redo, an ⓘ guide on every screen (or press `?`), eight themes that meet WCAG AA contrast, works on phones and tablets.                                                                                                                              |

Every delete asks first. Takuri makes no network requests; the one connection it
can open is to the assistant bridge on your own computer, after you pair it, and
what an AI app reads through it goes to the company behind that app.

## Working with AI

You write the story. An AI assistant can help with everything around it, through
Takuri, while the story is open:

- answer questions about it, such as what a character knows by chapter 12;
- keep the codex, the timeline, the plot, boards and maps, and track who is
  where and who holds what;
- edit like a proofreader, with fixes and rewrites that change nothing until you
  accept them.

Every change it makes to your world can be reverted. It cannot write your
chapters. What it reads is sent to the company behind the AI app you use.

### Connect your AI app

Your AI app runs a small program, `takuri-mcp`, which talks to the open Takuri
tab on your own computer. Homebrew installs it with Takuri. Without Homebrew,
download `takuri-mcp.mjs` from the
[latest release](https://github.com/DebanganThakuria/takuri/releases/latest);
it needs [Node.js](https://nodejs.org) 22 or newer.

1. Add it to your AI app. Any app with MCP support takes a local ("stdio")
   server: a command and its arguments.

   | Installed with | Command      | Arguments                 |
   | -------------- | ------------ | ------------------------- |
   | Homebrew       | `takuri-mcp` | none                      |
   | The download   | `node`       | `/path/to/takuri-mcp.mjs` |

   In Claude Code: `claude mcp add --scope user takuri -- takuri-mcp`. In Claude
   Desktop, open Settings > Developer > Edit Config, add this and restart:

   ```json
   {
     "mcpServers": {
       "takuri": { "command": "takuri-mcp", "args": [] }
     }
   }
   ```

   If an app cannot find the command, give the full path that
   `which takuri-mcp` prints.

2. Run `takuri-mcp pair` (or `node /path/to/takuri-mcp.mjs pair`) and paste the
   code into Takuri under Settings > Assistant. You do this once. If the code
   may have leaked, `takuri-mcp pair --new` replaces it and closes every
   connection made with the old one.

Your AI app also lists ready-made jobs from Takuri: update the codex from a
chapter, check continuity, line edit, rewrite the selected passage, find loose
threads and recap the story.

### Your files are still yours

Each story is a folder of Markdown files. You can edit them in your own editor:
Takuri picks up the changes within a few seconds, with an Undo button, and never
overwrites a file changed outside it. New Markdown files need no id. Don't let an
AI agent edit them, though: use the assistant, because the app may hold text that
is not saved yet, and a half-written file can lose work. Each folder has an
`AGENTS.md` that tells agents so and describes the format; the full layout is in
[docs/FILE-FORMAT.md](docs/FILE-FORMAT.md).

For a chat that cannot connect, "Copy context for AI" on a chapter or codex entry
copies a compact brief, and the story bible summarises the whole world.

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
| `make release`     | the release files, `Takuri.html` and `takuri-mcp.mjs`, with their checksums              |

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
