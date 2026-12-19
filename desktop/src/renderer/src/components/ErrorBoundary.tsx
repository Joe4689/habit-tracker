import { Component, type ReactNode } from 'react'

/** Last line of defence: never show a blank screen, even after an unexpected bug. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true }
  }

  render(): ReactNode {
    if (!this.state.failed) return this.props.children
    return (
      <main className="center-screen">
        <div className="card center-card stack" role="alert">
          <h1>Something went wrong</h1>
          <p className="muted">
            Thinker hit an unexpected problem on this screen. Your saved data is safe, and unsaved
            form input is kept as a draft.
          </p>
          <button
            className="btn btn-primary"
            onClick={() => {
              window.location.hash = '/today'
              window.location.reload()
            }}
          >
            Reload Thinker
          </button>
        </div>
      </main>
    )
  }
}
