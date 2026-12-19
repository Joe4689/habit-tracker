// Talks to the backend. Inside Electron every call goes through the preload bridge
// (the main process adds the secret token); in a plain browser (UI tests) it uses fetch.
import type {
  Backup,
  DeletedEntry,
  Entry,
  Health,
  HistoryRow,
  Opportunity,
  OpportunityInput,
  OpportunityStatus,
  PomodoroPoint,
  Range,
  Settings,
  Summary,
  Today,
  WeightPoint
} from './types'

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public fields: Record<string, string> = {},
    public details = ''
  ) {
    super(message)
  }
}

const OFFLINE_MESSAGE =
  "Thinker's data service isn't responding. Your saved data is safe. Try again in a moment."

function browserBase(): string {
  const fromUrl = new URLSearchParams(window.location.search).get('api')
  if (fromUrl) sessionStorage.setItem('thinker.api', fromUrl)
  return (fromUrl ?? sessionStorage.getItem('thinker.api') ?? 'http://127.0.0.1:8765') + '/api/v1'
}

async function send(
  method: string,
  path: string,
  body?: unknown
): Promise<{ status: number; body: unknown }> {
  if (window.thinker) return window.thinker.request(method, path, body)
  try {
    const res = await fetch(browserBase() + path, {
      method,
      headers: body === undefined ? {} : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body)
    })
    const text = await res.text()
    return { status: res.status, body: text ? JSON.parse(text) : null }
  } catch {
    return { status: 0, body: null }
  }
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await send(method, path, body)
  if (res.status === 0) {
    // The bridge passes the backend's last error output; show it under "Technical details".
    const details = (res.body as { error?: { message?: string } } | null)?.error?.message
    throw new ApiError(0, 'offline', OFFLINE_MESSAGE, {}, details ?? '')
  }
  if (res.status >= 400) {
    const err = (
      res.body as { error?: { code?: string; message?: string; fields?: Record<string, string> } }
    )?.error
    throw new ApiError(
      res.status,
      err?.code ?? 'error',
      err?.message ?? 'Something went wrong. Please try again.',
      err?.fields ?? {}
    )
  }
  return res.body as T
}

const q = (params: Record<string, string | undefined>): string => {
  const usp = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) if (v) usp.set(k, v)
  const s = usp.toString()
  return s ? `?${s}` : ''
}

export const api = {
  health: () => call<Health>('GET', '/health'),
  setupStatus: () => call<{ done: boolean; today: string }>('GET', '/setup'),
  setup: (start_date: string, theme: string) =>
    call<Settings>('POST', '/setup', { start_date, theme }),

  today: () => call<Today>('GET', '/entries/today'),
  saveToday: (data: { pomodoros: number; weight_kg?: number | null }) =>
    call<Today>('PUT', '/entries/today', data),
  addPomodoro: () => call<Today>('POST', '/entries/today/pomodoros/increment'),
  addOpportunity: (data: OpportunityInput) =>
    call<Opportunity>('POST', '/entries/today/opportunities', data),

  history: (from: string, to: string, status?: 'met' | 'missed') =>
    call<{ rows: HistoryRow[] }>('GET', `/entries${q({ from, to, status })}`),
  entry: (day: string) => call<Entry>('GET', `/entries/${day}`),
  updateEntry: (day: string, data: { pomodoros?: number; weight_kg?: number | null }) =>
    call<Entry>('PATCH', `/entries/${day}`, data),
  deleteEntry: (day: string) => call<null>('DELETE', `/entries/${day}`),
  restoreEntry: (day: string) => call<Entry>('POST', `/entries/${day}/restore`),
  deletedEntries: () => call<DeletedEntry[]>('GET', '/entries/deleted'),

  opportunities: (status?: OpportunityStatus) =>
    call<Opportunity[]>('GET', `/opportunities${q({ status })}`),
  updateOpportunity: (id: number, data: Partial<OpportunityInput>) =>
    call<Opportunity>('PATCH', `/opportunities/${id}`, data),
  deleteOpportunity: (id: number) => call<null>('DELETE', `/opportunities/${id}`),

  summary: (range: Range) => call<Summary>('GET', `/stats/summary?range=${range}`),
  weightSeries: (range: Range) =>
    call<{ points: WeightPoint[] }>('GET', `/stats/weight?range=${range}`),
  pomodoroSeries: (range: Range) =>
    call<{ minimum: number; points: PomodoroPoint[] }>('GET', `/stats/pomodoros?range=${range}`),

  settings: () => call<Settings>('GET', '/settings'),
  updateSettings: (data: Partial<Settings>) => call<Settings>('PATCH', '/settings', data),

  backups: () => call<Backup[]>('GET', '/backups'),
  backupNow: () => call<Backup>('POST', '/backups'),
  restoreBackup: (name: string) =>
    call<Health>('POST', `/backups/${encodeURIComponent(name)}/restore`),
  restoreLatest: () => call<Health>('POST', '/backups/restore-latest'),
  startFresh: () => call<{ integrity_ok: boolean }>('POST', '/backups/start-fresh')
}
