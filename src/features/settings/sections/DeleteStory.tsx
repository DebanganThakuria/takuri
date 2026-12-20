import { Trash } from 'lucide-react'
import { useStore } from '../../../lib/store'
import { go } from '../../../lib/router'
import { confirmAction } from '../../../components/ui'

/** The danger zone: delete this story (its folder moves to the library's .trash). */
export function DeleteStory() {
  const p = useStore((s) => s.project)!
  return (
    <section className="set-card panel danger-zone">
      <h2>Delete this story</h2>
      <p className="muted small set-intro">
        Removes it from your shelf and moves its folder to .trash inside your Takuri folder.
      </p>
      <button
        className="btn btn-danger"
        onClick={async () => {
          if (
            !(await confirmAction(`Delete “${p.title}”?`, {
              message:
                'It leaves your shelf, and its folder is moved to .trash inside your Takuri folder. To get it back, move the folder out of .trash.',
              confirmLabel: 'Delete story',
            }))
          )
            return
          await useStore.getState().deleteProject(p.id)
          go('')
        }}
      >
        <Trash /> Delete {p.title}
      </button>
    </section>
  )
}
