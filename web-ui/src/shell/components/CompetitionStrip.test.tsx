import { render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const fetchStreakStatus = vi.fn()

vi.mock('@/services/competitionsApi', async () => {
  const actual = await vi.importActual<typeof import('@/services/competitionsApi')>(
    '@/services/competitionsApi',
  )
  return {
    ...actual,
    fetchStreakStatus: (...args: unknown[]) => fetchStreakStatus(...args),
  }
})

vi.mock('@/lib/useAppIsActive', () => ({
  useAppIsActive: () => true,
}))

describe('CompetitionStrip daily login tracker', () => {
  beforeEach(() => {
    fetchStreakStatus.mockReset()
  })

  it('renders seven days with six checks and gift on day 7', async () => {
    fetchStreakStatus.mockResolvedValue({
      current_streak: 14,
      last_checkin_date: '2026-11-29',
      lifetime_checkins: 14,
      days_until_reward: 1,
      rewarded_this_checkin: false,
      stars_awarded: 0,
      reward_every_days: 7,
      reward_stars: 10,
      rewards_enabled: true,
      reward_streak: 6,
      cycle_day: 6,
    })
    const { CompetitionStrip } = await import('./CompetitionStrip')
    render(<CompetitionStrip />)
    expect(await screen.findByTestId('daily-login-streak')).toBeTruthy()
    expect(screen.getByRole('heading', { name: /Daily Login Streak/i })).toBeTruthy()
    expect(screen.getByTestId('streak-reward-badge')).toHaveTextContent(/Earn 10 Stars/i)
    expect(screen.getByTestId('streak-day-6')).toHaveTextContent(/Day 6/)
    expect(screen.getByLabelText('Day 6 completed')).toBeTruthy()
    expect(screen.getByLabelText('Day 7 reward day')).toBeTruthy()
    expect(screen.getByTestId('streak-motivation')).toHaveTextContent(/one more day/i)
  })

  it('keeps completed cycle visible with seven checks', async () => {
    fetchStreakStatus.mockResolvedValue({
      current_streak: 7,
      last_checkin_date: '2026-11-30',
      lifetime_checkins: 7,
      days_until_reward: 7,
      rewarded_this_checkin: true,
      stars_awarded: 10,
      reward_every_days: 7,
      reward_stars: 10,
      rewards_enabled: true,
      reward_streak: 7,
      cycle_day: 7,
      cycle_reward_credited: true,
    })
    const { CompetitionStrip } = await import('./CompetitionStrip')
    render(<CompetitionStrip />)
    await waitFor(() => expect(screen.getByLabelText('Day 7 completed')).toBeTruthy())
    for (let d = 1; d <= 7; d += 1) {
      expect(screen.getByLabelText(`Day ${d} completed`)).toBeTruthy()
    }
    expect(screen.getByTestId('streak-motivation')).toHaveTextContent(/Reward earned/i)
  })

  it('shows disabled state when rewards are off', async () => {
    fetchStreakStatus.mockResolvedValue({
      current_streak: 3,
      last_checkin_date: '2026-11-29',
      lifetime_checkins: 3,
      days_until_reward: 7,
      rewarded_this_checkin: false,
      stars_awarded: 0,
      reward_every_days: 7,
      reward_stars: 10,
      rewards_enabled: false,
      reward_streak: 0,
      cycle_day: 0,
    })
    const { CompetitionStrip } = await import('./CompetitionStrip')
    render(<CompetitionStrip />)
    expect(await screen.findByTestId('streak-disabled-note')).toBeTruthy()
    expect(screen.getByTestId('streak-motivation')).toHaveTextContent(/not active/i)
  })
})
