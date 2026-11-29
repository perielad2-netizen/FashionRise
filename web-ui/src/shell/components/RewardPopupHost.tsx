import { useCallback, useEffect, useState } from 'react'
import { ConfirmDialog } from '@/components/studio/ConfirmDialog'
import { useAuth } from '@/services/auth/AuthProvider'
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

type ClaimItem = { kind: 'claim'; award: PendingAwardClaim }
type CelebrateItem = { kind: 'celebrate'; confirmation: RewardConfirmation }
type QueueItem = ClaimItem | CelebrateItem

/**
 * Universal reward popups for Web / PWA / Capacitor shells.
 *
 * 1) Pending weekly claims (credit on Receive) — same ConfirmDialog design.
 * 2) Post-credit celebrations (streak + weekly + future confirmable reasons),
 *    persisted server-side until acknowledged — sequential, cross-device.
 */
export function RewardPopupHost() {
  const { user, refreshUser } = useAuth()
  const [queue, setQueue] = useState<QueueItem[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const refreshQueue = useCallback(async () => {
    if (!user?.id) {
      setQueue([])
      return
    }
    try {
      const [claims, confirmations] = await Promise.all([
        fetchPendingAwardClaims(),
        fetchPendingRewardConfirmations(),
      ])
      const claimItems: QueueItem[] = claims.map((award) => ({ kind: 'claim', award }))
      const celebrateItems: QueueItem[] = confirmations.map((confirmation) => ({
        kind: 'celebrate',
        confirmation,
      }))
      // Claims first (must credit), then celebrate already-committed payouts.
      setQueue([...claimItems, ...celebrateItems])
      setError(null)
    } catch {
      // Best-effort — Studio must stay usable if awards endpoints fail.
    }
  }, [user?.id])

  useEffect(() => {
    void refreshQueue()
  }, [refreshQueue])

  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'visible') void refreshQueue()
    }
    const onRefresh = () => {
      void refreshQueue()
    }
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener(REWARD_POPUPS_REFRESH_EVENT, onRefresh)
    return () => {
      document.removeEventListener('visibilitychange', onVis)
      window.removeEventListener(REWARD_POPUPS_REFRESH_EVENT, onRefresh)
    }
  }, [refreshQueue])

  const current = queue[0] ?? null

  const onPrimary = useCallback(async () => {
    if (!current || busy) return
    setBusy(true)
    setError(null)
    try {
      if (current.kind === 'claim') {
        await claimCompetitionAward(current.award.id)
        await refreshUser?.()
        // Celebration row is created server-side after credit — rebuild queue.
        await refreshQueue()
        notifyRewardPopupsRefresh()
      } else {
        await acknowledgeRewardConfirmation(current.confirmation.id)
        await refreshUser?.()
        setQueue((prev) =>
          prev.filter(
            (row) => !(row.kind === 'celebrate' && row.confirmation.id === current.confirmation.id),
          ),
        )
      }
    } catch {
      setError(
        current.kind === 'claim'
          ? 'Could not add your Stars right now. Please try again.'
          : 'Could not dismiss this reward right now. Please try again.',
      )
    } finally {
      setBusy(false)
    }
  }, [busy, current, refreshQueue, refreshUser])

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
        <p data-testid="weekly-award-claim-body">
          Congratulations — you placed in <strong>{award.label}</strong> for {award.week_label}.
          Confirm below to add <strong>{award.stars_amount} Stars</strong> to your balance.
        </p>
        {error ? (
          <p role="alert" data-testid="weekly-award-claim-error">
            {error}
          </p>
        ) : null}
      </ConfirmDialog>
    )
  }

  const conf = current.confirmation
  return (
    <ConfirmDialog
      title="Congratulations!"
      busy={busy}
      actions={[
        {
          label: busy ? 'Saving…' : 'Awesome',
          variant: 'primary',
          disabled: busy,
          onClick: () => void onPrimary(),
        },
      ]}
    >
      <p data-testid="reward-celebration-body">
        You earned <strong>{conf.title}</strong> — {conf.achievement}{' '}
        <strong>{conf.stars_amount} Stars</strong> are in your wallet.
      </p>
      {error ? (
        <p role="alert" data-testid="reward-celebration-error">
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
