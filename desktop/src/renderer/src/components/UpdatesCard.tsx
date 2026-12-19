import { useState, type ReactNode } from 'react'
import type { UpdateStatus } from '../../../shared/ipc'
import { useUpdateStatus } from '../lib/useUpdates'

function describe(s: UpdateStatus): string {
  switch (s.state) {
    case 'disabled':
      return 'Updates install by themselves in the installed app. This copy runs from the source code.'
    case 'checking':
      return 'Checking for a new version…'
    case 'downloading':
      return `Downloading version ${s.newVersion ?? ''}… ${s.percent ?? 0}%`
    case 'ready':
      return `Version ${s.newVersion ?? ''} is downloaded. It installs by itself when Thinker is in the tray, or restart now.`
    case 'up-to-date':
      return 'You have the latest version.'
    case 'error':
      return s.message ?? "Couldn't check for updates. Thinker will try again later."
    default:
      return 'Thinker looks for new versions by itself every few hours.'
  }
}

/** Settings section: current version, update status and a manual check. */
export function UpdatesCard(): ReactNode {
  const status = useUpdateStatus()
  const [restarting, setRestarting] = useState(false)
  if (!status) return null

  const busy = status.state === 'checking' || status.state === 'downloading'
  return (
    <section className="card">
      <div className="row spread">
        <h2>Updates</h2>
        {status.state === 'ready' ? (
          <button
            className="btn btn-primary"
            disabled={restarting}
            onClick={() => {
              setRestarting(true)
              void window.thinker?.updates.install()
            }}
          >
            {restarting ? 'Restarting…' : 'Restart now'}
          </button>
        ) : (
          status.state !== 'disabled' && (
            <button
              className="btn"
              disabled={busy}
              onClick={() => void window.thinker?.updates.check()}
            >
              {busy ? 'Checking…' : 'Check for updates'}
            </button>
          )
        )}
      </div>
      <p>
        You have Thinker <strong>{status.currentVersion}</strong>.
      </p>
      <p
        className={status.state === 'error' ? 'small' : 'muted small'}
        role={status.state === 'error' ? 'alert' : 'status'}
      >
        {describe(status)}
      </p>
      {status.lastChecked && status.state !== 'checking' && (
        <p className="muted small">Last checked {new Date(status.lastChecked).toLocaleString()}.</p>
      )}
    </section>
  )
}
