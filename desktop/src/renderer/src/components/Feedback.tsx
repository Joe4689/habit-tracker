import type { ReactNode } from 'react'

export function Loading({ label = 'Loading…' }: { label?: string }): ReactNode {
  return (
    <div className="row muted" role="status" style={{ padding: 24 }}>
      <div className="spinner" aria-hidden="true" />
      {label}
    </div>
  )
}

export function ErrorPanel({
  message,
  onRetry
}: {
  message: string
  onRetry?: () => void
}): ReactNode {
  return (
    <div className="card" role="alert">
      <h2>Couldn&apos;t load this page</h2>
      <p className="muted">{message}</p>
      {onRetry && (
        <button className="btn" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  )
}

export function EmptyState({
  title,
  children
}: {
  title: string
  children?: ReactNode
}): ReactNode {
  return (
    <div className="card" style={{ textAlign: 'center' }}>
      <h2>{title}</h2>
      {children && <div className="muted">{children}</div>}
    </div>
  )
}
