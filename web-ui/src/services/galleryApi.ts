import { ApiError, apiRequest, getApiBaseUrl } from '@/services/api/client'
import { tokenStore } from '@/services/auth/tokenStore'

export type GallerySort =
  | 'newest'
  | 'top_rated'
  | 'trending'
  | 'following'
  | 'circle'
  | 'top10'
  | 'discover'

export type GalleryItem = {
  id: string
  design_id: string | null
  look_id: string | null
  user_id: string
  title: string
  image_url: string | null
  image_path?: string | null
  visibility: string
  rating_average: number | null
  rating_count: number
  likes_count: number
  /** Moderated ok comments — present on feed reads so immersive chat badges are honest. */
  comments_count?: number
  moderation_status: string
  created_at: string
  updated_at: string
  liked_by_me?: boolean | null
  my_score?: number | null
  /** Present when the API joins the author row. */
  username?: string | null
  /** Present when the author has a saved profile photo. */
  avatar_url?: string | null
}

export type GalleryRating = {
  id: string
  gallery_item_id: string
  user_id: string
  score: number
  created_at: string
  updated_at: string
}

export async function listGallery(opts?: {
  sort?: GallerySort
  limit?: number
  offset?: number
  /** Discover load-more: ids already shown (server skips duplicates). */
  exclude?: string[]
  signal?: AbortSignal
}): Promise<GalleryItem[]> {
  const sort = opts?.sort ?? 'newest'
  const limit = opts?.limit ?? 24
  const offset = opts?.offset ?? 0
  const q = new URLSearchParams({
    sort,
    limit: String(limit),
    offset: String(offset),
  })
  for (const id of opts?.exclude ?? []) {
    if (id) q.append('exclude', id)
  }
  return apiRequest<GalleryItem[]>(`/gallery?${q.toString()}`, {
    method: 'GET',
    signal: opts?.signal,
  })
}

/** Record unique Discover impressions for visible cards (server skips self + duplicates). */
export async function recordGalleryImpressions(
  galleryItemIds: string[],
): Promise<{ recorded: number }> {
  const ids = [...new Set(galleryItemIds.filter(Boolean))].slice(0, 100)
  if (ids.length === 0) return { recorded: 0 }
  return apiRequest<{ recorded: number }>('/gallery/impressions', {
    method: 'POST',
    body: { gallery_item_ids: ids },
  })
}

export async function getGalleryItem(
  id: string,
  signal?: AbortSignal,
): Promise<GalleryItem> {
  return apiRequest<GalleryItem>(`/gallery/${encodeURIComponent(id)}`, {
    method: 'GET',
    signal,
  })
}

/**
 * Public Runway looks for one creator (GET /gallery/user/{user_id}).
 * Backend already filters visibility=public; client re-checks as a safety net.
 */
export async function listUserGallery(
  userId: string,
  signal?: AbortSignal,
): Promise<GalleryItem[]> {
  const rows = await apiRequest<GalleryItem[]>(
    `/gallery/user/${encodeURIComponent(userId)}`,
    { method: 'GET', signal },
  )
  return rows.filter(
    (row) => row.visibility === 'public' && row.moderation_status === 'ok',
  )
}

export async function likeGalleryItem(id: string): Promise<void> {
  await apiRequest<void>(`/gallery/${encodeURIComponent(id)}/like`, { method: 'POST' })
}

export async function unlikeGalleryItem(id: string): Promise<void> {
  await apiRequest<void>(`/gallery/${encodeURIComponent(id)}/like`, { method: 'DELETE' })
}

export async function rateGalleryItem(id: string, score: number): Promise<GalleryRating> {
  return apiRequest<GalleryRating>('/ratings', {
    method: 'POST',
    body: { gallery_item_id: id, score },
  })
}

export type GalleryComment = {
  id: string
  gallery_item_id: string
  user_id: string
  body: string
  moderation_status: string
  likes_count: number
  created_at: string
  username?: string | null
  liked_by_me?: boolean | null
}

export async function listGalleryComments(
  id: string,
  signal?: AbortSignal,
): Promise<GalleryComment[]> {
  return apiRequest<GalleryComment[]>(`/gallery/${encodeURIComponent(id)}/comments`, {
    method: 'GET',
    signal,
  })
}

export async function postGalleryComment(id: string, body: string): Promise<GalleryComment> {
  return apiRequest<GalleryComment>(`/gallery/${encodeURIComponent(id)}/comments`, {
    method: 'POST',
    body: { body },
  })
}

export async function likeGalleryComment(commentId: string): Promise<void> {
  await apiRequest<void>(`/gallery/comments/${encodeURIComponent(commentId)}/like`, {
    method: 'POST',
  })
}

export async function unlikeGalleryComment(commentId: string): Promise<void> {
  await apiRequest<void>(`/gallery/comments/${encodeURIComponent(commentId)}/like`, {
    method: 'DELETE',
  })
}

/** FashionRise Social report reasons (server CHECK + FE sheet). */
export type ContentReportReason =
  | 'sexual_content'
  | 'harassment'
  | 'hate'
  | 'spam'
  | 'impersonation'
  | 'other'

export type ContentReport = {
  id: string
  gallery_item_id: string
  reported_user_id: string
  reason: ContentReportReason
  status: string
  created_at: string
}

/** Report a Social look for moderation review (auth required). */
export async function reportGalleryItem(
  id: string,
  input: { reason: ContentReportReason; details?: string },
): Promise<ContentReport> {
  return apiRequest<ContentReport>(`/gallery/${encodeURIComponent(id)}/report`, {
    method: 'POST',
    body: {
      reason: input.reason,
      details: input.details?.trim() || undefined,
    },
  })
}

export type GalleryImageVariant = 'full' | 'thumb'

/** Authenticated Runway image bytes. Home cards request the small thumb variant. */
export async function fetchGalleryImageBlob(
  galleryItemId: string,
  signal?: AbortSignal,
  variant: GalleryImageVariant = 'full',
): Promise<Blob> {
  const headers: Record<string, string> = { Accept: 'image/*,application/octet-stream' }
  const tokens = tokenStore.get()
  if (tokens?.accessToken) {
    headers.Authorization = `Bearer ${tokens.accessToken}`
  }
  const query = variant === 'thumb' ? '?variant=thumb' : ''
  let response: Response
  try {
    response = await fetch(
      `${getApiBaseUrl()}/gallery/${encodeURIComponent(galleryItemId)}/image${query}`,
      {
        method: 'GET',
        headers,
        signal,
      },
    )
  } catch {
    throw new ApiError('Unable to reach FashionRise. Check that the API is running.', 0, null)
  }
  if (!response.ok) {
    throw new ApiError('Could not load Runway image', response.status, null)
  }
  return response.blob()
}
