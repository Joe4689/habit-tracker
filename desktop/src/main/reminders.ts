// Polls the backend for due reminders and delivers them as Windows notifications or the alarm.
import { Notification } from 'electron'
import type { Backend } from './backend'
import { showAlarm } from './alarm'
import { iconPath } from './paths'
import { showMainWindow } from './windows'

const POLL_MS = 30_000
const MAX_SNOOZES = 3

interface DueReminder {
  id: number
  kind: 'daily' | 'alarm' | 'deadline_3d' | 'deadline_1d' | 'deadline_day'
  title: string
  body: string
  urgent: boolean
  opportunity_id: number | null
  missing: string[]
  snoozed_count: number
  can_snooze: boolean
}

interface Settings {
  alarm_sound: string
  alarm_volume: number
}

// Keep references so notifications aren't garbage-collected before they are clicked.
const live = new Set<Notification>()

export class ReminderPoller {
  private timer: NodeJS.Timeout | null = null
  private busy = false

  constructor(private readonly backend: Backend) {}

  start(): void {
    this.stop()
    void this.poll()
    this.timer = setInterval(() => void this.poll(), POLL_MS)
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
  }

  async poll(): Promise<void> {
    if (this.busy) return
    this.busy = true
    try {
      const res = await this.backend.request('GET', '/reminders/due')
      if (res.status !== 200 || !Array.isArray(res.body)) return
      for (const reminder of res.body as DueReminder[]) {
        await this.deliver(reminder)
        // Acknowledge right away so the same reminder is never shown twice.
        await this.backend.request('POST', `/reminders/${reminder.id}/ack`)
      }
    } catch {
      // Backend restarting or busy; the next poll will catch up.
    } finally {
      this.busy = false
    }
  }

  private async deliver(r: DueReminder): Promise<void> {
    if (r.kind === 'alarm') {
      const settings = await this.backend.request('GET', '/settings')
      const s = (settings.body ?? {}) as Partial<Settings>
      showAlarm({
        reminderId: r.id,
        title: r.title,
        missing: r.missing,
        canSnooze: r.can_snooze,
        snoozesLeft: Math.max(0, MAX_SNOOZES - r.snoozed_count),
        sound: s.alarm_sound ?? 'chime',
        volume: s.alarm_volume ?? 70
      })
      return
    }
    if (!Notification.isSupported()) return
    const route = r.opportunity_id ? `/opportunities?id=${r.opportunity_id}` : '/today'
    const notification = new Notification({
      title: r.title,
      body: r.body,
      icon: iconPath(),
      urgency: r.urgent ? 'critical' : 'normal',
      timeoutType: r.urgent ? 'never' : 'default'
    })
    live.add(notification)
    notification.on('click', () => {
      showMainWindow(route)
      live.delete(notification)
    })
    notification.on('close', () => live.delete(notification))
    notification.show()
  }
}
