// Mirrors the backend's Pydantic schemas (see http://127.0.0.1:<port>/docs).

export type Theme = 'dark' | 'light' | 'light-red'
export type AlarmSound = 'chime' | 'bell' | 'pulse'
export type OpportunityStatus = 'Open' | 'Applied' | 'Done' | 'Dropped'
export type MissingItem = 'pomodoros' | 'opportunity' | 'weight'
export type Range = '7d' | '30d' | '90d' | 'all'

export interface Opportunity {
  id: number
  entry_date: string
  title: string
  note: string
  conditions: string
  link: string
  deadline: string
  status: OpportunityStatus
  days_left: number
}

export interface OpportunityInput {
  title: string
  note: string
  conditions: string
  link: string
  deadline: string
  status?: OpportunityStatus
}

export interface MinimumStatus {
  met: boolean
  done: number
  total: number
  missing: MissingItem[]
  pomodoros_required: number
}

export interface Entry {
  entry_date: string
  exists: boolean
  pomodoros: number
  hours: number
  weight_kg: number | null
  opportunities: Opportunity[]
  minimum: MinimumStatus
}

export interface Today {
  entry: Entry
  last_weight_kg: number | null
}

export interface HistoryRow {
  entry_date: string
  status: 'met' | 'missed' | 'today'
  exists: boolean
  pomodoros: number
  hours: number
  weight_kg: number | null
  opportunity_titles: string[]
}

export interface DeletedEntry {
  entry_date: string
  deleted_at: string
  restorable_until: string
  pomodoros: number
  weight_kg: number | null
}

export interface Settings {
  start_date: string | null
  theme: Theme
  reminder_time: string
  alarm_time: string
  alarm_sound: AlarmSound
  alarm_volume: number
  autostart: boolean
  minimums: { pomodoros: number; opportunities: number; weight: boolean }
}

export interface Summary {
  range: Range
  current_streak: number
  longest_streak: number
  days_met: number
  days_counted: number
  met_rate: number
  total_pomodoros: number
  total_hours: number
}

export interface WeightPoint {
  entry_date: string
  weight_kg: number | null
  moving_avg_7d: number | null
}

export interface PomodoroPoint {
  entry_date: string
  pomodoros: number
}

export interface Backup {
  name: string
  created_at: string
  size_bytes: number
}

export interface Health {
  status: string
  db_revision: string | null
  integrity_ok: boolean
  version: string
}
