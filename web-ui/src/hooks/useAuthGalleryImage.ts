import { useEffect, useState } from 'react'
import { onTokenStoreChange, tokenStore } from '@/services/auth/tokenStore'
import { fetchGalleryImageBlob, type GalleryImageVariant } from '@/services/galleryApi'

/** Keep current + next/previous looks; never grow without bound. */
export const GALLERY_IMAGE_CACHE_MAX = 10

type CacheEntry = {
  url: string
  session: string
}

const cache = new Map<string, CacheEntry>()
const inflight = new Map<string, Promise<string>>()
const retainCount = new Map<string, number>()
const pendingRevoke = new Set<string>()
let cacheEpoch = 0
let lastSession = ''
/** Bound account id. Token refresh keeps this stable so looks stay cached. */
let boundUserId: string | null = null

function sessionFingerprint(): string {
  if (boundUserId) return `user:${boundUserId}`
  return tokenStore.get()?.accessToken ? 'auth' : 'anon'
}

/** Bind the image cache to the signed-in account. Refresh does not change the id. */
export function bindGalleryImageCacheToUser(userId: string | null): void {
  const next = userId?.trim() || null
  if (boundUserId === next) return
  boundUserId = next
  cacheEpoch += 1
  dropCache()
  lastSession = sessionFingerprint()
}

function cacheKey(galleryItemId: string, session: string, variant: GalleryImageVariant): string {
  return `${session}:${variant}:${galleryItemId}`
}

function retained(url: string): boolean {
  return (retainCount.get(url) || 0) > 0
}

function revokeUrl(url: string | undefined): void {
  if (!url) return
  if (retained(url)) {
    pendingRevoke.add(url)
    return
  }
  pendingRevoke.delete(url)
  URL.revokeObjectURL(url)
}

function dropCache(): void {
  for (const entry of cache.values()) revokeUrl(entry.url)
  cache.clear()
  inflight.clear()
}

function syncSession(): string {
  const session = sessionFingerprint()
  if (!lastSession) {
    lastSession = session
    return session
  }
  if (session !== lastSession) {
    lastSession = session
    cacheEpoch += 1
    dropCache()
  }
  return session
}

if (typeof onTokenStoreChange === 'function') {
  onTokenStoreChange(() => {
    // Logout / session expiry clears tokens. Refresh only rotates tokens.
    if (!tokenStore.get()) {
      boundUserId = null
      cacheEpoch += 1
      dropCache()
      lastSession = sessionFingerprint()
      return
    }
    syncSession()
  })
}

function evictLru(): void {
  while (cache.size > GALLERY_IMAGE_CACHE_MAX) {
    const oldest = cache.keys().next().value
    if (!oldest) break
    const entry = cache.get(oldest)
    cache.delete(oldest)
    revokeUrl(entry?.url)
  }
}

function touchCache(key: string): CacheEntry | undefined {
  const entry = cache.get(key)
  if (!entry) return undefined
  cache.delete(key)
  cache.set(key, entry)
  return entry
}

async function decodeObjectUrl(url: string): Promise<void> {
  if (typeof Image === 'undefined') return
  const img = new Image()
  img.src = url
  if (typeof img.decode !== 'function') return
  try {
    await img.decode()
  } catch {
    // Decode can fail in tests or on a broken blob; the object URL is still usable.
  }
}

export function retainGalleryImageUrl(url: string | null | undefined): void {
  if (!url) return
  retainCount.set(url, (retainCount.get(url) || 0) + 1)
}

export function releaseGalleryImageUrl(url: string | null | undefined): void {
  if (!url) return
  const next = (retainCount.get(url) || 0) - 1
  if (next > 0) {
    retainCount.set(url, next)
    return
  }
  retainCount.delete(url)
  if (pendingRevoke.has(url)) revokeUrl(url)
}

export function peekGalleryImageUrl(
  galleryItemId: string,
  variant: GalleryImageVariant = 'full',
): string | null {
  const session = syncSession()
  return touchCache(cacheKey(galleryItemId, session, variant))?.url ?? null
}

export function clearGalleryImageCache(): void {
  cacheEpoch += 1
  dropCache()
  lastSession = sessionFingerprint()
}

/** Fetch, decode, and remember one authenticated gallery image for this session. */
export async function loadGalleryImage(
  galleryItemId: string,
  variant: GalleryImageVariant = 'full',
): Promise<string> {
  const session = syncSession()
  const epoch = cacheEpoch
  const key = cacheKey(galleryItemId, session, variant)
  const hit = touchCache(key)
  if (hit) return hit.url
  const pending = inflight.get(key)
  if (pending) return pending

  const work = (async () => {
    const blob =
      variant === 'thumb'
        ? await fetchGalleryImageBlob(galleryItemId, undefined, 'thumb')
        : await fetchGalleryImageBlob(galleryItemId)
    const url = URL.createObjectURL(blob)
    await decodeObjectUrl(url)
    if (cacheEpoch !== epoch || sessionFingerprint() !== session) {
      URL.revokeObjectURL(url)
      throw new Error('Gallery image session changed')
    }
    const raced = touchCache(key)
    if (raced) {
      URL.revokeObjectURL(url)
      return raced.url
    }
    cache.set(key, { url, session })
    evictLru()
    return url
  })().finally(() => {
    if (inflight.get(key) === work) inflight.delete(key)
  })

  inflight.set(key, work)
  return work
}

/** Warm the session cache without mounting a card. Failures are ignored. */
export function preloadGalleryImages(galleryItemIds: Array<string | null | undefined>): void {
  for (const id of galleryItemIds) {
    if (!id) continue
    void loadGalleryImage(id).catch(() => undefined)
  }
}

export const __galleryImageCacheTestUtils = {
  clear: clearGalleryImageCache,
  size: () => cache.size,
  max: GALLERY_IMAGE_CACHE_MAX,
  retained: (url: string) => retainCount.get(url) || 0,
  retainedUrls: () => retainCount.size,
}

/** Lazy authenticated object URL for a published Runway gallery image. */
export function useAuthGalleryImage(
  galleryItemId: string | null | undefined,
  enabled = true,
  variant: GalleryImageVariant = 'full',
): {
  url: string | null
  error: string | null
  loading: boolean
} {
  const cached = enabled && galleryItemId ? peekGalleryImageUrl(galleryItemId, variant) : null
  const [url, setUrl] = useState<string | null>(cached)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(Boolean(enabled && galleryItemId && !cached))

  useEffect(() => {
    if (!enabled || !galleryItemId) {
      setUrl(null)
      setError(null)
      setLoading(false)
      return
    }
    const hit = peekGalleryImageUrl(galleryItemId, variant)
    if (hit) {
      setUrl(hit)
      setError(null)
      setLoading(false)
      return
    }
    let cancelled = false
    setLoading(true)
    setError(null)
    void loadGalleryImage(galleryItemId, variant)
      .then((nextUrl) => {
        if (cancelled) return
        setUrl(nextUrl)
        setLoading(false)
      })
      .catch((err: unknown) => {
        if (cancelled) return
        const message = err instanceof Error ? err.message : 'Could not load image'
        // A real session change drops this load; retry once the new session is bound.
        if (/session changed/i.test(message) && tokenStore.get()) {
          void loadGalleryImage(galleryItemId, variant)
            .then((nextUrl) => {
              if (cancelled) return
              setUrl(nextUrl)
              setLoading(false)
            })
            .catch((retryErr: unknown) => {
              if (cancelled) return
              setUrl(null)
              setLoading(false)
              setError(retryErr instanceof Error ? retryErr.message : 'Could not load image')
            })
          return
        }
        setUrl(null)
        setLoading(false)
        setError(message)
      })
    return () => {
      cancelled = true
    }
  }, [galleryItemId, enabled, variant])

  const displayUrl = cached || url
  useEffect(() => {
    if (!displayUrl) return
    retainGalleryImageUrl(displayUrl)
    return () => releaseGalleryImageUrl(displayUrl)
  }, [displayUrl])

  return { url: displayUrl, error, loading: cached ? false : loading }
}
