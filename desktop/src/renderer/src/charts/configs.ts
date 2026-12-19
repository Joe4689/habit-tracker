import type { ChartConfiguration } from 'chart.js'
import type { PomodoroPoint, WeightPoint } from '../api/types'
import { formatDay } from '../lib/format'
import { cssVar } from '../lib/theme'

function baseOptions(): ChartConfiguration['options'] {
  const text = cssVar('--text-secondary')
  const grid = cssVar('--border')
  return {
    responsive: true,
    maintainAspectRatio: false,
    animation: { duration: 150 },
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: { labels: { color: text, font: { family: 'Inter', size: 13 }, boxWidth: 12 } },
      tooltip: { titleFont: { family: 'Inter' }, bodyFont: { family: 'Inter' } }
    },
    scales: {
      x: { ticks: { color: text, maxRotation: 0, autoSkipPadding: 16 }, grid: { display: false } },
      y: { ticks: { color: text }, grid: { color: grid } }
    }
  }
}

export function weightChart(points: WeightPoint[]): ChartConfiguration {
  const accent = cssVar('--accent')
  return {
    type: 'line',
    data: {
      labels: points.map((p) => formatDay(p.entry_date)),
      datasets: [
        {
          label: 'Weight (kg)',
          data: points.map((p) => p.weight_kg),
          borderColor: cssVar('--text-secondary'),
          backgroundColor: cssVar('--text-secondary'),
          pointRadius: 3,
          borderWidth: 1,
          spanGaps: true
        },
        {
          label: '7-day average',
          data: points.map((p) => p.moving_avg_7d),
          borderColor: accent,
          backgroundColor: accent,
          pointRadius: 0,
          borderWidth: 3,
          tension: 0.3,
          spanGaps: true
        }
      ]
    },
    options: baseOptions()
  }
}

export function pomodoroChart(points: PomodoroPoint[], minimum: number): ChartConfiguration {
  const options = baseOptions()
  if (options?.scales?.y)
    Object.assign(options.scales.y, {
      beginAtZero: true,
      ticks: { color: cssVar('--text-secondary'), precision: 0 }
    })
  return {
    type: 'bar',
    data: {
      labels: points.map((p) => formatDay(p.entry_date)),
      datasets: [
        {
          type: 'bar',
          label: 'Pomodoros',
          data: points.map((p) => p.pomodoros),
          backgroundColor: cssVar('--chart-secondary'),
          borderRadius: 4,
          order: 2
        },
        {
          type: 'line',
          label: `Daily minimum (${minimum})`,
          data: points.map(() => minimum),
          borderColor: cssVar('--text-primary'),
          borderDash: [6, 4],
          borderWidth: 2,
          pointRadius: 0,
          order: 1
        }
      ]
    },
    options
  } as ChartConfiguration
}
