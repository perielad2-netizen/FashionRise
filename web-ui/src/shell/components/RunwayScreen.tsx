import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
} from 'react'
import { createPortal } from 'react-dom'
import {
  Bell,
  BellOff,
  ChevronLeft,
  Flag,
  Globe2,
  Heart,
  MessageCircle,
  MoreHorizontal,
  Check,
  RefreshCw,
  Search,
  Shirt,
  Sparkles,
  Star,
  StarOff,
  User,
  UserPlus,
  Users,
  X,
} from 'lucide-react'
import { ConfirmDialog } from '@/components/studio/ConfirmDialog'
import { communityRatingText, mergePendingEngagement, staleRefreshSince } from '@/shell/engagementState'
import { isFreshLook } from '@/shell/freshLook'
import { insertQuickComment, QUICK_COMMENTS } from '@/shell/quickComments'
import { RateLookSheet } from '@/shell/components/RateLookSheet'
import { unpublishLookFromRunway } from '@/services/looksApi'
import {
  fetchGalleryImageBlob,
  getGalleryItem,
  likeGalleryItem,
  listGallery,
  likeGalleryComment,
  postGalleryComment,
  rateGalleryItem,
  recordGalleryImpressions,
  unlikeGalleryComment,
  unlikeGalleryItem,
  type GalleryComment,
  type GalleryItem,
} from '@/services/galleryApi'
import {
  useLiveGalleryComments,
  type CommentLikeMutationHandle,
} from '@/lib/useLiveGalleryComments'
import {
  acceptFriendRequest,
  listFriendRequests,
  listFriends,
  listOutgoingFriendRequests,
  rejectFriendRequest,
  removeFriend,
  requestFriendByUserId,
  searchFriends,
  type FriendSearchHit,
  type Friendship,
} from '@/services/friendsApi'
import {
  onAndroidEditableFocus,
  shouldIgnoreOverlayDismiss,
} from '@/lib/androidKeyboardInput'
import { ApiError } from '@/services/api/client'
import { useAuth } from '@/services/auth/AuthProvider'
import { formatNativePushRegistrationFailureMessage } from '@/services/native/nativePush'
import { isNativeShell } from '@/services/native/platform'
import {
  disableRunwayPush,
  enableRunwayPush,
  ensureDefaultRunwayPush,
  pushSupported,
  runwayPushIsEnabled,
} from '@/services/pushApi'
import { isFittingRoomUiEnabled } from '@/config/fittingRoomUi'
import {
  peekGalleryImageUrl,
  preloadGalleryImages,
  useAuthGalleryImage,
} from '@/hooks/useAuthGalleryImage'
import {
  blobToFittingRoomDataUrl,
  plantFittingRoomGarment,
} from '@/lib/fittingRoomStore'
import {
  followCreator,
  getFollowStatus,
  profileAvatarSrc,
  unfollowCreator,
} from '@/services/profilesApi'
import {
  __followStatusCacheTestUtils,
  applyFetchedFollowStatus,
  followStatusCacheKey,
  peekFollowStatus,
  publishFollowStatus,
  subscribeFollowStatus,
} from '@/lib/followStatusStore'
import { FriendProfilePanel, type DesignerRef } from '@/shell/components/FriendProfilePanel'
import { ReportLookSheet } from '@/shell/components/ReportLookSheet'
import styles from './RunwayScreen.module.css'

export { __followStatusCacheTestUtils, followStatusCacheKey }

type Props = {
  onOpenCreate: () => void
  onOpenLooks: () => void
  /** Open Fitting Room after planting a Social look as clothing. */
  onOpenFittingRoom?: () => void
  /** Deep-link from Home header avatar → open own editable profile. */
  openOwnProfile?: boolean
  onOwnProfileConsumed?: () => void
  /** Deep-link → open Manage friends (`?friends=1`). */
  openFriends?: boolean
  /** Optional friends subsection from push (`section=requests|accepted`). */
  friendsSection?: 'requests' | 'accepted' | null
  /** Optional friendship id to highlight in Manage friends. */
  focusFriendshipId?: string | null
  onFriendsConsumed?: () => void
  /** Push deep-link: public GalleryItem UUID (`?item=`). Not My Looks `?look=`. */
  focusGalleryItemId?: string | null
  focusOpenComments?: boolean
  focusCommentId?: string | null
  onGalleryFocusConsumed?: () => void
  /**
   * Notify shell whether FashionRise is showing the immersive feed.
   * false → GlobalHeader (profile, Friends manage, etc.); true → full-bleed feed.
   */
  onImmersiveFeedChange?: (immersiveFeed: boolean) => void
  /** Bump from shell when user chooses FashionRise in the nav — closes profile and returns to the feed. */
  feedFocusToken?: number
}

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | {
      status: 'ready'
      discover: GalleryItem[]
      circle: GalleryItem[]
      following: GalleryItem[]
      top10: GalleryItem[]
    }

type FriendsState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | {
      status: 'ready'
      friends: Friendship[]
      requests: Friendship[]
      /** Pending requests you sent — persist when leaving/reopening Friends. */
      sent: Friendship[]
    }

type TabId = 'discover' | 'feed' | 'following' | 'top' | 'friends'
type BrowseSheet = 'top10' | 'circle' | 'following' | 'discover'
type TopLimit = 10 | 20 | 50

/** Browse sheets stay available for tests/deep links — not shown as feed filters. */
const TOP_LIMIT_DEFAULT: TopLimit = 10
/** First paint: tiny page so FashionRise is not a black screen waiting on a full batch. */
const DISCOVER_BOOTSTRAP_SIZE = 3
/** Subsequent Discover pages (scroll / quiet backfill after bootstrap). */
const DISCOVER_PAGE_SIZE = 24
/** Decode this many looks ahead of the snapped card. */
const FEED_PRELOAD_AHEAD = 3

/** Batch unique Discover impressions only after cards become meaningfully visible. */
function useDiscoverImpressionReporter() {
  const pendingRef = useRef<Set<string>>(new Set())
  const sentRef = useRef<Set<string>>(new Set())
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [])

  return useCallback((galleryItemId: string) => {
    if (!galleryItemId || sentRef.current.has(galleryItemId)) return
    pendingRef.current.add(galleryItemId)
    if (timerRef.current) return
    timerRef.current = setTimeout(() => {
      timerRef.current = null
      const ids = [...pendingRef.current]
      pendingRef.current.clear()
      if (ids.length === 0) return
      for (const id of ids) sentRef.current.add(id)
      void recordGalleryImpressions(ids).catch(() => {
        for (const id of ids) sentRef.current.delete(id)
      })
    }, 350)
  }, [])
}

function formatCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`
  if (n >= 10_000) return `${Math.round(n / 1000)}K`
  if (n >= 1_000) return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}K`
  return String(n)
}

export function RunwayScreen({
  onOpenCreate,
  onOpenLooks,
  onOpenFittingRoom,
  openOwnProfile = false,
  onOwnProfileConsumed,
  openFriends = false,
  friendsSection = null,
  focusFriendshipId = null,
  onFriendsConsumed,
  focusGalleryItemId = null,
  focusOpenComments = false,
  focusCommentId = null,
  onGalleryFocusConsumed,
  onImmersiveFeedChange,
  feedFocusToken = 0,
}: Props) {
  const { user } = useAuth()
  const viewerId = user?.id ?? null
  const viewerUsername = user?.username ?? null
  const [tab, setTab] = useState<TabId>('discover')
  const [browseSheet, setBrowseSheet] = useState<BrowseSheet | null>(null)
  const [topLimit] = useState<TopLimit>(TOP_LIMIT_DEFAULT)
  const [state, setState] = useState<LoadState>({ status: 'loading' })
  const [discoverHasMore, setDiscoverHasMore] = useState(true)
  const [discoverLoadingMore, setDiscoverLoadingMore] = useState(false)
  /** Snapped immersive card — first look starts at 0; swipe updates this. */
  const [activeFeedIndex, setActiveFeedIndex] = useState(0)
  /** One quiet backfill after bootstrap — further pages use the scroll sentinel. */
  const discoverPrefillDoneRef = useRef(false)
  const reportDiscoverImpression = useDiscoverImpressionReporter()
  const [friendsState, setFriendsState] = useState<FriendsState>({ status: 'loading' })
  const [friendQuery, setFriendQuery] = useState('')
  const [friendHits, setFriendHits] = useState<FriendSearchHit[] | null>(null)
  const [friendSearchBusy, setFriendSearchBusy] = useState(false)
  const [friendBusy, setFriendBusy] = useState(false)
  const [friendNotice, setFriendNotice] = useState<string | null>(null)
  const [friendsPanelSection, setFriendsPanelSection] = useState<'requests' | 'accepted' | null>(
    null,
  )
  const [highlightFriendshipId, setHighlightFriendshipId] = useState<string | null>(null)
  const [pinnedFocusItem, setPinnedFocusItem] = useState<GalleryItem | null>(null)
  const [focusNotice, setFocusNotice] = useState<string | null>(null)
  const [cardAutoOpenComments, setCardAutoOpenComments] = useState(false)
  const [cardFocusCommentId, setCardFocusCommentId] = useState<string | null>(null)
  const galleryFocusGenRef = useRef(0)
  const pinnedCardRef = useRef<HTMLLIElement | null>(null)
  const [pushOn, setPushOn] = useState(false)
  const [pushBusy, setPushBusy] = useState(false)
  const [pushLocked, setPushLocked] = useState(false)
  const [pushNotice, setPushNotice] = useState<string | null>(null)
  const [pushNeedsGesture, setPushNeedsGesture] = useState(false)
  const [viewingDesigner, setViewingDesigner] = useState<DesignerRef | null>(null)
  const [openOwnProfileEditing, setOpenOwnProfileEditing] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  // Close Account menu on outside tap / Escape — same pattern as WorkspaceHeader (V2-0001).
  useEffect(() => {
    if (!menuOpen) return
    const onDoc = (e: Event) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false)
    }
    document.addEventListener('pointerdown', onDoc)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDoc)
      document.removeEventListener('keydown', onKey)
    }
  }, [menuOpen])

  useEffect(() => {
    if (!openOwnProfile || !viewerId) return
    // Show the designed profile first — edit opens from Edit Designer Card.
    setOpenOwnProfileEditing(false)
    setViewingDesigner({
      user_id: viewerId,
      username: viewerUsername || undefined,
    })
    onOwnProfileConsumed?.()
  }, [openOwnProfile, onOwnProfileConsumed, viewerId, viewerUsername])

  useEffect(() => {
    if (!openFriends) return
    setViewingDesigner(null)
    setBrowseSheet(null)
    setMenuOpen(false)
    setTab('friends')
    setFriendsPanelSection(friendsSection)
    setHighlightFriendshipId(focusFriendshipId)
    onFriendsConsumed?.()
  }, [openFriends, friendsSection, focusFriendshipId, onFriendsConsumed])

  // Push / deep-link: pin exact GalleryItem and scroll it into view.
  useEffect(() => {
    const itemId = (focusGalleryItemId || '').trim()
    if (!itemId) {
      // Leaving a notification target clears pin when URL focus is gone after consume
      // only if we are no longer on discover with an active pin from a prior gen — keep pin
      // until a new focus or explicit removal.
      return
    }
    const gen = ++galleryFocusGenRef.current
    setViewingDesigner(null)
    setBrowseSheet(null)
    setMenuOpen(false)
    setTab('discover')
    setFocusNotice(null)
    setCardAutoOpenComments(false)
    setCardFocusCommentId(null)
    setPinnedFocusItem(null)
    let cancelled = false
    void getGalleryItem(itemId)
      .then((item) => {
        if (cancelled || gen !== galleryFocusGenRef.current) return
        setPinnedFocusItem(item)
        setCardAutoOpenComments(Boolean(focusOpenComments))
        setCardFocusCommentId(focusCommentId)
        onGalleryFocusConsumed?.()
      })
      .catch(() => {
        if (cancelled || gen !== galleryFocusGenRef.current) return
        setPinnedFocusItem(null)
        setCardAutoOpenComments(false)
        setCardFocusCommentId(null)
        setFocusNotice('That look is no longer available.')
        onGalleryFocusConsumed?.()
      })
    return () => {
      cancelled = true
    }
  }, [
    focusGalleryItemId,
    focusOpenComments,
    focusCommentId,
    onGalleryFocusConsumed,
  ])

  useEffect(() => {
    if (!pinnedFocusItem) return
    const el = pinnedCardRef.current
    if (!el) return
    requestAnimationFrame(() => {
      el.scrollIntoView({ block: 'start', behavior: 'smooth' })
    })
  }, [pinnedFocusItem?.id, cardFocusCommentId, cardAutoOpenComments])

  const immersiveFeed = !viewingDesigner && tab !== 'friends'
  useEffect(() => {
    onImmersiveFeedChange?.(immersiveFeed)
    return () => onImmersiveFeedChange?.(true)
  }, [immersiveFeed, onImmersiveFeedChange])

  const feedFocusSeenRef = useRef(feedFocusToken)
  useEffect(() => {
    if (feedFocusSeenRef.current === feedFocusToken) return
    feedFocusSeenRef.current = feedFocusToken
    setViewingDesigner(null)
    setOpenOwnProfileEditing(false)
    setBrowseSheet(null)
    setMenuOpen(false)
    setTab('discover')
  }, [feedFocusToken])

  const applyPushAutoEnable = useCallback(async (fromGesture: boolean) => {
    setPushBusy(true)
    try {
      // #303: native shell uses fail-closed nativePush via pushApi (flags OFF ⇒ disabled).
      const { on, result } = await ensureDefaultRunwayPush()
      if (on) {
        setPushOn(true)
        setPushLocked(false)
        setPushNeedsGesture(false)
        if (result === 'granted') {
          setPushNotice('Push on — we’ll notify likes, scores, and comments')
        }
        return
      }
      if (result === 'disabled') {
        setPushOn(false)
        setPushLocked(true)
        setPushNeedsGesture(false)
        setPushNotice(
          isNativeShell()
            ? 'Native push isn’t enabled on the server yet'
            : 'Push isn’t configured on the server yet',
        )
        return
      }
      if (result === 'skipped') {
        setPushOn(false)
        setPushNeedsGesture(false)
        return
      }
      if (
        result === 'denied' &&
        !fromGesture &&
        !isNativeShell() &&
        typeof Notification !== 'undefined' &&
        Notification.permission === 'default'
      ) {
        // Browsers often block permission prompts without a tap — retry on next interaction.
        setPushNeedsGesture(true)
        return
      }
      if (result === 'denied') {
        setPushNotice(
          isNativeShell()
            ? 'Notifications blocked in system settings'
            : 'Notifications blocked in browser settings',
        )
        setPushNeedsGesture(false)
      } else if (result === 'registration_failed') {
        setPushNotice(
          isNativeShell()
            ? formatNativePushRegistrationFailureMessage()
            : 'Could not register for browser push. Check notification permission and try again.',
        )
        setPushNeedsGesture(false)
      } else if (result === 'unsupported') {
        setPushLocked(true)
        setPushNotice('Push needs a modern browser (or install the app to Home Screen on iPhone).')
      }
      setPushOn(false)
    } catch {
      setPushOn(false)
    } finally {
      setPushBusy(false)
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        const on = await runwayPushIsEnabled()
        if (cancelled) return
        if (on) {
          setPushOn(true)
          setPushLocked(false)
          return
        }
        await applyPushAutoEnable(false)
      } catch {
        if (!cancelled) setPushOn(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [applyPushAutoEnable])

  const onRunwayGestureForPush = useCallback(() => {
    if (pushLocked || !pushNeedsGesture || pushBusy) return
    void applyPushAutoEnable(true)
  }, [applyPushAutoEnable, pushBusy, pushLocked, pushNeedsGesture])

  const onTogglePush = useCallback(async () => {
    if (pushLocked && !pushOn) return
    setPushBusy(true)
    setPushNotice(null)
    setPushNeedsGesture(false)
    try {
      // #303: Capacitor uses nativePush through pushApi (never Web Push in the shell).
      if (pushOn) {
        await disableRunwayPush()
        setPushOn(false)
        setPushNotice('Push off for this device')
        return
      }
      if (!isNativeShell() && !pushSupported()) {
        setPushLocked(true)
        setPushNotice('Push needs a modern browser (or install the app to Home Screen on iPhone).')
        return
      }
      const result = await enableRunwayPush()
      if (result === 'granted') {
        setPushOn(true)
        setPushLocked(false)
        setPushNotice('Push on — we’ll notify likes, scores, and comments')
      } else if (result === 'denied') {
        setPushNotice(
          isNativeShell()
            ? 'Notifications blocked in system settings'
            : 'Notifications blocked in browser settings',
        )
      } else if (result === 'registration_failed') {
        setPushOn(false)
        setPushNotice(
          isNativeShell()
            ? formatNativePushRegistrationFailureMessage()
            : 'Could not register for browser push. Check notification permission and try again.',
        )
      } else if (result === 'disabled') {
        setPushOn(false)
        setPushLocked(true)
        setPushNotice(
          isNativeShell()
            ? 'Native push isn’t enabled on the server yet'
            : 'Push isn’t configured on the server yet',
        )
      } else {
        setPushLocked(true)
        setPushNotice('Push isn’t supported here')
      }
    } catch (err) {
      setPushNotice(err instanceof ApiError ? err.message : 'Could not update push')
    } finally {
      setPushBusy(false)
    }
  }, [pushLocked, pushOn])

  const load = useCallback(async (signal?: AbortSignal) => {
    if (tab === 'friends') {
      setFriendsState({ status: 'loading' })
      setFriendNotice(null)
      try {
        const [friends, requests, sent] = await Promise.all([
          listFriends(signal),
          listFriendRequests(signal),
          listOutgoingFriendRequests(signal),
        ])
        if (signal?.aborted) return
        setFriendsState({ status: 'ready', friends, requests, sent })
      } catch (err) {
        if (signal?.aborted) return
        const message =
          err instanceof ApiError
            ? err.message
            : err instanceof Error
              ? err.message
              : 'Could not load friends'
        setFriendsState({ status: 'error', message })
      }
      return
    }

    setState({ status: 'loading' })
    try {
      if (tab === 'top') {
        const top10 = await listGallery({ sort: 'top10', limit: topLimit, signal })
        if (signal?.aborted) return
        setState({ status: 'ready', discover: [], circle: [], following: [], top10 })
        return
      }
      if (tab === 'following') {
        const following = await listGallery({ sort: 'following', limit: 48, signal })
        if (signal?.aborted) return
        setState({ status: 'ready', discover: [], circle: [], following, top10: [] })
        return
      }
      if (tab === 'discover') {
        // Bootstrap a few cards first so the feed paints immediately; load-more
        // (and a quiet backfill effect) continue toward a normal page size.
        discoverPrefillDoneRef.current = false
        const discover = await listGallery({
          sort: 'discover',
          limit: DISCOVER_BOOTSTRAP_SIZE,
          signal,
        })
        if (signal?.aborted) return
        setDiscoverHasMore(discover.length >= DISCOVER_BOOTSTRAP_SIZE)
        setState({ status: 'ready', discover, circle: [], following: [], top10: [] })
        // Impressions are recorded only when cards become meaningfully visible
        // (IntersectionObserver) — never for an entire API batch on load.
        return
      }
      const circle = await listGallery({ sort: 'circle', limit: 48, signal })
      if (signal?.aborted) return
      setState({ status: 'ready', discover: [], circle, following: [], top10: [] })
    } catch (err) {
      if (signal?.aborted) return
      const message =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Could not load FashionRise'
      setState({ status: 'error', message })
    }
  }, [tab, topLimit])

  useEffect(() => {
    const ac = new AbortController()
    void load(ac.signal)
    return () => ac.abort()
  }, [load])

  useEffect(() => {
    setActiveFeedIndex(0)
  }, [tab, pinnedFocusItem?.id])

  useEffect(() => {
    if (state.status !== 'ready' || tab === 'friends') return
    const items =
      tab === 'top'
        ? state.top10
        : tab === 'following'
          ? state.following
          : tab === 'feed'
            ? state.circle
            : state.discover
    const display =
      tab === 'discover' && pinnedFocusItem
        ? [pinnedFocusItem, ...items.filter((row) => row.id !== pinnedFocusItem.id)]
        : items
    const from = Math.max(0, activeFeedIndex)
    const windowItems = display.slice(from, from + 1 + FEED_PRELOAD_AHEAD)
    const ids = windowItems
      .filter((row) => row.look_id)
      .map((row) => row.id)
    // First visible look first, then the next three.
    preloadGalleryImages(ids)
  }, [activeFeedIndex, pinnedFocusItem, state, tab])

  const loadMoreDiscover = useCallback(async () => {
    if (discoverLoadingMore || !discoverHasMore || state.status !== 'ready') return
    setDiscoverLoadingMore(true)
    try {
      const exclude = state.discover.map((item) => item.id)
      const more = await listGallery({
        sort: 'discover',
        limit: DISCOVER_PAGE_SIZE,
        exclude,
      })
      setDiscoverHasMore(more.length >= DISCOVER_PAGE_SIZE)
      if (more.length === 0) return
      setState((prev) => {
        if (prev.status !== 'ready') return prev
        const seen = new Set(prev.discover.map((item) => item.id))
        const merged = [...prev.discover]
        for (const item of more) {
          if (seen.has(item.id)) continue
          seen.add(item.id)
          merged.push(item)
        }
        return { ...prev, discover: merged }
      })
    } catch {
      // Keep hasMore true so a later scroll near the end can retry.
    } finally {
      setDiscoverLoadingMore(false)
    }
  }, [discoverHasMore, discoverLoadingMore, state])

  const openBrowseSheet = useCallback(
    async (sheet: Exclude<BrowseSheet, 'discover'>) => {
      setMenuOpen(false)
      try {
        if (sheet === 'top10') {
          const top10 = await listGallery({ sort: 'top10', limit: topLimit })
          setState((prev) =>
            prev.status === 'ready'
              ? { ...prev, top10 }
              : { status: 'ready', discover: [], circle: [], following: [], top10 },
          )
        } else if (sheet === 'following') {
          const following = await listGallery({ sort: 'following', limit: 48 })
          setState((prev) =>
            prev.status === 'ready'
              ? { ...prev, following }
              : { status: 'ready', discover: [], circle: [], following, top10: [] },
          )
        } else {
          const circle = await listGallery({ sort: 'circle', limit: 48 })
          setState((prev) =>
            prev.status === 'ready'
              ? { ...prev, circle }
              : { status: 'ready', discover: [], circle, following: [], top10: [] },
          )
        }
        setBrowseSheet(sheet)
      } catch (err) {
        setState({
          status: 'error',
          message:
            err instanceof ApiError
              ? err.message
              : err instanceof Error
                ? err.message
                : 'Could not load FashionRise',
        })
      }
    },
    [topLimit],
  )

  const discoverSentinelRef = useRef<HTMLLIElement | null>(null)
  const discoverCount = state.status === 'ready' ? state.discover.length : 0

  // After bootstrap paints, quietly fetch the next Discover page so swipe/scroll
  // already has buffer — without holding the first paint for 24+ JSON rows.
  useEffect(() => {
    if (tab !== 'discover' || state.status !== 'ready') return
    if (!discoverHasMore || discoverLoadingMore) return
    if (discoverPrefillDoneRef.current) return
    if (state.discover.length === 0) return
    if (state.discover.length >= DISCOVER_PAGE_SIZE) return
    discoverPrefillDoneRef.current = true
    void loadMoreDiscover()
  }, [tab, state, discoverHasMore, discoverLoadingMore, loadMoreDiscover])

  useEffect(() => {
    if (tab !== 'discover' || !discoverHasMore || state.status !== 'ready') return
    const node = discoverSentinelRef.current
    if (!node || typeof IntersectionObserver === 'undefined') return
    const root = node.parentElement
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return
        void loadMoreDiscover()
      },
      { root, rootMargin: '140% 0px', threshold: 0 },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [discoverCount, discoverHasMore, loadMoreDiscover, state.status, tab])

  const onSearchFriends = useCallback(
    async (event: FormEvent) => {
      event.preventDefault()
      const q = friendQuery.trim()
      if (!q || friendSearchBusy) return
      setFriendSearchBusy(true)
      setFriendNotice(null)
      try {
        const hits = await searchFriends(q)
        setFriendHits(hits)
        if (hits.length === 0) {
          setFriendNotice(`No designers match “${q}”.`)
        }
      } catch (err) {
        // Keep results unset on failure — do not show a fake empty "no match" list.
        setFriendHits(null)
        const raw =
          err instanceof ApiError
            ? err.message
            : err instanceof Error
              ? err.message
              : 'Could not search designers.'
        // Generic API 403 copy mentions Studio sketches — rewrite for Friends.
        const message = /sketch is unchanged/i.test(raw)
          ? 'Could not search designers right now. Please try again.'
          : raw
        setFriendNotice(message)
      } finally {
        setFriendSearchBusy(false)
      }
    },
    [friendQuery, friendSearchBusy],
  )

  const onRequestFromSearch = useCallback(
    async (userId: string) => {
      if (friendBusy) return
      setFriendBusy(true)
      setFriendNotice(null)
      try {
        const row = await requestFriendByUserId(userId)
        const label = row.friend.display_name || row.friend.username
        setFriendNotice(
          row.status === 'accepted'
            ? `${label} is now in your friends circle.`
            : `Request sent to ${label}.`,
        )
        setFriendHits((prev) =>
          (prev || []).map((hit) =>
            hit.user.user_id === userId
              ? {
                  ...hit,
                  relationship: row.status === 'accepted' ? 'accepted' : 'pending_out',
                  friendship_id: row.id,
                }
              : hit,
          ),
        )
        await load()
      } catch (err) {
        setFriendNotice(
          err instanceof ApiError
            ? err.message
            : err instanceof Error
              ? err.message
              : 'Could not send friend request.',
        )
      } finally {
        setFriendBusy(false)
      }
    },
    [friendBusy, load],
  )

  const onAccept = useCallback(
    async (friendshipId: string) => {
      setFriendBusy(true)
      setFriendNotice(null)
      try {
        const row = await acceptFriendRequest(friendshipId)
        setFriendNotice(
          `${row.friend.display_name || row.friend.username} is now in your friends circle.`,
        )
        await load()
      } catch (err) {
        setFriendNotice(err instanceof ApiError ? err.message : 'Could not accept request.')
      } finally {
        setFriendBusy(false)
      }
    },
    [load],
  )

  const onReject = useCallback(
    async (friendshipId: string, label: string) => {
      setFriendBusy(true)
      setFriendNotice(null)
      try {
        await rejectFriendRequest(friendshipId)
        setFriendNotice(`Rejected ${label}.`)
        await load()
      } catch (err) {
        setFriendNotice(err instanceof ApiError ? err.message : 'Could not reject request.')
      } finally {
        setFriendBusy(false)
      }
    },
    [load],
  )

  const onRemove = useCallback(
    async (friendUserId: string, label: string) => {
      setFriendBusy(true)
      setFriendNotice(null)
      try {
        await removeFriend(friendUserId)
        setFriendNotice(`Removed ${label} from friends.`)
        await load()
      } catch (err) {
        setFriendNotice(err instanceof ApiError ? err.message : 'Could not remove friend.')
      } finally {
        setFriendBusy(false)
      }
    },
    [load],
  )

  const onCancelSent = useCallback(
    async (friendUserId: string, label: string) => {
      setFriendBusy(true)
      setFriendNotice(null)
      try {
        await removeFriend(friendUserId)
        setFriendNotice(`Cancelled request to ${label}.`)
        await load()
      } catch (err) {
        setFriendNotice(
          err instanceof ApiError ? err.message : 'Could not cancel request.',
        )
      } finally {
        setFriendBusy(false)
      }
    },
    [load],
  )

  const patchItem = useCallback((next: GalleryItem) => {
    setPinnedFocusItem((prev) =>
      prev && prev.id === next.id ? { ...prev, ...next } : prev,
    )
    setState((prev) => {
      if (prev.status !== 'ready') return prev
      const rewrite = (rows: GalleryItem[]) =>
        rows.map((row) => (row.id === next.id ? { ...row, ...next } : row))
      return {
        status: 'ready',
        discover: rewrite(prev.discover),
        circle: rewrite(prev.circle),
        following: rewrite(prev.following),
        top10: rewrite(prev.top10),
      }
    })
  }, [])

  /** Drop deleted/orphan publishes that fail image load (black empty reel). */
  const removeUnavailableItem = useCallback((galleryItemId: string) => {
    setPinnedFocusItem((prev) => {
      if (prev && prev.id === galleryItemId) {
        setFocusNotice('That look is no longer available.')
        setCardAutoOpenComments(false)
        setCardFocusCommentId(null)
        return null
      }
      return prev
    })
    setState((prev) => {
      if (prev.status !== 'ready') return prev
      const drop = (rows: GalleryItem[]) => rows.filter((row) => row.id !== galleryItemId)
      return {
        status: 'ready',
        discover: drop(prev.discover),
        circle: drop(prev.circle),
        following: drop(prev.following),
        top10: drop(prev.top10),
      }
    })
  }, [])

  if (viewingDesigner) {
    return (
      <section
        className={`${styles.screen} ${styles.profileScreen}`}
        aria-label="Designer profile"
      >
        <FriendProfilePanel
          friend={viewingDesigner}
          startInEditMode={openOwnProfileEditing && viewingDesigner.user_id === viewerId}
          onOpenDesigner={(designer) => {
            setOpenOwnProfileEditing(false)
            setViewingDesigner(designer)
          }}
          onManageFriends={
            viewingDesigner.user_id === viewerId
              ? () => {
                  setViewingDesigner(null)
                  setTab('friends')
                }
              : undefined
          }
        />
      </section>
    )
  }

  const feedItems =
    state.status === 'ready'
      ? tab === 'top'
        ? state.top10
        : tab === 'following'
          ? state.following
          : tab === 'feed'
            ? state.circle
            : state.discover
      : []

  const displayFeedItems = (() => {
    if (tab !== 'discover' || !pinnedFocusItem) return feedItems
    const rest = feedItems.filter((row) => row.id !== pinnedFocusItem.id)
    return [pinnedFocusItem, ...rest]
  })()

  const feedLabel = 'FashionRise feed'

  return (
    <section
      className={styles.screen}
      aria-labelledby="runway-title"
      onPointerDown={onRunwayGestureForPush}
    >
      {tab !== 'friends' ? (
        <header className={styles.chrome}>
          <h1 id="runway-title" className={styles.srOnly}>
            FashionRise
          </h1>
          <div className={styles.chromeTop}>
            <div className={styles.chromeActions}>
              <div className={styles.menuWrap} ref={menuRef}>
                <button
                  type="button"
                  className={styles.iconBtn}
                  aria-label="More"
                  aria-expanded={menuOpen}
                  data-testid="runway-more-menu"
                  onClick={() => setMenuOpen((v) => !v)}
                >
                  <MoreHorizontal size={18} aria-hidden />
                </button>
                {menuOpen ? (
                  <div className={styles.menuPanel} role="menu" aria-label="FashionRise menu">
                    <p className={styles.menuSectionLabel}>Account</p>
                    {viewerId ? (
                      <button
                        type="button"
                        className={styles.menuItem}
                        role="menuitem"
                        data-testid="runway-my-profile"
                        onClick={() => {
                          setMenuOpen(false)
                          setOpenOwnProfileEditing(false)
                          setViewingDesigner({
                            user_id: viewerId,
                            username: viewerUsername || undefined,
                          })
                        }}
                      >
                        <User size={14} aria-hidden />
                        My Profile
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className={styles.menuItem}
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false)
                        onOpenLooks()
                      }}
                    >
                      My Looks
                    </button>
                    <button
                      type="button"
                      className={styles.menuItem}
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false)
                        onOpenCreate()
                      }}
                    >
                      <Sparkles size={14} aria-hidden />
                      Start creating
                    </button>
                    <button
                      type="button"
                      className={styles.menuItem}
                      role="menuitem"
                      data-testid="runway-tab-friends"
                      onClick={() => {
                        setMenuOpen(false)
                        setTab('friends')
                      }}
                    >
                      <Users size={14} aria-hidden />
                      Manage friends
                    </button>
                    {tab === 'discover' || tab === 'feed' || tab === 'following' || tab === 'top' ? (
                      <button
                        type="button"
                        className={styles.menuItem}
                        role="menuitem"
                        onClick={() => {
                          setMenuOpen(false)
                          void load()
                        }}
                      >
                        <RefreshCw size={14} aria-hidden />
                        Refresh feed
                      </button>
                    ) : null}
                    <div className={styles.menuPush}>
                      <div className={styles.pushCopy}>
                        <span className={styles.pushLabel}>
                          {pushOn ? <Bell size={14} aria-hidden /> : <BellOff size={14} aria-hidden />}
                          Push notifications
                        </span>
                        <span className={styles.pushHint}>
                          {pushNotice ||
                            (pushOn
                              ? 'On — likes, scores, and comments'
                              : pushLocked
                                ? isNativeShell()
                                  ? 'Unavailable until native push is enabled on the server'
                                  : 'Unavailable until push is configured on the server'
                                : isNativeShell()
                                  ? 'Off — app notifications pending native push setup'
                                  : 'Off until you turn it on (browser / PWA)')}
                        </span>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        className={pushOn ? styles.pushToggleOn : styles.pushToggle}
                        aria-checked={pushOn}
                        aria-label="Push notifications"
                        aria-disabled={pushLocked && !pushOn}
                        disabled={pushBusy || (pushLocked && !pushOn)}
                        data-testid="runway-push-toggle"
                        onClick={() => void onTogglePush()}
                      />
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        </header>
      ) : null}

      {/* Browse-sheet entry points for interaction tests only — not feed filters. */}
      <div className={styles.srOnly} aria-hidden={false}>
        <button type="button" data-testid="runway-open-discover" onClick={() => setBrowseSheet('discover')}>
          Open discover sheet
        </button>
        <button
          type="button"
          data-testid="runway-open-circle"
          onClick={() => void openBrowseSheet('circle')}
        >
          Open circle sheet
        </button>
        <button
          type="button"
          data-testid="runway-open-following"
          onClick={() => void openBrowseSheet('following')}
        >
          Open following sheet
        </button>
        <button
          type="button"
          data-testid="runway-open-top10"
          onClick={() => void openBrowseSheet('top10')}
        >
          Open top sheet
        </button>
        <button type="button" data-testid="runway-tab-feed" onClick={() => void openBrowseSheet('circle')}>
          Friends circle
        </button>
        <button
          type="button"
          data-testid="runway-tab-following"
          onClick={() => void openBrowseSheet('following')}
        >
          Following
        </button>
        <button type="button" data-testid="runway-tab-top" onClick={() => void openBrowseSheet('top10')}>
          Top rankings
        </button>
      </div>

      <div className={styles.body}>
        {tab === 'friends' ? (
          <div className={styles.friendsWrap}>
            <header className={styles.friendsHeader}>
              <div className={styles.friendsTitleBlock}>
                <p className={styles.friendsEyebrow}>FashionRise</p>
                <h1 id="runway-title" className={styles.friendsTitle}>
                  Friends
                </h1>
                <p className={styles.friendsLead}>Invite designers into your private circle.</p>
              </div>
            </header>
            <FriendsPanel
              state={friendsState}
              query={friendQuery}
              hits={friendHits}
              searchBusy={friendSearchBusy}
              busy={friendBusy}
              notice={friendNotice}
              focusSection={friendsPanelSection}
              highlightFriendshipId={highlightFriendshipId}
              onQueryChange={setFriendQuery}
              onSearch={(e) => void onSearchFriends(e)}
              onRequest={(userId) => void onRequestFromSearch(userId)}
              onAccept={(id) => void onAccept(id)}
              onReject={(id, label) => void onReject(id, label)}
              onCancelSent={(id, label) => void onCancelSent(id, label)}
              onRemove={(id, label) => void onRemove(id, label)}
              onRetry={() => void load()}
              onOpenDesigner={(designer) => setViewingDesigner(designer)}
            />
          </div>
        ) : state.status === 'loading' ? (
          <p className={styles.status} role="status">
            Loading FashionRise…
          </p>
        ) : state.status === 'error' ? (
          <EmptyState
            title="Couldn’t load the feed"
            body={state.message}
            actions={
              <button type="button" className={styles.ghostBtn} onClick={() => void load()}>
                Try again
              </button>
            }
          />
        ) : displayFeedItems.length === 0 && !focusNotice ? (
          <EmptyState
            title={
              tab === 'top'
                ? 'No Top rankings yet'
                : tab === 'following'
                  ? 'No follows yet'
                  : tab === 'feed'
                    ? 'Your circle is quiet'
                    : 'Nothing to discover yet'
            }
            body={
              tab === 'top'
                ? 'Publish a look from My Looks to appear on the worldwide board.'
                : tab === 'following'
                  ? 'Follow designers to see one card each with their best look.'
                  : tab === 'feed'
                    ? 'Add friends to see a designer card with each friend’s best look.'
                    : 'Publish a look from My Looks — new designs get a fair chance here.'
            }
            actions={
              <div className={styles.feedHubHints}>
                <button type="button" className={styles.ghostBtn} onClick={onOpenLooks}>
                  Go to My Looks
                </button>
                {tab === 'feed' ? (
                  <button
                    type="button"
                    className={styles.ghostBtn}
                    onClick={() => setTab('friends')}
                  >
                    Add friends
                  </button>
                ) : null}
              </div>
            }
          />
        ) : (
          <>
            {focusNotice ? (
              <p className={styles.status} role="status" data-testid="runway-focus-notice">
                {focusNotice}
              </p>
            ) : null}
            {displayFeedItems.length === 0 ? null : (
            <ul className={`${styles.immersiveFeed} ${styles.feedSnap}`} aria-label={feedLabel}>
              {displayFeedItems.map((item, index) => (
                <RunwayCard
                  key={item.id}
                  item={item}
                  rank={tab === 'top' ? index + 1 : undefined}
                  layout="immersive"
                  mediaEager={index === 0 || index === activeFeedIndex}
                  mediaPreload={
                    index >= activeFeedIndex - 1 && index <= activeFeedIndex + FEED_PRELOAD_AHEAD
                  }
                  onBecomeActive={() => setActiveFeedIndex(index)}
                  isOwn={Boolean(viewerId && item.user_id === viewerId)}
                  viewerId={viewerId}
                  viewerUsername={viewerUsername}
                  onItemChange={patchItem}
                  onMediaUnavailable={removeUnavailableItem}
                  onHideReported={removeUnavailableItem}
                  onOpenDesigner={(designer) => setViewingDesigner(designer)}
                  onOpenFittingRoom={onOpenFittingRoom}
                  autoOpenComments={
                    Boolean(pinnedFocusItem && item.id === pinnedFocusItem.id && cardAutoOpenComments)
                  }
                  focusCommentId={
                    pinnedFocusItem && item.id === pinnedFocusItem.id ? cardFocusCommentId : null
                  }
                  onFocusCommentsConsumed={() => {
                    setCardAutoOpenComments(false)
                    setCardFocusCommentId(null)
                  }}
                  rootRef={
                    pinnedFocusItem && item.id === pinnedFocusItem.id
                      ? pinnedCardRef
                      : undefined
                  }
                  onVisibleImpression={
                    tab === 'discover' && viewerId && item.user_id !== viewerId
                      ? reportDiscoverImpression
                      : undefined
                  }
                />
              ))}
              {tab === 'discover' && discoverHasMore ? (
                <li
                  ref={discoverSentinelRef}
                  className={styles.discoverSentinel}
                  data-testid="runway-discover-load-more"
                  aria-hidden={discoverLoadingMore ? undefined : true}
                >
                  {discoverLoadingMore ? (
                    <span className={styles.status} role="status">
                      Loading more looks…
                    </span>
                  ) : null}
                </li>
              ) : null}
            </ul>
            )}
          </>
        )}
      </div>

      {browseSheet && state.status === 'ready' ? (
        <RunwayBrowseSheet
          kind={browseSheet}
          items={
            browseSheet === 'top10'
              ? state.top10
              : browseSheet === 'following'
                ? state.following
                : browseSheet === 'discover'
                  ? state.discover
                  : state.circle
          }
          viewerId={viewerId}
          viewerUsername={viewerUsername}
          onItemChange={patchItem}
          onHideReported={removeUnavailableItem}
          onClose={() => setBrowseSheet(null)}
          onOpenLooks={onOpenLooks}
          onOpenFittingRoom={onOpenFittingRoom}
          onOpenFriends={() => {
            setBrowseSheet(null)
            setTab('friends')
          }}
          onOpenDesigner={(designer) => {
            setBrowseSheet(null)
            setViewingDesigner(designer)
          }}
          onVisibleImpression={
            browseSheet === 'discover' ? reportDiscoverImpression : undefined
          }
        />
      ) : null}
    </section>
  )
}

function RunwayBrowseSheet({
  kind,
  items,
  viewerId,
  viewerUsername,
  onItemChange,
  onHideReported,
  onClose,
  onOpenLooks,
  onOpenFittingRoom,
  onOpenFriends,
  onOpenDesigner,
  onVisibleImpression,
}: {
  kind: BrowseSheet
  items: GalleryItem[]
  viewerId: string | null
  viewerUsername: string | null
  onItemChange: (next: GalleryItem) => void
  onHideReported?: (galleryItemId: string) => void
  onClose: () => void
  onOpenLooks: () => void
  onOpenFittingRoom?: () => void
  onOpenFriends: () => void
  onOpenDesigner: (designer: DesignerRef) => void
  onVisibleImpression?: (galleryItemId: string) => void
}) {
  const titleId = useId()
  const isTop10 = kind === 'top10'
  const isFollowing = kind === 'following'
  const isDiscover = kind === 'discover'
  const title = isTop10
    ? 'Top rankings worldwide'
    : isFollowing
      ? 'Following'
      : isDiscover
        ? 'Discover'
        : 'My circle'
  const hint = isTop10
    ? 'Most liked public looks across FashionRise — scroll to see the full board.'
    : isFollowing
      ? 'One designer card per follow — their best look by likes and rating.'
      : isDiscover
        ? 'Fair Discover — seven-day looks, fresh exposure, many creators — scroll for more.'
        : 'One designer card per friend — their best look by likes and rating.'

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKey)
    }
  }, [onClose])

  return createPortal(
    <div
      className={styles.sheetScrim}
      role="presentation"
      onClick={onClose}
      data-testid="runway-browse-scrim"
    >
      <div
        className={styles.sheet}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(event) => event.stopPropagation()}
      >
        <div className={styles.sheetHead}>
          <button
            type="button"
            className={styles.sheetBack}
            aria-label={`Close ${title}`}
            data-testid="runway-browse-back"
            onClick={onClose}
          >
            <ChevronLeft size={18} aria-hidden />
            <span>Back</span>
          </button>
          <div className={styles.sheetTitleBlock}>
            <h2 id={titleId} className={styles.sheetTitle}>
              {isTop10 || isDiscover ? (
                <Globe2 size={18} aria-hidden />
              ) : isFollowing ? (
                <UserPlus size={18} aria-hidden />
              ) : (
                <Users size={18} aria-hidden />
              )}
              {title}
            </h2>
            <p className={styles.sheetHint}>{hint}</p>
          </div>
        </div>

        <div className={styles.sheetBody}>
          {items.length === 0 ? (
            <EmptyState
              title={
                isTop10
                  ? 'No Top rankings yet'
                  : isFollowing
                    ? 'No follows yet'
                    : isDiscover
                      ? 'Nothing to discover yet'
                      : 'Your circle is quiet'
              }
              body={
                isTop10
                  ? 'Publish a look from My Looks to appear on the worldwide board.'
                  : isFollowing
                    ? 'Follow designers to see one card each with their best look.'
                    : isDiscover
                      ? 'Publish a look from My Looks — new designs get a fair chance for seven days.'
                      : 'Add friends so their best FashionRise looks show up here as designer cards.'
              }
              actions={
                <>
                  <button type="button" className={styles.primaryBtn} onClick={onOpenLooks}>
                    Go to My Looks
                  </button>
                  {!isTop10 && !isFollowing && !isDiscover ? (
                    <button type="button" className={styles.ghostBtn} onClick={onOpenFriends}>
                      Add friends
                    </button>
                  ) : null}
                </>
              }
            />
          ) : (
            <ul
              className={styles.sheetList}
              aria-label={
                isTop10
                  ? 'Top rankings worldwide'
                  : isFollowing
                    ? 'Following feed'
                    : isDiscover
                      ? 'Discover feed'
                      : 'Circle feed'
              }
            >
              {items.map((item, index) => (
                <RunwayCard
                  key={item.id}
                  item={item}
                  rank={isTop10 ? index + 1 : undefined}
                  layout={isTop10 ? 'rank' : 'stack'}
                  isOwn={Boolean(viewerId && item.user_id === viewerId)}
                  viewerId={viewerId}
                  viewerUsername={viewerUsername}
                  onItemChange={onItemChange}
                  onHideReported={onHideReported}
                  onOpenDesigner={onOpenDesigner}
                  onOpenFittingRoom={onOpenFittingRoom}
                  onVisibleImpression={
                    onVisibleImpression && viewerId && item.user_id !== viewerId
                      ? onVisibleImpression
                      : undefined
                  }
                />
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}

function FriendsPanel({
  state,
  query,
  hits,
  searchBusy,
  busy,
  notice,
  focusSection = null,
  highlightFriendshipId = null,
  onQueryChange,
  onSearch,
  onRequest,
  onAccept,
  onReject,
  onCancelSent,
  onRemove,
  onRetry,
  onOpenDesigner,
}: {
  state: FriendsState
  query: string
  hits: FriendSearchHit[] | null
  searchBusy: boolean
  busy: boolean
  notice: string | null
  focusSection?: 'requests' | 'accepted' | null
  highlightFriendshipId?: string | null
  onQueryChange: (value: string) => void
  onSearch: (event: FormEvent) => void
  onRequest: (userId: string) => void
  onAccept: (friendshipId: string) => void
  onReject: (friendshipId: string, label: string) => void
  /** Cancel an outgoing pending request (same delete-pair path as Remove). */
  onCancelSent: (friendUserId: string, label: string) => void
  onRemove: (friendUserId: string, label: string) => void
  onRetry: () => void
  /** Open the same full-screen designer profile used from Discover (not nested in Friends). */
  onOpenDesigner: (designer: DesignerRef) => void
}) {
  const formRef = useRef<HTMLFormElement | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const requestsSectionRef = useRef<HTMLElement | null>(null)
  const acceptedSectionRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    if (!focusSection) return
    const node =
      focusSection === 'requests' ? requestsSectionRef.current : acceptedSectionRef.current
    node?.scrollIntoView({ block: 'start', behavior: 'smooth' })
  }, [focusSection, state])

  // Keep Find friends row visible when the soft keyboard opens.
  // Do NOT pad by visualViewport occlusion — that stacked with `--fr-vv-height`
  // shrinking `#root` and produced a full-bleed black void (Android native).
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const sync = () => {
      if (document.activeElement !== inputRef.current) return
      formRef.current?.scrollIntoView({ block: 'nearest', behavior: 'auto' })
    }
    vv.addEventListener('resize', sync)
    vv.addEventListener('scroll', sync)
    return () => {
      vv.removeEventListener('resize', sync)
      vv.removeEventListener('scroll', sync)
    }
  }, [])

  const ready = state.status === 'ready'
  const circlePreview = ready ? state.friends.slice(0, 4) : []

  return (
    <div className={styles.friendsPanel}>
      <div className={styles.friendsHeroCard} aria-hidden={false}>
        <div className={styles.friendsHeroCopy}>
          <p className={styles.friendsHeroKicker}>Your private circle</p>
          <p className={styles.friendsHeroTitle}>Design together</p>
          <p className={styles.friendsHeroBody}>
            {ready
              ? state.friends.length > 0
                ? `${state.friends.length} designer${state.friends.length === 1 ? '' : 's'} in your circle`
                : 'Search for designers to invite'
              : 'Loading your circle…'}
          </p>
        </div>
        <div className={styles.friendsHeroAvatars} aria-hidden>
          {circlePreview.length > 0 ? (
            circlePreview.map((row) => {
              const label = row.friend.display_name || row.friend.username
              return (
                <span key={row.id} className={styles.friendsHeroAvatar}>
                  <DesignerAvatar
                    userId={row.friend.user_id}
                    label={label}
                    avatarUrl={row.friend.avatar_url}
                  />
                </span>
              )
            })
          ) : (
            <>
              <span className={styles.friendsHeroSlot}>+</span>
              <span className={styles.friendsHeroSlot}>+</span>
              <span className={styles.friendsHeroSlot}>+</span>
            </>
          )}
        </div>
      </div>

      <form
        ref={formRef}
        className={styles.addFriendForm}
        onSubmit={onSearch}
        data-testid="find-friends-form"
      >
        <label className={styles.addFriendLabel} htmlFor="runway-friend-search">
          Find friends
        </label>
        <div className={styles.addFriendRow}>
          <span className={styles.addFriendAt} aria-hidden>
            <Search size={14} />
          </span>
          <input
            ref={inputRef}
            id="runway-friend-search"
            className={styles.addFriendInput}
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            onFocus={() => {
              onAndroidEditableFocus(inputRef.current)
              window.setTimeout(() => {
                formRef.current?.scrollIntoView({ block: 'nearest', behavior: 'auto' })
              }, 50)
            }}
            placeholder="Type a designer name"
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            inputMode="search"
            enterKeyHint="search"
            disabled={busy || searchBusy}
            data-testid="find-friends-input"
          />
        </div>
        <button
          type="submit"
          className={styles.addFriendSubmit}
          disabled={busy || searchBusy || !query.trim()}
          data-testid="find-friends-search"
        >
          <Search size={16} aria-hidden />
          {searchBusy ? 'Searching…' : 'Search'}
        </button>
      </form>

      {hits ? (
        <section className={styles.friendSection} aria-label="Search results">
          <div className={styles.friendSectionHead}>
            <h2 className={styles.friendSectionTitle}>Results</h2>
            <span className={styles.friendSectionCount}>{hits.length}</span>
          </div>
          {hits.length === 0 ? (
            <p className={styles.findEmpty}>No designers match that name.</p>
          ) : (
            <ul className={styles.findResults} data-testid="find-friends-results">
              {hits.map((hit) => {
                const label = hit.user.display_name || hit.user.username
                return (
                  <li key={hit.user.user_id} className={styles.friendCard}>
                    <button
                      type="button"
                      className={styles.friendOpen}
                      data-testid={`find-open-${hit.user.user_id}`}
                      onClick={() =>
                        onOpenDesigner({
                          user_id: hit.user.user_id,
                          username: hit.user.username,
                          display_name: hit.user.display_name,
                          avatar_url: hit.user.avatar_url,
                        })
                      }
                    >
                      <DesignerAvatar
                        userId={hit.user.user_id}
                        label={label}
                        avatarUrl={hit.user.avatar_url}
                      />
                      <span className={styles.friendText}>
                        <strong>{label}</strong>
                        <span>@{hit.user.username}</span>
                      </span>
                    </button>
                    {hit.relationship === 'accepted' ? (
                      <span className={styles.friendStatusPill}>
                        <Check size={14} aria-hidden />
                        Friends
                      </span>
                    ) : hit.relationship === 'pending_out' ? (
                      <span className={styles.friendStatusPill} data-testid="request-sent-status">
                        Request sent
                      </span>
                    ) : hit.relationship === 'pending_in' ? (
                      <span className={styles.friendStatusPill}>Incoming request</span>
                    ) : (
                      <button
                        type="button"
                        className={styles.friendAccept}
                        disabled={busy}
                        data-testid={`find-add-${hit.user.user_id}`}
                        onClick={() => onRequest(hit.user.user_id)}
                      >
                        <UserPlus size={14} aria-hidden />
                        Add friend
                      </button>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      ) : null}

      {notice ? (
        <p className={styles.friendNotice} role="status">
          {notice}
        </p>
      ) : null}

      {state.status === 'loading' ? (
        <p className={styles.status} role="status">
          Loading friends…
        </p>
      ) : null}

      {state.status === 'error' ? (
        <EmptyState
          title="Couldn’t load friends"
          body={state.message}
          actions={
            <button type="button" className={styles.ghostBtn} onClick={onRetry}>
              Try again
            </button>
          }
        />
      ) : null}

      {ready ? (
        <>
          {state.requests.length > 0 ? (
            <section
              ref={requestsSectionRef}
              className={styles.friendSection}
              aria-label="Friend requests"
              data-focus-section={focusSection === 'requests' ? '1' : undefined}
            >
              <div className={styles.friendSectionHead}>
                <h2 className={styles.friendSectionTitle}>Friend requests</h2>
                <span className={styles.friendSectionCount}>{state.requests.length}</span>
              </div>
              <ul className={styles.friendList} data-testid="friend-requests-list">
                {state.requests.map((row) => {
                  const label = row.friend.display_name || row.friend.username
                  const highlighted = highlightFriendshipId === row.id
                  return (
                    <li
                      key={row.id}
                      className={`${styles.friendCard} ${styles.friendCardRequest}${
                        highlighted ? ` ${styles.friendCardHighlight}` : ''
                      }`}
                      data-highlight={highlighted ? '1' : undefined}
                    >
                      <button
                        type="button"
                        className={styles.friendOpen}
                        data-testid={`request-open-${row.friend.user_id}`}
                        onClick={() =>
                          onOpenDesigner({
                            user_id: row.friend.user_id,
                            username: row.friend.username,
                            display_name: row.friend.display_name,
                            avatar_url: row.friend.avatar_url,
                          })
                        }
                      >
                        <DesignerAvatar
                          userId={row.friend.user_id}
                          label={label}
                          avatarUrl={row.friend.avatar_url}
                        />
                        <span className={styles.friendText}>
                          <strong>{label}</strong>
                          <span>@{row.friend.username}</span>
                          <em className={styles.friendAsk}>Wants to join your circle</em>
                        </span>
                      </button>
                      <div className={styles.friendCardActions}>
                        <button
                          type="button"
                          className={styles.friendAccept}
                          disabled={busy}
                          data-testid={`friend-accept-${row.id}`}
                          onClick={() => onAccept(row.id)}
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          className={styles.friendReject}
                          disabled={busy}
                          data-testid={`friend-reject-${row.id}`}
                          onClick={() => onReject(row.id, label)}
                        >
                          Reject
                        </button>
                      </div>
                    </li>
                  )
                })}
              </ul>
            </section>
          ) : null}

          {state.sent.length > 0 ? (
            <section className={styles.friendSection} aria-label="Sent requests">
              <div className={styles.friendSectionHead}>
                <h2 className={styles.friendSectionTitle}>Sent requests</h2>
                <span className={styles.friendSectionCount}>{state.sent.length}</span>
              </div>
              <ul className={styles.friendList} data-testid="friend-sent-list">
                {state.sent.map((row) => {
                  const label = row.friend.display_name || row.friend.username
                  return (
                    <li key={row.id} className={styles.friendCard}>
                      <button
                        type="button"
                        className={styles.friendOpen}
                        data-testid={`sent-open-${row.friend.user_id}`}
                        onClick={() =>
                          onOpenDesigner({
                            user_id: row.friend.user_id,
                            username: row.friend.username,
                            display_name: row.friend.display_name,
                            avatar_url: row.friend.avatar_url,
                          })
                        }
                      >
                        <DesignerAvatar
                          userId={row.friend.user_id}
                          label={label}
                          avatarUrl={row.friend.avatar_url}
                        />
                        <span className={styles.friendText}>
                          <strong>{label}</strong>
                          <span>@{row.friend.username}</span>
                          <em className={styles.friendAsk}>Request pending</em>
                        </span>
                      </button>
                      <button
                        type="button"
                        className={styles.friendRemove}
                        disabled={busy}
                        data-testid={`friend-cancel-sent-${row.friend.user_id}`}
                        aria-label={`Cancel request to ${label}`}
                        onClick={() => onCancelSent(row.friend.user_id, label)}
                      >
                        Cancel
                      </button>
                    </li>
                  )
                })}
              </ul>
            </section>
          ) : null}

          <section
            ref={acceptedSectionRef}
            className={styles.friendSection}
            aria-label="Your friends"
            data-focus-section={focusSection === 'accepted' ? '1' : undefined}
          >
            <div className={styles.friendSectionHead}>
              <h2 className={styles.friendSectionTitle}>Your circle</h2>
              <span className={styles.friendSectionCount}>{state.friends.length}</span>
            </div>
            {state.friends.length === 0 ? (
              <div className={styles.friendsEmpty}>
                <button
                  type="button"
                  className={styles.friendsEmptyBtn}
                  aria-label="Focus find friends"
                  onClick={() => inputRef.current?.focus()}
                >
                  <UserPlus size={28} aria-hidden />
                </button>
                <p className={styles.friendsEmptyTitle}>Find friends</p>
                <p className={styles.friendsEmptyBody}>
                  Search by name, send a request, and grow your private circle.
                </p>
              </div>
            ) : (
              <ul className={styles.friendList}>
                {state.friends.map((row) => {
                  const label = row.friend.display_name || row.friend.username
                  const highlighted = highlightFriendshipId === row.id
                  return (
                    <li
                      key={row.id}
                      className={`${styles.friendCard}${
                        highlighted ? ` ${styles.friendCardHighlight}` : ''
                      }`}
                      data-highlight={highlighted ? '1' : undefined}
                    >
                      <button
                        type="button"
                        className={styles.friendOpen}
                        data-testid={`friend-open-${row.friend.user_id}`}
                        onClick={() =>
                          onOpenDesigner({
                            user_id: row.friend.user_id,
                            username: row.friend.username,
                            display_name: row.friend.display_name,
                            avatar_url: row.friend.avatar_url,
                          })
                        }
                      >
                        <DesignerAvatar
                          userId={row.friend.user_id}
                          label={label}
                          avatarUrl={row.friend.avatar_url}
                        />
                        <span className={styles.friendText}>
                          <strong>{label}</strong>
                          <span>@{row.friend.username}</span>
                        </span>
                      </button>
                      <button
                        type="button"
                        className={styles.friendRemove}
                        disabled={busy}
                        data-testid={`friend-remove-${row.friend.user_id}`}
                        aria-label={`Remove ${label}`}
                        onClick={() => onRemove(row.friend.user_id, label)}
                      >
                        Remove
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        </>
      ) : null}
    </div>
  )
}

/** Profile photo on FashionRise look chips — falls back to initial when missing. */
function DesignerAvatar({
  userId,
  label,
  avatarUrl,
}: {
  userId: string
  label: string
  avatarUrl?: string | null
}) {
  const [broken, setBroken] = useState(false)
  const initial = (label.trim()[0] || '·').toUpperCase()
  // null = API says no photo; undefined = older payload — still try the avatar route.
  const src =
    avatarUrl === null
      ? null
      : profileAvatarSrc(userId, avatarUrl || `/api/v1/profiles/${encodeURIComponent(userId)}/avatar`)

  if (!src || broken) {
    return (
      <span className={styles.designerAvatar} aria-hidden data-testid="designer-avatar-fallback">
        {initial}
      </span>
    )
  }

  return (
    <img
      src={src}
      alt=""
      className={styles.designerAvatarImg}
      data-testid="designer-avatar-photo"
      draggable={false}
      onError={() => setBroken(true)}
    />
  )
}

function RunwayCard({
  item,
  rank,
  compact = false,
  layout = 'stack',
  isOwn = false,
  viewerId,
  viewerUsername,
  onItemChange,
  onMediaUnavailable,
  onHideReported,
  onOpenDesigner,
  onOpenFittingRoom,
  onVisibleImpression,
  autoOpenComments = false,
  focusCommentId = null,
  onFocusCommentsConsumed,
  rootRef,
  mediaEager = false,
  mediaPreload = false,
  onBecomeActive,
}: {
  item: GalleryItem
  rank?: number
  compact?: boolean
  layout?: 'stack' | 'rank' | 'immersive'
  isOwn?: boolean
  viewerId: string | null
  viewerUsername: string | null
  onItemChange: (next: GalleryItem) => void
  /** Hide feed cards whose look media 404s (deleted look orphans). */
  onMediaUnavailable?: (galleryItemId: string) => void
  /** Hide look after the viewer reports it (moderation). */
  onHideReported?: (galleryItemId: string) => void
  onOpenDesigner?: (designer: DesignerRef) => void
  onOpenFittingRoom?: () => void
  /** Discover: fire once when the card is meaningfully on-screen (not on API load). */
  onVisibleImpression?: (galleryItemId: string) => void
  autoOpenComments?: boolean
  focusCommentId?: string | null
  onFocusCommentsConsumed?: () => void
  /** Optional external ref (e.g. scroll pinned notification target into view). */
  rootRef?: RefObject<HTMLLIElement | null>
  /** First / snapped look: fetch immediately, skip waiting on the observer. */
  mediaEager?: boolean
  /** Nearby looks: fetch even before this card is the snap target. */
  mediaPreload?: boolean
  onBecomeActive?: () => void
}) {
  const cardRef = useRef<HTMLLIElement | null>(null)
  const setCardNode = useCallback(
    (node: HTMLLIElement | null) => {
      cardRef.current = node
      if (rootRef) {
        ;(rootRef as { current: HTMLLIElement | null }).current = node
      }
    },
    [rootRef],
  )
  // Fetch auth image blobs only when the card is near the viewport so a long
  // Discover list does not open dozens of parallel downloads on first paint.
  const [mediaNear, setMediaNear] = useState(mediaEager || mediaPreload)
  useEffect(() => {
    if (!item.look_id) {
      setMediaNear(false)
      return
    }
    if (mediaEager || mediaPreload) {
      setMediaNear(true)
      return
    }
    if (layout === 'immersive') {
      // Off-screen immersive cards release retained blob URLs.
      setMediaNear(false)
      return
    }
    const node = cardRef.current
    if (!node || typeof IntersectionObserver === 'undefined') {
      setMediaNear(true)
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue
          setMediaNear(true)
          observer.disconnect()
          return
        }
      },
      { rootMargin: '180% 0px', threshold: 0.01 },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [item.id, item.look_id, layout, mediaEager, mediaPreload])

  const mediaEnabled =
    Boolean(item.look_id) &&
    (layout === 'immersive' ? mediaEager || mediaPreload : mediaNear)
  const cachedSrc = mediaEnabled && item.look_id ? peekGalleryImageUrl(item.id) : null
  const authImg = useAuthGalleryImage(item.look_id ? item.id : null, mediaEnabled)
  const src = item.look_id
    ? mediaEnabled
      ? authImg.url || cachedSrc || item.image_url
      : null
    : item.image_url
  const mediaGone =
    Boolean(item.look_id) && mediaEnabled && !authImg.loading && !src && Boolean(authImg.error)
  const impressionSentRef = useRef(false)
  /** Immersive double-tap like — Instagram-style (like only + heart burst). */
  const tapStartRef = useRef<{ x: number; y: number } | null>(null)
  const lastTapRef = useRef<{ t: number; x: number; y: number } | null>(null)
  const [heartBurstKey, setHeartBurstKey] = useState(0)
  const [heartPulseKey, setHeartPulseKey] = useState(0)
  const likeLockRef = useRef(false)
  const scoreLockRef = useRef(false)
  const commentLockRef = useRef(false)
  const likeSeqRef = useRef(0)
  const scoreSeqRef = useRef(0)
  const pendingLikeRef = useRef<{ liked: boolean; count: number } | null>(null)
  const pendingScoreRef = useRef<{ score: number | null } | null>(null)
  const [rateOpen, setRateOpen] = useState(false)
  const [rateNotice, setRateNotice] = useState<string | null>(null)
  const [likePending, setLikePending] = useState(false)
  const [scorePending, setScorePending] = useState(false)
  const [commentPending, setCommentPending] = useState(false)
  const [busy, setBusy] = useState<'follow' | 'tryon' | 'unpublish' | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [reportOpen, setReportOpen] = useState(false)
  const [unpublishConfirmOpen, setUnpublishConfirmOpen] = useState(false)
  const [commentsOpen, setCommentsOpen] = useState(false)
  const [draft, setDraft] = useState('')
  const [followingDesigner, setFollowingDesigner] = useState(false)
  const [followKnown, setFollowKnown] = useState(false)
  const [highlightedCommentId, setHighlightedCommentId] = useState<string | null>(null)
  const [commentFocusNotice, setCommentFocusNotice] = useState<string | null>(null)
  const itemRef = useRef(item)
  itemRef.current = item
  const onItemChangeRef = useRef(onItemChange)
  onItemChangeRef.current = onItemChange
  const onFocusCommentsConsumedRef = useRef(onFocusCommentsConsumed)
  onFocusCommentsConsumedRef.current = onFocusCommentsConsumed
  const onBecomeActiveRef = useRef(onBecomeActive)
  onBecomeActiveRef.current = onBecomeActive

  const {
    comments,
    commentsError,
    commentsCount,
    newCommentsBelow,
    listRef: commentsListRef,
    upsertLocalComment,
    patchCommentLike,
    scrollToLatest,
  } = useLiveGalleryComments({
    galleryItemId: item.id,
    enabled: commentsOpen,
    focusCommentId: commentsOpen ? focusCommentId : null,
    onCountChange: (count) => {
      const current = itemRef.current
      onItemChangeRef.current({ ...current, comments_count: count })
    },
    onFocusCommentResolved: ({ found, commentId }) => {
      if (commentId) {
        if (found) {
          setHighlightedCommentId(commentId)
        } else {
          setHighlightedCommentId(null)
          setCommentFocusNotice('That comment is no longer available.')
        }
      }
      queueMicrotask(() => onFocusCommentsConsumedRef.current?.())
    },
  })
  const displayCommentsCount =
    comments != null ? commentsCount : Math.max(0, Number(item.comments_count ?? 0))
  const liked = Boolean(item.liked_by_me)
  const canReact = !isOwn
  const immersive = layout === 'immersive'
  const chatTitleId = useId()
  const chatInputId = useId()
  const designerLabel = item.username?.trim() || null
  const designerAvatar = (
    <DesignerAvatar
      userId={item.user_id}
      label={designerLabel || item.title || '·'}
      avatarUrl={item.avatar_url}
    />
  )

  useEffect(() => {
    impressionSentRef.current = false
  }, [item.id])

  useEffect(() => {
    if (!autoOpenComments) return
    setCommentsOpen(true)
    setCommentFocusNotice(null)
    // Focus highlight resolves inside useLiveGalleryComments; consume empty focus here.
    if (!(focusCommentId || '').trim()) {
      queueMicrotask(() => onFocusCommentsConsumedRef.current?.())
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoOpenComments, focusCommentId, item.id])

  useEffect(() => {
    if (heartBurstKey <= 0) return
    const timer = window.setTimeout(() => setHeartBurstKey(0), 780)
    return () => window.clearTimeout(timer)
  }, [heartBurstKey])

  useEffect(() => {
    if (heartPulseKey <= 0) return
    const timer = window.setTimeout(() => setHeartPulseKey(0), 320)
    return () => window.clearTimeout(timer)
  }, [heartPulseKey])

  useEffect(() => {
    if (!rateNotice) return
    const timer = window.setTimeout(() => setRateNotice(null), 1600)
    return () => window.clearTimeout(timer)
  }, [rateNotice])

  useEffect(() => {
    if (!mediaGone || !onMediaUnavailable) return
    onMediaUnavailable(item.id)
  }, [item.id, mediaGone, onMediaUnavailable])

  const prevItemIdRef = useRef(item.id)
  useEffect(() => {
    if (prevItemIdRef.current === item.id) return
    prevItemIdRef.current = item.id
    setCommentsOpen(false)
    setHighlightedCommentId(null)
    setCommentFocusNotice(null)
    setDraft('')
    setRateOpen(false)
    setRateNotice(null)
    // Only reset when the card switches looks — bumping comments_count after load must not clear rows.
  }, [item.id])

  useEffect(() => {
    if (!immersive || isOwn || !viewerId) {
      setFollowKnown(false)
      setFollowingDesigner(false)
      return
    }
    const cacheKey = followStatusCacheKey(viewerId, item.user_id)
    const cached = peekFollowStatus(cacheKey)
    if (cached !== undefined) {
      setFollowingDesigner(cached)
      setFollowKnown(true)
    }

    // Keep every card for this designer in sync after Follow/Unfollow on another look/profile.
    const unsubscribe = subscribeFollowStatus(cacheKey, (following) => {
      setFollowingDesigner(following)
      setFollowKnown(true)
    })

    if (cached !== undefined) {
      return unsubscribe
    }

    const applyRow = (row: { following?: boolean }) => {
      const next = applyFetchedFollowStatus(cacheKey, Boolean(row.following))
      setFollowingDesigner(next)
      setFollowKnown(true)
    }

    const node = cardRef.current
    if (!node || typeof IntersectionObserver === 'undefined') {
      let cancelled = false
      void getFollowStatus(item.user_id)
        .then((row) => {
          if (cancelled) return
          applyRow(row)
        })
        .catch(() => {
          if (!cancelled) setFollowKnown(true)
        })
      return () => {
        cancelled = true
        unsubscribe()
      }
    }
    let cancelled = false
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting && entry.intersectionRatio >= 0.4)) {
          return
        }
        observer.disconnect()
        // Prefer session cache if another card already followed while we waited.
        const latest = peekFollowStatus(cacheKey)
        if (latest !== undefined) {
          setFollowingDesigner(latest)
          setFollowKnown(true)
          return
        }
        void getFollowStatus(item.user_id)
          .then((row) => {
            if (cancelled) return
            applyRow(row)
          })
          .catch(() => {
            if (!cancelled) setFollowKnown(true)
          })
      },
      { threshold: [0.4] },
    )
    observer.observe(node)
    return () => {
      cancelled = true
      observer.disconnect()
      unsubscribe()
    }
  }, [immersive, isOwn, item.user_id, viewerId])

  useEffect(() => {
    if (!immersive || !onBecomeActiveRef.current) return
    const node = cardRef.current
    if (!node || typeof IntersectionObserver === 'undefined') {
      if (mediaEager) onBecomeActiveRef.current?.()
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting || entry.intersectionRatio < 0.55) continue
          onBecomeActiveRef.current?.()
          return
        }
      },
      { threshold: [0.55], rootMargin: '0px' },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [immersive, item.id, mediaEager])

  useEffect(() => {
    if (!onVisibleImpression || isOwn) return
    const node = cardRef.current
    if (!node || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting || entry.intersectionRatio < 0.55) continue
          if (impressionSentRef.current) continue
          impressionSentRef.current = true
          onVisibleImpression(item.id)
          observer.disconnect()
          return
        }
      },
      { threshold: [0.55], rootMargin: '0px' },
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [isOwn, item.id, onVisibleImpression])

  const commentSeqRef = useRef(0)
  const refreshItem = useCallback(async () => {
    const id = itemRef.current.id
    const started = {
      likePending: likeLockRef.current,
      scorePending: scoreLockRef.current,
      commentPending: commentLockRef.current,
      likeSeq: likeSeqRef.current,
      scoreSeq: scoreSeqRef.current,
      commentSeq: commentSeqRef.current,
    }
    const fresh = await getGalleryItem(id)
    if (itemRef.current.id !== id) return fresh
    const merged = mergePendingEngagement(
      fresh,
      pendingLikeRef.current,
      pendingScoreRef.current,
      itemRef.current,
      staleRefreshSince(started, {
        likeSeq: likeSeqRef.current,
        scoreSeq: scoreSeqRef.current,
        commentSeq: commentSeqRef.current,
      }),
    )
    onItemChange(merged)
    return merged
  }, [onItemChange])

  const openComments = useCallback(() => {
    setCommentFocusNotice(null)
    setActionError(null)
    setCommentsOpen(true)
  }, [])

  const closeComments = useCallback(() => {
    setCommentsOpen(false)
    setActionError(null)
  }, [])

  useEffect(() => {
    if (!commentsOpen) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      // Capture phase + stop so the browse sheet Escape handler does not also close.
      event.stopImmediatePropagation()
      closeComments()
    }
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKey, true)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKey, true)
    }
  }, [closeComments, commentsOpen])

  const onToggleLike = useCallback(async () => {
    if (!canReact || likeLockRef.current) return
    likeLockRef.current = true
    const seq = ++likeSeqRef.current
    setLikePending(true)
    setActionError(null)
    setHeartPulseKey((n) => n + 1)
    const current = itemRef.current
    const prevLiked = Boolean(current.liked_by_me)
    const prevCount = current.likes_count
    const nextLiked = !prevLiked
    const nextCount = Math.max(0, prevCount + (prevLiked ? -1 : 1))
    pendingLikeRef.current = { liked: nextLiked, count: nextCount }
    onItemChange({
      ...current,
      liked_by_me: nextLiked,
      likes_count: nextCount,
    })
    try {
      if (prevLiked) await unlikeGalleryItem(current.id)
      else await likeGalleryItem(current.id)
    } catch (err) {
      if (seq !== likeSeqRef.current) return
      pendingLikeRef.current = null
      const latest = itemRef.current
      if (latest.id === current.id) {
        onItemChange({ ...latest, liked_by_me: prevLiked, likes_count: prevCount })
      }
      setActionError(err instanceof ApiError ? err.message : 'Could not update like.')
      likeLockRef.current = false
      setLikePending(false)
      return
    }
    if (seq !== likeSeqRef.current) return
    pendingLikeRef.current = null
    likeLockRef.current = false
    setLikePending(false)
    try {
      await refreshItem()
    } catch {
      // The like already saved. Keep the optimistic count if the refresh fails.
    }
  }, [canReact, onItemChange, refreshItem])

  const onDoubleTapLike = useCallback(async () => {
    if (!canReact) return
    // Always show the burst; double-tap never unlikes (Instagram pattern).
    setHeartBurstKey((n) => n + 1)
    const current = itemRef.current
    if (Boolean(current.liked_by_me) || likeLockRef.current) return
    likeLockRef.current = true
    const seq = ++likeSeqRef.current
    setLikePending(true)
    setActionError(null)
    setHeartPulseKey((n) => n + 1)
    const prevCount = current.likes_count
    pendingLikeRef.current = { liked: true, count: prevCount + 1 }
    onItemChange({
      ...current,
      liked_by_me: true,
      likes_count: prevCount + 1,
    })
    try {
      await likeGalleryItem(current.id)
    } catch (err) {
      if (seq !== likeSeqRef.current) return
      pendingLikeRef.current = null
      const latest = itemRef.current
      if (latest.id === current.id) {
        onItemChange({ ...latest, liked_by_me: false, likes_count: prevCount })
      }
      setActionError(err instanceof ApiError ? err.message : 'Could not update like.')
      likeLockRef.current = false
      setLikePending(false)
      return
    }
    if (seq !== likeSeqRef.current) return
    pendingLikeRef.current = null
    likeLockRef.current = false
    setLikePending(false)
    try {
      await refreshItem()
    } catch {
      // Keep the optimistic like if the follow-up read fails.
    }
  }, [canReact, onItemChange, refreshItem])

  const onMediaPointerDown = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    if (!canReact) return
    if (event.pointerType === 'mouse' && event.button !== 0) return
    tapStartRef.current = { x: event.clientX, y: event.clientY }
  }, [canReact])

  const onMediaPointerUp = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (!canReact || !immersive) return
      if (event.pointerType === 'mouse' && event.button !== 0) return
      const start = tapStartRef.current
      tapStartRef.current = null
      if (!start) return
      // Ignore scroll / drag — keep vertical feed scrolling smooth.
      if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > 14) {
        lastTapRef.current = null
        return
      }
      const now = performance.now()
      const last = lastTapRef.current
      if (
        last &&
        now - last.t < 320 &&
        Math.hypot(event.clientX - last.x, event.clientY - last.y) < 48
      ) {
        lastTapRef.current = null
        void onDoubleTapLike()
        return
      }
      lastTapRef.current = { t: now, x: event.clientX, y: event.clientY }
    },
    [canReact, immersive, onDoubleTapLike],
  )

  const onToggleFollow = useCallback(async () => {
    if (isOwn || !viewerId || busy) return
    setBusy('follow')
    setActionError(null)
    const prev = followingDesigner
    const cacheKey = followStatusCacheKey(viewerId, item.user_id)
    publishFollowStatus(cacheKey, !prev)
    try {
      if (prev) await unfollowCreator(item.user_id)
      else await followCreator(item.user_id)
      setFollowKnown(true)
    } catch (err) {
      publishFollowStatus(cacheKey, prev)
      setActionError(err instanceof ApiError ? err.message : 'Could not update follow.')
    } finally {
      setBusy(null)
    }
  }, [busy, followingDesigner, isOwn, item.user_id, viewerId])

  const onConfirmUnpublish = useCallback(async () => {
    if (!isOwn || !item.look_id || busy) return
    setBusy('unpublish')
    setActionError(null)
    try {
      await unpublishLookFromRunway(item.look_id)
      setUnpublishConfirmOpen(false)
      onHideReported?.(item.id)
    } catch (err) {
      setActionError(
        err instanceof ApiError ? err.message : 'Could not remove this look from FashionRise.',
      )
    } finally {
      setBusy(null)
    }
  }, [busy, isOwn, item.id, item.look_id, onHideReported])

  const onScore = useCallback(
    async (score: number) => {
      if (!canReact || !Number.isInteger(score) || score < 1 || score > 10 || scoreLockRef.current) {
        return
      }
      scoreLockRef.current = true
      const seq = ++scoreSeqRef.current
      setScorePending(true)
      setActionError(null)
      const current = itemRef.current
      const prevScore = current.my_score ?? null
      pendingScoreRef.current = { score }
      onItemChange({ ...current, my_score: score })
      setRateOpen(false)
      setRateNotice(null)
      try {
        await rateGalleryItem(current.id, score)
      } catch (err) {
        if (seq !== scoreSeqRef.current) return
        pendingScoreRef.current = null
        const latest = itemRef.current
        if (latest.id === current.id) {
          onItemChange({ ...latest, my_score: prevScore })
        }
        setRateNotice(null)
        setActionError(err instanceof ApiError ? err.message : 'Could not save score.')
        scoreLockRef.current = false
        setScorePending(false)
        return
      }
      if (seq !== scoreSeqRef.current) return
      pendingScoreRef.current = null
      scoreLockRef.current = false
      setScorePending(false)
      setRateNotice(`Rated ${score}/10 ⭐`)
      try {
        await refreshItem()
      } catch {
        // Rating already saved. Keep the personal score if refresh fails.
      }
    },
    [canReact, onItemChange, refreshItem],
  )

  const onPostComment = useCallback(
    async (event: FormEvent) => {
      event.preventDefault()
      const body = draft.trim()
      if (!body || commentLockRef.current) return
      commentLockRef.current = true
      setCommentPending(true)
      setActionError(null)
      try {
        const row = await postGalleryComment(item.id, body)
        commentSeqRef.current += 1
        setDraft((current) => (current.trim() === body ? '' : current))
        upsertLocalComment({
          ...row,
          likes_count: row.likes_count ?? 0,
          liked_by_me: false,
          username: row.username || viewerUsername,
        })
        setCommentsOpen(true)
      } catch (err) {
        setActionError(err instanceof ApiError ? err.message : 'Could not post comment.')
      } finally {
        commentLockRef.current = false
        setCommentPending(false)
      }
    },
    [draft, item.id, upsertLocalComment, viewerUsername],
  )

  const onToggleCommentLike = useCallback(
    async (comment: GalleryComment) => {
      if (!viewerId) return
      const liked = Boolean(comment.liked_by_me)
      const prevCount = comment.likes_count ?? 0
      const next = {
        liked_by_me: !liked,
        likes_count: Math.max(0, prevCount + (liked ? -1 : 1)),
      }
      const handleRef: { current: CommentLikeMutationHandle | null } = { current: null }
      const settle = (async () => {
        try {
          if (liked) await unlikeGalleryComment(comment.id)
          else await likeGalleryComment(comment.id)
        } catch (err) {
          // Seq-aware revert — older failures must not overwrite a newer mutation.
          handleRef.current?.revert({ liked_by_me: liked, likes_count: prevCount })
          setActionError(
            err instanceof ApiError ? err.message : 'Could not update comment like.',
          )
          // Do not rethrow — settle resolves so the hook can release the in-flight lock.
        }
      })()
      handleRef.current = patchCommentLike(comment.id, next, settle)
      // Overlapping like/unlike on the same comment is rejected by the hook guard.
    },
    [patchCommentLike, viewerId],
  )

  const canTryOn =
    Boolean(viewerId) &&
    isFittingRoomUiEnabled() &&
    Boolean(onOpenFittingRoom) &&
    Boolean(item.look_id || item.image_url) &&
    !mediaGone

  const onTryOnMe = useCallback(async () => {
    if (!viewerId || !onOpenFittingRoom || busy === 'tryon' || !canTryOn) return
    setBusy('tryon')
    setActionError(null)
    try {
      let blob: Blob
      if (item.look_id) {
        blob = await fetchGalleryImageBlob(item.id)
      } else if (item.image_url) {
        const res = await fetch(item.image_url)
        if (!res.ok) throw new Error('Could not load look image')
        blob = await res.blob()
      } else {
        throw new Error('This look has no image to try on')
      }
      const { dataUrl, mimeType } = await blobToFittingRoomDataUrl(blob)
      await plantFittingRoomGarment({
        userId: viewerId,
        dataUrl,
        mimeType,
        category: 'dresses',
        source: 'fashionrise_look',
        notice: {
          title: item.title?.trim() || 'FashionRise look',
          galleryItemId: item.id,
        },
      })
      onOpenFittingRoom()
    } catch (err) {
      setActionError(
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Could not open Fitting Room with this look.',
      )
    } finally {
      setBusy(null)
    }
  }, [
    busy,
    canTryOn,
    item.id,
    item.image_url,
    item.look_id,
    item.title,
    onOpenFittingRoom,
    viewerId,
  ])

  const ranked = layout === 'rank' && rank != null
  const cardClass = immersive
    ? styles.immersiveCard
    : compact
      ? styles.topCard
      : ranked
        ? rank === 1
          ? `${styles.rankCard} ${styles.rankCardLead}`
          : styles.rankCard
        : styles.card
  const badgeClass =
    rank === 1
      ? styles.rankBadgeGold
      : rank === 2
        ? styles.rankBadgeSilver
        : rank === 3
          ? styles.rankBadgeBronze
          : styles.rankBadge

  const followControl =
    immersive && !isOwn && viewerId ? (
      <button
        type="button"
        className={followingDesigner ? styles.followChipOn : styles.followChip}
        aria-pressed={followingDesigner}
        disabled={busy === 'follow' || !followKnown}
        data-testid={`runway-follow-${item.user_id}`}
        onClick={() => void onToggleFollow()}
      >
        {followingDesigner ? 'Following' : 'Follow'}
      </button>
    ) : null

  const actionRail = (
    <div className={immersive ? styles.immersiveActions : styles.cardActions}>
      {canReact ? (
        <button
          type="button"
          className={`${liked ? styles.likeBtnOn : styles.likeBtn}${
            heartPulseKey > 0 ? ` ${styles.likeBtnPulse}` : ''
          }`}
          aria-pressed={liked}
          aria-label={liked ? 'Unlike look' : 'Like look'}
          aria-busy={likePending}
          data-testid={`runway-like-${item.id}`}
          onClick={() => void onToggleLike()}
        >
          <Heart
            key={heartPulseKey}
            size={immersive ? 26 : 13}
            aria-hidden
            fill={liked ? 'currentColor' : 'none'}
          />
          <span className={immersive ? styles.actionCount : undefined}>
            {formatCount(item.likes_count)}
          </span>
        </button>
      ) : (
        <span className={styles.statChip} title="Others can like your look">
          <Heart size={immersive ? 26 : 12} aria-hidden />
          <span className={immersive ? styles.actionCount : undefined}>
            {formatCount(item.likes_count)}
          </span>
        </span>
      )}
      {canReact ? (
        <button
          type="button"
          className={immersive ? styles.immersiveScore : styles.scoreLabel}
          aria-label={`Score ${item.title || 'look'} from 1 to 10`}
          aria-haspopup="dialog"
          aria-expanded={rateOpen}
          data-testid={`runway-rate-${item.id}`}
          onClick={() => {
            setCommentsOpen(false)
            setActionError(null)
            setRateOpen(true)
          }}
        >
          <span className={styles.scoreLabelText}>
            <Star size={immersive ? 24 : 12} aria-hidden />
            <span className={immersive ? styles.actionCount : undefined}>
              {communityRatingText(item.rating_average, immersive ? 'Rate' : 'Score')}
            </span>
          </span>
        </button>
      ) : (
        <span className={styles.statChip} title="Others can score your look">
          <Star size={immersive ? 24 : 12} aria-hidden />
          <span className={immersive ? styles.actionCount : undefined}>
            {item.rating_average != null ? item.rating_average.toFixed(1) : '—'}
            {!immersive && item.rating_count > 0 ? ` (${item.rating_count})` : ''}
          </span>
        </span>
      )}
      {!compact ? (
        <button
          type="button"
          className={commentsOpen ? styles.commentBtnOn : styles.commentBtn}
          aria-label="Comments"
          aria-haspopup="dialog"
          aria-expanded={commentsOpen}
          onClick={openComments}
        >
          <MessageCircle size={immersive ? 26 : 12} aria-hidden />
          <span className={immersive ? styles.actionCount : undefined}>
            {comments ? comments.length : immersive ? String(displayCommentsCount) : 'Chat'}
          </span>
        </button>
      ) : null}
      {!immersive && !isOwn && viewerId ? (
        <button
          type="button"
          className={followingDesigner ? styles.followBtnOn : styles.followBtn}
          aria-pressed={followingDesigner}
          disabled={busy === 'follow' || !followKnown}
          data-testid={`runway-follow-${item.user_id}`}
          onClick={() => void onToggleFollow()}
        >
          <UserPlus size={16} aria-hidden />
          {followingDesigner ? 'Following' : 'Follow'}
        </button>
      ) : null}
      {canTryOn ? (
        <button
          type="button"
          className={styles.tryOnBtn}
          aria-label={busy === 'tryon' ? 'Opening Fitting Room' : 'Try on me in Fitting Room'}
          data-testid={`runway-try-on-${item.id}`}
          disabled={busy === 'tryon'}
          onClick={() => void onTryOnMe()}
        >
          <Shirt size={immersive ? 24 : 12} aria-hidden />
          {/* Immersive feed: icon only in the action rail (no duplicate text pill). */}
          {!immersive ? (
            <span>{busy === 'tryon' ? '…' : 'Try on me'}</span>
          ) : null}
        </button>
      ) : null}
      {!isOwn && viewerId ? (
        <button
          type="button"
          className={styles.reportBtn}
          aria-label="Report look"
          data-testid={`runway-report-${item.id}`}
          onClick={() => {
            setCommentsOpen(false)
            setActionError(null)
            setReportOpen(true)
          }}
        >
          <Flag size={immersive ? 24 : 12} aria-hidden />
          {!immersive ? <span>Report</span> : null}
        </button>
      ) : null}
      {isOwn && item.look_id ? (
        <button
          type="button"
          className={styles.unpublishBtn}
          aria-label="Remove from FashionRise"
          data-testid={`runway-unpublish-${item.id}`}
          disabled={busy === 'unpublish'}
          onClick={() => {
            setCommentsOpen(false)
            setActionError(null)
            setUnpublishConfirmOpen(true)
          }}
        >
          <StarOff size={immersive ? 24 : 12} aria-hidden />
          {!immersive ? <span>Remove</span> : null}
        </button>
      ) : null}
    </div>
  )

  if (mediaGone) {
    return null
  }

  return (
    <li
      ref={setCardNode}
      className={cardClass}
      data-gallery-item-id={item.id}
      data-testid={onVisibleImpression ? `runway-discover-card-${item.id}` : undefined}
    >
      {immersive ? (
        <>
          <div
            className={styles.immersiveMedia}
            data-testid={`runway-double-tap-${item.id}`}
            onPointerDown={onMediaPointerDown}
            onPointerUp={onMediaPointerUp}
            onPointerCancel={() => {
              tapStartRef.current = null
            }}
          >
            {rank != null ? (
              <span className={badgeClass}>
                {rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : null}#{rank}
              </span>
            ) : null}
            {rank == null && isFreshLook(item) ? (
              <span className={styles.freshBadge} data-testid={`runway-fresh-${item.id}`}>
                ✨ Fresh look
              </span>
            ) : null}
            {src ? (
              <>
                <img
                  src={src}
                  alt=""
                  className={styles.immersiveImgBlur}
                  data-testid={`runway-look-blur-${item.id}`}
                  draggable={false}
                  decoding="async"
                  aria-hidden
                />
                <img
                  src={src}
                  alt=""
                  className={styles.immersiveImg}
                  draggable={false}
                  decoding={mediaEager ? 'sync' : 'async'}
                  fetchPriority={mediaEager ? 'high' : 'low'}
                />
              </>
            ) : (
              <div
                className={styles.immersiveMediaLoading}
                data-testid={`runway-look-loading-${item.id}`}
                aria-hidden
              />
            )}
            <div className={styles.immersiveShade} aria-hidden />
            {heartBurstKey > 0 ? (
              <span
                key={heartBurstKey}
                className={styles.doubleTapHeart}
                data-testid={`runway-like-burst-${item.id}`}
                aria-hidden
              >
                <Heart size={88} fill="currentColor" />
              </span>
            ) : null}
          </div>
          <div className={styles.immersiveOverlay}>
            <div className={styles.immersiveMeta}>
              <div className={styles.designerRow}>
                {onOpenDesigner ? (
                  <button
                    type="button"
                    className={styles.designerChip}
                    data-testid={`runway-open-designer-${item.user_id}`}
                    onClick={() =>
                      onOpenDesigner({
                        user_id: item.user_id,
                        username: item.username || undefined,
                      })
                    }
                  >
                    {designerAvatar}
                    <span className={styles.designerChipText}>
                      <strong>
                        {designerLabel ? `@${designerLabel}` : 'View designer'}
                      </strong>
                    </span>
                  </button>
                ) : (
                  <div className={styles.designerChip}>
                    {designerAvatar}
                    <span className={styles.designerChipText}>
                      <strong>
                        {designerLabel ? `@${designerLabel}` : 'Designer'}
                      </strong>
                    </span>
                  </div>
                )}
                {followControl}
              </div>
              {item.title?.trim() ? (
                <p className={styles.immersiveCaption}>{item.title.trim()}</p>
              ) : null}
              {rateNotice ? (
                <p className={styles.rateNotice} role="status" data-testid={`runway-rate-notice-${item.id}`}>
                  {rateNotice}
                </p>
              ) : null}
              {actionError && !commentsOpen ? (
                <p className={styles.cardError} role="alert">
                  {actionError}
                </p>
              ) : null}
            </div>
            {actionRail}
          </div>
        </>
      ) : (
        <>
          <div className={ranked ? styles.rankThumb : styles.thumb}>
            {rank != null ? (
              <span className={badgeClass}>
                {rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : null}#{rank}
              </span>
            ) : null}
            {rank == null && isFreshLook(item) ? (
              <span className={styles.freshBadge} data-testid={`runway-fresh-${item.id}`}>
                ✨ Fresh look
              </span>
            ) : null}
            {src ? (
              <img src={src} alt="" className={styles.thumbImg} draggable={false} />
            ) : (
              <span className={styles.thumbEmpty} aria-hidden>
                <Star size={22} />
              </span>
            )}
          </div>
          <div className={styles.cardBody}>
            <h2 className={styles.cardTitle}>{item.title || 'Untitled look'}</h2>
            {onOpenDesigner && !isOwn ? (
              <button
                type="button"
                className={styles.designerLink}
                data-testid={`runway-open-designer-${item.user_id}`}
                onClick={() => onOpenDesigner({ user_id: item.user_id })}
              >
                View designer
              </button>
            ) : null}
            {ranked ? (
              <div className={styles.rankStats} aria-label="Look stats">
                <span>
                  <Heart size={12} aria-hidden />
                  {formatCount(item.likes_count)}
                  <small>Likes</small>
                </span>
                <span>
                  <Star size={12} aria-hidden />
                  {item.rating_average != null ? item.rating_average.toFixed(1) : '—'}
                  <small>Rating</small>
                </span>
                <span>
                  <MessageCircle size={12} aria-hidden />
                  {formatCount(item.comments_count ?? 0)}
                  <small>Comments</small>
                </span>
              </div>
            ) : null}
            {actionRail}
            {isOwn ? (
              <p className={styles.ownHint}>Your look — likes & scores come from others</p>
            ) : null}
            {rateNotice ? (
              <p className={styles.rateNotice} role="status" data-testid={`runway-rate-notice-${item.id}`}>
                {rateNotice}
              </p>
            ) : null}
            {actionError && !commentsOpen ? (
              <p className={styles.cardError} role="alert">
                {actionError}
              </p>
            ) : null}
          </div>
        </>
      )}
      <RateLookSheet
        open={rateOpen}
        currentScore={item.my_score ?? null}
        busy={scorePending}
        onClose={() => setRateOpen(false)}
        onPick={(score) => void onScore(score)}
      />
      {!isOwn && viewerId ? (
        <ReportLookSheet
          item={item}
          open={reportOpen}
          onClose={() => setReportOpen(false)}
          onReported={(galleryItemId) => {
            onHideReported?.(galleryItemId)
          }}
        />
      ) : null}
      {unpublishConfirmOpen ? (
        <ConfirmDialog
          title="Remove from FashionRise"
          busy={busy === 'unpublish'}
          onEscape={() => {
            if (busy === 'unpublish') return
            setUnpublishConfirmOpen(false)
          }}
          actions={[
            {
              label: 'Keep',
              variant: 'ghost',
              disabled: busy === 'unpublish',
              onClick: () => setUnpublishConfirmOpen(false),
            },
            {
              label: busy === 'unpublish' ? 'Removing…' : 'Remove',
              variant: 'danger',
              disabled: busy === 'unpublish',
              onClick: () => void onConfirmUnpublish(),
            },
          ]}
        >
          <p data-testid="runway-unpublish-confirm-body">
            This look will leave the FashionRise feed. Likes, comments, and ratings stay with it —
            publish again from My Looks to bring them back.
          </p>
          {actionError ? (
            <p className={styles.cardError} role="alert">
              {actionError}
            </p>
          ) : null}
        </ConfirmDialog>
      ) : null}
      {!compact && commentsOpen
        ? createPortal(
            <div
              className={`fr-keyboard-overlay ${styles.chatScrim}`}
              role="presentation"
              onClick={(event) => {
                // Soft keyboard / focus reflow must not eat the first Post tap as a scrim dismiss.
                if (shouldIgnoreOverlayDismiss()) return
                if (event.target === event.currentTarget) closeComments()
              }}
            >
              <div
                className={styles.chatDialog}
                role="dialog"
                aria-modal="true"
                aria-labelledby={chatTitleId}
              >
                <header className={styles.chatHead}>
                  <div className={styles.chatHeadText}>
                    <p className={styles.chatEyebrow}>FashionRise chat</p>
                    <h3 id={chatTitleId} className={styles.chatTitle}>
                      {item.title || 'Untitled look'}
                    </h3>
                  </div>
                  <button
                    type="button"
                    className={styles.chatClose}
                    aria-label="Close chat"
                    onClick={closeComments}
                  >
                    <X size={18} aria-hidden />
                  </button>
                </header>

                <div className={styles.chatBody} ref={commentsListRef}>
                  {commentsError ? (
                    <p className={styles.cardError} role="alert">
                      {commentsError}
                    </p>
                  ) : comments == null ? (
                    <p className={styles.commentsStatus}>Loading comments…</p>
                  ) : comments.length === 0 ? (
                    <p className={styles.commentsStatus}>Be the first 💬</p>
                  ) : (
                    <ul className={styles.commentList} aria-label="Comments">
                      {commentFocusNotice ? (
                        <li className={styles.commentsStatus} role="status">
                          {commentFocusNotice}
                        </li>
                      ) : null}
                      {comments.map((row) => {
                        const commentLiked = Boolean(row.liked_by_me)
                        const highlighted = highlightedCommentId === row.id
                        return (
                          <li
                            key={row.id}
                            className={`${styles.commentItem}${
                              highlighted ? ` ${styles.commentItemHighlight}` : ''
                            }`}
                            data-highlight={highlighted ? '1' : undefined}
                            ref={
                              highlighted
                                ? (node) => {
                                    node?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
                                  }
                                : undefined
                            }
                          >
                            <div className={styles.commentMain}>
                              <span className={styles.commentAuthor}>
                                @{row.username || 'member'}
                              </span>
                              <span className={styles.commentBody}>{row.body}</span>
                            </div>
                            <button
                              type="button"
                              className={
                                commentLiked ? styles.commentLikeBtnOn : styles.commentLikeBtn
                              }
                              aria-pressed={commentLiked}
                              aria-label={commentLiked ? 'Unlike comment' : 'Like comment'}
                              data-fr-kbd-safe="1"
                              onClick={() => void onToggleCommentLike(row)}
                            >
                              <Heart
                                size={11}
                                aria-hidden
                                fill={commentLiked ? 'currentColor' : 'none'}
                              />
                              {row.likes_count ?? 0}
                            </button>
                          </li>
                        )
                      })}
                    </ul>
                  )}
                  {newCommentsBelow > 0 ? (
                    <button
                      type="button"
                      className={styles.newCommentsHint}
                      data-testid="runway-new-comments-hint"
                      onClick={scrollToLatest}
                    >
                      {newCommentsBelow === 1
                        ? '1 new comment'
                        : `${newCommentsBelow} new comments`}
                    </button>
                  ) : null}
                </div>

                <form className={styles.chatForm} onSubmit={(e) => void onPostComment(e)}>
                  <div className={styles.quickRow} data-testid="runway-quick-comments">
                    {QUICK_COMMENTS.map((suggestion) => (
                      <button
                        key={suggestion}
                        type="button"
                        className={styles.quickChip}
                        onClick={() => setDraft((current) => insertQuickComment(current, suggestion))}
                      >
                        {suggestion}
                      </button>
                    ))}
                  </div>
                  <div className={styles.chatFormRow}>
                  <label className={styles.srOnly} htmlFor={chatInputId}>
                    Add a comment
                  </label>
                  <input
                    id={chatInputId}
                    className={styles.commentInput}
                    value={draft}
                    maxLength={500}
                    placeholder="Add a comment…"
                    autoFocus
                    autoComplete="off"
                    autoCorrect="off"
                    enterKeyHint="send"
                    inputMode="text"
                    onChange={(event) => setDraft(event.target.value)}
                    onFocus={(event) => {
                      // iOS: avoid WKWebView scroll-jump that leaves a black void.
                      try {
                        event.currentTarget.focus({ preventScroll: true })
                      } catch {
                        /* older WebViews */
                      }
                      onAndroidEditableFocus(event.currentTarget)
                    }}
                  />
                  <button
                    type="submit"
                    className={styles.commentSend}
                    disabled={commentPending || !draft.trim()}
                    aria-busy={commentPending}
                  >
                    {commentPending ? 'Sending…' : 'Send'}
                  </button>
                  </div>
                </form>
                {actionError ? (
                  <p className={styles.chatError} role="alert">
                    {actionError}
                  </p>
                ) : null}
              </div>
            </div>,
            document.body,
          )
        : null}
    </li>
  )
}

function EmptyState({
  title,
  body,
  actions,
}: {
  title: string
  body: string
  actions?: ReactNode
}) {
  return (
    <div className={styles.empty}>
      <Star size={28} className={styles.emptyIcon} aria-hidden />
      <h2 className={styles.emptyTitle}>{title}</h2>
      <p className={styles.emptyBody}>{body}</p>
      {actions ? <div className={styles.emptyActions}>{actions}</div> : null}
    </div>
  )
}
