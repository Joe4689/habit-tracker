// Unsaved form input is kept in localStorage so it survives a crash or refresh.

export function loadDraft<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(`thinker.draft.${key}`)
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}

export function saveDraft(key: string, value: unknown): void {
  try {
    localStorage.setItem(`thinker.draft.${key}`, JSON.stringify(value))
  } catch {
    /* Storage full or unavailable: the form still works, just without recovery. */
  }
}

export function clearDraft(key: string): void {
  try {
    localStorage.removeItem(`thinker.draft.${key}`)
  } catch {
    /* ignore */
  }
}
