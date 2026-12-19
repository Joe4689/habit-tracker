import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { AlarmInfo } from '../../../shared/ipc'
import { soundUrl } from '../lib/sound'

const RAMP_SECONDS = 20

/** Small always-on-top window shown at 10 PM when today's minimum isn't met. */
export function AlarmPage(): ReactNode {
  const [alarm, setAlarm] = useState<AlarmInfo | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const audio = useRef<HTMLAudioElement | null>(null)

  useEffect(() => {
    void window.thinker?.alarm.get().then(setAlarm)
  }, [])

  // Loop the chime, starting quietly and rising to the chosen volume.
  useEffect(() => {
    if (!alarm) return
    const target = Math.min(1, Math.max(0, alarm.volume / 100))
    const el = new Audio(soundUrl(alarm.sound))
    el.loop = true
    el.volume = target * 0.2
    audio.current = el
    void el.play().catch(() => {})
    const started = Date.now()
    const ramp = setInterval(() => {
      const t = Math.min(1, (Date.now() - started) / (RAMP_SECONDS * 1000))
      el.volume = target * (0.2 + 0.8 * t)
      if (t >= 1) clearInterval(ramp)
    }, 500)
    return () => {
      clearInterval(ramp)
      el.pause()
    }
  }, [alarm])

  const stopSound = (): void => audio.current?.pause()

  if (!alarm) {
    return (
      <main className="alarm">
        <p className="muted">No alarm right now.</p>
      </main>
    )
  }

  return (
    <main
      className="alarm"
      role="alertdialog"
      aria-labelledby="alarm-title"
      aria-describedby="alarm-missing"
    >
      <div className="row">
        <span className="badge badge-missed">
          <span aria-hidden="true">⏰</span> 10 PM check
        </span>
      </div>
      <h1 id="alarm-title" style={{ fontSize: 20 }}>
        {alarm.title}
      </h1>
      <div id="alarm-missing">
        <p className="muted">Still missing today:</p>
        <ul>
          {alarm.missing.map((m) => (
            <li key={m}>{m.charAt(0).toUpperCase() + m.slice(1)}</li>
          ))}
        </ul>
      </div>
      {message && (
        <p className="field-error" role="alert">
          {message}
        </p>
      )}
      <div className="alarm-actions">
        <button
          className="btn btn-primary btn-lg"
          autoFocus
          onClick={() => {
            stopSound()
            void window.thinker?.alarm.checkIn()
          }}
        >
          Check in now
        </button>
        <button
          className="btn"
          disabled={!alarm.canSnooze || busy}
          onClick={async () => {
            setBusy(true)
            const res = await window.thinker?.alarm.snooze()
            if (res && !res.ok) setMessage(res.message ?? 'Could not snooze.')
            setBusy(false)
          }}
        >
          {alarm.canSnooze
            ? `Snooze 15 min (${alarm.snoozesLeft} left)`
            : 'No snoozes left tonight'}
        </button>
      </div>
    </main>
  )
}
