import { Component, type ErrorInfo, type ReactNode } from 'react'

interface ErrorBoundaryProps {
  children: ReactNode
}

interface ErrorBoundaryState {
  error: Error | null
}

/**
 * Last line of defence: a render crash inside the transcript must not leave the
 * user with a blank page. The fallback offers a retry and a hard reload.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  override state: ErrorBoundaryState = { error: null }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    return { error: error instanceof Error ? error : new Error('Unknown rendering error') }
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[orchion] render error', error, info.componentStack)
  }

  private readonly handleReset = (): void => {
    this.setState({ error: null })
  }

  override render(): ReactNode {
    const { error } = this.state
    if (!error) return this.props.children

    return (
      <div className="grid min-h-dvh place-items-center bg-void px-6 text-ink">
        <div className="w-full max-w-md rounded-2xl border border-red-500/30 bg-panel p-6 shadow-2xl">
          <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em] text-ink-dim">
            <span className="size-1.5 rounded-full bg-red-400" aria-hidden="true" />
            UI error
          </div>

          <h1 className="mt-3 text-lg font-semibold tracking-tight">This view crashed</h1>
          <p className="mt-2 text-[13px] leading-relaxed text-ink-dim">
            The transcript hit an unexpected error while rendering. Your threads are stored on the
            server, so retrying or reloading will not lose them.
          </p>

          <pre className="mt-3 max-h-32 overflow-auto rounded-lg border border-line/70 bg-void/80 p-2 font-mono text-[10.5px] leading-relaxed text-ink-dim">
            {error.message}
          </pre>

          <div className="mt-5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={this.handleReset}
              className="inline-flex items-center gap-2 rounded-lg border border-accent/40 bg-accent/10 px-3 py-2 text-[12px] font-medium text-ink transition hover:bg-accent/20 active:translate-y-px"
            >
              Try again
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 rounded-lg border border-line bg-raised px-3 py-2 text-[12px] font-medium text-ink-soft transition hover:bg-hover hover:text-ink active:translate-y-px"
            >
              Reload page
            </button>
          </div>
        </div>
      </div>
    )
  }
}
