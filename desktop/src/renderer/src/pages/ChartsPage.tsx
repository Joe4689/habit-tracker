import { useMemo, useState, type ReactNode } from 'react'
import { api } from '../api/client'
import type { Range } from '../api/types'
import { ChartCanvas } from '../charts/ChartCanvas'
import { pomodoroChart, weightChart } from '../charts/configs'
import { ErrorPanel, Loading } from '../components/Feedback'
import { formatHours, plural } from '../lib/format'
import { useAsync } from '../lib/useAsync'

const RANGES: { value: Range; label: string }[] = [
  { value: '7d', label: '7 days' },
  { value: '30d', label: '30 days' },
  { value: '90d', label: '90 days' },
  { value: 'all', label: 'All' }
]

export function ChartsPage(): ReactNode {
  const [range, setRange] = useState<Range>('30d')
  const stats = useAsync(async () => {
    const [summary, weight, pomodoros] = await Promise.all([
      api.summary(range),
      api.weightSeries(range),
      api.pomodoroSeries(range)
    ])
    return { summary, weight, pomodoros }
  }, [range])
  const weightConfig = useMemo(
    () => (stats.data ? weightChart(stats.data.weight.points) : null),
    [stats.data]
  )
  const pomodoroConfig = useMemo(
    () =>
      stats.data ? pomodoroChart(stats.data.pomodoros.points, stats.data.pomodoros.minimum) : null,
    [stats.data]
  )

  const s = stats.data?.summary
  const hasWeight = stats.data?.weight.points.some((p) => p.weight_kg != null)

  return (
    <div className="page">
      <div className="page-header">
        <h1>Charts</h1>
        <div className="segmented" role="group" aria-label="Date range">
          {RANGES.map((r) => (
            <button
              key={r.value}
              aria-pressed={range === r.value}
              onClick={() => setRange(r.value)}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {stats.error ? (
        <ErrorPanel message={stats.error} onRetry={stats.reload} />
      ) : !s || !weightConfig || !pomodoroConfig ? (
        <Loading />
      ) : (
        <>
          <div className="grid grid-3">
            <div className="card stat">
              <span className="label">Current streak</span>
              <span
                className="stat-value num"
                style={{ color: s.current_streak ? 'var(--success)' : undefined }}
              >
                {plural(s.current_streak, 'day')}
              </span>
            </div>
            <div className="card stat">
              <span className="label">Longest streak</span>
              <span className="stat-value num">{plural(s.longest_streak, 'day')}</span>
            </div>
            <div className="card stat">
              <span className="label">Minimum met</span>
              <span className="stat-value num">
                {s.days_met} / {s.days_counted}
              </span>
              <span className="muted small">days in this range</span>
            </div>
            <div className="card stat">
              <span className="label">Focus time</span>
              <span className="stat-value num">{formatHours(s.total_hours)}</span>
              <span className="muted small">{plural(s.total_pomodoros, 'pomodoro')}</span>
            </div>
          </div>

          <section className="card" style={{ marginTop: 16 }}>
            <h2>Weight trend</h2>
            {hasWeight ? (
              <ChartCanvas
                config={weightConfig}
                label="Weight per day with a 7-day moving average"
              />
            ) : (
              <p className="muted">
                No weight entries in this range yet. Add today&apos;s weight on the Today page.
              </p>
            )}
          </section>

          <section className="card">
            <h2>Pomodoros per day</h2>
            <ChartCanvas
              config={pomodoroConfig}
              label="Pomodoros per day with the daily minimum line"
            />
          </section>
        </>
      )}
    </div>
  )
}
