import { useEffect, useState } from 'react'
import type { UpdateStatus } from '../../../shared/ipc'

/** Live update status from the main process; null outside the Electron app. */
export function useUpdateStatus(): UpdateStatus | null {
  const [status, setStatus] = useState<UpdateStatus | null>(null)

  useEffect(() => {
    const updates = window.thinker?.updates
    if (!updates) return
    let active = true
    void updates.get().then((s) => active && setStatus(s))
    const unsubscribe = updates.onChange(setStatus)
    return () => {
      active = false
      unsubscribe()
    }
  }, [])

  return status
}
