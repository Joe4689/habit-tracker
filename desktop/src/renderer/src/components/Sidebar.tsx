import type { ReactNode } from 'react'

const LINKS = [
  { path: '/today', label: 'Today' },
  { path: '/opportunities', label: 'Opportunities' },
  { path: '/history', label: 'History' },
  { path: '/charts', label: 'Charts' },
  { path: '/settings', label: 'Settings' }
]

export function Sidebar({ current }: { current: string }): ReactNode {
  return (
    <nav className="sidebar" aria-label="Main">
      <div className="brand">
        <span className="brand-dot" aria-hidden="true" />
        Thinker
      </div>
      {LINKS.map((l) => (
        <a
          key={l.path}
          href={`#${l.path}`}
          className="nav-link"
          aria-current={current === l.path ? 'page' : undefined}
        >
          {l.label}
        </a>
      ))}
    </nav>
  )
}
