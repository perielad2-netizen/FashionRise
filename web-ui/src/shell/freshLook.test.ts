import { describe, expect, it } from 'vitest'
import { isFreshLook } from './freshLook'

const now = Date.parse('2027-01-01T12:00:00Z')

describe('isFreshLook', () => {
  it('marks a recent look with little engagement', () => {
    expect(
      isFreshLook(
        {
          created_at: '2026-12-31T12:00:00Z',
          likes_count: 1,
          rating_count: 0,
          comments_count: 1,
        },
        now,
      ),
    ).toBe(true)
  })

  it('hides the badge once engagement passes the quiet threshold', () => {
    expect(
      isFreshLook(
        {
          created_at: '2026-12-31T12:00:00Z',
          likes_count: 2,
          rating_count: 1,
          comments_count: 0,
        },
        now,
      ),
    ).toBe(false)
  })

  it('hides the badge for older looks', () => {
    expect(
      isFreshLook(
        {
          created_at: '2026-12-20T12:00:00Z',
          likes_count: 0,
          rating_count: 0,
          comments_count: 0,
        },
        now,
      ),
    ).toBe(false)
  })
})
