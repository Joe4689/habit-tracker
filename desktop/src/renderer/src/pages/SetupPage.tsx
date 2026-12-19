import { useState, type ReactNode } from 'react'
import { api } from '../api/client'
import type { Theme } from '../api/types'
import { Field } from '../components/Field'
import { ThemePicker } from '../components/ThemePicker'
import { isoToday } from '../lib/format'
import { applyTheme } from '../lib/theme'
import { MESSAGES } from '../lib/validation'

export function SetupPage({ onDone }: { onDone: () => void }): ReactNode {
  const today = isoToday()
  const [startDate, setStartDate] = useState(today)
  const [theme, setTheme] = useState<Theme>('dark')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const dateError = !startDate
    ? 'Pick a start date.'
    : startDate > today
      ? MESSAGES.start_date
      : null

  const start = async (): Promise<void> => {
    setSaving(true)
    setError(null)
    try {
      await api.setup(startDate, theme)
      onDone()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save. Please try again.')
      setSaving(false)
    }
  }

  return (
    <main className="center-screen">
      <div className="card center-card stack">
        <div>
          <h1>Welcome to Thinker</h1>
          <p className="muted" style={{ marginTop: 8 }}>
            Each day, Thinker asks three things: your AI pomodoros, one new opportunity, and your
            weight. At 10 PM it reminds you if something is missing.
          </p>
        </div>
        <Field
          label="When should tracking start?"
          error={dateError}
          hint="Usually today. Streaks count from this date."
        >
          {(p) => (
            <input
              {...p}
              className="input"
              type="date"
              max={today}
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          )}
        </Field>
        <div className="field">
          <span className="label">Theme</span>
          <ThemePicker
            value={theme}
            onChange={(t) => {
              setTheme(t)
              applyTheme(t)
            }}
          />
        </div>
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
        <button
          className="btn btn-primary btn-lg"
          disabled={Boolean(dateError) || saving}
          onClick={() => void start()}
        >
          {saving ? 'Starting…' : 'Start tracking'}
        </button>
      </div>
    </main>
  )
}
