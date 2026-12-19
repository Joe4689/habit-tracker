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

/** Where the app is in looking for, downloading and installing a new version. */
export type UpdateState =
  | 'disabled' // Running from source: only the installed app updates itself.
  | 'idle'
  | 'checking'
  | 'up-to-date'
  | 'downloading'
  | 'ready' // Downloaded; installs when Thinker is in the tray, on quit, or on "Restart now".
  | 'error'

export interface UpdateStatus {
  state: UpdateState
  currentVersion: string
  /** The version being downloaded or ready to install. */
  newVersion?: string
  /** Download progress, 0 to 100. */
  percent?: number
  /** ISO time of the last finished check. */
  lastChecked?: string
  /** Plain-language explanation when state is 'error'. */
  message?: string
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
  updates: {
    get(): Promise<UpdateStatus>
    /** Look for a new version now (the app also checks by itself every few hours). */
    check(): Promise<UpdateStatus>
    /** Restart Thinker and install the downloaded version. */
    install(): Promise<void>
    onChange(callback: (status: UpdateStatus) => void): () => void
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
  alarmDismiss: 'alarm:dismiss',
  updateGet: 'update:get',
  updateCheck: 'update:check',
  updateInstall: 'update:install',
  updateChanged: 'update:changed'
} as const
