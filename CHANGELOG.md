# Changelog

All notable changes to Takuri are listed here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and versions follow
[Semantic Versioning](https://semver.org/).

## [Unreleased]

## [1.1.3] - 2027-01-01

### Removed

- Typewriter scrolling. It moved the whole page every time you clicked or moved the cursor.

## [1.1.2] - 2026-12-31

### Changed

- Dragging a chapter to a new place, in the manuscript list or the plot outline, asks before it moves.

### Security

- The assistant's connector uses `ws` 8.23.4, which fixes four ways a bad message could make it hang or crash.

## [1.1.1] - 2026-12-30

### Fixed

- Editing the premise on the home page keeps its line breaks. It used to turn all of them into spaces.

## [1.1.0] - 2026-12-24

### Added

- An assistant: connect an AI app such as Claude and it can answer questions about your story and keep your codex,
  timeline, plot, boards and maps while you write. It works through Takuri, and every change it makes can be
  reverted.
- Suggestions: the assistant proposes fixes, rewrites, titles and synopses, and leaves notes. Nothing in your text
  changes until you accept it, and each card shows exactly what would change.
- Where characters are and who holds each item, chapter by chapter, with a "Where is everyone" view.
- Ready-made jobs in your AI app: update the codex from a chapter, check continuity, line edit, rewrite a selected
  passage, find loose threads and recap the story.
- Homebrew now installs `takuri-mcp`, the program your AI app runs; without Homebrew, download `takuri-mcp.mjs`
  from the release.

### Changed

- The `AGENTS.md` in each story folder now asks AI agents to work through the assistant instead of editing your
  files. You can still edit them yourself.

### Fixed

- Two characters, places, chapters or volumes with the same name no longer get mixed up when a story is read
  back from its folder.
- A chapter added after deleting one could land in the same place as another.

## [1.0.1] - 2026-12-20

### Changed

- The story dashboard keeps the cover at the top, with a compact Today tracker under it, so a long premise no
  longer pushes them down.

### Added

- Smaller and larger text buttons in the writing toolbar.

## [1.0.0] - 2026-12-20

First public release.

### Added

- Shelf, story dashboard, Markdown editor with wiki links and notes, board
  with threads, timeline, codex with character progression, plot arcs and
  plants, writing sprints and eight themes.
- Every story is saved to a folder on your disk as plain Markdown, after every
  pause in typing. Deleted things go to the story's `.trash` folder.
- A hex tile map maker with watercolour Paperhex tiles, glowing places,
  journeys and labels, saved as a readable Markdown grid.
- An ⓘ guide on every screen, and a confirmation on every delete.
- Zip and backup export, and a single-file build that runs from disk.
- Unit, end-to-end, accessibility, random UI (monkey), disk fault (chaos) and
  CPU and memory tests.
- A strict Content Security Policy, and WCAG AA contrast in all eight themes.
