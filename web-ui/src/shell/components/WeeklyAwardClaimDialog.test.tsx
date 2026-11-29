import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const fetchPendingAwardClaims = vi.fn()
const fetchPendingRewardConfirmations = vi.fn()
const claimCompetitionAward = vi.fn()
const acknowledgeRewardConfirmation = vi.fn()
const refreshUser = vi.fn()

vi.mock('@/services/competitionsApi', () => ({
  fetchPendingAwardClaims: (...args: unknown[]) => fetchPendingAwardClaims(...args),
  fetchPendingRewardConfirmations: (...args: unknown[]) =>
    fetchPendingRewardConfirmations(...args),
  claimCompetitionAward: (...args: unknown[]) => claimCompetitionAward(...args),
  acknowledgeRewardConfirmation: (...args: unknown[]) =>
    acknowledgeRewardConfirmation(...args),
  notifyRewardPopupsRefresh: vi.fn(),
  REWARD_POPUPS_REFRESH_EVENT: 'fr-reward-popups-refresh',
}))

vi.mock('@/services/auth/AuthProvider', () => ({
  useAuth: () => ({
    user: { id: 'u1', username: 'winner' },
    refreshUser,
  }),
}))

describe('WeeklyAwardClaimDialog / RewardPopupHost', () => {
  beforeEach(() => {
    fetchPendingAwardClaims.mockReset()
    fetchPendingRewardConfirmations.mockReset()
    claimCompetitionAward.mockReset()
    acknowledgeRewardConfirmation.mockReset()
    refreshUser.mockReset()
    fetchPendingRewardConfirmations.mockResolvedValue([])
  })

  it('shows a one-time confirm and claims Stars on Receive', async () => {
    fetchPendingAwardClaims.mockResolvedValue([
      {
        id: 'award-1',
        category: 'top_designer',
        label: 'Top Designer',
        stars_amount: 50,
        week_start: '2026-11-15T00:00:00+00:00',
        week_label: 'Week of 2026-11-15',
      },
    ])
    claimCompetitionAward.mockResolvedValue({
      id: 'award-1',
      category: 'top_designer',
      label: 'Top Designer',
      stars_amount: 50,
      week_start: '2026-11-15T00:00:00+00:00',
      claimed_at: '2026-11-23T00:00:00+00:00',
      newly_credited: true,
      already_claimed: false,
      ai_stars: 150,
    })
    // After claim, host refreshes — celebrate row appears from server queue.
    fetchPendingAwardClaims
      .mockResolvedValueOnce([
        {
          id: 'award-1',
          category: 'top_designer',
          label: 'Top Designer',
          stars_amount: 50,
          week_start: '2026-11-15T00:00:00+00:00',
          week_label: 'Week of 2026-11-15',
        },
      ])
      .mockResolvedValue([])
    fetchPendingRewardConfirmations
      .mockResolvedValueOnce([])
      .mockResolvedValue([
        {
          id: 'conf-1',
          payout_key: 'competition:2026-11-15:g0:top_designer',
          reason: 'competition_top_designer',
          title: 'Top Designer',
          achievement: 'You earned the weekly Top Designer award.',
          stars_amount: 50,
        },
      ])

    const { WeeklyAwardClaimDialog } = await import('./WeeklyAwardClaimDialog')
    render(<WeeklyAwardClaimDialog />)

    expect(
      await screen.findByRole('heading', { name: /You won a weekly award/i }),
    ).toBeTruthy()
    expect(screen.getByTestId('weekly-award-claim-body')).toHaveTextContent(/Top Designer/i)
    fireEvent.click(screen.getByRole('button', { name: /Receive 50 Stars/i }))
    await waitFor(() => expect(claimCompetitionAward).toHaveBeenCalledWith('award-1'))
    await waitFor(() => expect(refreshUser).toHaveBeenCalled())
    expect(await screen.findByRole('heading', { name: /Congratulations!/i })).toBeTruthy()
    expect(screen.getByTestId('reward-celebration-body')).toHaveTextContent(/50 Stars/i)
  })

  it('shows persisted streak celebration and acks on Awesome', async () => {
    fetchPendingAwardClaims.mockResolvedValue([])
    fetchPendingRewardConfirmations.mockResolvedValue([
      {
        id: 'conf-streak',
        payout_key: 'streak:u1:2026-11-30:cycle1',
        reason: 'login_streak',
        title: 'Seven-day login streak',
        achievement: 'You visited FashionRise on 7 consecutive eligible days.',
        stars_amount: 10,
      },
    ])
    acknowledgeRewardConfirmation.mockResolvedValue({
      id: 'conf-streak',
      acknowledged_at: '2026-11-30T12:00:00+00:00',
      ai_stars: 160,
    })

    const { RewardPopupHost } = await import('./RewardPopupHost')
    render(<RewardPopupHost />)

    expect(await screen.findByRole('heading', { name: /Congratulations!/i })).toBeTruthy()
    expect(screen.getByTestId('reward-celebration-body')).toHaveTextContent(
      /Seven-day login streak/i,
    )
    expect(screen.getByTestId('reward-celebration-body')).toHaveTextContent(/10 Stars/i)
    fireEvent.click(screen.getByRole('button', { name: /Awesome/i }))
    await waitFor(() =>
      expect(acknowledgeRewardConfirmation).toHaveBeenCalledWith('conf-streak'),
    )
    await waitFor(() => expect(refreshUser).toHaveBeenCalled())
    await waitFor(() =>
      expect(screen.queryByRole('heading', { name: /Congratulations!/i })).toBeNull(),
    )
  })

  it('renders nothing when there are no pending awards or confirmations', async () => {
    fetchPendingAwardClaims.mockResolvedValue([])
    fetchPendingRewardConfirmations.mockResolvedValue([])
    const { WeeklyAwardClaimDialog } = await import('./WeeklyAwardClaimDialog')
    const { container } = render(<WeeklyAwardClaimDialog />)
    await waitFor(() => expect(fetchPendingAwardClaims).toHaveBeenCalled())
    await waitFor(() => expect(fetchPendingRewardConfirmations).toHaveBeenCalled())
    expect(container).toBeEmptyDOMElement()
  })
})
