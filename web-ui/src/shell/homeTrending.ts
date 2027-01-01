import type { GalleryItem } from '@/services/galleryApi'

export const HOME_TRENDING_LIMIT = 8
export const HOME_TRENDING_FETCH = 20
const SESSION_PREFIX = 'fr-home-trending-v2:'
const LEGACY_SESSION_KEY = 'fr-home-trending-v1'

function sessionStore(): Storage | null {
  try {
    return globalThis.sessionStorage ?? null
  } catch {
    return null
  }
}

function sessionKey(userId: string): string {
  return `${SESSION_PREFIX}${userId.trim() || 'anon'}`
}

export function isHomeTrendingEligible(item: GalleryItem | null | undefined): boolean {
  if (!item?.id) return false
  if (item.visibility !== 'public') return false
  if (item.moderation_status !== 'ok') return false
  return true
}

function creatorKey(item: GalleryItem): string {
  return item.user_id || item.username || item.id
}

/**
 * Pick a compact Home gallery from existing public lists.
 * Prefer engaging trending looks, then newer looks, one creator at a time.
 * Repeat a creator only when there are too few alternatives.
 */
export function selectHomeTrendingLooks(
  trending: readonly GalleryItem[],
  newest: readonly GalleryItem[],
  limit = HOME_TRENDING_LIMIT,
): GalleryItem[] {
  const seenIds = new Set<string>()
  const seenCreators = new Set<string>()
  const out: GalleryItem[] = []
  const cap = Math.max(1, limit)

  const take = (item: GalleryItem, allowRepeatCreator: boolean) => {
    if (out.length >= cap) return false
    if (!isHomeTrendingEligible(item) || seenIds.has(item.id)) return false
    const creator = creatorKey(item)
    if (!allowRepeatCreator && seenCreators.has(creator)) return false
    seenIds.add(item.id)
    seenCreators.add(creator)
    out.push(item)
    return true
  }

  const trend = trending.filter(isHomeTrendingEligible)
  const fresh = newest.filter(isHomeTrendingEligible)
  let ti = 0
  let ni = 0
  while (out.length < cap && (ti < trend.length || ni < fresh.length)) {
    let progressed = false
    while (ti < trend.length) {
      if (take(trend[ti++], false)) {
        progressed = true
        break
      }
    }
    while (ni < fresh.length && out.length < cap) {
      if (take(fresh[ni++], false)) {
        progressed = true
        break
      }
    }
    if (!progressed) break
  }

  if (out.length < Math.min(cap, 6)) {
    for (const item of [...trend, ...fresh]) {
      take(item, true)
      if (out.length >= cap) break
    }
  }
  return out
}

/** Keep a session's card order; drop looks that are no longer eligible. */
export function stabilizeHomeTrending(
  previous: readonly GalleryItem[],
  next: readonly GalleryItem[],
): GalleryItem[] {
  if (previous.length === 0) return [...next]
  const byId = new Map(next.map((item) => [item.id, item]))
  const kept: GalleryItem[] = []
  const seen = new Set<string>()
  for (const item of previous) {
    const fresh = byId.get(item.id)
    if (!fresh || !isHomeTrendingEligible(fresh) || seen.has(fresh.id)) continue
    kept.push(fresh)
    seen.add(fresh.id)
  }
  if (kept.length === 0) return [...next]
  for (const item of next) {
    if (kept.length >= HOME_TRENDING_LIMIT) break
    if (!isHomeTrendingEligible(item) || seen.has(item.id)) continue
    kept.push(item)
    seen.add(item.id)
  }
  return kept
}

export function readHomeTrendingSession(userId: string): GalleryItem[] {
  const store = sessionStore()
  if (!store) return []
  try {
    const raw = store.getItem(sessionKey(userId))
    if (!raw) return []
    const parsed = JSON.parse(raw) as GalleryItem[]
    return Array.isArray(parsed) ? parsed.filter(isHomeTrendingEligible) : []
  } catch {
    return []
  }
}

export function writeHomeTrendingSession(userId: string, items: readonly GalleryItem[]): void {
  const store = sessionStore()
  if (!store) return
  try {
    store.setItem(sessionKey(userId), JSON.stringify(items.filter(isHomeTrendingEligible)))
  } catch {
    /* session storage can be unavailable */
  }
}

export function clearHomeTrendingSession(userId?: string): void {
  const store = sessionStore()
  if (!store) return
  try {
    if (userId != null) {
      store.removeItem(sessionKey(userId))
      return
    }
    const doomed: string[] = []
    for (let i = 0; i < store.length; i += 1) {
      const key = store.key(i)
      if (key === LEGACY_SESSION_KEY || key?.startsWith(SESSION_PREFIX)) doomed.push(key)
    }
    for (const key of doomed) store.removeItem(key)
  } catch {
    /* ignore */
  }
}
