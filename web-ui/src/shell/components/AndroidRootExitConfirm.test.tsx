import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  requestAndroidRootExitConfirm,
  setAndroidRootExitConfirmListener,
} from '@/services/native/androidRootExit'
import { AndroidRootExitConfirm } from './AndroidRootExitConfirm'

describe('AndroidRootExitConfirm', () => {
  afterEach(() => {
    setAndroidRootExitConfirmListener(null)
  })

  it('shows Leave / Stay and only proceeds on Leave', () => {
    render(<AndroidRootExitConfirm />)
    const proceed = vi.fn()
    act(() => {
      requestAndroidRootExitConfirm(proceed)
    })
    expect(screen.getByRole('heading', { name: 'Leave FashionRise?' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Stay' }))
    expect(proceed).not.toHaveBeenCalled()

    act(() => {
      requestAndroidRootExitConfirm(proceed)
    })
    fireEvent.click(screen.getByRole('button', { name: 'Leave' }))
    expect(proceed).toHaveBeenCalledTimes(1)
  })
})
