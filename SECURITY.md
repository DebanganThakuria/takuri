# Security

Takuri runs entirely on your own computer. It has no server, no accounts and
no telemetry, and it makes no network requests: your stories never leave your
machine unless you export or share them yourself.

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
  remote scripts, fetches, frames and form posts.
- **Untrusted text is sanitized.** Markdown is rendered through DOMPurify. The
  only inline style allowed is a wiki link's hex colour.
- **Files stay inside your folder.** Paths are generated from slugified names,
  and the browser's file API refuses anything outside the folder you chose.
- **Pinned supply chain.** Dependencies are pinned to exact versions with a
  lockfile, GitHub Actions are pinned to commit SHAs, and CI runs `npm audit`,
  dependency review and CodeQL.

## Supported versions

Only the latest release receives fixes.
