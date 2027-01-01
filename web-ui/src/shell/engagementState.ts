import type { GalleryItem } from '@/services/galleryApi'

export type PendingLike = { liked: boolean; count: number }
export type PendingScore = { score: number | null }

export function mergePendingEngagement(
  fresh: GalleryItem,
  pendingLike: PendingLike | null,
  pendingScore: PendingScore | null,
  current?: GalleryItem | null,
  stale?: { like?: boolean; score?: boolean; comment?: boolean },
): GalleryItem {
  const merged: GalleryItem = {
    ...fresh,
    ...(pendingLike
      ? { liked_by_me: pendingLike.liked, likes_count: pendingLike.count }
      : {}),
    ...(pendingScore ? { my_score: pendingScore.score } : {}),
  }
  if (!current) return merged
  if (stale?.like && !pendingLike) {
    merged.liked_by_me = current.liked_by_me
    merged.likes_count = current.likes_count
  }
  if (stale?.score && !pendingScore) {
    merged.my_score = current.my_score
    merged.rating_average = current.rating_average
    merged.rating_count = current.rating_count
  }
  if (stale?.comment) {
    merged.comments_count = current.comments_count
  }
  return merged
}

export type RefreshStartSnapshot = {
  likePending: boolean
  scorePending: boolean
  commentPending: boolean
  likeSeq: number
  scoreSeq: number
  commentSeq: number
}

export function staleRefreshSince(
  started: RefreshStartSnapshot,
  now: { likeSeq: number; scoreSeq: number; commentSeq: number },
): { like: boolean; score: boolean; comment: boolean } {
  return {
    like: started.likePending || started.likeSeq !== now.likeSeq,
    score: started.scorePending || started.scoreSeq !== now.scoreSeq,
    comment: started.commentPending || started.commentSeq !== now.commentSeq,
  }
}

export function communityRatingText(
  average: number | null | undefined,
  emptyLabel: string,
): string {
  if (average == null || Number.isNaN(Number(average))) return emptyLabel
  return Number(average).toFixed(1)
}
