import { renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { tokenStore } from '@/services/auth/tokenStore'
import {
  __galleryImageCacheTestUtils,
  clearGalleryImageCache,
  GALLERY_IMAGE_CACHE_MAX,
  loadGalleryImage,
  peekGalleryImageUrl,
  preloadGalleryImages,
  useAuthGalleryImage,
} from './useAuthGalleryImage'

const fetchGalleryImageBlob = vi.fn()

vi.mock('@/services/galleryApi', () => ({
  fetchGalleryImageBlob: (...args: unknown[]) => fetchGalleryImageBlob(...args),
}))

describe('useAuthGalleryImage cache', () => {
  beforeEach(() => {
    clearGalleryImageCache()
    fetchGalleryImageBlob.mockReset()
    fetchGalleryImageBlob.mockImplementation(async (id: string) => new Blob([id], { type: 'image/png' }))
    tokenStore.set({ accessToken: 'session-a-token', refreshToken: 'refresh-a' })
    if (typeof URL.createObjectURL !== 'function') {
      URL.createObjectURL = vi.fn(() => `blob:${Math.random()}`)
    }
    if (typeof URL.revokeObjectURL !== 'function') {
      URL.revokeObjectURL = vi.fn()
    }
  })

  afterEach(() => {
    clearGalleryImageCache()
    tokenStore.clear()
  })

  it('reuses a decoded session URL and does not refetch', async () => {
    const first = await loadGalleryImage('look-1')
    const second = await loadGalleryImage('look-1')
    expect(second).toBe(first)
    expect(fetchGalleryImageBlob).toHaveBeenCalledTimes(1)
    expect(peekGalleryImageUrl('look-1')).toBe(first)
  })

  it('preloads ids into the session cache', async () => {
    preloadGalleryImages(['look-1', 'look-2', 'look-3', 'look-4'])
    await waitFor(() => expect(peekGalleryImageUrl('look-4')).toBeTruthy())
    expect(fetchGalleryImageBlob).toHaveBeenCalledTimes(4)
  })

  it('bounds the cache and evicts the least recently used URL', async () => {
    const revoke = vi.spyOn(URL, 'revokeObjectURL')
    for (let i = 1; i <= GALLERY_IMAGE_CACHE_MAX + 1; i += 1) {
      await loadGalleryImage(`look-${i}`)
    }
    expect(__galleryImageCacheTestUtils.size()).toBe(GALLERY_IMAGE_CACHE_MAX)
    expect(peekGalleryImageUrl('look-1')).toBeNull()
    expect(peekGalleryImageUrl(`look-${GALLERY_IMAGE_CACHE_MAX + 1}`)).toBeTruthy()
    expect(revoke).toHaveBeenCalled()
    revoke.mockRestore()
  })

  it('drops cached URLs when the auth session changes', async () => {
    await loadGalleryImage('look-1')
    expect(peekGalleryImageUrl('look-1')).toBeTruthy()
    tokenStore.set({ accessToken: 'session-b-token', refreshToken: 'refresh-b' })
    expect(peekGalleryImageUrl('look-1')).toBeNull()
    await loadGalleryImage('look-1')
    expect(fetchGalleryImageBlob).toHaveBeenCalledTimes(2)
  })

  it('returns a cache hit immediately from the hook', async () => {
    const url = await loadGalleryImage('look-1')
    const { result } = renderHook(() => useAuthGalleryImage('look-1', true))
    expect(result.current.url).toBe(url)
    expect(result.current.loading).toBe(false)
    expect(fetchGalleryImageBlob).toHaveBeenCalledTimes(1)
  })
})
