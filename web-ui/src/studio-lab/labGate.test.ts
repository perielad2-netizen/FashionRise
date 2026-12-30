import { describe, expect, it } from 'vitest'
import { isStudioLabAllowed } from './labGate'

describe('isStudioLabAllowed', () => {
  it('is off by default, even in development', () => {
    expect(isStudioLabAllowed({ DEV: true })).toBe(false)
  })

  it('is on only for an opted-in development build', () => {
    expect(isStudioLabAllowed({ DEV: true, VITE_STUDIO_LAB_ENABLED: 'true' })).toBe(true)
  })

  it('cannot be enabled in production or native builds', () => {
    expect(isStudioLabAllowed({ DEV: false, VITE_STUDIO_LAB_ENABLED: 'true' })).toBe(false)
    expect(
      isStudioLabAllowed({ DEV: true, VITE_STUDIO_LAB_ENABLED: 'true', VITE_NATIVE_SHELL: 'true' }),
    ).toBe(false)
  })
})
