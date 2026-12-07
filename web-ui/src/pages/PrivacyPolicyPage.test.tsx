import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CONTACT_EMAIL } from '@/lib/contact'
import { PrivacyPolicyPage } from './PrivacyPolicyPage'

const authState = {
  isAuthenticated: false,
  user: null as { id: string } | null,
  bootstrapping: false,
}

vi.mock('@/services/auth/AuthProvider', () => ({
  useAuth: () => authState,
}))

describe('PrivacyPolicyPage', () => {
  beforeEach(() => {
    authState.isAuthenticated = false
    authState.user = null
  })

  it('renders public privacy content without requiring auth', () => {
    render(
      <MemoryRouter>
        <PrivacyPolicyPage />
      </MemoryRouter>,
    )
    expect(screen.getByTestId('privacy-policy-page')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 1, name: 'Privacy Policy' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: /Account information/i })).toBeTruthy()
    expect(screen.getByRole('heading', { name: /Uploaded photos/i })).toBeTruthy()
    expect(screen.getByRole('heading', { name: /AI processing/i })).toBeTruthy()
    expect(
      screen.getByRole('heading', {
        name: /Social publishing \(Runway and related public surfaces\)/i,
      }),
    ).toBeTruthy()
    expect(screen.getByText(/does not make it public/i)).toBeTruthy()
    expect(screen.getByText(/does not claim to verify ownership/i)).toBeTruthy()
    expect(screen.getByRole('heading', { name: /Stars and in-app purchases/i })).toBeTruthy()
    expect(screen.getByRole('heading', { name: /Data retention/i })).toBeTruthy()
    expect(screen.getByRole('heading', { name: /Your privacy rights/i })).toBeTruthy()
    expect(screen.getByRole('link', { name: CONTACT_EMAIL })).toHaveAttribute(
      'href',
      `mailto:${CONTACT_EMAIL}`,
    )
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login')
  })

  it('hides Sign in when the visitor is already authenticated', () => {
    authState.isAuthenticated = true
    authState.user = { id: 'u1' }
    render(
      <MemoryRouter>
        <PrivacyPolicyPage />
      </MemoryRouter>,
    )
    expect(screen.queryByRole('link', { name: 'Sign in' })).not.toBeInTheDocument()
  })
})
