import type { ReactNode } from 'react'
import type { OpportunityStatus } from '../api/types'

const CLASS: Record<OpportunityStatus, string> = {
  Open: 'badge-accent',
  Applied: 'badge-warning',
  Done: 'badge-met',
  Dropped: 'badge-neutral'
}

export function StatusChip({ status }: { status: OpportunityStatus }): ReactNode {
  return <span className={`badge ${CLASS[status]}`}>{status}</span>
}

export function DeadlineChip({
  days,
  status
}: {
  days: number
  status: OpportunityStatus
}): ReactNode {
  const active = status === 'Open' || status === 'Applied'
  const soon = active && days <= 3
  const label =
    days === 0
      ? 'Due today'
      : days === 1
        ? 'Due tomorrow'
        : days > 1
          ? `${days} days left`
          : `${-days} days ago`
  return (
    <span className={`badge ${soon ? 'badge-warning' : 'badge-neutral'}`}>
      {soon && <span aria-hidden="true">⏰</span>}
      {label}
    </span>
  )
}
