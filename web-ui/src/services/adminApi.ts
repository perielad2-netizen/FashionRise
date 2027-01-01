import { apiRequest } from '@/services/api/client'

export type AccountClassification =
  | 'CUSTOMER'
  | 'OWNER'
  | 'ADMIN'
  | 'INTERNAL_TESTER'
  | 'QA_AUTOMATION'
  | 'DEMO_ACCOUNT'
  | 'UNCLASSIFIED'

export type AdminAudience =
  | 'all'
  | 'customers'
  | 'internal'
  | 'unclassified'
  | AccountClassification

export type AdminRangeKey =
  | 'today'
  | 'yesterday'
  | 'last_7d'
  | 'last_30d'
  | 'last_90d'
  | 'this_month'
  | 'last_month'
  | 'all_time'

export type AdminOverview = {
  generated_at: string
  timezone_reporting?: string
  range?: { key: string; start: string | null; end: string; label_note?: string }
  audience?: string
  audience_default?: string
  classification_counts?: Record<string, number>
  users: {
    registered?: number
    enabled?: number
    total: number
    active: number
    new_7d: number
    new_30d: number
    new_in_range?: number
    confirmed_customers?: number
    unclassified?: number
    internal?: number
    paying_customers?: number
    period?: Record<string, string>
  }
  content: {
    designs_saved: number
    designs_saved_in_range?: number
    designs_published: number
    looks_published: number
    gallery_public: number
    models_created: number
    models_ready: number
    ai_fabrics_created: number
    uploaded_fabrics: number
    likes: number
    comments: number
    follows: number
    period?: Record<string, string>
  }
  engagement?: {
    likes_by_audience?: number
    likes_on_audience_content?: number
    comments_by_audience?: number
    comments_on_audience_content?: number
    follows_by_audience?: number
    followed_audience?: number
    dau?: { kind: string; detail?: string }
    wau?: { kind: string; detail?: string }
  }
  ai_usage: {
    fitting_room_completed: number
    fitting_room_7d: number
    fitting_room_in_range?: number
    magic_completed: number
    magic_in_range?: number
    try_on_completed: number
    try_on_completed_in_range?: number
    croquis_completed_in_range?: number
    techpack_completed_in_range?: number
    jobs_last_24h: number
    jobs_pending?: number
    jobs_failed?: number
    jobs_scope_label?: string
    status_semantics?: string
    completion_timestamp_note?: string
    note?: string
  }
  operations_global?: {
    scope_label?: string
    jobs_last_24h?: number
    jobs_pending?: number
    jobs_failed_lifetime?: number
    reports_open?: number
    reports_total?: number
  }
  stars: {
    starting_grant_per_user?: number
    starting_balance_config?: number
    free_grants_issued?: number | { kind: string; detail?: string }
    free_stars_consumed_est?: number | null
    paid_stars_consumed_est?: number | null
    stars_spent_total_est?: number | null
    spent_by_feature_est?: Record<string, number>
    stars_purchased_net: number
    stars_clawed_back: number
    wallet_balance_sum: number
    unlimited_wallets?: number
    costs: Record<string, number>
    free_vs_paid_attribution?: { kind: string; detail?: string }
    stars_spent_total?: { kind: string; detail?: string }
    admin_grants?: { kind: string; detail: string }
  }
  revenue: {
    currency: string
    gross_list_price_usd: number
    refunds_list_price_usd?: number
    net_list_price_usd?: number
    purchases_counted: number
    refunds_counted?: number
    sandbox_purchases_excluded?: number
    unknown_environment_excluded?: number
    kind?: string
    period?: string
    note: string
    product_catalog: Array<{
      product_id: string
      stars: number
      list_price_usd: number
    }>
  }
  moderation: {
    scope_label?: string
    reports_open: number
    reports_total: number
  }
  charts?: {
    registrations_trend?: {
      kind: string
      timezone?: string
      grouping?: string
      all_time_chart_capped_to_90_days?: boolean
      cap_note?: string | null
      points?: Array<{ date: string; count: number }>
      empty?: boolean
      detail?: string
    }
    revenue_trend?: { kind: string; detail?: string }
    ai_cost_trend?: {
      kind: string
      detail?: string
      points?: Array<{ date: string; openai_actual_usd?: number }>
      scope_label?: string
    }
  }
  ai_financial?: {
    currency?: string
    note?: string
    sync?: {
      openai_cost_sync_enabled?: boolean
      fashn_credit_sync_enabled?: boolean
      openai?: { kind?: string; status?: string; detail?: string; error_detail?: string | null }
      fashn?: { kind?: string; status?: string; detail?: string; error_detail?: string | null }
    }
    openai?: {
      project_costs?: { kind: string; amount_usd?: number; detail?: string; scope_label?: string }
      organization_unattributed?: {
        kind: string
        amount_usd?: number | null
        detail?: string | null
        scope_label?: string
      }
    }
    fashn?: {
      balance?: {
        kind: string
        detail?: string | null
        credits_total?: number
        credits_subscription?: number
        credits_on_demand?: number
        estimated_value_usd?: number | null
        captured_at?: string | null
      }
      credits_consumed_actual?: {
        kind: string
        value?: number
        predictions?: number
        unavailable_predictions?: number
      }
      estimated_consumption_usd?: { kind: string; amount_usd?: number; detail?: string }
      actual_cash_expenditure?: { kind: string; detail?: string }
    }
    by_provider?: Array<{
      provider: string
      actual_usd?: number | null
      actual_kind?: string
      estimated_usd?: number | null
      estimated_kind?: string
      credits_actual?: number
      scope_label?: string
    }>
    by_feature?: Array<{
      provider: string
      feature: string
      successful_operations: number
      estimated_cost_usd: number
      credits_consumed?: number | null
      cost_kind: string
    }>
    by_customer_classification?: Array<{
      classification: string
      operations: number
      estimated_cost_usd: number
      cost_kind: string
    }>
  }
  income_vs_expenses?: {
    summary?: {
      total_income_usd?: { kind: string; amount_usd?: number | null }
      openai_expenses_usd?: { kind: string; amount_usd?: number | null; detail?: string | null }
      fashn_expenses_usd?: { kind: string; amount_usd?: number | null }
      other_operating_expenses_usd?: { kind: string; amount_usd?: number | null }
      total_expenses_usd?: { kind: string; amount_usd?: number | null }
      net_earnings_usd?: { kind: string; amount_usd?: number | null; detail?: string }
      profit_margin_pct?: { kind: string; value?: number | null }
      avg_cost_per_generation_usd?: { kind: string; amount_usd?: number | null }
      cost_per_paying_customer_usd?: { kind: string; amount_usd?: number | null }
      provider_cost_per_star_purchased_usd?: {
        kind: string
        amount_usd?: number | null
        detail?: string
      }
      reconciliation_openai?: {
        kind: string
        openai_actual_usd?: number
        openai_estimated_ops_usd?: number
        difference_usd?: number
        detail?: string
      }
    }
    modes?: {
      operating_consumption?: {
        label?: string
        income?: Record<string, { kind: string; amount_usd?: number; detail?: string }>
        expenses?: Record<string, { kind: string; amount_usd?: number | null; detail?: string }>
        estimated_contribution_margin_usd?: {
          kind: string
          amount_usd?: number | null
          detail?: string
        }
      }
      documented_cash?: {
        label?: string
        income?: Record<string, { kind: string; amount_usd?: number; detail?: string }>
        expenses?: Record<string, { kind: string; amount_usd?: number | null; detail?: string }>
        note?: string
      }
    }
  }
  needs_attention?: Array<{
    id: string
    severity: string
    title: string
    detail: string
    section: string
    scope?: string
  }>
  unavailable?: string[]
  recent_signups: Array<{
    id: string
    username: string
    email?: string
    created_at: string | null
    ai_stars?: number
    classification?: string
    suggestion?: { suggested: string; confidence: string; evidence: string[] }
  }>
}

export type AdminReport = {
  id: string
  status: string
  reason: string
  details: string | null
  created_at: string | null
  updated_at: string | null
  reporter: { id: string; username: string | null }
  reported_user: { id: string; username: string | null }
  gallery_item: {
    id: string
    title: string | null
    image_url: string | null
    moderation_status: string | null
  }
}

export type AdminCustomer = {
  id: string
  username: string
  email: string
  is_active: boolean
  is_admin: boolean
  classification: AccountClassification | string
  classification_note?: string | null
  ai_stars: number
  ai_stars_unlimited: boolean
  created_at: string | null
  suggestion?: { suggested: string; confidence: string; evidence: string[] }
}

export type AdminCustomerDetail = AdminCustomer & {
  email_verified?: boolean
  classification_updated_at?: string | null
  wallet: {
    ai_stars: number
    ai_stars_iap_debt: number
    ai_stars_unlimited: boolean
  }
  activity: {
    designs_saved: number
    models_created: number
    magic_completed: number
    fitting_room_completed: number
  }
  purchases: {
    items: Array<{
      product_id: string
      stars_credited: number
      environment: string | null
      sandbox: boolean
      status: string
      platform: string | null
      created_at: string | null
      list_price_usd: number
    }>
    lifetime_list_price_usd: number
    kind: string
  }
  classification_history: Array<{
    id: string
    from: string
    to: string
    reason: string | null
    note: string | null
    actor_id: string | null
    actor_username?: string | null
    created_at: string | null
  }>
  admin_stars_grants?: {
    kind?: string
    items: AdminStarsGrantRecord[]
    excluded_from_revenue?: boolean
    counts_toward_revenue?: boolean
    editable?: boolean
    deletable?: boolean
  }
  unavailable?: string[]
}

export type AdminStarsGrantReason =
  | 'CUSTOMER_APPRECIATION'
  | 'TECHNICAL_COMPENSATION'
  | 'PROMOTIONAL_GIFT'
  | 'WELCOME_BONUS'
  | 'COMPETITION_REWARD'
  | 'INTERNAL_TESTING'
  | 'OTHER'

export type AdminStarsGrantRecord = {
  grant_id: string
  recipient_id: string | null
  actor_id: string | null
  amount: number
  balance_before: number
  balance_after: number
  reason: string
  note: string | null
  source: string
  status: string
  idempotency_key: string
  created_at: string | null
  idempotent_replay?: boolean
}

export type AdminStarsGrantLimits = {
  max_per_transaction: number
  absolute_ceiling: number
  large_confirm_threshold: number
  reasons: string[]
}

export type AdminStarsGrantsOverview = AdminStarsGrantLimits & {
  kind: string
  source: string
  counts_toward_revenue: boolean
  creates_iap_transactions: boolean
  total_stars_granted: number
  grant_count: number
  recipient_count: number
  by_reason: Record<string, { count: number; stars: number }>
  by_administrator: Array<{
    actor_id: string | null
    username: string | null
    count: number
    stars: number
  }>
  recent: AdminStarsGrantRecord[]
  audience?: string
  note?: string
  range?: { key: string; start: string | null; end: string }
}

export type MetricDefinition = {
  id: string
  name: string
  definition: string
  source: string | null
  kind: 'exact' | 'estimated' | 'unavailable' | string
  limitations?: string
  coverage_note?: string
  audience_default?: string
  period?: string
}

function qs(params: Record<string, string | number | undefined | null>): string {
  const sp = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === '') continue
    sp.set(k, String(v))
  }
  const s = sp.toString()
  return s ? `?${s}` : ''
}

export type AdminEngagementWindow = {
  magic_users: number
  generated_looks: number
  published_looks: number
  publishing_conversion_pct: number | null
  like_users: number
  rating_users: number
  comment_users: number
  returning_active_users: number | null
}

export type AdminEngagement = {
  audience: string
  windows: {
    last_7d: AdminEngagementWindow
    last_30d: AdminEngagementWindow
  }
  notes: string[]
  unavailable: string[]
}

export async function fetchAdminEngagement(opts?: {
  audience?: AdminAudience | string
}): Promise<AdminEngagement> {
  return apiRequest<AdminEngagement>(`/admin/engagement${qs({ audience: opts?.audience })}`)
}

export async function fetchAdminOverview(opts?: {
  range?: AdminRangeKey | string
  audience?: AdminAudience | string
}): Promise<AdminOverview> {
  return apiRequest<AdminOverview>(
    `/admin/overview${qs({ range: opts?.range, audience: opts?.audience })}`,
  )
}

export async function fetchAdminReports(status?: string): Promise<{
  items: AdminReport[]
  count: number
}> {
  return apiRequest(`/admin/reports${qs({ status })}`)
}

export async function fetchAdminCustomers(opts?: {
  q?: string
  audience?: string
  classification?: string
  limit?: number
  offset?: number
  sort?: string
}): Promise<{
  items: AdminCustomer[]
  total: number
  limit: number
  offset: number
  has_more?: boolean
}> {
  return apiRequest(
    `/admin/customers${qs({
      q: opts?.q,
      audience: opts?.audience,
      classification: opts?.classification,
      limit: opts?.limit,
      offset: opts?.offset,
      sort: opts?.sort,
    })}`,
  )
}

export async function fetchAdminCustomer(id: string): Promise<AdminCustomerDetail> {
  return apiRequest(`/admin/customers/${encodeURIComponent(id)}`)
}

export async function patchAdminClassification(
  id: string,
  body: {
    classification: string
    reason: string
    note?: string
    expected_classification?: string
    expected_updated_at?: string | null
  },
): Promise<AdminCustomerDetail> {
  return apiRequest(`/admin/customers/${encodeURIComponent(id)}/classification`, {
    method: 'PATCH',
    body,
  })
}

export async function deleteAdminCustomer(id: string): Promise<{
  id: string
  email: string
  username: string
  is_active: boolean
  already_inactive?: boolean
}> {
  return apiRequest(`/admin/customers/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  })
}

export async function fetchMetricDictionary(): Promise<{ items: MetricDefinition[] }> {
  return apiRequest('/admin/metrics/dictionary')
}

export async function fetchClassificationDryRun(limit = 200): Promise<{
  scanned: number
  actionable_suggestions: number
  items: Array<{
    id: string
    username: string
    current: string
    suggested: string
    confidence: string
    evidence: string[]
  }>
  note: string
}> {
  return apiRequest(`/admin/classification/dry-run${qs({ limit })}`)
}

export async function fetchClassificationOptions(): Promise<{ items: string[] }> {
  return apiRequest('/admin/classification/options')
}

export function parsePositiveGrantAmount(raw: string): number | null {
  const s = (raw || '').trim()
  if (!/^[1-9][0-9]*$/.test(s)) return null
  const n = Number(s)
  if (!Number.isSafeInteger(n) || n <= 0) return null
  return n
}

export async function fetchAdminStarsGrantLimits(): Promise<AdminStarsGrantLimits> {
  return apiRequest('/admin/stars/grants/config')
}

export async function fetchAdminStarsGrantsOverview(opts?: {
  range?: AdminRangeKey | string
  audience?: string
}): Promise<AdminStarsGrantsOverview> {
  return apiRequest(
    `/admin/stars/grants${qs({ range: opts?.range, audience: opts?.audience })}`,
  )
}

export type StarsIntegrityOverview = {
  generated_at: string
  timezone_reporting: string
  read_only: boolean
  accounting_basis: string
  not_included: string[]
  range: { key: string; start: string | null; end: string }
  audience: string
  snapshot: {
    outstanding_stars: number
    reserved_stars: number
    available_stars: number
    refund_debt: number
    finite_wallets: number
    unlimited_wallets: number
    unlimited_basis?: string
  }
  opening_balances: {
    users: number
    stars: number
    debt: number
    note: string
    finite?: { users: number; stars: number; debt: number }
    unlimited?: { users: number; stars: number; debt: number }
  }
  movements_in_range: {
    excludes_opening_balances: boolean
    purchased: number
    earned: number
    granted: number
    consumed: number
    refunded_cancel: number
    clawed_back: number
    restored: number
    exemptions: { count: number; advertised_cost: number }
    by_txn_type: Record<string, { count: number; amount_signed: number; label?: string }>
    by_feature: Record<string, { consumed: number; debit_count: number; label?: string }>
  }
  integrity: { alert_counts: Record<string, number>; severity: string; auto_correct: boolean }
  current_prices: Record<string, number>
}

export type StarsIntegrityTxn = {
  id: string
  user_id: string
  username?: string | null
  email?: string | null
  txn_type: string
  txn_type_label?: string
  feature: string | null
  feature_key?: string
  feature_label?: string
  job_type?: string | null
  amount_signed: number
  charged_amount: number | null
  balance_after: number
  created_at: string | null
  is_opening_balance: boolean
  reason: string | null
}

export type StarsIntegrityTxnPage = {
  items: StarsIntegrityTxn[]
  total: number
  limit: number
  offset: number
  has_more: boolean
  include_opening: boolean
}

export type StarsIntegrityAlerts = {
  read_only: boolean
  auto_correct: boolean
  severity: string
  counts: Record<string, number>
  counts_uncapped?: boolean
  sample_limit?: number
  p4_opening_since?: string | null
  samples: {
    ledger_mismatches?: Array<{
      user_id: string
      username: string | null
      email: string | null
      wallet_stars: number
      wallet_debt: number
      ledger_stars: number
      ledger_debt: number
    }>
    duplicate_debits?: Array<Record<string, unknown>>
    stale_reservations?: Array<Record<string, unknown>>
    unpaid_completed_jobs?: Array<Record<string, unknown>>
    purchases_without_ledger?: Array<Record<string, unknown>>
    purchases_without_ledger_historical?: Array<Record<string, unknown>>
  }
  notes: string[]
}

export type StarsIntegrityRewards = {
  read_only: boolean
  confirmation_system_since?: string | null
  summary: {
    unclaimed_weekly_awards: number
    unacked_confirmations: number
    payouts_missing_confirmation: number
    payouts_missing_confirmation_historical?: number
    confirmations_missing_payout: number
  }
  notes?: string[]
}

export type StarsIntegrityUser = {
  read_only: boolean
  user: {
    id: string
    username: string
    email: string
    classification: string
    unlimited: boolean
    db_unlimited_flag?: boolean
    finite_override?: boolean
  }
  wallet: {
    ai_stars: number
    ai_stars_iap_debt: number
    wallet_revision: number
    reserved: number
    available: number | null
  }
  ledger_match: boolean
  mismatch_detail: string | null
  opening_balance: StarsIntegrityTxn | null
  transactions: StarsIntegrityTxn[]
  reservations: Array<Record<string, unknown>>
  rewards: {
    payouts: Array<Record<string, unknown>>
    confirmations: Array<Record<string, unknown>>
    streak: { current_streak: number; reward_streak: number } | null
  }
  omitted_fields: string[]
}

export async function fetchStarsIntegrityOverview(opts?: {
  range?: AdminRangeKey | string
  audience?: string
}): Promise<StarsIntegrityOverview> {
  return apiRequest(
    `/admin/stars/integrity/overview${qs({ range: opts?.range, audience: opts?.audience })}`,
  )
}

export async function fetchStarsIntegrityTransactions(opts?: {
  audience?: string
  txn_type?: string
  feature?: string
  q?: string
  include_opening?: boolean
  limit?: number
  offset?: number
}): Promise<StarsIntegrityTxnPage> {
  return apiRequest(
    `/admin/stars/integrity/transactions${qs({
      audience: opts?.audience,
      txn_type: opts?.txn_type,
      feature: opts?.feature,
      q: opts?.q,
      include_opening: opts?.include_opening === false ? 'false' : opts?.include_opening ? 'true' : undefined,
      limit: opts?.limit,
      offset: opts?.offset,
    })}`,
  )
}

export async function fetchStarsIntegrityUser(userId: string): Promise<StarsIntegrityUser> {
  return apiRequest(`/admin/stars/integrity/users/${encodeURIComponent(userId)}`)
}

export async function lookupStarsIntegrityUser(q: string): Promise<StarsIntegrityUser> {
  const needle = q.trim()
  const uuidLike =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      needle,
    )
  if (uuidLike) {
    return fetchStarsIntegrityUser(needle)
  }
  return apiRequest(`/admin/stars/integrity/users/lookup${qs({ q: needle })}`)
}

export async function fetchStarsIntegrityRewards(opts?: {
  audience?: string
}): Promise<StarsIntegrityRewards> {
  return apiRequest(`/admin/stars/integrity/rewards${qs({ audience: opts?.audience })}`)
}

export async function fetchStarsIntegrityAlerts(opts?: {
  audience?: string
}): Promise<StarsIntegrityAlerts> {
  return apiRequest(`/admin/stars/integrity/alerts${qs({ audience: opts?.audience })}`)
}

export async function postAdminStarsGrant(
  userId: string,
  body: {
    amount: number
    reason: AdminStarsGrantReason | string
    note?: string | null
    idempotency_key: string
    confirm_large: boolean
  },
): Promise<AdminStarsGrantRecord> {
  return apiRequest(`/admin/users/${encodeURIComponent(userId)}/stars/grants`, {
    method: 'POST',
    body,
  })
}

export type AdminStarsGrantReconcileOutcome = 'recorded' | 'not_found' | 'unavailable'

export type AdminStarsGrantReconcileResult = {
  outcome: AdminStarsGrantReconcileOutcome
  message: string
  grant: AdminStarsGrantRecord | null
  wallet: {
    recipient_id: string
    ai_stars: number
    ai_stars_unlimited: boolean
    ai_stars_iap_debt: number
  } | null
  wallet_mutations: number
}

/** Read-only reconciliation — never credits Stars. */
export async function fetchAdminStarsGrantByIdempotency(
  idempotencyKey: string,
): Promise<AdminStarsGrantReconcileResult> {
  return apiRequest(
    `/admin/stars/grants/idempotency/${encodeURIComponent(idempotencyKey)}`,
  )
}

/** Session-scoped pending grant recovery (no notes / emails persisted). */
export type PendingStarsGrant = {
  adminId: string
  recipientId: string
  amount: number
  reason: string
  noteFingerprint: string
  idempotencyKey: string
  createdAt: string
}

const PENDING_GRANT_STORAGE_KEY = 'fr.admin.starsGrant.pending.v1'

export function noteFingerprint(note: string): string {
  // Short non-reversible fingerprint — do not store the note itself.
  let h = 0
  const s = note || ''
  for (let i = 0; i < s.length; i += 1) h = (h * 31 + s.charCodeAt(i)) | 0
  return `${s.length}:${h}`
}

export function buildPendingStarsGrant(input: {
  adminId: string
  recipientId: string
  amount: number
  reason: string
  note: string
  idempotencyKey: string
}): PendingStarsGrant {
  return {
    adminId: input.adminId,
    recipientId: input.recipientId,
    amount: input.amount,
    reason: input.reason,
    noteFingerprint: noteFingerprint(input.note),
    idempotencyKey: input.idempotencyKey,
    createdAt: new Date().toISOString(),
  }
}

export function readPendingStarsGrant(): PendingStarsGrant | null {
  try {
    const raw = sessionStorage.getItem(PENDING_GRANT_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as PendingStarsGrant
    if (
      !parsed?.adminId ||
      !parsed?.recipientId ||
      !parsed?.idempotencyKey ||
      typeof parsed.amount !== 'number'
    ) {
      return null
    }
    return parsed
  } catch {
    return null
  }
}

/**
 * Write a pending grant. Never silently overwrites a different unresolved grant.
 * Same idempotency key may refresh metadata; a different key is blocked.
 */
export function writePendingStarsGrant(
  pending: PendingStarsGrant,
): { ok: true } | { ok: false; existing: PendingStarsGrant } {
  const current = readPendingStarsGrant()
  if (current && current.idempotencyKey !== pending.idempotencyKey) {
    return { ok: false, existing: current }
  }
  sessionStorage.setItem(PENDING_GRANT_STORAGE_KEY, JSON.stringify(pending))
  return { ok: true }
}

export function clearPendingStarsGrant(idempotencyKey?: string): void {
  const current = readPendingStarsGrant()
  if (idempotencyKey && current && current.idempotencyKey !== idempotencyKey) return
  sessionStorage.removeItem(PENDING_GRANT_STORAGE_KEY)
}

export function pendingMatchesPayload(
  pending: PendingStarsGrant,
  input: {
    adminId: string
    recipientId: string
    amount: number
    reason: string
    note: string
  },
): boolean {
  return (
    pending.adminId === input.adminId &&
    pending.recipientId === input.recipientId &&
    pending.amount === input.amount &&
    pending.reason === input.reason &&
    pending.noteFingerprint === noteFingerprint(input.note)
  )
}

/** Definitive client/auth/validation failures — do not keep retrying blindly. */
export function isDefinitiveGrantFailure(status: number): boolean {
  return status === 400 || status === 401 || status === 403 || status === 404 || status === 409 || status === 422
}

export type GrantWalletSnapshot = {
  ai_stars: number
  ai_stars_unlimited?: boolean
  ai_stars_iap_debt?: number
}

/**
 * Apply a completed grant to customer detail for Admin UI.
 * Prefer authoritative current wallet when provided (reconcile / post-grant drift).
 * Never duplicate an existing grant_id in history.
 */
export function applyStarsGrantToCustomerDetail(
  prev: AdminCustomerDetail,
  grant: AdminStarsGrantRecord,
  currentWallet?: GrantWalletSnapshot | null,
): AdminCustomerDetail {
  if (prev.id !== grant.recipient_id) return prev
  const items = prev.admin_stars_grants?.items || []
  const exists = items.some((g) => g.grant_id === grant.grant_id)
  return {
    ...prev,
    wallet: {
      ...prev.wallet,
      ai_stars: currentWallet?.ai_stars ?? grant.balance_after,
      ...(currentWallet?.ai_stars_unlimited !== undefined
        ? { ai_stars_unlimited: currentWallet.ai_stars_unlimited }
        : {}),
      ...(currentWallet?.ai_stars_iap_debt !== undefined
        ? { ai_stars_iap_debt: currentWallet.ai_stars_iap_debt }
        : {}),
    },
    admin_stars_grants: {
      kind: 'exact',
      counts_toward_revenue: false,
      editable: false,
      deletable: false,
      excluded_from_revenue: true,
      items: exists ? items : [grant, ...items],
    },
  }
}
