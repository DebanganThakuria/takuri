import { Component, type ReactNode } from 'react'
import { RotateCcw, House } from 'lucide-react'
import { Logo } from './Logo'

interface BoundaryState {
  error: Error | null
  resetKey?: string
}

/**
 * If a screen crashes, show a calm recovery card instead of a blank window.
 * The story itself is saved independently, so nothing is lost.
 */

/** Catches a crash in one screen and shows a recovery page; a new `resetKey` tries the screen again. */
export class ErrorBoundary extends Component<{ children: ReactNode; resetKey?: string }, BoundaryState> {
  state: BoundaryState = { error: null, resetKey: this.props.resetKey }
  static getDerivedStateFromError(error: Error) {
    return { error }
  }
  /** Moving to another screen clears the error, so the new screen gets a fresh try. */
  static getDerivedStateFromProps(props: { resetKey?: string }, state: BoundaryState): Partial<BoundaryState> | null {
    return props.resetKey === state.resetKey ? null : { error: null, resetKey: props.resetKey }
  }
  componentDidCatch(error: Error) {
    console.error('Takuri screen error', error)
  }
  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="oops">
        <div className="oops-card panel">
          <Logo size={46} />
          <h2 className="display">This screen tripped over a thread</h2>
          <p className="muted">
            Your writing is safe: everything is saved separately from this screen. Try it again, or go back to the
            story’s home.
          </p>
          <div className="row" style={{ justifyContent: 'center', marginTop: '1.2rem' }}>
            <button className="btn btn-primary" onClick={() => this.setState({ error: null })}>
              <RotateCcw /> Try again
            </button>
            <a className="btn btn-ghost" href="#/" onClick={() => this.setState({ error: null })}>
              <House /> Story home
            </a>
          </div>
          <div className="oops-detail">{this.state.error.message}</div>
        </div>
      </div>
    )
  }
}
