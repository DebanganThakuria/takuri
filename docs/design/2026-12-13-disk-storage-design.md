# Disk storage: every story lives in a folder of Markdown files

Status: decided by the maintainer on 13 Dec 2026; this document fixes the details.

## Why

Browser storage can be wiped by the browser, by "clear site data", or by a
profile reset, and a writer who loses a novel will never trust Takuri again.
So the copy of record moves to the writer's own disk, as plain files they can
read, back up, version with git, sync with any cloud drive, and hand to an AI
agent. Browser storage (IndexedDB) becomes only a fast cache.

## Decisions

1. **Mandatory.** Takuri does not open a story until the writer has chosen a
   library folder. There is no "browser only" mode.
2. **One library folder, one subfolder per story.** The writer picks the folder
   once (for example `Documents/Takuri`). Each story is a subfolder of it.
3. **Everything is Markdown** with YAML front matter. The only non-Markdown
   files are images (map art, portraits, covers), which cannot be text.
4. **Saved when the writer pauses.** 700 ms after the last edit the change is
   written to the cache and to disk. Switching screens, switching stories and
   closing the tab also flush. Undo history is unaffected.
5. **Supported browsers:** those with the File System Access API (Chrome, Edge,
   Brave, Arc, Opera, Vivaldi). Firefox and Safari get a clear screen that
   explains why and points to a supported browser (and, later, the desktop app).

## The library on disk

```
Takuri/                          the library folder the writer picked
  the-ashen-crown/               one story
    story.md                     title, author, volumes, calendar, goal; body = synopsis
    AGENTS.md                    format guide for AI agents (generated)
    STORY-BIBLE.md               summary of the whole world (generated)
    writing-log.md               words written per day
    chapters/01-03-trial-of-ash.md
    codex/characters/sefa-marrow.md
    codex/locations/emberfall.md
    boards/main-board.md         cards and threads
    timeline.md                  rows and events; body = generated chronology
    plot/arcs/the-ashen-crown.md beats of one arc
    plot/plants.md               foreshadowing and payoffs
    maps/varrow.md               pins and journeys; image in assets/
    world/kindling.md            one power system: tiers and stats
    snapshots/<chapter-id>/2026-12-13T10-42-07.md
    assets/                      images
```

Chapters and codex entries keep today's format. Every file that holds a record
has its `id` in front matter; file names are only for humans and can be renamed
freely. Generated files (`AGENTS.md`, `STORY-BIBLE.md`, the body of
`timeline.md`) are rewritten on save and say so in their first line.

Format version: `story.md` carries `format: takuri/2`. Folders written by older
versions (a `takuri.json` index) are read as before; the next save writes the
new files, and `takuri.json` is removed only after every new file was written.

## Flows

- **First run:** the welcome screen asks for the library folder before anything
  else ("Choose where Takuri keeps your stories"). Picking it may show the
  browser's permission prompt.
- **Coming back:** browsers forget folder permission between sessions. On start,
  if permission is not granted, a full-screen "Reconnect to your Takuri folder"
  card shows one button (the click is the user gesture the browser requires).
  Nothing can be edited until it is reconnected, so no change is ever made that
  cannot be saved.
- **Shelf:** lists the story subfolders that contain `story.md`, read from disk;
  the cache only makes it appear instantly.
- **New story:** creates its subfolder and writes it immediately.
- **Import** (zip, JSON backup, or a story folder from elsewhere): always copied
  into a new subfolder of the library.
- **Existing browser-only stories** (from before this change): after the folder
  is chosen, they are written into it once, each in its own subfolder, and the
  writer sees a summary.
- **Changes from outside** (an AI agent, another device via a synced folder):
  picked up by the existing polling sync, merge-only, with Undo.
- **Delete story:** asks first, then moves the story folder's files into
  `Takuri/.trash/<story>-<date>/` instead of deleting them.

## Safety rules

- A save never deletes or overwrites a file changed outside Takuri since it was
  last read (the existing modification-time guard).
- The save indicator in the rail shows: Saved to disk / Saving / Not saved,
  with the reason and a fix (reconnect, retry). It turns red after 10 s unsaved.
- Closing the tab with unsaved changes triggers the browser's "leave site?"
  prompt.
- If a write fails (disk full, folder moved), the change stays in the cache,
  the indicator turns red, and Takuri retries; nothing is dropped.

## Testing

End-to-end tests replace the folder picker with the browser's private file
system (`navigator.storage.getDirectory()`), which has the same API. Every test
starts by choosing a library folder, and new tests cover: first run, reconnect,
save on pause, reload from disk, outside edits, legacy `takuri.json` folders,
migration of browser-only stories, unsupported browsers, and delete to trash.

## Not in scope

- The desktop app (Tauri), which would remove the reconnect step entirely.
- Settings stay per browser (they are preferences, not part of a story).
