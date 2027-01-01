export const QUICK_COMMENTS = [
  '🔥',
  '😍',
  '❤️',
  '👏',
  '✨',
  'Love it!',
  "I'd wear this!",
  'So creative!',
] as const

/** Insert a suggestion into the draft. The user still presses Send. */
export function insertQuickComment(draft: string, suggestion: string, maxLength = 500): string {
  const base = draft.replace(/\s+$/u, '')
  const next = base ? `${base} ${suggestion}` : suggestion
  return next.slice(0, maxLength)
}
