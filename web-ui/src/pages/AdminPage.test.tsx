import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AdminPage } from '@/pages/AdminPage'

const fetchAdminOverview = vi.fn()
const fetchAdminEngagement = vi.fn()
const fetchAdminCustomers = vi.fn()
const fetchAdminCustomer = vi.fn()
const fetchAdminReports = vi.fn()
const fetchAdminStarsGrantsOverview = vi.fn()
const fetchStarsIntegrityOverview = vi.fn()
const fetchStarsIntegrityTransactions = vi.fn()
const fetchStarsIntegrityAlerts = vi.fn()
const fetchStarsIntegrityRewards = vi.fn()
const fetchStarsIntegrityUser = vi.fn()
const lookupStarsIntegrityUser = vi.fn()
const fetchMetricDictionary = vi.fn()
const fetchClassificationDryRun = vi.fn()
const patchAdminClassification = vi.fn()
const deleteAdminCustomer = vi.fn()

vi.mock('@/services/adminApi', () => ({
  fetchAdminOverview: (...args: unknown[]) => fetchAdminOverview(...args),
  fetchAdminEngagement: (...args: unknown[]) => fetchAdminEngagement(...args),
  fetchAdminCustomers: (...args: unknown[]) => fetchAdminCustomers(...args),
  fetchAdminCustomer: (...args: unknown[]) => fetchAdminCustomer(...args),
  fetchAdminReports: (...args: unknown[]) => fetchAdminReports(...args),
  fetchAdminStarsGrantsOverview: (...args: unknown[]) => fetchAdminStarsGrantsOverview(...args),
  fetchStarsIntegrityOverview: (...args: unknown[]) => fetchStarsIntegrityOverview(...args),
  fetchStarsIntegrityTransactions: (...args: unknown[]) => fetchStarsIntegrityTransactions(...args),
  fetchStarsIntegrityAlerts: (...args: unknown[]) => fetchStarsIntegrityAlerts(...args),
  fetchStarsIntegrityRewards: (...args: unknown[]) => fetchStarsIntegrityRewards(...args),
  fetchStarsIntegrityUser: (...args: unknown[]) => fetchStarsIntegrityUser(...args),
  lookupStarsIntegrityUser: (...args: unknown[]) => lookupStarsIntegrityUser(...args),
  fetchMetricDictionary: (...args: unknown[]) => fetchMetricDictionary(...args),
  fetchClassificationDryRun: (...args: unknown[]) => fetchClassificationDryRun(...args),
  patchAdminClassification: (...args: unknown[]) => patchAdminClassification(...args),
  deleteAdminCustomer: (...args: unknown[]) => deleteAdminCustomer(...args),
  readPendingStarsGrant: () => null,
  applyStarsGrantToCustomerDetail: (prev: unknown) => prev,
}))

vi.mock('@/services/native/platform', () => ({
  isNativeShell: () => false,
}))

const authState = {
  user: {
    id: 'admin-1',
    username: 'yanivprbk',
    email: 'yaniv@example.com',
    is_admin: true,
  } as {
    id: string
    username: string
    email: string
    is_admin: boolean
  } | null,
  bootstrapping: false,
  isAuthenticated: true,
}

vi.mock('@/services/auth/AuthProvider', () => ({
  useAuth: () => authState,
}))

vi.mock('@/components/layout/ProtectedRoute', () => ({
  ProtectedRoute: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}))

function overviewPayload(overrides: Record<string, unknown> = {}) {
  return {
    generated_at: '2026-11-25T12:00:00Z',
    timezone_reporting: 'Asia/Jerusalem',
    range: { key: 'last_30d', start: '2026-10-26T00:00:00Z', end: '2026-11-25T00:00:00Z' },
    audience: 'customers',
    audience_default: 'customers',
    classification_counts: {
      CUSTOMER: 12,
      UNCLASSIFIED: 4,
      OWNER: 1,
      ADMIN: 0,
      INTERNAL_TESTER: 0,
      QA_AUTOMATION: 2,
      DEMO_ACCOUNT: 0,
    },
    users: {
      registered: 12,
      enabled: 11,
      total: 12,
      active: 11,
      new_7d: 3,
      new_30d: 8,
      new_in_range: 5,
      confirmed_customers: 12,
      unclassified: 4,
      paying_customers: 2,
    },
    content: {
      designs_saved: 40,
      designs_saved_in_range: 7,
      designs_published: 10,
      looks_published: 8,
      gallery_public: 8,
      models_created: 6,
      models_ready: 5,
      ai_fabrics_created: 3,
      uploaded_fabrics: 1,
      likes: 20,
      comments: 9,
      follows: 4,
    },
    engagement: {
      likes_by_audience: 20,
      likes_on_audience_content: 15,
      comments_by_audience: 9,
      comments_on_audience_content: 6,
      follows_by_audience: 4,
      followed_audience: 2,
      dau: { kind: 'unavailable' },
      wau: { kind: 'unavailable' },
    },
    ai_usage: {
      fitting_room_completed: 14,
      fitting_room_7d: 3,
      fitting_room_in_range: 4,
      magic_completed: 30,
      magic_in_range: 6,
      try_on_completed: 5,
      croquis_completed_in_range: 2,
      techpack_completed_in_range: 1,
      jobs_last_24h: 10,
      jobs_pending: 2,
      jobs_failed: 1,
      jobs_scope_label: 'Global / All Accounts',
      status_semantics: 'completed',
      note: 'Success = completed',
    },
    operations_global: {
      scope_label: 'Global / All Accounts',
      jobs_pending: 2,
      reports_open: 1,
    },
    stars: {
      starting_grant_per_user: 10,
      starting_balance_config: 10,
      free_stars_consumed_est: null,
      paid_stars_consumed_est: null,
      stars_spent_total_est: null,
      spent_by_feature_est: {},
      stars_purchased_net: 100,
      stars_clawed_back: 0,
      wallet_balance_sum: 220,
      unlimited_wallets: 1,
      costs: { magic: 2, fitting_room: 5 },
      free_vs_paid_attribution: { kind: 'unavailable', detail: 'no ledger' },
      admin_grants: { kind: 'unavailable', detail: 'separate PR' },
    },
    revenue: {
      currency: 'USD',
      gross_list_price_usd: 11.98,
      refunds_list_price_usd: 0,
      net_list_price_usd: 11.98,
      purchases_counted: 2,
      sandbox_purchases_excluded: 1,
      unknown_environment_excluded: 0,
      kind: 'estimated',
      note: 'Estimated catalog list prices',
      product_catalog: [],
    },
    moderation: { reports_open: 1, reports_total: 3, scope_label: 'Global / All Accounts' },
    charts: {
      registrations_trend: {
        kind: 'exact',
        points: [
          { date: '2026-11-24', count: 2 },
          { date: '2026-11-25', count: 1 },
        ],
        empty: false,
      },
      revenue_trend: { kind: 'unavailable' },
      ai_cost_trend: { kind: 'unavailable' },
    },
    needs_attention: [
      {
        id: 'unclassified_accounts',
        severity: 'medium',
        title: '4 unclassified accounts',
        detail: 'Review classification',
        section: 'customers',
        scope: 'Global / All Accounts',
      },
    ],
    unavailable: ['engagement.dau', 'stars.free_vs_paid_attribution'],
    recent_signups: [
      { id: 'u1', username: 'newshopper', created_at: '2026-11-24T10:00:00Z', classification: 'CUSTOMER' },
    ],
    ...overrides,
  }
}

describe('AdminPage', () => {
  beforeEach(() => {
    authState.user = {
      id: 'admin-1',
      username: 'yanivprbk',
      email: 'yaniv@example.com',
      is_admin: true,
    }
    fetchAdminOverview.mockReset()
    fetchAdminEngagement.mockReset()
    fetchAdminEngagement.mockResolvedValue({
      audience: 'customers',
      windows: {
        last_7d: {
          magic_users: 2,
          generated_looks: 3,
          published_looks: 1,
          publishing_conversion_pct: 33.3,
          like_users: 4,
          rating_users: 1,
          comment_users: 2,
          returning_active_users: 1,
        },
        last_30d: {
          magic_users: 5,
          generated_looks: 8,
          published_looks: 3,
          publishing_conversion_pct: 37.5,
          like_users: 6,
          rating_users: 2,
          comment_users: 3,
          returning_active_users: 2,
        },
      },
      notes: [
        'Counts use existing Magic jobs, published looks, likes, ratings, and comments. No images or private designs are returned.',
        'True returning login activity cannot be measured accurately. There is no last-seen or session activity store.',
      ],
      unavailable: ['returning_login_activity'],
    })
    fetchAdminCustomers.mockReset()
    fetchAdminCustomer.mockReset()
    fetchAdminReports.mockReset()
    fetchMetricDictionary.mockReset()
    fetchClassificationDryRun.mockReset()
    patchAdminClassification.mockReset()
    deleteAdminCustomer.mockReset()

    fetchAdminOverview.mockResolvedValue(overviewPayload())
    fetchAdminCustomers.mockResolvedValue({
      items: [
        {
          id: 'c1',
          username: 'alice',
          email: 'alice@example.com',
          is_active: true,
          is_admin: false,
          classification: 'CUSTOMER',
          ai_stars: 8,
          ai_stars_unlimited: false,
          created_at: '2026-11-01T00:00:00Z',
        },
      ],
      total: 40,
      limit: 25,
      offset: 0,
      has_more: true,
    })
    fetchAdminReports.mockResolvedValue({ items: [], count: 0 })
    fetchStarsIntegrityOverview.mockResolvedValue({
      generated_at: '2026-11-29T12:00:00Z',
      timezone_reporting: 'Asia/Jerusalem',
      read_only: true,
      accounting_basis: 'P4 ledger',
      not_included: ['payment_tokens'],
      range: { key: 'last_30d', start: null, end: '2026-11-29T00:00:00Z' },
      audience: 'customers',
      snapshot: {
        outstanding_stars: 3000,
        reserved_stars: 20,
        available_stars: 2980,
        refund_debt: 0,
        finite_wallets: 10,
        unlimited_wallets: 1,
      },
      opening_balances: {
        users: 10,
        stars: 2900,
        debt: 0,
        note: 'migration 050',
        finite: { users: 9, stars: 1900, debt: 0 },
        unlimited: { users: 1, stars: 1000, debt: 0 },
      },
      movements_in_range: {
        excludes_opening_balances: true,
        purchased: 50,
        earned: 5,
        granted: 0,
        consumed: 35,
        refunded_cancel: 0,
        clawed_back: 0,
        restored: 0,
        exemptions: { count: 2, advertised_cost: 20 },
        by_txn_type: {},
        by_feature: {
          fashion_magic: { consumed: 10, debit_count: 1, label: 'Fashion Magic' },
          try_on_person: { consumed: 10, debit_count: 1, label: 'Try On Person' },
        },
      },
      integrity: { alert_counts: {}, severity: 'ok', auto_correct: false },
      current_prices: { magic: 10 },
    })
    fetchStarsIntegrityTransactions.mockResolvedValue({
      items: [],
      total: 0,
      limit: 25,
      offset: 0,
      has_more: false,
      include_opening: true,
    })
    fetchStarsIntegrityAlerts.mockResolvedValue({
      read_only: true,
      auto_correct: false,
      severity: 'ok',
      counts: {
        ledger_mismatches: 0,
        stale_reservations: 0,
        purchases_without_ledger: 0,
        purchases_without_ledger_historical: 10,
      },
      counts_uncapped: true,
      samples: {},
      notes: ['observational'],
    })
    fetchStarsIntegrityRewards.mockResolvedValue({
      read_only: true,
      summary: {
        unclaimed_weekly_awards: 0,
        unacked_confirmations: 0,
        payouts_missing_confirmation: 0,
        payouts_missing_confirmation_historical: 18,
        confirmations_missing_payout: 0,
      },
      notes: ['historical gaps predate confirmation system'],
    })
    lookupStarsIntegrityUser.mockResolvedValue({
      read_only: true,
      user: {
        id: 'u1',
        username: 'finder',
        email: 'finder@example.com',
        classification: 'CUSTOMER',
        unlimited: false,
      },
      wallet: {
        ai_stars: 10,
        ai_stars_iap_debt: 0,
        wallet_revision: 1,
        reserved: 0,
        available: 10,
      },
      ledger_match: true,
      mismatch_detail: null,
      opening_balance: null,
      transactions: [],
      reservations: [],
      rewards: { payouts: [], confirmations: [], streak: null },
      omitted_fields: ['purchase_token'],
    })
    fetchMetricDictionary.mockResolvedValue({
      items: [
        {
          id: 'users.enabled',
          name: 'Enabled accounts',
          definition: 'is_active=true',
          source: 'users',
          kind: 'exact',
        },
      ],
    })
  })

  it('loads overview KPIs for confirmed customers by default', async () => {
    render(
      <MemoryRouter>
        <AdminPage />
      </MemoryRouter>,
    )

    await waitFor(() => expect(fetchAdminOverview).toHaveBeenCalled())
    expect(fetchAdminOverview).toHaveBeenCalledWith(
      expect.objectContaining({ audience: 'customers', range: 'last_30d' }),
    )
    expect(
      await screen.findByRole('heading', { name: 'Overview' }),
    ).toBeInTheDocument()
    expect(screen.getByText(/Audience filter: customers/i)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Needs attention' })).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Engagement' })).toBeInTheDocument()
    expect(fetchAdminEngagement).toHaveBeenCalledWith(expect.objectContaining({ audience: 'customers' }))
    const engagement = screen.getByRole('region', { name: 'Engagement analytics' })
    expect(within(engagement).getByText('Magic users')).toBeInTheDocument()
    expect(within(engagement).getByText('33.3%')).toBeInTheDocument()
    expect(within(engagement).getByText(/cannot be measured accurately/)).toBeInTheDocument()
    expect(within(engagement).getByText(/No private designs or photos/)).toBeInTheDocument()
    expect(within(engagement).queryByText(/secret|image url/i)).toBeNull()
  })

  it('switches audience and reloads overview', async () => {
    render(
      <MemoryRouter>
        <AdminPage />
      </MemoryRouter>,
    )
    await screen.findByRole('heading', { name: 'Overview' })

    fetchAdminOverview.mockResolvedValueOnce(
      overviewPayload({
        audience: 'all',
        users: {
          ...overviewPayload().users,
          registered: 99,
          total: 99,
          confirmed_customers: 12,
        },
      }),
    )
    fireEvent.click(screen.getByRole('button', { name: /All accounts/i }))
    await waitFor(() =>
      expect(fetchAdminOverview).toHaveBeenCalledWith(
        expect.objectContaining({ audience: 'all' }),
      ),
    )
    await waitFor(() =>
      expect(fetchAdminEngagement).toHaveBeenCalledWith(
        expect.objectContaining({ audience: 'all' }),
      ),
    )
  })

  it('switches date range', async () => {
    render(
      <MemoryRouter>
        <AdminPage />
      </MemoryRouter>,
    )
    await screen.findByRole('heading', { name: 'Overview' })
    fireEvent.click(screen.getByRole('button', { name: /^7d$/i }))
    await waitFor(() =>
      expect(fetchAdminOverview).toHaveBeenCalledWith(
        expect.objectContaining({ range: 'last_7d' }),
      ),
    )
  })

  it('shows loading then error state', async () => {
    fetchAdminOverview.mockRejectedValueOnce(new Error('boom'))
    render(
      <MemoryRouter>
        <AdminPage />
      </MemoryRouter>,
    )
    expect(await screen.findByText('boom')).toBeInTheDocument()
  })

  it('paginates customers directory', async () => {
    render(
      <MemoryRouter>
        <AdminPage />
      </MemoryRouter>,
    )
    await screen.findByRole('heading', { name: 'Overview' })
    fireEvent.click(screen.getByRole('button', { name: /^Customers$/i }))
    await waitFor(() => expect(fetchAdminCustomers).toHaveBeenCalled())
    expect(await screen.findByText('@alice')).toBeInTheDocument()
    expect(screen.getByText(/page 1 of/i)).toBeInTheDocument()

    fetchAdminCustomers.mockResolvedValueOnce({
      items: [
        {
          id: 'c2',
          username: 'bob',
          email: 'bob@example.com',
          is_active: true,
          is_admin: false,
          classification: 'CUSTOMER',
          ai_stars: 3,
          ai_stars_unlimited: false,
          created_at: null,
        },
      ],
      total: 40,
      limit: 25,
      offset: 25,
      has_more: true,
    })
    fireEvent.click(screen.getByRole('button', { name: /Next/i }))
    await waitFor(() =>
      expect(fetchAdminCustomers).toHaveBeenCalledWith(
        expect.objectContaining({ offset: 25 }),
      ),
    )
  })

  it('requires confirmation before classification submit', async () => {
    fetchAdminCustomer.mockResolvedValue({
      id: 'c1',
      username: 'alice',
      email: 'alice@example.com',
      is_active: true,
      is_admin: false,
      classification: 'UNCLASSIFIED',
      classification_updated_at: null,
      ai_stars: 8,
      ai_stars_unlimited: false,
      created_at: null,
      wallet: { ai_stars: 8, ai_stars_iap_debt: 0, ai_stars_unlimited: false },
      activity: {
        designs_saved: 1,
        models_created: 0,
        magic_completed: 0,
        fitting_room_completed: 0,
      },
      purchases: { items: [], lifetime_list_price_usd: 0, kind: 'estimated' },
      classification_history: [],
      suggestion: { suggested: 'CUSTOMER', confidence: 'none', evidence: [] },
    })

    render(
      <MemoryRouter>
        <AdminPage />
      </MemoryRouter>,
    )
    await screen.findByRole('heading', { name: 'Overview' })
    fireEvent.click(screen.getByRole('button', { name: /^Customers$/i }))
    await screen.findByText('@alice')
    fireEvent.click(screen.getByText('@alice'))

    const dialog = await screen.findByRole('dialog', { name: /Customer detail/i })
    fireEvent.change(within(dialog).getByLabelText(/Proposed classification/i), {
      target: { value: 'CUSTOMER' },
    })
    expect(within(dialog).getByText(/Selected:\s*CUSTOMER/i)).toBeInTheDocument()
    fireEvent.change(within(dialog).getByPlaceholderText(/Why this classification/i), {
      target: { value: 'manual review confirmed' },
    })
    const submit = within(dialog).getByRole('button', { name: /Submit classification/i })
    expect(submit).toBeDisabled()
    expect(within(dialog).getByText(/Check the confirmation box/i)).toBeInTheDocument()
    fireEvent.click(within(dialog).getByRole('checkbox'))
    expect(submit).not.toBeDisabled()
    patchAdminClassification.mockResolvedValue({
      id: 'c1',
      username: 'alice',
      email: 'alice@example.com',
      is_active: true,
      is_admin: false,
      classification: 'CUSTOMER',
      classification_updated_at: '2026-11-25T12:01:00Z',
      ai_stars: 8,
      ai_stars_unlimited: false,
      created_at: null,
      wallet: { ai_stars: 8, ai_stars_iap_debt: 0, ai_stars_unlimited: false },
      activity: {
        designs_saved: 1,
        models_created: 0,
        magic_completed: 0,
        fitting_room_completed: 0,
      },
      purchases: { items: [], lifetime_list_price_usd: 0, kind: 'estimated' },
      classification_history: [
        {
          id: 'h1',
          from: 'UNCLASSIFIED',
          to: 'CUSTOMER',
          reason: 'manual review confirmed',
          note: null,
          actor_id: 'admin-1',
          actor_username: 'yanivprbk',
          created_at: '2026-11-25T12:01:00Z',
        },
      ],
      suggestion: { suggested: 'CUSTOMER', confidence: 'none', evidence: [] },
    })
    fireEvent.click(submit)
    await waitFor(() =>
      expect(patchAdminClassification).toHaveBeenCalledWith(
        'c1',
        expect.objectContaining({
          classification: 'CUSTOMER',
          reason: 'manual review confirmed',
          expected_classification: 'UNCLASSIFIED',
        }),
      ),
    )
  })

  it('opens mobile navigation drawer', async () => {
    render(
      <MemoryRouter>
        <AdminPage />
      </MemoryRouter>,
    )
    await screen.findByRole('heading', { name: 'Overview' })
    // Desktop CSS hides the toggle from the a11y tree; still present in DOM for mobile.
    const menu = screen.getByLabelText(/Open navigation/i, { hidden: true })
    fireEvent.click(menu)
    expect(screen.getByLabelText(/Close navigation/i, { hidden: true })).toBeInTheDocument()
  })

  it('denies non-admin users', async () => {
    authState.user = {
      id: 'u2',
      username: 'regular',
      email: 'r@example.com',
      is_admin: false,
    }
    render(
      <MemoryRouter>
        <AdminPage />
      </MemoryRouter>,
    )
    expect(await screen.findByText(/Admin access only/i)).toBeInTheDocument()
    expect(fetchAdminOverview).not.toHaveBeenCalled()
  })

  it('opens Stars Integrity dashboard', async () => {
    render(
      <MemoryRouter>
        <AdminPage />
      </MemoryRouter>,
    )
    await screen.findByRole('heading', { name: 'Overview' })
    fireEvent.click(screen.getByRole('button', { name: /Stars Integrity/i }))
    expect(await screen.findByRole('heading', { name: 'Stars Integrity' })).toBeInTheDocument()
    expect(await screen.findByText(/P4 ledger is source of truth/i)).toBeInTheDocument()
    await waitFor(() => expect(fetchStarsIntegrityOverview).toHaveBeenCalled())
    expect(fetchStarsIntegrityAlerts).toHaveBeenCalled()
    expect(await screen.findByText(/Fashion Magic/i)).toBeInTheDocument()
    expect(screen.getByText(/Try On Person/i)).toBeInTheDocument()
    expect(screen.getByText(/Purchases without ledger \(pre-P4 historical\)/i)).toBeInTheDocument()
    expect(screen.getByPlaceholderText(/Username, email, or UUID/i)).toBeInTheDocument()
  })

  it('preserves Reports section', async () => {
    render(
      <MemoryRouter>
        <AdminPage />
      </MemoryRouter>,
    )
    await screen.findByRole('heading', { name: 'Overview' })
    fireEvent.click(screen.getByRole('button', { name: /^Reports/i }))
    await waitFor(() => expect(fetchAdminReports).toHaveBeenCalled())
    expect(await screen.findByText(/No reports in this filter/i)).toBeInTheDocument()
  })

  it('deletes a customer from the list after confirm', async () => {
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true)
    deleteAdminCustomer.mockResolvedValue({
      id: 'c1',
      email: 'alice@example.com',
      username: 'alice',
      is_active: false,
    })
    render(
      <MemoryRouter>
        <AdminPage />
      </MemoryRouter>,
    )
    await screen.findByRole('heading', { name: 'Overview' })
    fireEvent.click(screen.getByRole('button', { name: /^Customers$/i }))
    expect(await screen.findByText('@alice')).toBeInTheDocument()
    // Reload after delete should not bring the soft-deleted account back.
    fetchAdminCustomers.mockResolvedValue({
      items: [],
      total: 39,
      limit: 25,
      offset: 0,
      has_more: false,
    })
    fireEvent.click(screen.getByRole('button', { name: /^Delete$/i }))
    await waitFor(() => expect(deleteAdminCustomer).toHaveBeenCalledWith('c1'))
    await waitFor(() => expect(screen.queryByText('@alice')).not.toBeInTheDocument())
    confirmSpy.mockRestore()
  })
})
