import { DEFAULT_SETTINGS } from '../../../lib/store'
import { confirmAction } from '../../../components/ui'
import { Logo } from '../../../components/Logo'
import { useSettings } from '../useSettings'

/** What Takuri is and where its name comes from, credits, and resetting settings. */
export function About() {
  const [s, set] = useSettings()
  return (
    <section className="set-card panel">
      <div className="about-head">
        <span className="about-logo">
          <Logo size={56} />
        </span>
        <div>
          <h2 style={{ margin: 0 }}>Takuri</h2>
          <div className="faint small">A studio for long fiction</div>
        </div>
      </div>
      <p className="set-intro about-meaning">
        A <em>takuri</em> (টাকুৰী) is the hand spindle used in Assam to spin Eri silk. A spinner draws loose fibre from
        the cocoon and twists it, turn by turn, into thread. This app is for doing the same with a story: gathering
        scattered ideas, characters and places, and spinning them into one long thread.
      </p>
      <p className="set-intro">
        Your stories live on this computer: in this browser and, if you choose, in a folder of Markdown files. There is
        no server, account, or tracking. If you connect an AI assistant, the story text it reads goes to the company
        behind your AI app.
      </p>
      <p className="muted small set-intro">
        Fonts: Figtree, Fraunces, Literata, Newsreader, Atkinson Hyperlegible Next and JetBrains Mono, all under the SIL
        Open Font License and bundled with the app. Board powered by React Flow, editor by CodeMirror.
      </p>
      <p className="muted small set-intro">
        Map tiles: Paperhex by RobbinBanks (
        <a href="https://robbinbanks.itch.io/paperhex" target="_blank" rel="noopener noreferrer">
          robbinbanks.itch.io/paperhex
        </a>
        ), CC BY 4.0 (
        <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener noreferrer">
          creativecommons.org/licenses/by/4.0
        </a>
        ).
      </p>
      <button
        className="btn btn-sm"
        onClick={async () => {
          if (JSON.stringify(s) === JSON.stringify(DEFAULT_SETTINGS)) return
          if (
            await confirmAction('Reset all settings?', {
              message: 'Theme, fonts and editor options go back to their defaults. Your stories are not touched.',
              confirmLabel: 'Reset',
            })
          )
            set(DEFAULT_SETTINGS)
        }}
      >
        Reset settings to defaults
      </button>
    </section>
  )
}
