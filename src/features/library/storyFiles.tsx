import { Copy, Download, FileArchive, Trash } from 'lucide-react'
import { useStore, type ProjectMeta } from '../../lib/store'
import type { Project } from '../../lib/types'
import { download, slugify, uid } from '../../lib/util'
import { filesToProject, projectToZip, zipToFiles } from '../../lib/files'
import { loadStory } from '../../lib/storage/stories'
import { migrate } from '../../lib/migrate'
import { confirmAction, type MenuItem } from '../../components/ui'

/** A saved story read from its folder, whether or not it is open. */
async function readSavedProject(id: string) {
  const loaded = await loadStory(id)
  if (!loaded) throw new Error('That story could not be read.')
  return loaded.project
}

/** Reads a story from a Takuri zip or JSON backup. Throws if the file is neither. */
export async function projectFromFile(file: File): Promise<Project> {
  if (file.name.endsWith('.zip')) return filesToProject(await zipToFiles(file))
  const j = JSON.parse(await file.text())
  const p = (j.project ?? j) as Project
  if (!p.chapters || !p.entities) throw new Error('Not a Takuri backup')
  return migrate(p)
}

/** The options menu for a story on the shelf: duplicate, download, delete. */
export function storyMenuItems(m: ProjectMeta): MenuItem[] {
  const { addProject, deleteProject } = useStore.getState()
  return [
    {
      label: 'Duplicate',
      icon: <Copy />,
      run: async () => {
        const p = await readSavedProject(m.id)
        await addProject({ ...p, id: uid('prj'), title: `${p.title} copy`, updatedAt: Date.now() })
      },
    },
    {
      label: 'Download as zip',
      icon: <FileArchive />,
      run: async () => {
        const p = await readSavedProject(m.id)
        download(`${slugify(p.title)}.zip`, await projectToZip(p))
      },
    },
    {
      label: 'Download backup (.json)',
      icon: <Download />,
      run: async () => {
        const p = await readSavedProject(m.id)
        download(`${slugify(p.title)}.takuri.json`, JSON.stringify({ takuri: 1, project: p }), 'application/json')
      },
    },
    { sep: true, label: '' },
    {
      label: 'Delete story',
      icon: <Trash />,
      danger: true,
      run: async () => {
        if (
          await confirmAction(`Delete “${m.title}”?`, {
            message:
              'Its folder is moved to .trash inside your Takuri folder, so you can still get it back from there.',
            confirmLabel: 'Delete story',
          })
        )
          void deleteProject(m.id)
      },
    },
  ]
}
