import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { refreshWalletAfterSpend } from '@/lib/refreshWalletAfterSpend'

describe('refreshWalletAfterSpend', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('applies response snapshot immediately then refreshes /me', async () => {
    const applyWalletSnapshot = vi.fn()
    const refreshUser = vi.fn(async () => true)
    const run = refreshWalletAfterSpend(
      { applyWalletSnapshot, refreshUser },
      { ai_stars: 999362, ai_stars_unlimited: false },
      { retries: 1, delaysMs: [0] },
    )
    await vi.runAllTimersAsync()
    await run
    expect(applyWalletSnapshot).toHaveBeenCalledWith({
      ai_stars: 999362,
      ai_stars_unlimited: false,
    })
    expect(refreshUser).toHaveBeenCalledTimes(1)
  })

  it('retries /me when the first refresh fails (API restart 502)', async () => {
    const applyWalletSnapshot = vi.fn()
    const refreshUser = vi
      .fn()
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(true)
    const run = refreshWalletAfterSpend(
      { applyWalletSnapshot, refreshUser },
      { ai_stars: 465, ai_stars_unlimited: false },
      { retries: 3, delaysMs: [0, 10, 20] },
    )
    await vi.runAllTimersAsync()
    await run
    expect(applyWalletSnapshot).toHaveBeenCalledTimes(1)
    expect(refreshUser).toHaveBeenCalledTimes(3)
  })

  it('skips snapshot when wallet fields are absent', async () => {
    const applyWalletSnapshot = vi.fn()
    const refreshUser = vi.fn(async () => true)
    const run = refreshWalletAfterSpend(
      { applyWalletSnapshot, refreshUser },
      null,
      { retries: 1, delaysMs: [0] },
    )
    await vi.runAllTimersAsync()
    await run
    expect(applyWalletSnapshot).not.toHaveBeenCalled()
    expect(refreshUser).toHaveBeenCalledTimes(1)
  })
})
