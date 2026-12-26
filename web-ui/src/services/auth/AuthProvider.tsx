import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { preloadDefaultFabricTiles } from '@/lib/defaultFabricTiles'
import { bindFabricCacheToUser } from '@/lib/fabricAssetCache'
import { bindGalleryImageCacheToUser } from '@/hooks/useAuthGalleryImage'
import {
  fetchMe,
  getGoogleOAuthStatus,
  getPasswordResetStatus,
  getRegistrationStatus,
  login as apiLogin,
  logoutLocal,
  register as apiRegister,
  restoreSession,
  type LoginPayload,
  type PasswordResetStatus,
  type RegisterPayload,
  type RegisterResult,
  type RegistrationStatus,
  type User,
} from '@/services/auth/authApi'
import { SESSION_EXPIRED_EVENT } from '@/services/api/client'
import { tokenStore } from '@/services/auth/tokenStore'
import { isNativeIosStarsShop, recoverPendingStarsPurchases } from '@/services/native/iap'
import {
  clearNativePushForLogout,
  syncNativePushAfterAuth,
} from '@/services/native/nativePush'
import {
  clearPendingNotificationDestination,
  setNotificationNavigationReady,
} from '@/services/native/notificationNavigation'
import { isNativeShell, nativePlatform } from '@/services/native/platform'
import {
  notifyRewardPopupsRefresh,
  notifyStreakStatusRefresh,
  postStreakCheckIn,
} from '@/services/competitionsApi'
import { App } from '@capacitor/app'

export type WalletSnapshot = {
  /** Required — rejects snapshots from another account after switch. */
  userId: string
  ai_stars?: number | null
  ai_stars_unlimited?: boolean | null
  /** Authoritative server revision — older revisions never overwrite newer. */
  ai_stars_wallet_revision?: number | null
  /** Client capture time (ms). Older writes never overwrite newer wallet state. */
  capturedAt?: number
}

type AuthState = {
  user: User | null
  bootstrapping: boolean
  login: (payload: LoginPayload) => Promise<void>
  register: (payload: RegisterPayload) => Promise<RegisterResult>
  logout: () => void
  /** Returns true when /auth/me was applied. False on transient failure. */
  refreshUser: () => Promise<boolean>
  /** Patch Stars fields from a billable API response (no network). */
  applyWalletSnapshot: (snap: WalletSnapshot) => void
  isAuthenticated: boolean
  googleOAuthAvailable: boolean
  registrationStatus: RegistrationStatus | null
  passwordResetAvailable: boolean
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [bootstrapping, setBootstrapping] = useState(true)
  const [googleOAuthAvailable, setGoogleOAuthAvailable] = useState(false)
  const [registrationStatus, setRegistrationStatus] = useState<RegistrationStatus | null>(null)
  /** Monotonic wallet write clock — blocks delayed snapshot /me from regressing balance. */
  const walletWriteAtRef = useRef(0)
  const [passwordResetAvailable, setPasswordResetAvailable] = useState(false)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const loadPublicStatus = async () => {
        try {
          const [google, registration, passwordReset] = await Promise.all([
            getGoogleOAuthStatus().catch(() => null),
            getRegistrationStatus().catch(() => null),
            getPasswordResetStatus().catch(() => null as PasswordResetStatus | null),
          ])
          if (cancelled) return
          // Guideline 4.8: hide Google Sign-In in the iOS native shell; keep it on web.
          const googleOn =
            Boolean(google?.google_oauth_enabled) &&
            !(isNativeShell() && nativePlatform() === 'ios')
          setGoogleOAuthAvailable(googleOn)
          if (registration) setRegistrationStatus(registration)
          setPasswordResetAvailable(Boolean(passwordReset?.password_reset_available))
        } catch {
          /* status unavailable — password login still works */
        }
      }

      if (tokenStore.get()) {
        const restored = await restoreSession()
        if (!cancelled) {
          setUser(restored)
          setBootstrapping(false)
        }
        // Still load public capability so logout → login shows Create Account correctly.
        void loadPublicStatus()
        return
      }
      await loadPublicStatus()
      if (!cancelled) setBootstrapping(false)
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const login = useCallback(async (payload: LoginPayload) => {
    setUser(null)
    bindFabricCacheToUser(null)
    bindGalleryImageCacheToUser(null)
    walletWriteAtRef.current = 0
    const result = await apiLogin(payload)
    bindFabricCacheToUser(result.user.id)
    bindGalleryImageCacheToUser(result.user.id)
    setUser(result.user)
    walletWriteAtRef.current = Date.now()
    void syncNativePushAfterAuth().catch(() => {
      /* fail-closed */
    })
  }, [])

  const register = useCallback(async (payload: RegisterPayload) => {
    setUser(null)
    bindFabricCacheToUser(null)
    bindGalleryImageCacheToUser(null)
    walletWriteAtRef.current = 0
    const result = await apiRegister(payload)
    if (result.status === 'authenticated') {
      bindFabricCacheToUser(result.user.id)
      bindGalleryImageCacheToUser(result.user.id)
      setUser(result.user)
      walletWriteAtRef.current = Date.now()
      void syncNativePushAfterAuth().catch(() => {
        /* fail-closed */
      })
    }
    return result
  }, [])

  const logout = useCallback(() => {
    void clearNativePushForLogout()
    clearPendingNotificationDestination()
    setNotificationNavigationReady(false)
    logoutLocal()
    bindFabricCacheToUser(null)
    bindGalleryImageCacheToUser(null)
    walletWriteAtRef.current = 0
    setUser(null)
  }, [])

  const applyWalletSnapshot = useCallback((snap: WalletSnapshot) => {
    const capturedAt =
      typeof snap.capturedAt === 'number' && Number.isFinite(snap.capturedAt)
        ? snap.capturedAt
        : Date.now()
    setUser((prev) => {
      if (!prev) return prev
      // Reject cross-account or unscoped snapshots after switch / race.
      if (!snap.userId || snap.userId !== prev.id) return prev
      // Reject delayed writes that would regress a newer wallet apply.
      if (capturedAt < walletWriteAtRef.current) return prev
      const prevRev = prev.ai_stars_wallet_revision ?? 0
      const snapRev =
        typeof snap.ai_stars_wallet_revision === 'number' &&
        Number.isFinite(snap.ai_stars_wallet_revision)
          ? Math.floor(snap.ai_stars_wallet_revision)
          : null
      // Authoritative server revision beats clock ordering when present.
      if (snapRev != null && snapRev < prevRev) return prev
      const next = { ...prev }
      if (typeof snap.ai_stars === 'number' && Number.isFinite(snap.ai_stars)) {
        next.ai_stars = Math.max(0, Math.floor(snap.ai_stars))
      }
      if (typeof snap.ai_stars_unlimited === 'boolean') {
        next.ai_stars_unlimited = snap.ai_stars_unlimited
      }
      if (snapRev != null) {
        next.ai_stars_wallet_revision = snapRev
      }
      walletWriteAtRef.current = capturedAt
      return next
    })
  }, [])

  const refreshUser = useCallback(async (): Promise<boolean> => {
    const tokenAtStart = tokenStore.get()
    if (!tokenAtStart) return false
    try {
      const me = await fetchMe()
      const receivedAt = Date.now()
      // Drop stale /me after logout or account switch — never paint another user's wallet.
      // tokenStore.get() allocates a fresh object each call — compare token *values*.
      const tokenNow = tokenStore.get()
      if (!tokenNow) return false
      // Token rotation mid-flight is fine for the same account. Reject only when
      // the in-memory user already belongs to a different id (account switch).
      let applied = false
      setUser((prev) => {
        if (prev && prev.id !== me.id) return prev
        applied = true
        bindFabricCacheToUser(me.id)
        bindGalleryImageCacheToUser(me.id)
        const prevRev = prev?.ai_stars_wallet_revision ?? 0
        const meRev = me.ai_stars_wallet_revision ?? 0
        // Prefer higher wallet revision; also keep newer local clock snapshot.
        if (prev && (meRev < prevRev || receivedAt < walletWriteAtRef.current)) {
          return {
            ...me,
            ai_stars: prev.ai_stars,
            ai_stars_unlimited: prev.ai_stars_unlimited,
            ai_stars_wallet_revision: Math.max(prevRev, meRev),
          }
        }
        walletWriteAtRef.current = receivedAt
        return me
      })
      return applied
    } catch {
      /* transient /me failures (API restart 502) — caller may retry */
      return false
    }
  }, [])

  useEffect(() => {
    bindFabricCacheToUser(user?.id ?? null)
    bindGalleryImageCacheToUser(user?.id ?? null)
    // Shared AI default tiles are public; warm them once a session is alive.
    if (user?.id) void preloadDefaultFabricTiles()
  }, [user?.id])

  // Cold/warm push taps may arrive before auth restores — flush when ready.
  // Web Push uses SW navigate for most taps; native + pending queue still need this.
  useEffect(() => {
    const ready = Boolean(user?.id) && !bootstrapping
    setNotificationNavigationReady(ready)
  }, [user?.id, bootstrapping])

  // Mid-session refresh failure (apiRequest): drop identity without leaving a zombie session.
  useEffect(() => {
    const onExpired = () => {
      bindFabricCacheToUser(null)
      bindGalleryImageCacheToUser(null)
      setUser(null)
    }
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired)
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired)
  }, [])

  // After sign-in, attempt bounded Apple unfinished-txn recovery for this account only.
  // Account switches clear user first (login/register), so prior recovery cannot credit the new session.
  useEffect(() => {
    if (!user?.id || bootstrapping || !isNativeIosStarsShop()) return
    let cancelled = false
    void recoverPendingStarsPurchases()
      .then((out) => {
        if (cancelled || out.recovered <= 0) return
        return fetchMe().then((me) => {
          if (!cancelled) setUser(me)
        })
      })
      .catch(() => {
        /* recovery is best-effort */
      })
    return () => {
      cancelled = true
    }
  }, [user?.id, bootstrapping])

  // Daily login streak: authenticated foreground app visit (UTC calendar day).
  // Server is idempotent; client skips repeat calls for the same UTC day.
  // Covers web visibility, Capacitor resume, and midnight UTC while open.
  // Not tied to token refresh or FashionRise navigation.
  useEffect(() => {
    if (!user?.id || bootstrapping) return
    let cancelled = false
    const uid = user.id
    const lastDayKey = `fr_streak_day_${uid}`
    let inFlight = false
    let failures = 0
    const MAX_FAILURES = 3

    const utcToday = () => new Date().toISOString().slice(0, 10)

    const maybeCheckIn = (force = false) => {
      if (cancelled || document.visibilityState === 'hidden') return
      if (inFlight) return
      const today = utcToday()
      if (!force) {
        try {
          if (sessionStorage.getItem(lastDayKey) === today) return
        } catch {
          /* sessionStorage may be unavailable — still attempt once */
        }
      }
      inFlight = true
      void postStreakCheckIn()
        .then((status) => {
          if (cancelled) return
          failures = 0
          try {
            sessionStorage.setItem(lastDayKey, status.last_checkin_date || today)
          } catch {
            /* ignore */
          }
          notifyStreakStatusRefresh()
          if (status.rewarded_this_checkin) {
            notifyRewardPopupsRefresh()
            void fetchMe()
              .then((me) => {
                if (!cancelled) setUser(me)
              })
              .catch(() => {
                /* keep session */
              })
          }
        })
        .catch(() => {
          failures += 1
          if (!cancelled && failures < MAX_FAILURES) {
            window.setTimeout(() => maybeCheckIn(true), 1500 * failures)
          }
        })
        .finally(() => {
          inFlight = false
        })
    }

    maybeCheckIn()

    const onVisibility = () => {
      if (document.visibilityState === 'visible') maybeCheckIn()
    }
    document.addEventListener('visibilitychange', onVisibility)

    let removeNative: (() => void) | undefined
    if (isNativeShell()) {
      void App.addListener('appStateChange', ({ isActive }) => {
        if (cancelled || !isActive) return
        maybeCheckIn()
      }).then((handle) => {
        if (cancelled) {
          void handle.remove()
          return
        }
        removeNative = () => {
          void handle.remove()
        }
      })
    }

    let lastDay = utcToday()
    const midnightTimer = window.setInterval(() => {
      if (cancelled) return
      const today = utcToday()
      if (today !== lastDay) {
        lastDay = today
        maybeCheckIn(true)
      }
    }, 30_000)

    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVisibility)
      removeNative?.()
      window.clearInterval(midnightTimer)
    }
  }, [user?.id, bootstrapping])

  const value = useMemo<AuthState>(
    () => ({
      user,
      bootstrapping,
      login,
      register,
      logout,
      refreshUser,
      applyWalletSnapshot,
      isAuthenticated: Boolean(user),
      googleOAuthAvailable,
      registrationStatus,
      passwordResetAvailable,
    }),
    [
      user,
      bootstrapping,
      login,
      register,
      logout,
      refreshUser,
      applyWalletSnapshot,
      googleOAuthAvailable,
      registrationStatus,
      passwordResetAvailable,
    ],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
