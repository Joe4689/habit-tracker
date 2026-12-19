// Alarm sounds live in public/sounds and are bundled with the app (no network needed).
import type { AlarmSound } from '../api/types'

export const SOUNDS: { value: AlarmSound; label: string }[] = [
  { value: 'chime', label: 'Soft rising chime' },
  { value: 'bell', label: 'Gentle bell' },
  { value: 'pulse', label: 'Calm pulse' }
]

export function soundUrl(sound: string): string {
  return `./sounds/${sound}.wav`
}

/** Plays once for a preview. Returns a stop function. */
export function preview(sound: string, volume: number): () => void {
  const audio = new Audio(soundUrl(sound))
  audio.volume = Math.min(1, Math.max(0, volume / 100))
  void audio.play().catch(() => {})
  return () => audio.pause()
}
