import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  requestAndroidRootExitConfirm,
  setAndroidRootExitConfirmListener,
} from './androidRootExit'

describe('androidRootExit', () => {
  afterEach(() => {
    setAndroidRootExitConfirmListener(null)
  })

  it('calls proceed immediately when no listener is registered', () => {
    const proceed = vi.fn()
    requestAndroidRootExitConfirm(proceed)
    expect(proceed).toHaveBeenCalledTimes(1)
  })

  it('defers proceed to the registered listener', () => {
    const proceed = vi.fn()
    const listener = vi.fn((next: () => void) => {
      /* hold — do not call yet */
      expect(typeof next).toBe('function')
    })
    setAndroidRootExitConfirmListener(listener)
    requestAndroidRootExitConfirm(proceed)
    expect(listener).toHaveBeenCalledTimes(1)
    expect(proceed).not.toHaveBeenCalled()
    const handed = listener.mock.calls[0][0] as () => void
    handed()
    expect(proceed).toHaveBeenCalledTimes(1)
  })
})
