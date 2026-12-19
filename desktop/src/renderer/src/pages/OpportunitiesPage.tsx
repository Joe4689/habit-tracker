import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { api, ApiError } from '../api/client'
import type { Opportunity, OpportunityInput, OpportunityStatus } from '../api/types'
import { EmptyState, ErrorPanel, Loading } from '../components/Feedback'
import { ConfirmDialog, Modal } from '../components/Modal'
import { OpportunityForm } from '../components/OpportunityForm'
import { DeadlineChip, StatusChip } from '../components/StatusChip'
import { useToast } from '../components/Toast'
import { formatDay, isoToday } from '../lib/format'
import type { Route } from '../lib/router'
import { useAsync } from '../lib/useAsync'
import { validateOpportunity } from '../lib/validation'

const FILTERS: (OpportunityStatus | 'All')[] = ['All', 'Open', 'Applied', 'Done', 'Dropped']
const PAGE_SIZE = 30

async function openLink(url: string): Promise<void> {
  if (window.thinker) await window.thinker.openExternal(url)
  else window.open(url, '_blank', 'noopener')
}

export function OpportunitiesPage({ route }: { route: Route }): ReactNode {
  const toast = useToast()
  const focusId = Number(route.query.get('id')) || null
  const [filter, setFilter] = useState<OpportunityStatus | 'All'>('All')
  const [limit, setLimit] = useState(PAGE_SIZE)
  const [expanded, setExpanded] = useState<number | null>(focusId)
  const [editing, setEditing] = useState<Opportunity | null>(null)
  const [deleting, setDeleting] = useState<Opportunity | null>(null)
  const list = useAsync(() => api.opportunities(filter === 'All' ? undefined : filter), [filter])

  useEffect(() => {
    if (!focusId || !list.data) return
    setExpanded(focusId)
    document.getElementById(`opp-${focusId}`)?.scrollIntoView({ block: 'center' })
  }, [focusId, list.data])

  const changeStatus = async (o: Opportunity, status: OpportunityStatus): Promise<void> => {
    try {
      await api.updateOpportunity(o.id, { status })
      toast(`Marked "${o.title}" as ${status}`)
      await list.reload()
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not change the status.', 'error')
    }
  }

  const remove = async (o: Opportunity): Promise<void> => {
    setDeleting(null)
    try {
      await api.deleteOpportunity(o.id)
      toast(`Deleted "${o.title}"`)
      await list.reload()
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not delete.', 'error')
    }
  }

  const items = list.data ?? []

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Opportunities</h1>
          <div className="muted">Sorted by nearest deadline.</div>
        </div>
        <div className="segmented" role="group" aria-label="Filter by status">
          {FILTERS.map((f) => (
            <button
              key={f}
              aria-pressed={filter === f}
              onClick={() => {
                setFilter(f)
                setLimit(PAGE_SIZE)
              }}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      {list.error ? (
        <ErrorPanel message={list.error} onRetry={list.reload} />
      ) : list.loading && !list.data ? (
        <Loading />
      ) : items.length === 0 ? (
        <EmptyState
          title={
            filter === 'All' ? 'No opportunities yet' : `No ${filter.toLowerCase()} opportunities`
          }
        >
          {filter === 'All' ? (
            <>
              Add your first one on the <a href="#/today">Today</a> page.
            </>
          ) : (
            'Try another filter.'
          )}
        </EmptyState>
      ) : (
        <ul className="list stack">
          {items.slice(0, limit).map((o) => (
            <li
              key={o.id}
              id={`opp-${o.id}`}
              className={`card ${o.id === focusId ? 'opp-item highlight' : ''}`}
            >
              <div className="row spread">
                <button
                  className="btn btn-ghost"
                  style={{ padding: 0, minHeight: 32, fontSize: 16 }}
                  aria-expanded={expanded === o.id}
                  onClick={() => setExpanded(expanded === o.id ? null : o.id)}
                >
                  {expanded === o.id ? '▾' : '▸'} {o.title}
                </button>
                <span className="row">
                  <DeadlineChip days={o.days_left} status={o.status} />
                  <StatusChip status={o.status} />
                </span>
              </div>
              <div className="muted small">
                Deadline {formatDay(o.deadline)} · added {formatDay(o.entry_date)}
              </div>
              {expanded === o.id && (
                <div className="stack" style={{ marginTop: 16 }}>
                  <div>
                    <div className="label">What is it?</div>
                    <div className="opp-note">{o.note}</div>
                  </div>
                  <div>
                    <div className="label">Conditions or requirements</div>
                    <div className="opp-note">{o.conditions}</div>
                  </div>
                  <div className="row">
                    <button className="btn" onClick={() => void openLink(o.link)}>
                      Open link ↗
                    </button>
                    <label className="row small">
                      <span className="label">Status</span>
                      <select
                        className="select"
                        style={{ width: 'auto' }}
                        value={o.status}
                        onChange={(e) => void changeStatus(o, e.target.value as OpportunityStatus)}
                      >
                        {FILTERS.slice(1).map((s) => (
                          <option key={s}>{s}</option>
                        ))}
                      </select>
                    </label>
                    <span style={{ marginLeft: 'auto' }} />
                    <button className="btn" onClick={() => setEditing(o)}>
                      Edit
                    </button>
                    <button className="btn btn-danger" onClick={() => setDeleting(o)}>
                      Delete
                    </button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {items.length > limit && (
        <div style={{ textAlign: 'center', marginTop: 16 }}>
          <button className="btn" onClick={() => setLimit(limit + PAGE_SIZE)}>
            Show more ({items.length - limit} left)
          </button>
        </div>
      )}

      {editing && (
        <EditOpportunity
          opportunity={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            toast('Opportunity saved')
            void list.reload()
          }}
        />
      )}
      {deleting && (
        <ConfirmDialog
          title="Delete this opportunity?"
          message={`"${deleting.title}" will be removed and its reminders stop. This can't be undone.`}
          confirmLabel="Delete"
          danger
          onCancel={() => setDeleting(null)}
          onConfirm={() => void remove(deleting)}
        />
      )}
    </div>
  )
}

function EditOpportunity({
  opportunity,
  onClose,
  onSaved
}: {
  opportunity: Opportunity
  onClose: () => void
  onSaved: () => void
}): ReactNode {
  const [value, setValue] = useState<OpportunityInput>({
    title: opportunity.title,
    note: opportunity.note,
    conditions: opportunity.conditions,
    link: opportunity.link,
    deadline: opportunity.deadline,
    status: opportunity.status
  })
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const today = isoToday()
  // Old entries may keep a past deadline; today's must stay today or later.
  const minDeadline =
    opportunity.entry_date < today || value.deadline === opportunity.deadline ? null : today
  const errors = useMemo(() => validateOpportunity(value, minDeadline), [value, minDeadline])
  const valid = Object.keys(errors).length === 0

  const save = async (): Promise<void> => {
    setSaving(true)
    try {
      await api.updateOpportunity(opportunity.id, value)
      onSaved()
    } catch (e) {
      if (e instanceof ApiError) setServerErrors(e.fields)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      title="Edit opportunity"
      onClose={onClose}
      actions={
        <>
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn btn-primary"
            disabled={!valid || saving}
            onClick={() => void save()}
          >
            {saving ? 'Saving…' : 'Save changes'}
          </button>
        </>
      }
    >
      <OpportunityForm
        value={value}
        errors={{ ...errors, ...serverErrors }}
        showAllErrors
        minDeadline={minDeadline ?? undefined}
        showStatus
        onChange={setValue}
      />
    </Modal>
  )
}
