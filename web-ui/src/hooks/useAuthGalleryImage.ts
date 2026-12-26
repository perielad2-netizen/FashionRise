import { useEffect, useState } from 'react'
import { tokenStore } from '@/services/auth/tokenStore'
import { fetchGalleryImageBlob } from '@/services/galleryApi'

/** Keep current + next/previous looks; never grow without bound. */
export const GALLERY_IMAGE_CACHE_MAX = 10

type CacheEntry = {
  url: string
  session: string
}

const cache = new Map<string, CacheEntry>()
const inflight = new Map<string, Promise<string>>()

function sessionFingerprint(): string {
  const token = tokenStore.get()?.accessToken
  if (!token) return 'anon'
  return `${token.length}:${token.slice(0, 8)}:${token.slice(-8)}`
}

function cacheKey(galleryItemId: string, session: string): string {
  return `${session}:${galleryItemId}`
}

function revokeEntry(entry: CacheEntry | undefined): void {
  if (entry?.url) URL.revokeObjectURL(entry.url)
}

function pruneOtherSessions(session: string): void {
  for (const [key, entry] of cache) {
    if (entry.session === session) continue
    cache.delete(key)
    revokeEntry(entry)
  }
}

function evictLru(): void {
  while (cache.size > GALLERY_IMAGE_CACHE_MAX) {
    const oldest = cache.keys().next().value
    if (!oldest) break
    const entry = cache.get(oldest)
    cache.delete(oldest)
    revokeEntry(entry)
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

export function peekGalleryImageUrl(galleryItemId: string): string | null {
  const session = sessionFingerprint()
  pruneOtherSessions(session)
  return touchCache(cacheKey(galleryItemId, session))?.url ?? null
}

export function clearGalleryImageCache(): void {
  for (const entry of cache.values()) revokeEntry(entry)
  cache.clear()
  inflight.clear()
}

/** Fetch, decode, and remember one authenticated gallery image for this session. */
export async function loadGalleryImage(galleryItemId: string): Promise<string> {
  const session = sessionFingerprint()
  pruneOtherSessions(session)
  const key = cacheKey(galleryItemId, session)
  const hit = touchCache(key)
  if (hit) return hit.url
  const pending = inflight.get(key)
  if (pending) return pending

  const work = (async () => {
    const blob = await fetchGalleryImageBlob(galleryItemId)
    const url = URL.createObjectURL(blob)
    await decodeObjectUrl(url)
    if (sessionFingerprint() !== session) {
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
    inflight.delete(key)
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
}

/** Lazy authenticated object URL for a published Runway gallery image. */
export function useAuthGalleryImage(galleryItemId: string | null | undefined, enabled = true): {
  url: string | null
  error: string | null
  loading: boolean
} {
  const cached = enabled && galleryItemId ? peekGalleryImageUrl(galleryItemId) : null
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
    const hit = peekGalleryImageUrl(galleryItemId)
    if (hit) {
      setUrl(hit)
      setError(null)
      setLoading(false)
      return
    }
    let cancelled = false
    setLoading(true)
    setError(null)
    void loadGalleryImage(galleryItemId)
      .then((nextUrl) => {
        if (cancelled) return
        setUrl(nextUrl)
        setLoading(false)
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setUrl(null)
        setLoading(false)
        setError(err instanceof Error ? err.message : 'Could not load image')
      })
    return () => {
      cancelled = true
    }
  }, [galleryItemId, enabled])

  return { url: cached || url, error, loading: cached ? false : loading }
}
