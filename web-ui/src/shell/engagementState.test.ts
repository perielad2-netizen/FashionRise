import { describe, expect, it } from 'vitest'
import { communityRatingText, mergePendingEngagement, staleRefreshSince } from './engagementState'
import type { GalleryItem } from '@/services/galleryApi'

const item = {
  id: 'look-1',
  liked_by_me: false,
  likes_count: 2,
  my_score: 7,
  rating_average: 8.5,
} as GalleryItem

describe('engagementState', () => {
  it('keeps in-flight like and score overlays on a refresh', () => {
    const merged = mergePendingEngagement(
      { ...item, liked_by_me: false, likes_count: 2, my_score: 7 },
      { liked: true, count: 3 },
      { score: 9 },
    )
    expect(merged.liked_by_me).toBe(true)
    expect(merged.likes_count).toBe(3)
    expect(merged.my_score).toBe(9)
    expect(merged.rating_average).toBe(8.5)
  })

  it('ignores a stale refresh after a newer like or rating', () => {
    const merged = mergePendingEngagement(
      { ...item, liked_by_me: true, likes_count: 3, my_score: 8, rating_average: 8 },
      null,
      null,
      { ...item, liked_by_me: false, likes_count: 2, my_score: 9, rating_average: 8.4 },
      { like: true, score: true },
    )
    expect(merged.liked_by_me).toBe(false)
    expect(merged.likes_count).toBe(2)
    expect(merged.my_score).toBe(9)
    expect(merged.rating_average).toBe(8.4)
  })

  it('treats a refresh that started during a pending mutation as stale after it completes', () => {
    expect(
      staleRefreshSince(
        {
          likePending: true,
          scorePending: false,
          commentPending: false,
          likeSeq: 1,
          scoreSeq: 0,
          commentSeq: 0,
        },
        { likeSeq: 1, scoreSeq: 0, commentSeq: 0 },
      ),
    ).toEqual({ like: true, score: false, comment: false })
  })

  it('shows the community average and falls back when none exists', () => {
    expect(communityRatingText(8.5, 'Rate')).toBe('8.5')
    expect(communityRatingText(null, 'Rate')).toBe('Rate')
  })
})
