import { describe, expect, it } from 'vitest'
import type { GalleryItem } from '@/services/galleryApi'
import {
  clearHomeTrendingSession,
  isHomeTrendingEligible,
  readHomeTrendingSession,
  selectHomeTrendingLooks,
  stabilizeHomeTrending,
  writeHomeTrendingSession,
} from './homeTrending'

function item(partial: Partial<GalleryItem> & Pick<GalleryItem, 'id' | 'user_id'>): GalleryItem {
  return {
    design_id: null,
    look_id: partial.id,
    title: 'Look',
    image_url: `/gallery/${partial.id}/image`,
    visibility: 'public',
    rating_average: 4.5,
    rating_count: 3,
    likes_count: 8,
    moderation_status: 'ok',
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    username: partial.user_id,
    ...partial,
  }
}

describe('home trending selection', () => {
  it('keeps public moderated looks and drops private or rejected rows', () => {
    expect(isHomeTrendingEligible(item({ id: 'a', user_id: 'u1' }))).toBe(true)
    expect(
      isHomeTrendingEligible(item({ id: 'b', user_id: 'u2', visibility: 'private' })),
    ).toBe(false)
    expect(
      isHomeTrendingEligible(item({ id: 'c', user_id: 'u3', moderation_status: 'rejected' })),
    ).toBe(false)
  })

  it('prefers creator diversity and mixes newer looks', () => {
    const trending = [
      item({ id: 't1', user_id: 'maya', likes_count: 40 }),
      item({ id: 't2', user_id: 'maya', likes_count: 30 }),
      item({ id: 't3', user_id: 'lee', likes_count: 20 }),
    ]
    const newest = [
      item({ id: 'n1', user_id: 'rio', likes_count: 1 }),
      item({ id: 'n2', user_id: 'sam', likes_count: 0 }),
    ]
    const picked = selectHomeTrendingLooks(trending, newest, 4)
    expect(picked.map((row) => row.id)).toEqual(['t1', 'n1', 't3', 'n2'])
    expect(new Set(picked.map((row) => row.user_id)).size).toBe(4)
  })

  it('shows remaining eligible looks when few designs exist', () => {
    const only = [
      item({ id: 'a', user_id: 'maya' }),
      item({ id: 'b', user_id: 'maya' }),
    ]
    expect(selectHomeTrendingLooks(only, [], 8).map((row) => row.id)).toEqual(['a', 'b'])
  })

  it('keeps the session order and drops looks that left the public feed', () => {
    const previous = [
      item({ id: 'a', user_id: 'maya', likes_count: 2 }),
      item({ id: 'b', user_id: 'lee', likes_count: 9 }),
    ]
    const next = [
      item({ id: 'b', user_id: 'lee', likes_count: 11 }),
      item({ id: 'c', user_id: 'rio', likes_count: 1 }),
    ]
    expect(stabilizeHomeTrending(previous, next).map((row) => `${row.id}:${row.likes_count}`)).toEqual([
      'b:11',
      'c:1',
    ])
  })

  it('keeps session cards scoped to the signed-in account and drops ineligible rows', () => {
    clearHomeTrendingSession()
    writeHomeTrendingSession('viewer-1', [
      item({ id: 'keep', user_id: 'maya' }),
      item({ id: 'gone', user_id: 'lee', visibility: 'private' }),
    ])
    writeHomeTrendingSession('viewer-2', [item({ id: 'other', user_id: 'rio' })])
    expect(readHomeTrendingSession('viewer-1').map((row) => row.id)).toEqual(['keep'])
    expect(readHomeTrendingSession('viewer-2').map((row) => row.id)).toEqual(['other'])
    clearHomeTrendingSession('viewer-1')
    expect(readHomeTrendingSession('viewer-1')).toEqual([])
    expect(readHomeTrendingSession('viewer-2').map((row) => row.id)).toEqual(['other'])
  })

  it('does not throw when sessionStorage is unavailable', () => {
    const original = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage')
    Object.defineProperty(globalThis, 'sessionStorage', {
      configurable: true,
      get() {
        throw new Error('blocked')
      },
    })
    try {
      expect(readHomeTrendingSession('viewer-1')).toEqual([])
      expect(() => writeHomeTrendingSession('viewer-1', [item({ id: 'a', user_id: 'maya' })])).not.toThrow()
      expect(() => clearHomeTrendingSession()).not.toThrow()
    } finally {
      if (original) Object.defineProperty(globalThis, 'sessionStorage', original)
    }
  })
})
