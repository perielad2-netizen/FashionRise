import { describe, expect, it } from 'vitest'
import {
  streakCompletedDays,
  streakCycleDay,
  streakMotivationalCopy,
  type StreakStatus,
} from './competitionsApi'

function streak(partial: Partial<StreakStatus>): StreakStatus {
  return {
    current_streak: 0,
    last_checkin_date: null,
    lifetime_checkins: 0,
    days_until_reward: 7,
    rewarded_this_checkin: false,
    stars_awarded: 0,
    reward_every_days: 7,
    reward_stars: 10,
    ...partial,
  }
}

describe('streakCycleDay', () => {
  it('never renders past the cycle (no 8/7)', () => {
    expect(streakCycleDay(streak({ current_streak: 8 }))).toBe(1)
    expect(streakCycleDay(streak({ current_streak: 7 }))).toBe(7)
    expect(streakCycleDay(streak({ current_streak: 14 }))).toBe(7)
    expect(streakCycleDay(streak({ current_streak: 15 }))).toBe(1)
  })

  it('prefers server cycle_day when present', () => {
    expect(streakCycleDay(streak({ current_streak: 99, cycle_day: 3 }))).toBe(3)
  })

  it('uses reward_streak when rewards are live (not visit-only streak)', () => {
    expect(
      streakCycleDay(
        streak({
          current_streak: 14,
          reward_streak: 6,
          rewards_enabled: true,
        }),
      ),
    ).toBe(6)
  })

  it('hides progress when rewards are disabled', () => {
    expect(
      streakCycleDay(
        streak({
          current_streak: 14,
          reward_streak: 6,
          rewards_enabled: false,
        }),
      ),
    ).toBe(0)
  })

  it('completed days and motivation copy track reward cycle', () => {
    expect(
      streakCompletedDays(
        streak({ rewards_enabled: true, reward_streak: 6, cycle_day: 6 }),
      ),
    ).toBe(6)
    expect(
      streakMotivationalCopy(
        streak({ rewards_enabled: true, reward_streak: 6, cycle_day: 6, reward_stars: 10 }),
      ),
    ).toMatch(/one more day/i)
    expect(
      streakMotivationalCopy(
        streak({
          rewards_enabled: true,
          reward_streak: 7,
          cycle_day: 7,
          reward_stars: 10,
          cycle_reward_credited: true,
        }),
      ),
    ).toMatch(/Reward earned/i)
    expect(
      streakMotivationalCopy(
        streak({
          rewards_enabled: true,
          reward_streak: 7,
          cycle_day: 7,
          reward_stars: 10,
          cycle_reward_credited: false,
        }),
      ),
    ).not.toMatch(/Reward earned/i)
    expect(streakMotivationalCopy(streak({ rewards_enabled: false }))).toMatch(/not active/i)
  })
})
