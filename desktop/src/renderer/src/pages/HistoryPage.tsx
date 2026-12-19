import { useState, type ReactNode } from 'react'
import { api } from '../api/client'
import type { HistoryRow } from '../api/types'
import { EmptyState, ErrorPanel, Loading } from '../components/Feedback'
import { Field } from '../components/Field'
import { ConfirmDialog, Modal } from '../components/Modal'
import { useToast } from '../components/Toast'
import { formatDay, formatHours, isoToday, monthBounds } from '../lib/format'
import { navigate } from '../lib/router'
import { useAsync } from '../lib/useAsync'
import { parseWeight, validatePomodoros, validateWeight } from '../lib/validation'

type Filter = 'all' | 'met' | 'missed'

const BADGE: Record<HistoryRow['status'], { cls: string; label: string }> = {
  met: { cls: 'badge-met', label: '✓ Met' },
  missed: { cls: 'badge-missed', label: '✕ Missed' },
  today: { cls: 'badge-today', label: 'In progress' }
}

export function HistoryPage(): ReactNode {
  const toast = useToast()
  const [month, setMonth] = useState(isoToday().slice(0, 7))
  const [filter, setFilter] = useState<Filter>('all')
  const [editing, setEditing] = useState<HistoryRow | null>(null)
  const [deleting, setDeleting] = useState<HistoryRow | null>(null)
  const { from, to } = monthBounds(month)
  const history = useAsync(
    () => api.history(from, to, filter === 'all' ? undefined : filter),
    [from, to, filter]
  )
  const deleted = useAsync(() => api.deletedEntries(), [])

  const remove = async (row: HistoryRow): Promise<void> => {
    setDeleting(null)
    try {
      await api.deleteEntry(row.entry_date)
      toast(`Deleted ${formatDay(row.entry_date)}. You can restore it below for 30 days.`)
      await Promise.all([history.reload(), deleted.reload()])
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not delete.', 'error')
    }
  }

  const restore = async (day: string): Promise<void> => {
    try {
      await api.restoreEntry(day)
      toast(`Restored ${formatDay(day)}`)
      await Promise.all([history.reload(), deleted.reload()])
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not restore.', 'error')
    }
  }

  const rows = history.data?.rows ?? []

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>History</h1>
          <div className="muted">Every day since you started, newest first.</div>
        </div>
        <div className="row">
          <label className="sr-only" htmlFor="month">
            Month
          </label>
          <input
            id="month"
            className="input"
            type="month"
            value={month}
            max={isoToday().slice(0, 7)}
            onChange={(e) => e.target.value && setMonth(e.target.value)}
            style={{ width: 'auto' }}
          />
          <div className="segmented" role="group" aria-label="Filter days">
            {(['all', 'met', 'missed'] as Filter[]).map((f) => (
              <button key={f} aria-pressed={filter === f} onClick={() => setFilter(f)}>
                {f === 'all' ? 'All' : f === 'met' ? 'Met' : 'Missed'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {history.error ? (
        <ErrorPanel message={history.error} onRetry={history.reload} />
      ) : history.loading && !history.data ? (
        <Loading />
      ) : rows.length === 0 ? (
        <EmptyState title="No days to show">
          {filter === 'all'
            ? 'Nothing was tracked in this month. Pick another month.'
            : 'Try another filter.'}
        </EmptyState>
      ) : (
        <ul className="card list" style={{ padding: 0 }}>
          {rows.map((r) => (
            <li key={r.entry_date} className={`history-row ${r.exists ? '' : 'empty'}`}>
              <div>
                <strong>{formatDay(r.entry_date)}</strong>
              </div>
              <div>
                <span className={`badge ${BADGE[r.status].cls}`}>{BADGE[r.status].label}</span>
              </div>
              <div className="hide-sm small">
                {r.exists ? (
                  <>
                    <span className="num">
                      {r.pomodoros} pomodoros ({formatHours(r.hours)})
                    </span>
                    <div className="muted">
                      {r.opportunity_titles.length
                        ? r.opportunity_titles.join(' · ')
                        : 'No opportunity'}
                    </div>
                  </>
                ) : (
                  <span className="muted">
                    {r.status === 'today' ? 'Not started yet' : 'No check-in'}
                  </span>
                )}
              </div>
              <div className="hide-sm num">{r.weight_kg != null ? `${r.weight_kg} kg` : '—'}</div>
              <div className="row" style={{ justifyContent: 'flex-end' }}>
                {r.exists && (
                  <>
                    <button
                      className="btn"
                      onClick={() =>
                        r.entry_date === isoToday() ? navigate('/today') : setEditing(r)
                      }
                    >
                      Edit
                    </button>
                    <button
                      className="btn btn-danger"
                      onClick={() => setDeleting(r)}
                      aria-label={`Delete ${r.entry_date}`}
                    >
                      Delete
                    </button>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {deleted.data && deleted.data.length > 0 && (
        <section className="card" style={{ marginTop: 24 }}>
          <h2>Recently deleted</h2>
          <p className="muted small">Deleted days can be restored for 30 days.</p>
          <ul className="list stack">
            {deleted.data.map((d) => (
              <li key={d.entry_date} className="row spread">
                <span>
                  <strong>{formatDay(d.entry_date)}</strong>
                  <span className="muted small">
                    {' '}
                    · restorable until {formatDay(d.restorable_until)}
                  </span>
                </span>
                <button className="btn" onClick={() => void restore(d.entry_date)}>
                  Restore
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {editing && (
        <EditDay
          row={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            toast(`Saved ${formatDay(editing.entry_date)}`)
            void history.reload()
          }}
        />
      )}
      {deleting && (
        <ConfirmDialog
          title={`Delete ${formatDay(deleting.entry_date)}?`}
          message="The check-in and its opportunities will move to Recently deleted. You can restore them for 30 days."
          confirmLabel="Delete"
          danger
          onCancel={() => setDeleting(null)}
          onConfirm={() => void remove(deleting)}
        />
      )}
    </div>
  )
}

function EditDay({
  row,
  onClose,
  onSaved
}: {
  row: HistoryRow
  onClose: () => void
  onSaved: () => void
}): ReactNode {
  const [pomodoros, setPomodoros] = useState(String(row.pomodoros))
  const [weight, setWeight] = useState(row.weight_kg != null ? String(row.weight_kg) : '')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const pomError = validatePomodoros(pomodoros)
  const weightError = validateWeight(weight)

  const save = async (): Promise<void> => {
    setSaving(true)
    setError(null)
    try {
      await api.updateEntry(row.entry_date, {
        pomodoros: Number(pomodoros),
        weight_kg: parseWeight(weight)
      })
      onSaved()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      title={`Edit ${formatDay(row.entry_date)}`}
      onClose={onClose}
      actions={
        <>
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn btn-primary"
            disabled={Boolean(pomError || weightError) || saving}
            onClick={() => void save()}
          >
            {saving ? 'Saving…' : 'Save changes'}
          </button>
        </>
      }
    >
      <div className="stack">
        <Field label="Pomodoros" error={pomError}>
          {(p) => (
            <input
              {...p}
              className="input num"
              inputMode="numeric"
              value={pomodoros}
              onChange={(e) => setPomodoros(e.target.value)}
            />
          )}
        </Field>
        <Field
          label="Weight in kg"
          error={weightError}
          hint="Leave empty if you didn't weigh in that day."
        >
          {(p) => (
            <input
              {...p}
              className="input num"
              inputMode="decimal"
              value={weight}
              onChange={(e) => setWeight(e.target.value)}
            />
          )}
        </Field>
        <p className="muted small">
          To change that day&apos;s opportunities, use the{' '}
          <a href="#/opportunities">Opportunities</a> page.
        </p>
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
      </div>
    </Modal>
  )
}
