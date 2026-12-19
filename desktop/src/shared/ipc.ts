// Types shared by the Electron main process, the preload bridge and the UI.

export interface ApiResult {
  status: number
  body: unknown
}

export interface AlarmInfo {
  reminderId: number
  title: string
  missing: string[]
  canSnooze: boolean
  snoozesLeft: number
  sound: string
  volume: number
}

export interface ThinkerBridge {
  /** Call the local backend. The main process adds the secret token. */
  request(method: string, path: string, body?: unknown): Promise<ApiResult>
  /** Restart the backend after it failed to start. */
  restartBackend(): Promise<boolean>
  /** Main process asks the UI to open a page, e.g. after a notification click. */
  onNavigate(callback: (route: string) => void): () => void
  setAutostart(enabled: boolean): Promise<void>
  openExternal(url: string): Promise<void>
  alarm: {
    get(): Promise<AlarmInfo | null>
    checkIn(): Promise<void>
    snooze(): Promise<{ ok: boolean; message?: string }>
    dismiss(): Promise<void>
  }
}

export const IPC = {
  request: 'api:request',
  restartBackend: 'backend:restart',
  navigate: 'ui:navigate',
  setAutostart: 'app:set-autostart',
  openExternal: 'app:open-external',
  alarmGet: 'alarm:get',
  alarmCheckIn: 'alarm:check-in',
  alarmSnooze: 'alarm:snooze',
  alarmDismiss: 'alarm:dismiss'
} as const
