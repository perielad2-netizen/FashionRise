import { useEffect, useRef, useState } from 'react'
import { useAuthGalleryImage } from '@/hooks/useAuthGalleryImage'
import { listGallery, type GalleryItem } from '@/services/galleryApi'
import {
  HOME_TRENDING_FETCH,
  clearHomeTrendingSession,
  readHomeTrendingSession,
  selectHomeTrendingLooks,
  stabilizeHomeTrending,
  writeHomeTrendingSession,
} from '@/shell/homeTrending'
import styles from './HomeTrendingGallery.module.css'

type Props = {
  viewerId?: string | null
  onOpenItem: (itemId: string) => void
  onSeeAll: () => void
}

function formatRating(item: GalleryItem): string | null {
  if (item.rating_count <= 0 || item.rating_average == null || Number.isNaN(item.rating_average)) {
    return null
  }
  return item.rating_average.toFixed(1)
}

function TrendingCard({
  item,
  eager,
  onOpen,
}: {
  item: GalleryItem
  eager: boolean
  onOpen: (itemId: string) => void
}) {
  const hostRef = useRef<HTMLButtonElement>(null)
  const [visible, setVisible] = useState(eager)
  const image = useAuthGalleryImage(item.id, visible, 'thumb')
  const rating = formatRating(item)
  const username = item.username?.trim() || 'Designer'

  useEffect(() => {
    if (eager || visible) return
    const el = hostRef.current
    if (!el || typeof IntersectionObserver === 'undefined') {
      setVisible(true)
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) setVisible(true)
      },
      { root: el.parentElement, rootMargin: '80px', threshold: 0.01 },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [eager, visible])

  return (
    <button
      ref={hostRef}
      type="button"
      className={styles.card}
      onClick={() => onOpen(item.id)}
      data-testid={`home-trending-card-${item.id}`}
      aria-label={`Open ${username}'s look`}
    >
      <span className={styles.frame}>
        {image.url ? (
          <img className={styles.image} src={image.url} alt="" loading={eager ? 'eager' : 'lazy'} />
        ) : (
          <span className={styles.placeholder} aria-hidden />
        )}
        <span className={styles.shade}>
          <span className={styles.username}>{username}</span>
          <span className={styles.meta}>
            <span data-testid={`home-trending-likes-${item.id}`}>❤️ {item.likes_count}</span>
            {rating ? (
              <span data-testid={`home-trending-rating-${item.id}`}>⭐ {rating}</span>
            ) : null}
          </span>
        </span>
      </span>
    </button>
  )
}

export function HomeTrendingGallery({ viewerId, onOpenItem, onSeeAll }: Props) {
  const accountId = viewerId?.trim() || 'anon'
  const [items, setItems] = useState<GalleryItem[]>([])

  useEffect(() => {
    const controller = new AbortController()
    let cancelled = false
    void Promise.all([
      listGallery({ sort: 'trending', limit: HOME_TRENDING_FETCH, signal: controller.signal }),
      listGallery({ sort: 'newest', limit: HOME_TRENDING_FETCH, signal: controller.signal }),
    ])
      .then(([trending, newest]) => {
        if (cancelled) return
        const selected = selectHomeTrendingLooks(trending, newest)
        const next = stabilizeHomeTrending(readHomeTrendingSession(accountId), selected)
        writeHomeTrendingSession(accountId, next)
        setItems(next)
      })
      .catch(() => {
        if (cancelled) return
        // Do not keep session cards after a failed refresh; they may now be ineligible.
        clearHomeTrendingSession(accountId)
        setItems([])
      })
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [accountId])

  if (items.length === 0) return null

  return (
    <section className={styles.section} aria-labelledby="home-trending-heading" data-testid="home-trending">
      <div className={styles.header}>
        <h2 id="home-trending-heading" className={styles.heading}>
          🔥 Trending
        </h2>
        <button type="button" className={styles.seeAll} onClick={onSeeAll} data-testid="home-trending-see-all">
          See all →
        </button>
      </div>
      <div className={styles.track} data-testid="home-trending-track">
        {items.map((item, index) => (
          <TrendingCard key={item.id} item={item} eager={index < 3} onOpen={onOpenItem} />
        ))}
      </div>
    </section>
  )
}
