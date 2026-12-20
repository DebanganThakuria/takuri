// The story file format in one place: Project <-> Markdown files (takuri/2),
// zips, the manuscript and the generated guides. See storage/format/.

export {
  FORMAT,
  GENERATED_NOTE,
  INDEX_FILE,
  LEGACY_INDEX_FILE,
  parseFrontmatter,
  type FileData,
  type FileMap,
} from './storage/format/common'
export { AGENTS_MD, formatTime, storyBible, timelineBody } from './storage/format/generated'
export { manuscript, numberedTitle, stripNotes } from './storage/format/manuscript'
export { KIND_DIR, recordPaths } from './storage/format/paths'
export { filesToProject, readStory, type ReadResult, type Touched } from './storage/format/read'
export { chapterFile, entityFile, projectToFiles } from './storage/format/write'
export { projectToZip, zipToFiles } from './storage/format/zip'
