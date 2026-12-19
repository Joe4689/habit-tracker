import { useState, type ReactNode } from 'react'
import { useUpdateStatus } from '../lib/useUpdates'

/** Shown at the top of every page once a new version has been downloaded. */
export function UpdateBanner(): ReactNode {
  const status = useUpdateStatus()
  const [restarting, setRestarting] = useState(false)
  if (status?.state !== 'ready') return null

  return (
    <div className="update-banner" role="status">
      <span>
        <strong>Thinker {status.newVersion} is ready.</strong>{' '}
        <span className="muted">It installs by itself when Thinker is in the tray.</span>
      </span>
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
    </div>
  )
}
