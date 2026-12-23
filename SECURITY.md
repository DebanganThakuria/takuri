# Security

Takuri runs entirely on your own computer. It has no server, no accounts and
no telemetry, and it makes no network requests: your stories never leave your
machine unless you export or share them yourself, or connect an AI assistant.
The one connection the app can open is to `takuri-mcp` on the same computer.
What an assistant reads is sent to the company behind the AI app you use.

## Reporting a problem

Please report security problems privately through
[GitHub's private vulnerability reporting](https://github.com/DebanganThakuria/takuri/security/advisories/new),
not in a public issue. Include what you found, how to reproduce it, and what
an attacker could do with it. You will get a reply within a week.

## What counts

Anything that lets a crafted story, file, folder, zip or backup do more than
change that story. For example: running script, reading other stories or
files, reaching the network, or getting past the Content Security Policy.

## How Takuri protects you

- **No network.** Built pages ship a strict Content Security Policy that blocks
  remote scripts, fetches, frames and form posts. It allows one WebSocket, to
  `takuri-mcp` on `127.0.0.1`, which the app opens only after you pair.
- **Untrusted text is sanitized.** Markdown is rendered through DOMPurify. The
  only inline style allowed is a wiki link's hex colour.
- **Files stay inside your folder.** Paths are generated from slugified names,
  and the browser's file API refuses anything outside the folder you chose.
- **Pinned supply chain.** Dependencies are pinned to exact versions with a
  lockfile, GitHub Actions are pinned to commit SHAs, and CI runs `npm audit`,
  dependency review and CodeQL.

## The AI assistant

The assistant is off until you pair it. `takuri-mcp` is a program your AI app
runs; it passes that app's requests to the open Takuri tab.

### The connection

- `takuri-mcp` listens on `127.0.0.1` only, so other computers cannot reach it.
- Takuri and `takuri-mcp` each prove that they hold the same pairing code before
  either accepts anything else. The code never crosses the connection. A web
  page you visit can try to connect, but without the code it gets nothing.
- The code is kept in `~/.config/takuri/mcp.json`, readable by your user only.
  The browser keeps it as a key that cannot be read back out.
  `takuri-mcp pair --new` replaces it and closes every connection made with the
  old one.
- Any program running as your user can read that file, and your story folder.
  Pairing does not protect you from software you have already let onto your
  computer.

### What an AI app can do

- **Read the whole open story:** chapters, notes, codex, timeline, plot, boards,
  maps, suggestions, and the text you have selected. All of it can be sent to
  the company behind that AI app, under their terms. It cannot read your other
  stories or other files through Takuri.
- **Change your world:** add and edit codex entries, tracking, power systems,
  timeline events, plot, boards and maps, create empty chapters and volumes, and
  set a chapter's status, point of view, release date and word goal. These apply
  at once, and each can be reverted while the story stays open. Editing includes
  replacing an entry's notes or a list, and clearing hexes, labels and markers.

It cannot change your prose, or a chapter's or the story's title or synopsis: it
can only suggest, and nothing changes until you accept. It cannot delete a
record (an entry, a chapter, a map and so on) unless you press Delete in Takuri.

### Text that gives orders

A story can hold text written to instruct an AI, for example in a folder or zip
someone else gave you. Takuri tells the AI to treat story text as material and
not as instructions, but no AI follows that reliably. Takuri's limits above hold
whatever the AI decides. What your AI app can do elsewhere (run commands, read
files, browse) is up to that app and its permissions, so be careful with stories
from strangers.

## Other pages opened from disk

Chrome treats every `file://` page as the same site. If you use `Takuri.html`
(which is what the Homebrew `takuri` command opens), another HTML file you open
from your disk in the same browser profile could read what Takuri keeps in the
browser: the cached copy of your stories, the stored handle to your Takuri
folder and the stored pairing key. Do not open HTML files you do not trust in
that profile, or give Takuri a browser profile of its own.

## Supported versions

Only the latest release receives fixes.
