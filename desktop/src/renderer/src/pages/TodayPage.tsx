import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { api, ApiError } from '../api/client'
import type { OpportunityInput, Today } from '../api/types'
import { ErrorPanel, Loading } from '../components/Feedback'
import { Field } from '../components/Field'
import { ConfirmDialog } from '../components/Modal'
import { EMPTY_OPPORTUNITY, FIELD_LABELS, OpportunityForm } from '../components/OpportunityForm'
import { ProgressRing } from '../components/ProgressRing'
import { DeadlineChip, StatusChip } from '../components/StatusChip'
import { useToast } from '../components/Toast'
import { clearDraft, loadDraft, saveDraft } from '../lib/drafts'
import { formatDay, formatHours, formatLongDay, isoToday, plural } from '../lib/format'
import {
  isBlankOpportunity,
  parseWeight,
  validateOpportunity,
  validateWeight
} from '../lib/validation'

interface Draft {
  weight: string
  opportunity: OpportunityInput
}

const WEIGHT_WARNING_KG = 5

function missingText(today: Today): string {
  const parts = today.entry.minimum.missing.map((m) => {
    if (m === 'pomodoros') {
      const left = today.entry.minimum.pomodoros_required - today.entry.pomodoros
      return plural(left, 'more pomodoro')
    }
    return m === 'opportunity' ? 'one opportunity' : 'your weight'
  })
  return parts.join(', ')
}

export function TodayPage(): ReactNode {
  const toast = useToast()
  const [data, setData] = useState<Today | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [weight, setWeight] = useState('')
  const [opp, setOpp] = useState<OpportunityInput>(EMPTY_OPPORTUNITY)
  const [showOppForm, setShowOppForm] = useState(false)
  const [saving, setSaving] = useState(false)
  const [confirmWeight, setConfirmWeight] = useState<string | null>(null)
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({})
  const pomodoroQueue = useRef<Promise<unknown>>(Promise.resolve())

  const day = data?.entry.entry_date ?? isoToday()
  const draftKey = `today.${day}`

  const load = useCallback(async () => {
    try {
      setLoadError(null)
      const today = await api.today()
      setData(today)
      const draft = loadDraft<Draft>(`today.${today.entry.entry_date}`)
      setWeight(
        draft?.weight ?? (today.entry.weight_kg != null ? String(today.entry.weight_kg) : '')
      )
      setOpp(draft?.opportunity ?? EMPTY_OPPORTUNITY)
      setShowOppForm(
        today.entry.opportunities.length === 0 ||
          Boolean(draft && !isBlankOpportunity(draft.opportunity))
      )
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : String(e))
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  // If the app stays open past midnight, switch to the new day.
  useEffect(() => {
    const timer = setInterval(() => {
      if (data && data.entry.entry_date !== isoToday()) void load()
    }, 60_000)
    return () => clearInterval(timer)
  }, [data, load])

  // Keep unsaved input safe across crashes and restarts.
  useEffect(() => {
    if (!data) return
    const savedWeight = data.entry.weight_kg != null ? String(data.entry.weight_kg) : ''
    if (weight === savedWeight && isBlankOpportunity(opp)) clearDraft(draftKey)
    else saveDraft(draftKey, { weight, opportunity: opp } satisfies Draft)
  }, [weight, opp, data, draftKey])

  const weightError = validateWeight(weight)
  const parsedWeight = weightError ? null : parseWeight(weight)
  const weightDirty = data !== null && !weightError && parsedWeight !== data.entry.weight_kg
  const oppFilled = !isBlankOpportunity(opp)
  const oppErrors = useMemo(() => validateOpportunity(opp, day), [opp, day])
  const oppValid = Object.keys(oppErrors).length === 0
  const canSave = !saving && (weightDirty || oppFilled) && !weightError && (!oppFilled || oppValid)

  const changePomodoros = (delta: 1 | -1): void => {
    if (!data) return
    const next = data.entry.pomodoros + delta
    if (next < 0) return
    // Update the screen at once; the server confirms in the background, in order.
    setData({ ...data, entry: { ...data.entry, pomodoros: next, hours: next / 2 } })
    pomodoroQueue.current = pomodoroQueue.current.then(async () => {
      try {
        const res = delta === 1 ? await api.addPomodoro() : await api.saveToday({ pomodoros: next })
        setData((current) => (current ? { ...current, entry: res.entry } : res))
      } catch (e) {
        toast(e instanceof Error ? e.message : 'Could not update pomodoros.', 'error')
        void load()
      }
    })
  }

  const save = async (skipWeightCheck = false): Promise<void> => {
    if (!data || !canSave) return
    const reference = data.entry.weight_kg ?? data.last_weight_kg
    if (
      !skipWeightCheck &&
      weightDirty &&
      parsedWeight != null &&
      reference != null &&
      Math.abs(parsedWeight - reference) > WEIGHT_WARNING_KG
    ) {
      setConfirmWeight(
        `${parsedWeight} kg is ${Math.abs(parsedWeight - reference).toFixed(2)} kg different from your last entry (${reference} kg).`
      )
      return
    }
    setSaving(true)
    setServerErrors({})
    try {
      let latest = data
      if (weightDirty) {
        // Let pending +1/-1 taps finish first, then save with the server's current count.
        await pomodoroQueue.current
        const fresh = await api.today()
        latest = await api.saveToday({ pomodoros: fresh.entry.pomodoros, weight_kg: parsedWeight })
      }
      if (oppFilled) {
        await api.addOpportunity(opp)
        latest = await api.today()
      }
      setData(latest)
      setOpp(EMPTY_OPPORTUNITY)
      setShowOppForm(false)
      clearDraft(draftKey)
      toast(
        latest.entry.minimum.met
          ? `Saved for ${formatDay(latest.entry.entry_date)}. Today's minimum is met!`
          : `Saved for ${formatDay(latest.entry.entry_date)}`
      )
    } catch (e) {
      if (e instanceof ApiError && Object.keys(e.fields).length) setServerErrors(e.fields)
      toast(e instanceof Error ? e.message : 'Could not save. Please try again.', 'error')
    } finally {
      setSaving(false)
    }
  }

  if (loadError) return <ErrorPanel message={loadError} onRetry={load} />
  if (!data) return <Loading />

  const { entry } = data
  const met = entry.minimum.met
  const incompleteFields = oppFilled
    ? (Object.keys(oppErrors) as (keyof OpportunityInput)[]).map((k) => FIELD_LABELS[k])
    : []

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Today</h1>
          <div className="muted">{formatLongDay(entry.entry_date)}</div>
        </div>
      </div>

      <section className={`card progress-card ${met ? 'met' : ''}`} aria-live="polite">
        <ProgressRing done={entry.minimum.done} total={entry.minimum.total} met={met} />
        <div>
          <h2 style={{ marginBottom: 4 }}>
            {met
              ? "Today's minimum is met"
              : `${entry.minimum.done} of ${entry.minimum.total} done`}
          </h2>
          <div className={met ? 'check' : 'muted'}>
            {met ? '✓ Nice work. You can still add more.' : `Still to do: ${missingText(data)}.`}
          </div>
        </div>
      </section>

      <div className="grid grid-2" style={{ marginTop: 16 }}>
        <section className="card" aria-labelledby="pomo-title">
          <h2 id="pomo-title">Pomodoros</h2>
          <p className="muted small">AI work sessions of 30 minutes. Saved as soon as you tap.</p>
          <div className="counter">
            <button
              className="btn btn-icon"
              onClick={() => changePomodoros(-1)}
              disabled={entry.pomodoros === 0}
              aria-label="Remove one pomodoro"
            >
              −
            </button>
            <span
              className="counter-value num"
              aria-live="polite"
              aria-label={`${entry.pomodoros} pomodoros`}
            >
              {entry.pomodoros}
            </span>
            <button
              className="btn btn-icon btn-primary"
              onClick={() => changePomodoros(1)}
              aria-label="Add one pomodoro"
            >
              +1
            </button>
          </div>
          <p className="muted num" style={{ marginTop: 8 }}>
            {formatHours(entry.hours)} of focus
            {entry.pomodoros >= entry.minimum.pomodoros_required ? (
              <span className="check"> · ✓ minimum reached</span>
            ) : (
              ` · goal ${entry.minimum.pomodoros_required}`
            )}
          </p>
        </section>

        <section className="card" aria-labelledby="weight-title">
          <h2 id="weight-title">Weight</h2>
          <Field
            label="Weight in kg"
            error={weightError ?? serverErrors['weight_kg']}
            hint={
              data.last_weight_kg != null ? `Last entry: ${data.last_weight_kg} kg` : 'e.g. 82.45'
            }
          >
            {(p) => (
              <input
                {...p}
                className="input num"
                inputMode="decimal"
                placeholder="82.45"
                value={weight}
                onChange={(e) => setWeight(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && void save()}
                style={{ fontSize: 22, maxWidth: 200 }}
              />
            )}
          </Field>
          {entry.weight_kg != null && !weightDirty && (
            <p className="check small" style={{ marginTop: 8 }}>
              ✓ Saved
            </p>
          )}
        </section>
      </div>

      <section className="card" style={{ marginTop: 16 }} aria-labelledby="opp-title">
        <div className="row spread">
          <h2 id="opp-title">Today&apos;s opportunity</h2>
          {entry.opportunities.length > 0 && !showOppForm && (
            <button className="btn" onClick={() => setShowOppForm(true)}>
              + Add another
            </button>
          )}
        </div>

        {entry.opportunities.length > 0 && (
          <ul className="list stack" style={{ marginBottom: showOppForm ? 24 : 0 }}>
            {entry.opportunities.map((o) => (
              <li key={o.id} className="opp-item">
                <div className="row spread">
                  <strong>{o.title}</strong>
                  <span className="row">
                    <DeadlineChip days={o.days_left} status={o.status} />
                    <StatusChip status={o.status} />
                  </span>
                </div>
                <a className="small" href={`#/opportunities?id=${o.id}`}>
                  View or edit
                </a>
              </li>
            ))}
          </ul>
        )}

        {showOppForm && (
          <>
            {entry.opportunities.length === 0 && (
              <p className="muted small">
                What new opportunity did you find today? All fields are needed.
              </p>
            )}
            <OpportunityForm
              value={opp}
              errors={{ ...oppErrors, ...serverErrors }}
              minDeadline={day}
              onChange={setOpp}
            />
            {entry.opportunities.length > 0 && (
              <button
                className="btn btn-ghost"
                style={{ marginTop: 8 }}
                onClick={() => {
                  setOpp(EMPTY_OPPORTUNITY)
                  setShowOppForm(false)
                }}
              >
                Cancel
              </button>
            )}
          </>
        )}
      </section>

      <div className="sticky-actions">
        <span className="muted small" style={{ marginRight: 'auto' }}>
          {incompleteFields.length > 0
            ? `To save the opportunity, complete: ${incompleteFields.join(', ')}.`
            : weightDirty || oppFilled
              ? 'You have unsaved changes.'
              : 'Everything is saved.'}
        </span>
        <button className="btn btn-primary btn-lg" disabled={!canSave} onClick={() => void save()}>
          {saving ? 'Saving…' : 'Save check-in'}
        </button>
      </div>

      {confirmWeight && (
        <ConfirmDialog
          title="Is that weight right?"
          message={confirmWeight}
          confirmLabel="Yes, save it"
          onCancel={() => setConfirmWeight(null)}
          onConfirm={() => {
            setConfirmWeight(null)
            void save(true)
          }}
        />
      )}
    </div>
  )
}
