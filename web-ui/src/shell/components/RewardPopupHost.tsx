import { useCallback, useEffect, useRef, useState } from 'react'
import { Flame, Gift, Star, Trophy } from 'lucide-react'
import { ConfirmDialog } from '@/components/studio/ConfirmDialog'
import { useAuth } from '@/services/auth/AuthProvider'
import { useAppIsActive } from '@/lib/useAppIsActive'
import {
  acknowledgeRewardConfirmation,
  claimCompetitionAward,
  fetchPendingAwardClaims,
  fetchPendingRewardConfirmations,
  notifyRewardPopupsRefresh,
  REWARD_POPUPS_REFRESH_EVENT,
  type PendingAwardClaim,
  type RewardConfirmation,
} from '@/services/competitionsApi'
import styles from './RewardPopupHost.module.css'

type ClaimItem = { kind: 'claim'; award: PendingAwardClaim }
type CelebrateItem = { kind: 'celebrate'; confirmation: RewardConfirmation }
type QueueItem = ClaimItem | CelebrateItem

function celebrateIcon(reason: string) {
  if (reason === 'login_streak') return <Flame size={28} aria-hidden />
  if (reason.includes('supporter') || reason.includes('commenter') || reason.includes('rater')) {
    return <Star size={28} aria-hidden />
  }
  if (reason.includes('top_design')) return <Gift size={28} aria-hidden />
  return <Trophy size={28} aria-hidden />
}

function creditCopy(conf: RewardConfirmation): { primary: string; debt?: string } {
  const earned = conf.stars_amount
  const settled = Math.max(0, conf.stars_settled_debt ?? 0)
  const wallet =
    conf.stars_wallet_credit != null
      ? Math.max(0, conf.stars_wallet_credit)
      : Math.max(0, earned - settled)
  if (settled > 0 && wallet > 0) {
    return {
      primary: `+${wallet} Stars added to your spendable balance.`,
      debt: `${settled} Stars settled outstanding refund debt.`,
    }
  }
  if (settled > 0 && wallet === 0) {
    return {
      primary: `${earned} Stars earned — applied to outstanding refund debt.`,
      debt: 'Spendable wallet balance unchanged.',
    }
  }
  return { primary: `+${earned} Stars credited to your wallet.` }
}

/**
 * Universal reward popups for Web / PWA / Capacitor shells.
 *
 * 1) Pending weekly claims (credit on Receive).
 * 2) Post-credit celebrations persisted until acknowledged — sequential, cross-device.
 */
export function RewardPopupHost() {
  const { user, refreshUser } = useAuth()
  const userId = user?.id ?? null
  const [queue, setQueue] = useState<QueueItem[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const requestGen = useRef(0)
  const userIdRef = useRef(userId)
  const busyRef = useRef(false)
  /** Local dismissals so stale in-flight refreshes cannot restore acked/claimed rows. */
  const dismissedClaimsRef = useRef<Set<string>>(new Set())
  const dismissedConfirmationsRef = useRef<Set<string>>(new Set())
  const appActive = useAppIsActive()

  useEffect(() => {
    userIdRef.current = userId
  }, [userId])

  useEffect(() => {
    busyRef.current = busy
  }, [busy])

  const refreshQueue = useCallback(async () => {
    const uid = userIdRef.current
    if (!uid) {
      setQueue([])
      return
    }
    const gen = ++requestGen.current
    let claims: PendingAwardClaim[] = []
    let confirmations: RewardConfirmation[] = []
    let claimsOk = false
    let confOk = false
    try {
      claims = await fetchPendingAwardClaims()
      claimsOk = true
    } catch {
      /* weekly claim path must keep working if celebrate endpoint is down */
    }
    try {
      confirmations = await fetchPendingRewardConfirmations()
      confOk = true
    } catch {
      /* celebrate queue optional for claim UX */
    }
    if (gen !== requestGen.current || userIdRef.current !== uid) return

    const claimItems: QueueItem[] = claimsOk
      ? claims
          .filter((award) => !dismissedClaimsRef.current.has(award.id))
          .map((award) => ({ kind: 'claim' as const, award }))
      : []
    const celebrateItems: QueueItem[] = confOk
      ? confirmations
          .filter((confirmation) => !dismissedConfirmationsRef.current.has(confirmation.id))
          .map((confirmation) => ({ kind: 'celebrate' as const, confirmation }))
      : []
    setQueue((prev) => {
      if (!claimsOk && prev[0]?.kind === 'claim') {
        const keep = prev
          .filter((row) => row.kind === 'claim' && !dismissedClaimsRef.current.has(row.award.id))
          .slice(0, 1)
        return [...keep, ...celebrateItems]
      }
      return [...claimItems, ...celebrateItems]
    })
    if (claimsOk || confOk) setError(null)
  }, [])

  useEffect(() => {
    requestGen.current += 1
    dismissedClaimsRef.current = new Set()
    dismissedConfirmationsRef.current = new Set()
    setQueue([])
    setError(null)
    if (userId) void refreshQueue()
  }, [userId, refreshQueue])

  useEffect(() => {
    if (appActive && userId) void refreshQueue()
  }, [appActive, userId, refreshQueue])

  useEffect(() => {
    const onRefresh = () => {
      if (userIdRef.current) void refreshQueue()
    }
    window.addEventListener(REWARD_POPUPS_REFRESH_EVENT, onRefresh)
    return () => window.removeEventListener(REWARD_POPUPS_REFRESH_EVENT, onRefresh)
  }, [refreshQueue])

  const current = queue[0] ?? null

  const onPrimary = useCallback(async () => {
    if (!current || busyRef.current) return
    const uidAtStart = userIdRef.current
    if (!uidAtStart) return
    busyRef.current = true
    setBusy(true)
    setError(null)
    let creditSucceeded = false
    try {
      if (current.kind === 'claim') {
        await claimCompetitionAward(current.award.id)
        creditSucceeded = true
        dismissedClaimsRef.current.add(current.award.id)
        // Invalidate any in-flight pending refresh so it cannot restore this claim.
        requestGen.current += 1
        if (userIdRef.current !== uidAtStart) return
        try {
          await refreshUser?.()
        } catch {
          /* wallet refresh is best-effort after committed credit */
        }
        if (userIdRef.current !== uidAtStart) return
        try {
          await refreshQueue()
          notifyRewardPopupsRefresh()
        } catch {
          /* claim already committed — do not report as credit failure */
        }
      } else {
        const confId = current.confirmation.id
        await acknowledgeRewardConfirmation(confId)
        dismissedConfirmationsRef.current.add(confId)
        requestGen.current += 1
        if (userIdRef.current !== uidAtStart) return
        setQueue((prev) =>
          prev.filter(
            (row) => !(row.kind === 'celebrate' && row.confirmation.id === confId),
          ),
        )
        try {
          await refreshUser?.()
        } catch {
          /* best-effort */
        }
        if (userIdRef.current !== uidAtStart) return
        void refreshQueue()
      }
    } catch {
      if (userIdRef.current !== uidAtStart) return
      if (current.kind === 'claim' && creditSucceeded) {
        setError('Stars were credited. Refreshing your rewards…')
        void refreshQueue()
      } else {
        setError(
          current.kind === 'claim'
            ? 'Could not add your Stars right now. Please try again.'
            : 'Could not dismiss this reward right now. Please try again.',
        )
      }
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }, [current, refreshQueue, refreshUser])

  if (!current) return null

  if (current.kind === 'claim') {
    const award = current.award
    return (
      <ConfirmDialog
        title="You won a weekly award"
        busy={busy}
        actions={[
          {
            label: busy ? 'Receiving…' : `Receive ${award.stars_amount} Stars`,
            variant: 'primary',
            disabled: busy,
            onClick: () => void onPrimary(),
          },
        ]}
      >
        <p className={styles.claimBody} data-testid="weekly-award-claim-body">
          Congratulations — you placed in <strong>{award.label}</strong> for {award.week_label}.
          Confirm below to add <strong>{award.stars_amount} Stars</strong> to your balance.
        </p>
        {error ? (
          <p className={styles.error} role="alert" data-testid="weekly-award-claim-error">
            {error}
          </p>
        ) : null}
      </ConfirmDialog>
    )
  }

  const conf = current.confirmation
  const copy = creditCopy(conf)
  return (
    <ConfirmDialog
      title="Congratulations!"
      busy={busy}
      actions={[
        {
          label: busy ? 'Saving…' : 'Awesome!',
          variant: 'primary',
          disabled: busy,
          onClick: () => void onPrimary(),
        },
      ]}
    >
      <div className={styles.celebrate} data-testid="reward-celebration-body">
        <div className={styles.iconWrap}>{celebrateIcon(conf.reason)}</div>
        <p className={styles.achievement}>{conf.title}</p>
        <p className={styles.starsAmount} data-testid="reward-stars-amount">
          +{conf.stars_amount} Stars
        </p>
        <p className={styles.explain}>{conf.achievement}</p>
        <p className={styles.creditNote}>{copy.primary}</p>
        {copy.debt ? <p className={styles.debtNote}>{copy.debt}</p> : null}
      </div>
      {error ? (
        <p className={styles.error} role="alert" data-testid="reward-celebration-error">
          {error}
        </p>
      ) : null}
    </ConfirmDialog>
  )
}

/** @deprecated Use RewardPopupHost — kept as alias for existing imports/tests. */
export function WeeklyAwardClaimDialog() {
  return <RewardPopupHost />
}
