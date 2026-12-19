import { useEffect, useRef, useState, type ReactNode } from 'react'
import { api } from '../api/client'
import type { Settings } from '../api/types'
import { ErrorPanel, Loading } from '../components/Feedback'
import { Field } from '../components/Field'
import { ConfirmDialog } from '../components/Modal'
import { ThemePicker } from '../components/ThemePicker'
import { useToast } from '../components/Toast'
import { UpdatesCard } from '../components/UpdatesCard'
import { formatDay, isoToday } from '../lib/format'
import { preview, SOUNDS } from '../lib/sound'
import { applyTheme } from '../lib/theme'
import { useAsync } from '../lib/useAsync'
import { MESSAGES } from '../lib/validation'

export function SettingsPage({ onRestored }: { onRestored: () => void }): ReactNode {
  const toast = useToast()
  const settings = useAsync(() => api.settings(), [])
  const backups = useAsync(() => api.backups(), [])
  const [restoring, setRestoring] = useState<string | null>(null)
  const [backingUp, setBackingUp] = useState(false)
  const [startError, setStartError] = useState<string | null>(null)
  const stopPreview = useRef<() => void>(() => {})
  const volumeTimer = useRef<ReturnType<typeof setTimeout>>(undefined)

  useEffect(() => () => stopPreview.current(), [])

  const update = async (patch: Partial<Settings>, message = 'Settings saved'): Promise<void> => {
    if (!settings.data) return
    const previous = settings.data
    settings.setData({ ...previous, ...patch }) // Show the change at once.
    try {
      settings.setData(await api.updateSettings(patch))
      toast(message)
    } catch (e) {
      settings.setData(previous)
      if (patch.theme) applyTheme(previous.theme)
      toast(e instanceof Error ? e.message : 'Could not save the setting.', 'error')
    }
  }

  const backupNow = async (): Promise<void> => {
    setBackingUp(true)
    try {
      await api.backupNow()
      toast('Backup created')
      await backups.reload()
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Backup failed.', 'error')
    } finally {
      setBackingUp(false)
    }
  }

  const restore = async (name: string): Promise<void> => {
    setRestoring(null)
    try {
      await api.restoreBackup(name)
      toast('Backup restored. Your previous data was saved as a backup too.')
      onRestored()
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Restore failed.', 'error')
    }
  }

  if (settings.error) return <ErrorPanel message={settings.error} onRetry={settings.reload} />
  if (!settings.data) return <Loading />
  const s = settings.data

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1>Settings</h1>
          <div className="muted">Changes save automatically.</div>
        </div>
      </div>

      <section className="card">
        <h2>Theme</h2>
        <ThemePicker
          value={s.theme}
          onChange={(theme) => {
            applyTheme(theme)
            void update({ theme }, 'Theme changed')
          }}
        />
      </section>

      <section className="card">
        <h2>Reminders and alarm</h2>
        <div className="grid grid-2">
          <Field
            label="Daily reminder time"
            hint="You get a reminder at this time if today's minimum isn't met yet."
          >
            {(p) => (
              <input
                {...p}
                className="input"
                type="time"
                value={s.reminder_time}
                onChange={(e) => e.target.value && void update({ reminder_time: e.target.value })}
              />
            )}
          </Field>
          <Field label="Alarm sound" hint={`Plays at ${s.alarm_time} if the minimum isn't met.`}>
            {(p) => (
              <div className="row" style={{ flexWrap: 'nowrap' }}>
                <select
                  {...p}
                  className="select"
                  value={s.alarm_sound}
                  onChange={(e) =>
                    void update({ alarm_sound: e.target.value as Settings['alarm_sound'] })
                  }
                >
                  {SOUNDS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
                <button
                  className="btn"
                  type="button"
                  onClick={() => {
                    stopPreview.current()
                    stopPreview.current = preview(s.alarm_sound, s.alarm_volume)
                  }}
                >
                  ▶ Play
                </button>
              </div>
            )}
          </Field>
        </div>
        <div style={{ marginTop: 16 }}>
          <Field label={`Alarm volume: ${s.alarm_volume}%`}>
            {(p) => (
              <input
                {...p}
                type="range"
                min={0}
                max={100}
                step={5}
                value={s.alarm_volume}
                onChange={(e) => {
                  const alarm_volume = Number(e.target.value)
                  settings.setData({ ...s, alarm_volume })
                  clearTimeout(volumeTimer.current)
                  volumeTimer.current = setTimeout(
                    () => void update({ alarm_volume }, 'Volume saved'),
                    400
                  )
                }}
              />
            )}
          </Field>
        </div>
      </section>

      <section className="card">
        <h2>Tracking</h2>
        <div className="grid grid-2">
          <Field
            label="Tracking start date"
            error={startError}
            hint="Streaks and missed days count from this date. Changing it never deletes check-ins."
          >
            {(p) => (
              <input
                {...p}
                className="input"
                type="date"
                max={isoToday()}
                value={s.start_date ?? ''}
                onChange={(e) => {
                  const value = e.target.value
                  if (!value) return
                  if (value > isoToday()) {
                    setStartError(MESSAGES.start_date)
                    return
                  }
                  setStartError(null)
                  void update({ start_date: value }, `Tracking now starts on ${formatDay(value)}`)
                }}
              />
            )}
          </Field>
          <div className="field">
            <span className="label">Start with Windows</span>
            <label className="switch">
              <input
                type="checkbox"
                checked={s.autostart}
                onChange={(e) => {
                  const autostart = e.target.checked
                  void window.thinker?.setAutostart(autostart)
                  void update(
                    { autostart },
                    autostart ? 'Thinker will start with Windows' : 'Autostart turned off'
                  )
                }}
              />
              <span>Open Thinker in the tray when Windows starts, so reminders always work.</span>
            </label>
          </div>
        </div>
      </section>

      <section className="card">
        <div className="row spread">
          <h2>Backups</h2>
          <button className="btn btn-primary" onClick={() => void backupNow()} disabled={backingUp}>
            {backingUp ? 'Backing up…' : 'Back up now'}
          </button>
        </div>
        <p className="muted small">
          A backup is made automatically every day. The newest 14 are kept.
        </p>
        {backups.loading && !backups.data ? (
          <Loading />
        ) : !backups.data?.length ? (
          <p className="muted">No backups yet.</p>
        ) : (
          <ul className="list">
            {backups.data.map((b) => (
              <li
                key={b.name}
                className="row spread"
                style={{ padding: '8px 0', borderBottom: '1px solid var(--border)' }}
              >
                <span>
                  {new Date(b.created_at).toLocaleString()}
                  <span className="muted small">
                    {' '}
                    ·{' '}
                    {b.name.includes('daily')
                      ? 'automatic'
                      : b.name.includes('pre-')
                        ? 'safety copy'
                        : 'manual'}{' '}
                    · {Math.max(1, Math.round(b.size_bytes / 1024))} KB
                  </span>
                </span>
                <button className="btn" onClick={() => setRestoring(b.name)}>
                  Restore
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <UpdatesCard />

      {restoring && (
        <ConfirmDialog
          title="Restore this backup?"
          message="Your current data will be replaced by this backup. A copy of the current data is saved first, so you can undo this from the backup list."
          confirmLabel="Restore"
          danger
          onCancel={() => setRestoring(null)}
          onConfirm={() => void restore(restoring)}
        />
      )}
    </div>
  )
}
