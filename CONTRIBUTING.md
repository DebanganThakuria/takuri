# Contributing to Takuri

Thank you for helping. Takuri is a writing tool first: every change should make
writing a long story calmer, faster or safer. Bug fixes, tests, accessibility
work and documentation are as welcome as features.

## Before you start

- **Small fix?** Open a pull request directly.
- **New feature or a big change?** Open an issue first and describe the writing
  problem it solves, so we can agree on the approach before you build it.
- Never paste anyone's story text into issues or tests. Use the bundled sample
  story (_The Ashen Crown_) or invent your own.

## Set up

You need [Node.js](https://nodejs.org) 22 or newer (the repository pins 24 in
`.nvmrc`) and a Chromium browser.

```bash
git clone https://github.com/DebanganThakuria/takuri.git
cd takuri
make install      # npm ci: exact, locked versions
make dev          # http://localhost:5173 with hot reload
```

`make` on its own lists every command. Each one is a thin wrapper over an npm
script, so `npm run <name>` works too.

## Before you open a pull request

```bash
make check        # lint (no warnings), formatting, types, unit tests
make e2e          # end-to-end tests in a real browser
```

The end-to-end suite downloads Playwright's Chromium the first time
(`npx playwright install chromium`). To use your installed Chrome instead, run
`PW_CHANNEL=chrome make e2e`.

CI runs the same commands, plus the builds, a dependency audit and CodeQL. The
assistant's end-to-end tests need `make release` first.

A release is made by hand: run `make release`, attach `release/Takuri.html` and
`release/takuri-mcp.mjs` to the GitHub release, and put the printed checksums in
the Homebrew formula.

## How the code is organised

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the full picture. In short:

| Folder                   | What lives there                                                                            |
| ------------------------ | ------------------------------------------------------------------------------------------- |
| `src/app/`               | The shell: routing to screens, theme, global shortcuts                                      |
| `src/features/<screen>/` | One folder per screen (write, board, timeline, codex, atlas, plot, settings, home, library) |
| `src/components/`        | Shared UI used by several screens: dialogs, menus, editor, covers                           |
| `src/lib/`               | No UI: the data model, actions, storage, file format, sync, caches                          |
| `mcp/`                   | takuri-mcp, the program between AI agents and the app                                       |
| `src/styles/`            | Design tokens (the eight themes) and per-screen styles                                      |
| `e2e/`                   | Playwright tests                                                                            |

## Conventions

- **TypeScript, strictly typed.** No `any` without a comment explaining why.
- **Small files with one job.** If a component grows past about 300 lines,
  split it.
- **Changes go through the store.** Edit the story with
  `useStore.getState().update((draft) => …, tag)`. It records undo history and
  saves automatically. Never mutate the project anywhere else.
- **Deletes always ask.** Anything that removes data from a story calls
  `confirmAction(...)`. Removing a tag-like chip may instead offer Undo with
  `undoToast(...)`. The e2e suite checks both.
- **Accessible by default.** Every control has a visible label or an
  `aria-label`. Colours come from theme tokens, never hard-coded, and every
  theme must keep WCAG AA contrast (`npm run contrast` checks the tokens).
- **No network.** Takuri makes no requests; its only connection is to the
  assistant bridge on the same computer. Don't add analytics, remote fonts or
  CDNs. The Content Security Policy would block them anyway.
- **Writing style for UI text and docs:** short, plain sentences, sentence case,
  and no em-dashes.
- **Tests:** logic gets a unit test next to it (`*.test.ts`). A new screen or
  control gets e2e coverage; the button crawler in `e2e/buttons.spec.ts` picks
  up new controls on existing screens automatically.

## Commit messages

Use the imperative mood and explain the why: `Fix timeline zoom hidden behind
the event panel`, not `fixed bug`. Keep one logical change per commit.

## Licence

By contributing you agree that your contribution is licensed under the
[MIT licence](LICENSE).
