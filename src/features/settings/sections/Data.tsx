import { AiTools } from './AiTools'
import { DeleteStory } from './DeleteStory'
import { ExportStory } from './ExportStory'
import { LibraryFolder } from './LibraryFolder'

/** Files, sync and AI: where the story is saved, AI hand-off, export, and deleting the story. */
export function Data() {
  return (
    <>
      <LibraryFolder />
      <AiTools />
      <ExportStory />
      <DeleteStory />
    </>
  )
}
