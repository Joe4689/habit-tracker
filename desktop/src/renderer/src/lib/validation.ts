// Client-side checks mirror the backend's rules and messages exactly.
import type { OpportunityInput } from '../api/types'

export const MESSAGES = {
  pomodoros: 'Enter a whole number of pomodoros (0 or more).',
  weight_kg: 'Enter your weight in kg, e.g. 82.45.',
  title: 'Give the opportunity a short title.',
  note: 'Describe the opportunity.',
  conditions: 'List the conditions or requirements.',
  link: 'Enter a full link starting with https://.',
  deadline: 'Pick a deadline from today onward.',
  start_date: 'The start date cannot be in the future.'
} as const

export function validatePomodoros(value: string): string | null {
  return /^\d+$/.test(value.trim()) ? null : MESSAGES.pomodoros
}

/** Weight is optional on the form; when filled it must be 20 to 400 kg. */
export function validateWeight(value: string): string | null {
  const trimmed = value.trim().replace(',', '.')
  if (!trimmed) return null
  const n = Number(trimmed)
  if (!Number.isFinite(n) || n < 20 || n > 400) return MESSAGES.weight_kg
  return null
}

export function parseWeight(value: string): number | null {
  const trimmed = value.trim().replace(',', '.')
  return trimmed ? Math.round(Number(trimmed) * 100) / 100 : null
}

function validLink(value: string): boolean {
  const v = value.trim()
  if (v.length > 2048 || !/^https?:\/\//i.test(v)) return false
  try {
    const url = new URL(v)
    return Boolean(url.hostname)
  } catch {
    return false
  }
}

export type OpportunityErrors = Partial<Record<keyof OpportunityInput, string>>

/** minDeadline: today for new opportunities; null to allow past deadlines (old entries). */
export function validateOpportunity(
  o: OpportunityInput,
  minDeadline: string | null
): OpportunityErrors {
  const errors: OpportunityErrors = {}
  const title = o.title.trim()
  if (title.length < 3 || title.length > 120) errors.title = MESSAGES.title
  if (!o.note.trim() || o.note.length > 10_000) errors.note = MESSAGES.note
  if (!o.conditions.trim() || o.conditions.length > 5_000) errors.conditions = MESSAGES.conditions
  if (!validLink(o.link)) errors.link = MESSAGES.link
  if (!o.deadline || (minDeadline && o.deadline < minDeadline)) errors.deadline = MESSAGES.deadline
  return errors
}

export function isBlankOpportunity(o: OpportunityInput): boolean {
  return !o.title.trim() && !o.note.trim() && !o.conditions.trim() && !o.link.trim() && !o.deadline
}
