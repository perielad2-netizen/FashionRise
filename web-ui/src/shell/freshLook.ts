/** Display-only recognition. Does not change Discover ranking or engagement counts. */

export const FRESH_LOOK_MAX_AGE_MS = 72 * 60 * 60 * 1000
export const FRESH_LOOK_MAX_ENGAGEMENT = 2

export type FreshLookInput = {
  created_at: string
  likes_count?: number | null
  rating_count?: number | null
  comments_count?: number | null
}

export function freshLookEngagement(item: FreshLookInput): number {
  return (
    Math.max(0, Number(item.likes_count ?? 0)) +
    Math.max(0, Number(item.rating_count ?? 0)) +
    Math.max(0, Number(item.comments_count ?? 0))
  )
}

/** Recently published looks with little real engagement. */
export function isFreshLook(item: FreshLookInput, nowMs = Date.now()): boolean {
  const created = Date.parse(item.created_at)
  if (!Number.isFinite(created)) return false
  const age = nowMs - created
  if (age < 0 || age > FRESH_LOOK_MAX_AGE_MS) return false
  return freshLookEngagement(item) <= FRESH_LOOK_MAX_ENGAGEMENT
}
