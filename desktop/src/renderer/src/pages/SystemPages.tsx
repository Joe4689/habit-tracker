import { useState, type ReactNode } from 'react'
import { api } from '../api/client'
import { ConfirmDialog } from '../components/Modal'

/** Shown when the backend can't be reached at all. */
export function OfflinePage({
  details,
  onRetry
}: {
  details: string
  onRetry: () => Promise<void>
}): ReactNode {
  const [busy, setBusy] = useState(false)
  return (
    <main className="center-screen">
      <div className="card center-card stack" role="alert">
        <h1>Thinker couldn&apos;t start</h1>
        <p className="muted">
          The part of Thinker that stores your check-ins didn&apos;t respond. Your saved data is
          safe. Click Try again; if it keeps happening, restart your computer.
        </p>
        {details && (
          <details>
            <summary className="small muted">Technical details</summary>
            <pre className="small" style={{ whiteSpace: 'pre-wrap' }}>
              {details}
            </pre>
          </details>
        )}
        <button
          className="btn btn-primary btn-lg"
          disabled={busy}
          onClick={async () => {
            setBusy(true)
            await window.thinker?.restartBackend()
            await onRetry()
            setBusy(false)
          }}
        >
          {busy ? 'Starting…' : 'Try again'}
        </button>
      </div>
    </main>
  )
}

/** Shown when the database file failed its integrity check. */
export function RecoveryPage({ onRecovered }: { onRecovered: () => void }): ReactNode {
  const [busy, setBusy] = useState(false)
  const [noBackup, setNoBackup] = useState(false)
  const [confirmFresh, setConfirmFresh] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const restore = async (): Promise<void> => {
    setBusy(true)
    setError(null)
    try {
      const health = await api.restoreLatest()
      if (health.integrity_ok) onRecovered()
      else setNoBackup(true)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Restore failed.')
    } finally {
      setBusy(false)
    }
  }

  const startFresh = async (): Promise<void> => {
    setConfirmFresh(false)
    setBusy(true)
    try {
      await api.startFresh()
      onRecovered()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not start fresh.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="center-screen">
      <div className="card center-card stack" role="alert">
        <h1>Your data file needs repair</h1>
        <p className="muted">
          Thinker found a problem in its data file (this can happen after a power cut). Restoring
          the latest good backup usually fixes it.
        </p>
        {noBackup && (
          <p className="field-error">
            No healthy backup was found. You can start with an empty file; the damaged one is kept
            in the data folder.
          </p>
        )}
        {error && <p className="field-error">{error}</p>}
        {!noBackup ? (
          <button className="btn btn-primary btn-lg" disabled={busy} onClick={() => void restore()}>
            {busy ? 'Restoring…' : 'Restore latest backup'}
          </button>
        ) : (
          <button
            className="btn btn-danger-solid btn-lg"
            disabled={busy}
            onClick={() => setConfirmFresh(true)}
          >
            Start fresh
          </button>
        )}
      </div>
      {confirmFresh && (
        <ConfirmDialog
          title="Start with an empty data file?"
          message="Thinker will set the damaged file aside (it is not deleted) and start over with first-run setup."
          confirmLabel="Start fresh"
          danger
          onCancel={() => setConfirmFresh(false)}
          onConfirm={() => void startFresh()}
        />
      )}
    </main>
  )
}
