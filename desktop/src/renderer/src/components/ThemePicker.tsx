import type { ReactNode } from 'react'
import type { Theme } from '../api/types'

const THEMES: { value: Theme; label: string; colors: string[] }[] = [
  { value: 'dark', label: 'Dark', colors: ['#0F172A', '#1E293B', '#818CF8'] },
  { value: 'light', label: 'Light', colors: ['#F8FAFC', '#FFFFFF', '#4F46E5'] },
  { value: 'light-red', label: 'Light Red', colors: ['#FFF7F7', '#FDECEC', '#C2414B'] }
]

export function ThemePicker({
  value,
  onChange
}: {
  value: Theme
  onChange: (t: Theme) => void
}): ReactNode {
  return (
    <div className="theme-options" role="radiogroup" aria-label="Theme">
      {THEMES.map((t) => (
        <button
          key={t.value}
          type="button"
          role="radio"
          aria-checked={value === t.value}
          className="theme-option"
          style={{ background: t.colors[1], color: t.value === 'dark' ? '#E2E8F0' : '#1E293B' }}
          onClick={() => onChange(t.value)}
        >
          <span className="swatches" aria-hidden="true">
            {t.colors.map((c) => (
              <span key={c} style={{ background: c }} />
            ))}
          </span>
          <strong>{t.label}</strong>
        </button>
      ))}
    </div>
  )
}
