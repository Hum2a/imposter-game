import { Component, type ReactNode } from 'react'
import { reportError } from '@/lib/report-error'

type Props = { children: ReactNode }
type State = { error: Error | null }

/** Last-resort UI if a screen throws. Copy stays local so a broken i18n load can still render. */
export class AppErrorBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error) {
    reportError('screen', error)
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <div className="flex min-h-svh flex-col items-center justify-center gap-4 bg-background px-6 text-center text-foreground">
        <p className="text-sm font-medium uppercase tracking-wide text-primary">Imposter</p>
        <h1 className="text-2xl font-semibold">The table flipped.</h1>
        <p className="max-w-md text-sm text-muted-foreground" role="alert">
          Something in the game crashed. Reload and you will drop back into the lobby.
        </p>
        <button
          type="button"
          className="inline-flex min-h-11 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground"
          onClick={() => window.location.reload()}
        >
          Reload
        </button>
      </div>
    )
  }
}
