import { useCallback, useEffect, useState } from 'react'
import { Check, Flame, Gift, Star } from 'lucide-react'
import {
  fetchStreakStatus,
  notifyStreakStatusRefresh,
  streakCompletedDays,
  streakMotivationalCopy,
  STREAK_STATUS_REFRESH_EVENT,
  type StreakStatus,
} from '@/services/competitionsApi'
import { useAppIsActive } from '@/lib/useAppIsActive'
import styles from './CompetitionStrip.module.css'

function DayCell({
  day,
  completed,
  isNext,
  isGift,
  disabled,
}: {
  day: number
  completed: boolean
  isNext: boolean
  isGift: boolean
  disabled: boolean
}) {
  let cellClass = styles.cell
  if (disabled) cellClass += ` ${styles.cellDisabled}`
  else if (completed) cellClass += ` ${styles.cellDone}`
  else if (isGift) cellClass += ` ${styles.cellGift}`
  else if (isNext) cellClass += ` ${styles.cellNext}`

  return (
    <div className={styles.day} data-testid={`streak-day-${day}`}>
      <div
        className={cellClass}
        data-state={completed ? 'done' : isGift ? 'gift' : isNext ? 'next' : 'pending'}
        aria-label={
          completed
            ? `Day ${day} completed`
            : isGift
              ? `Day ${day} reward day`
              : isNext
                ? `Day ${day} next`
                : `Day ${day} upcoming`
        }
      >
        {completed ? (
          <Check size={16} strokeWidth={2.6} aria-hidden />
        ) : isGift ? (
          <Gift size={15} aria-hidden />
        ) : (
          <span aria-hidden>{day}</span>
        )}
      </div>
      <span className={styles.dayLabel}>Day {day}</span>
    </div>
  )
}

/**
 * Premium seven-day reward tracker (shared Web / PWA / Capacitor).
 * Progress uses server ``reward_streak`` / ``cycle_day`` — never visit-only streak.
 */
export function CompetitionStrip(_props: { defaultOpen?: boolean } = {}) {
  const [streak, setStreak] = useState<StreakStatus | null>(null)
  const appActive = useAppIsActive()

  const refresh = useCallback(async () => {
    try {
      const streakStatus = await fetchStreakStatus()
      setStreak(streakStatus)
    } catch {
      /* keep last known strip if transient failure */
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  useEffect(() => {
    if (appActive) void refresh()
  }, [appActive, refresh])

  useEffect(() => {
    const onRefresh = () => {
      void refresh()
    }
    window.addEventListener(STREAK_STATUS_REFRESH_EVENT, onRefresh)
    return () => window.removeEventListener(STREAK_STATUS_REFRESH_EVENT, onRefresh)
  }, [refresh])

  // Re-fetch when the UTC calendar day rolls while the app stays open.
  useEffect(() => {
    let lastDay = new Date().toISOString().slice(0, 10)
    const tick = () => {
      const today = new Date().toISOString().slice(0, 10)
      if (today !== lastDay) {
        lastDay = today
        notifyStreakStatusRefresh()
        void refresh()
      }
    }
    const id = window.setInterval(tick, 30_000)
    return () => window.clearInterval(id)
  }, [refresh])

  if (!streak) {
    return null
  }

  const every = Math.max(1, streak.reward_every_days || 7)
  const stars = streak.reward_stars || 10
  const rewardsLive = streak.rewards_enabled !== false
  const completed = rewardsLive ? streakCompletedDays(streak) : 0
  const cycleComplete = rewardsLive && completed >= every
  const nextDay = rewardsLive && !cycleComplete ? Math.min(every, completed + 1) : 0

  return (
    <section className={styles.strip} aria-label="Daily Login Streak" data-testid="daily-login-streak">
      <div className={styles.header}>
        <div className={styles.titleBlock}>
          <div className={styles.titleRow}>
            <Flame className={styles.flame} size={16} aria-hidden />
            <h2 className={styles.title}>Daily Login Streak</h2>
          </div>
        </div>
        <span className={styles.rewardBadge} data-testid="streak-reward-badge">
          <Star size={12} aria-hidden />
          Earn {stars} Stars
        </span>
      </div>

      <div className={styles.days} role="list">
        {Array.from({ length: every }, (_, i) => {
          const day = i + 1
          const done = day <= completed
          const isGift = day === every
          const isNext = day === nextDay
          return (
            <DayCell
              key={day}
              day={day}
              completed={done}
              isNext={isNext}
              isGift={isGift && !done}
              disabled={!rewardsLive}
            />
          )
        })}
      </div>

      <p className={styles.motivation} data-testid="streak-motivation">
        {streakMotivationalCopy(streak)}
      </p>
      {!rewardsLive ? (
        <p className={styles.disabledNote} data-testid="streak-disabled-note">
          Reward progress is paused until daily login rewards are enabled.
        </p>
      ) : null}
    </section>
  )
}
