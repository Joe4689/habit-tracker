import { useState, type ReactNode } from 'react'
import type { OpportunityInput, OpportunityStatus } from '../api/types'
import type { OpportunityErrors } from '../lib/validation'
import { Field } from './Field'

interface Props {
  value: OpportunityInput
  errors: OpportunityErrors
  /** Show every error, e.g. after a save attempt. Otherwise only filled or visited fields. */
  showAllErrors?: boolean
  minDeadline?: string
  showStatus?: boolean
  onChange: (value: OpportunityInput) => void
}

const STATUSES: OpportunityStatus[] = ['Open', 'Applied', 'Done', 'Dropped']

export const FIELD_LABELS: Record<keyof OpportunityInput, string> = {
  title: 'Title',
  note: 'What is it?',
  conditions: 'Conditions',
  link: 'Link',
  deadline: 'Deadline',
  status: 'Status'
}

/** The same fields are used to add an opportunity and to edit one. */
export function OpportunityForm({
  value,
  errors,
  showAllErrors,
  minDeadline,
  showStatus,
  onChange
}: Props): ReactNode {
  const [visited, setVisited] = useState<Set<string>>(new Set())
  const set = (key: keyof OpportunityInput) => (e: { target: { value: string } }) =>
    onChange({ ...value, [key]: e.target.value })
  const visit = (key: keyof OpportunityInput) => () => setVisited((v) => new Set(v).add(key))
  const err = (key: keyof OpportunityInput): string | null => {
    const shown = showAllErrors || visited.has(key) || Boolean(value[key])
    return shown ? (errors[key] ?? null) : null
  }

  return (
    <div className="stack">
      <Field
        label={FIELD_LABELS.title}
        error={err('title')}
        hint="A short name you'll recognise in lists and reminders."
      >
        {(p) => (
          <input
            {...p}
            className="input"
            value={value.title}
            onChange={set('title')}
            onBlur={visit('title')}
            maxLength={120}
          />
        )}
      </Field>
      <Field label={FIELD_LABELS.note} error={err('note')}>
        {(p) => (
          <textarea
            {...p}
            className="textarea"
            value={value.note}
            onChange={set('note')}
            onBlur={visit('note')}
            rows={4}
          />
        )}
      </Field>
      <Field label="Conditions or requirements" error={err('conditions')}>
        {(p) => (
          <textarea
            {...p}
            className="textarea"
            value={value.conditions}
            onChange={set('conditions')}
            onBlur={visit('conditions')}
            rows={3}
          />
        )}
      </Field>
      <div className="grid grid-2">
        <Field label={FIELD_LABELS.link} error={err('link')}>
          {(p) => (
            <input
              {...p}
              className="input"
              type="url"
              inputMode="url"
              placeholder="https://"
              value={value.link}
              onChange={set('link')}
              onBlur={visit('link')}
            />
          )}
        </Field>
        <Field label={FIELD_LABELS.deadline} error={err('deadline')}>
          {(p) => (
            <input
              {...p}
              className="input"
              type="date"
              min={minDeadline}
              value={value.deadline}
              onChange={set('deadline')}
              onBlur={visit('deadline')}
            />
          )}
        </Field>
      </div>
      {showStatus && (
        <Field label="Status">
          {(p) => (
            <select
              {...p}
              className="select"
              value={value.status ?? 'Open'}
              onChange={set('status')}
            >
              {STATUSES.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          )}
        </Field>
      )}
    </div>
  )
}

export const EMPTY_OPPORTUNITY: OpportunityInput = {
  title: '',
  note: '',
  conditions: '',
  link: '',
  deadline: ''
}
