import React from 'react'

/**
 * Last-resort safety net around the whole app.
 *
 * Before this existed, any error thrown during render or inside a component
 * effect (e.g. a corrupt record arriving via a crafted backup/gist import)
 * white-screened Pantry with no recovery short of wiping storage. React only
 * supports class components for error boundaries, hence the class.
 */
export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error, info) {
    // Keep the stack in the console for debugging; the screen shows the message.
    console.error('Pantry crashed:', error, info?.componentStack)
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children
    return (
      <div className="min-h-dvh bg-cream flex items-center justify-center p-6">
        <div className="card max-w-md w-full p-6 text-center space-y-4">
          <div>
            <h1 className="text-lg font-bold text-ink">Pantry hit a snag</h1>
            <p className="text-sm text-ink/60 mt-1">
              Something crashed and the app stopped rendering. Your data is safe —
              reloading usually fixes it. If it keeps happening, a corrupted record
              may need to be removed (Settings → Data).
            </p>
          </div>
          <pre className="text-left text-[11px] leading-relaxed bg-creamdark/50 rounded-xl p-3 max-h-36 overflow-auto whitespace-pre-wrap break-all text-ink/70">
            {String(error?.message || error)}
          </pre>
          <button className="btn-primary w-full" onClick={() => window.location.reload()}>
            Reload Pantry
          </button>
        </div>
      </div>
    )
  }
}
