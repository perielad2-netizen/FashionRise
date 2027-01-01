import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { RateLookSheet } from './RateLookSheet'

describe('RateLookSheet', () => {
  it('highlights the existing rating and submits a tapped score', () => {
    const onPick = vi.fn()
    render(
      <RateLookSheet open currentScore={7} onClose={() => undefined} onPick={onPick} />,
    )
    expect(screen.getByRole('heading', { name: 'Rate this look ✨' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Rate 7' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(screen.getByRole('button', { name: 'Rate 9' }))
    expect(onPick).toHaveBeenCalledWith(9)
  })
})
