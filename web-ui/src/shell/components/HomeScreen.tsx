import { useEffect, useRef } from 'react'
import { ChevronRight, FolderHeart, Images, Shirt, Sparkles, UserRound } from 'lucide-react'
import { isFittingRoomUiEnabled } from '@/config/fittingRoomUi'
import { isMyCroquisUiEnabled } from '@/config/myCroquisUi'
import type { NavDestination } from '@/shell/components/GlobalNavigation'
import { HomeBeforeAfterGallery } from '@/shell/components/HomeBeforeAfterGallery'
import { HomeTrendingGallery } from '@/shell/components/HomeTrendingGallery'
import type { AuthorizedHomeExample } from '@/shell/homeAuthorizedExamples'
import styles from './HomeScreen.module.css'

const HOME_SCROLL_KEY = 'fr-home-scroll-top'

type Props = {
  username: string
  viewerId?: string | null
  onNavigate: (destination: NavDestination) => void
  onOpenFashionRiseItem?: (itemId: string) => void
  /** Test-only override for V2-0031 authorized examples. */
  homeExamples?: readonly AuthorizedHomeExample[]
}

const DESTINATIONS: Array<{
  id: NavDestination
  label: string
  hint: string
  icon: typeof Sparkles
  requiresMyCroquis?: boolean
  requiresFittingRoom?: boolean
}> = [
  {
    id: 'designs',
    label: 'My Designs',
    hint: 'Saved sketches and drafts',
    icon: FolderHeart,
  },
  {
    id: 'looks',
    label: 'My Looks',
    hint: 'Magic looks & tech packs',
    icon: Images,
  },
  {
    id: 'croquis',
    label: 'My Models',
    hint: 'Personal croquis',
    icon: UserRound,
    requiresMyCroquis: true,
  },
  {
    id: 'fitting-room',
    label: 'Fitting Room',
    hint: 'Try on with your photo',
    icon: Shirt,
    requiresFittingRoom: true,
  },
]

export function HomeScreen({
  username: _username,
  viewerId,
  onNavigate,
  onOpenFashionRiseItem,
  homeExamples,
}: Props) {
  const croquisEnabled = isMyCroquisUiEnabled()
  const fittingRoomEnabled = isFittingRoomUiEnabled()
  const screenRef = useRef<HTMLElement>(null)
  const destinations = DESTINATIONS.filter((item) => {
    if (item.requiresMyCroquis) return croquisEnabled
    if (item.requiresFittingRoom) return fittingRoomEnabled
    return true
  })

  useEffect(() => {
    const el = screenRef.current
    if (!el) return
    let saved = 0
    try {
      saved = Number(sessionStorage.getItem(HOME_SCROLL_KEY) || '0')
    } catch {
      saved = 0
    }
    let restored = false
    const restore = () => {
      if (restored || !Number.isFinite(saved) || saved <= 0) return
      // Trending loads after the first paint, so wait until the page is tall enough.
      if (el.scrollHeight - el.clientHeight < saved) return
      el.scrollTop = saved
      restored = true
    }
    restore()
    const raf = window.requestAnimationFrame(restore)
    const later = window.setTimeout(restore, 80)
    const observer =
      typeof MutationObserver === 'undefined'
        ? null
        : new MutationObserver(() => {
            restore()
          })
    observer?.observe(el, { childList: true, subtree: true })
    const persist = (fromUnmount = false) => {
      try {
        const top = el.scrollTop
        const previous = Number(sessionStorage.getItem(HOME_SCROLL_KEY) || '0')
        // Leaving Home can clamp scrollTop to 0 before the saved position is restored.
        if (top === 0 && previous > 0 && (fromUnmount || !el.isConnected)) return
        sessionStorage.setItem(HOME_SCROLL_KEY, String(top))
      } catch {
        /* ignore */
      }
    }
    const onScroll = () => persist()
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      persist(true)
      window.cancelAnimationFrame(raf)
      window.clearTimeout(later)
      observer?.disconnect()
      el.removeEventListener('scroll', onScroll)
    }
  }, [])

  return (
    <section ref={screenRef} className={styles.screen} aria-labelledby="home-headline" data-testid="home-screen">
      <header className={styles.hero}>
        <div className={styles.copy}>
          <p className={styles.brandMark}>
            Fashion<span>Rise</span>
          </p>
        </div>
      </header>

      <div className={styles.lookStage}>
        <HomeBeforeAfterGallery examples={homeExamples} />
      </div>

      <div className={styles.actionBand}>
        <h1 id="home-headline" className={styles.tagline}>
          Sketch it. See it come to life.
        </h1>
        <p className={styles.lead}>Turn your fashion ideas into stunning AI creations.</p>
        <div className={styles.heroCtas}>
          <button
            type="button"
            className={styles.primaryCta}
            onClick={() => onNavigate('create')}
            data-testid="home-start-creating"
          >
            <Sparkles size={18} aria-hidden />
            Start creating
          </button>
          <button
            type="button"
            className={styles.featuredCta}
            onClick={() => onNavigate('fashionrise')}
            data-testid="home-open-fashionrise"
          >
            ✨ See Designers’ Magic
          </button>
        </div>
      </div>

      <HomeTrendingGallery
        key={viewerId ?? 'anon'}
        viewerId={viewerId}
        onSeeAll={() => onNavigate('fashionrise')}
        onOpenItem={(itemId) => {
          const el = screenRef.current
          if (el) {
            try {
              sessionStorage.setItem(HOME_SCROLL_KEY, String(el.scrollTop))
            } catch {
              /* ignore */
            }
          }
          if (onOpenFashionRiseItem) onOpenFashionRiseItem(itemId)
          else onNavigate('fashionrise')
        }}
      />

      <div className={styles.studioBlock}>
        <p className={styles.sectionLabel}>Your studio</p>
        <nav className={styles.destinations} aria-label="Studio destinations">
          {destinations.map((item) => {
            const Icon = item.icon
            return (
              <button
                key={item.id}
                type="button"
                className={styles.destination}
                onClick={() => onNavigate(item.id)}
              >
                <span className={styles.destinationIcon} aria-hidden>
                  <Icon size={20} strokeWidth={1.75} />
                </span>
                <span className={styles.destinationText}>
                  <span className={styles.destinationLabel}>{item.label}</span>
                  <span className={styles.destinationHint}>{item.hint}</span>
                </span>
                <ChevronRight className={styles.destinationChevron} size={18} aria-hidden />
              </button>
            )
          })}
        </nav>
      </div>
    </section>
  )
}
