import { renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { tokenStore } from '@/services/auth/tokenStore'
import {
  __galleryImageCacheTestUtils,
  bindGalleryImageCacheToUser,
  clearGalleryImageCache,
  GALLERY_IMAGE_CACHE_MAX,
  loadGalleryImage,
  peekGalleryImageUrl,
  preloadGalleryImages,
  releaseGalleryImageUrl,
  retainGalleryImageUrl,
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
    bindGalleryImageCacheToUser('viewer-1')
    if (typeof URL.createObjectURL !== 'function') {
      let n = 0
      URL.createObjectURL = vi.fn(() => `blob:test-${++n}`)
    }
    if (typeof URL.revokeObjectURL !== 'function') {
      URL.revokeObjectURL = vi.fn()
    }
  })

  afterEach(() => {
    bindGalleryImageCacheToUser(null)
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

  it('does not revoke an in-use URL when the cache evicts it', async () => {
    const revoke = vi.spyOn(URL, 'revokeObjectURL')
    const first = await loadGalleryImage('look-1')
    retainGalleryImageUrl(first)
    for (let i = 2; i <= GALLERY_IMAGE_CACHE_MAX + 2; i += 1) {
      await loadGalleryImage(`look-${i}`)
    }
    expect(peekGalleryImageUrl('look-1')).toBeNull()
    expect(revoke.mock.calls.some((call) => call[0] === first)).toBe(false)
    expect(__galleryImageCacheTestUtils.retained(first)).toBe(1)
    releaseGalleryImageUrl(first)
    expect(revoke.mock.calls.some((call) => call[0] === first)).toBe(true)
    revoke.mockRestore()
  })

  it('reloads an evicted look so reverse scrolling still works after the cache bound', async () => {
    for (let i = 1; i <= GALLERY_IMAGE_CACHE_MAX + 2; i += 1) {
      await loadGalleryImage(`look-${i}`)
    }
    expect(peekGalleryImageUrl('look-1')).toBeNull()
    const again = await loadGalleryImage('look-1')
    expect(again).toBeTruthy()
    expect(fetchGalleryImageBlob).toHaveBeenCalledWith('look-1')
    expect(peekGalleryImageUrl('look-1')).toBe(again)
  })

  it('keeps cached URLs across token refresh for the same user', async () => {
    const first = await loadGalleryImage('look-1')
    tokenStore.set({ accessToken: 'session-a-refreshed', refreshToken: 'refresh-a2' })
    expect(peekGalleryImageUrl('look-1')).toBe(first)
    expect(fetchGalleryImageBlob).toHaveBeenCalledTimes(1)
  })

  it('drops cached URLs on logout and account switch', async () => {
    await loadGalleryImage('look-1')
    bindGalleryImageCacheToUser('viewer-2')
    expect(peekGalleryImageUrl('look-1')).toBeNull()
    await loadGalleryImage('look-1')
    expect(fetchGalleryImageBlob).toHaveBeenCalledTimes(2)
    tokenStore.clear()
    expect(peekGalleryImageUrl('look-1')).toBeNull()
  })

  it('keeps a pending download across token refresh', async () => {
    let releaseBlob: ((blob: Blob) => void) | null = null
    fetchGalleryImageBlob.mockImplementation(
      () =>
        new Promise<Blob>((resolve) => {
          releaseBlob = resolve
        }),
    )
    const pending = loadGalleryImage('look-pending')
    tokenStore.set({ accessToken: 'session-a-refreshed', refreshToken: 'refresh-a2' })
    releaseBlob?.(new Blob(['late'], { type: 'image/png' }))
    await expect(pending).resolves.toBeTruthy()
    expect(peekGalleryImageUrl('look-pending')).toBeTruthy()
  })

  it('discards a pending download after logout or account switch', async () => {
    let releaseBlob: ((blob: Blob) => void) | null = null
    fetchGalleryImageBlob.mockImplementation(
      () =>
        new Promise<Blob>((resolve) => {
          releaseBlob = resolve
        }),
    )
    const pending = loadGalleryImage('look-pending')
    bindGalleryImageCacheToUser('viewer-2')
    releaseBlob?.(new Blob(['late'], { type: 'image/png' }))
    await expect(pending).rejects.toThrow(/session changed/i)
    expect(peekGalleryImageUrl('look-pending')).toBeNull()
  })

  it('releases retained URLs when a card disables the hook', async () => {
    const url = await loadGalleryImage('look-1')
    const { result, rerender } = renderHook(
      ({ enabled }) => useAuthGalleryImage('look-1', enabled),
      { initialProps: { enabled: true } },
    )
    expect(result.current.url).toBe(url)
    expect(__galleryImageCacheTestUtils.retained(url)).toBeGreaterThan(0)
    rerender({ enabled: false })
    expect(result.current.url).toBeNull()
    expect(__galleryImageCacheTestUtils.retained(url)).toBe(0)
  })

  it('returns a cache hit immediately from the hook', async () => {
    const url = await loadGalleryImage('look-1')
    const { result } = renderHook(() => useAuthGalleryImage('look-1', true))
    expect(result.current.url).toBe(url)
    expect(result.current.loading).toBe(false)
    expect(fetchGalleryImageBlob).toHaveBeenCalledTimes(1)
  })
})
