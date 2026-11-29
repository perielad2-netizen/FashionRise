import { useCallback, useEffect, useState } from 'react'
import {
  fetchStarsIntegrityAlerts,
  fetchStarsIntegrityOverview,
  fetchStarsIntegrityRewards,
  fetchStarsIntegrityTransactions,
  fetchStarsIntegrityUser,
  type StarsIntegrityAlerts,
  type StarsIntegrityOverview,
  type StarsIntegrityRewards,
  type StarsIntegrityTxnPage,
  type StarsIntegrityUser,
} from '@/services/adminApi'
import styles from '../AdminPage.module.css'

const TXN_TYPES = [
  '',
  'opening_balance',
  'debit',
  'credit',
  'clawback',
  'restore',
  'grant',
  'reward',
  'cancel_refund',
  'exemption',
  'reservation_hold',
  'reservation_release',
  'reservation_capture',
  'debt_settlement',
]

function fmt(n: number | undefined | null): string {
  if (n == null || Number.isNaN(n)) return '—'
  return new Intl.NumberFormat('en-US').format(n)
}

function PeriodTag({ label }: { label: string }) {
  return <span className={styles.periodTag}>{label}</span>
}

export function StarsIntegrityPanel({
  range,
  audience,
}: {
  range: string
  audience: string
}) {
  const [overview, setOverview] = useState<StarsIntegrityOverview | null>(null)
  const [alerts, setAlerts] = useState<StarsIntegrityAlerts | null>(null)
  const [rewards, setRewards] = useState<StarsIntegrityRewards | null>(null)
  const [txns, setTxns] = useState<StarsIntegrityTxnPage | null>(null)
  const [wallet, setWallet] = useState<StarsIntegrityUser | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [txnType, setTxnType] = useState('')
  const [txnQ, setTxnQ] = useState('')
  const [includeOpening, setIncludeOpening] = useState(true)
  const [offset, setOffset] = useState(0)
  const [walletQ, setWalletQ] = useState('')
  const pageSize = 25

  const loadCore = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const [ov, al, rw] = await Promise.all([
        fetchStarsIntegrityOverview({ range, audience }),
        fetchStarsIntegrityAlerts({ audience }),
        fetchStarsIntegrityRewards({ audience }),
      ])
      setOverview(ov)
      setAlerts(al)
      setRewards(rw)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load Stars integrity')
    } finally {
      setLoading(false)
    }
  }, [range, audience])

  const loadTxns = useCallback(async () => {
    try {
      const page = await fetchStarsIntegrityTransactions({
        audience,
        txn_type: txnType || undefined,
        q: txnQ || undefined,
        include_opening: includeOpening,
        limit: pageSize,
        offset,
      })
      setTxns(page)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load transactions')
    }
  }, [audience, txnType, txnQ, includeOpening, offset])

  useEffect(() => {
    void loadCore()
  }, [loadCore])

  useEffect(() => {
    void loadTxns()
  }, [loadTxns])

  async function openWallet() {
    const id = walletQ.trim()
    if (!id) return
    try {
      const detail = await fetchStarsIntegrityUser(id)
      setWallet(detail)
      setError(null)
    } catch (err) {
      setWallet(null)
      setError(err instanceof Error ? err.message : 'User not found')
    }
  }

  if (loading && !overview) {
    return <div className={styles.loading}>Loading Stars integrity…</div>
  }

  const snap = overview?.snapshot
  const move = overview?.movements_in_range
  const opening = overview?.opening_balances
  const sev = alerts?.severity ?? overview?.integrity?.severity ?? 'ok'

  return (
    <>
      {error ? <div className={styles.error}>{error}</div> : null}
      <div className={styles.banner} role="status">
        Read-only. P4 ledger is source of truth. Opening balances are migration snapshots — they are
        not reconstructed historical spend. Stars units are not store revenue and not AI provider
        invoices. This panel never adjusts wallets, rewards, or billing.
      </div>

      {overview ? (
        <>
          <section className={styles.kpiRow} aria-label="Stars snapshot">
            <article className={styles.kpi}>
              <div className={styles.kpiLabel}>Outstanding</div>
              <div className={styles.kpiValue}>{fmt(snap?.outstanding_stars)}</div>
              <div className={styles.kpiHint}>Finite wallets · snapshot</div>
            </article>
            <article className={styles.kpi}>
              <div className={styles.kpiLabel}>Available</div>
              <div className={styles.kpiValue}>{fmt(snap?.available_stars)}</div>
              <div className={styles.kpiHint}>Outstanding − held</div>
            </article>
            <article className={styles.kpi}>
              <div className={styles.kpiLabel}>Reserved</div>
              <div className={styles.kpiValue}>{fmt(snap?.reserved_stars)}</div>
              <div className={styles.kpiHint}>Held reservations</div>
            </article>
            <article className={styles.kpi}>
              <div className={styles.kpiLabel}>Refund debt</div>
              <div className={styles.kpiValue}>{fmt(snap?.refund_debt)}</div>
              <div className={styles.kpiHint}>Outstanding IAP clawback debt</div>
            </article>
            <article className={styles.kpi}>
              <div className={styles.kpiLabel}>Unlimited</div>
              <div className={styles.kpiValue}>{fmt(snap?.unlimited_wallets)}</div>
              <div className={styles.kpiHint}>Exempt wallets</div>
            </article>
            <article className={styles.kpi}>
              <div className={styles.kpiLabel}>Integrity</div>
              <div className={styles.kpiValue}>{sev}</div>
              <div className={styles.kpiHint}>Observational only</div>
            </article>
          </section>

          <section className={styles.grid}>
            <article className={styles.card}>
              <h2>
                Movements <PeriodTag label={overview.range.key} />
              </h2>
              <div className={styles.statList}>
                <div className={styles.statRow}>
                  <span>Purchased (ledger credit + purchase id)</span>
                  <span>{fmt(move?.purchased)}</span>
                </div>
                <div className={styles.statRow}>
                  <span>Earned (rewards)</span>
                  <span>{fmt(move?.earned)}</span>
                </div>
                <div className={styles.statRow}>
                  <span>Granted (admin)</span>
                  <span>{fmt(move?.granted)}</span>
                </div>
                <div className={styles.statRow}>
                  <span>Consumed (debit charged)</span>
                  <span>{fmt(move?.consumed)}</span>
                </div>
                <div className={styles.statRow}>
                  <span>Refunded (cancel)</span>
                  <span>{fmt(move?.refunded_cancel)}</span>
                </div>
                <div className={styles.statRow}>
                  <span>Clawed back</span>
                  <span>{fmt(move?.clawed_back)}</span>
                </div>
                <div className={styles.statRow}>
                  <span>Restored</span>
                  <span>{fmt(move?.restored)}</span>
                </div>
                <div className={styles.statRow}>
                  <span>Unlimited exemptions (count)</span>
                  <span>{fmt(move?.exemptions.count)}</span>
                </div>
              </div>
              <p className={styles.note}>{overview.accounting_basis}</p>
            </article>
            <article className={styles.card}>
              <h2>Opening balances (migration 050)</h2>
              <div className={styles.statList}>
                <div className={styles.statRow}>
                  <span>Users with opening row</span>
                  <span>{fmt(opening?.users)}</span>
                </div>
                <div className={styles.statRow}>
                  <span>Stars at cutover</span>
                  <span>{fmt(opening?.stars)}</span>
                </div>
                <div className={styles.statRow}>
                  <span>Debt at cutover</span>
                  <span>{fmt(opening?.debt)}</span>
                </div>
              </div>
              <p className={styles.note}>{opening?.note}</p>
              <h3 className={styles.subHead}>Spend by AI feature</h3>
              <div className={styles.statList}>
                {Object.keys(move?.by_feature || {}).length === 0 ? (
                  <div className={styles.statRow}>
                    <span>No post-migration debits in range</span>
                    <span>—</span>
                  </div>
                ) : (
                  Object.entries(move?.by_feature || {}).map(([feat, row]) => (
                    <div className={styles.statRow} key={feat}>
                      <span>{feat}</span>
                      <span>
                        {fmt(row.consumed)} · {fmt(row.debit_count)} debits
                      </span>
                    </div>
                  ))
                )}
              </div>
            </article>
          </section>
        </>
      ) : null}

      <section className={styles.grid}>
        <article className={styles.card}>
          <h2>Integrity alerts</h2>
          <div className={styles.statList}>
            {Object.entries(alerts?.counts || {}).map(([k, v]) => (
              <div className={styles.statRow} key={k}>
                <span>{k.replaceAll('_', ' ')}</span>
                <span>{fmt(v)}</span>
              </div>
            ))}
          </div>
          <p className={styles.note}>
            {(alerts?.notes || []).join(' ')} Auto-correct is disabled.
          </p>
          {alerts?.samples?.ledger_mismatches?.length ? (
            <div className={styles.tableWrap}>
              <table>
                <thead>
                  <tr>
                    <th>User</th>
                    <th>Wallet</th>
                    <th>Ledger</th>
                  </tr>
                </thead>
                <tbody>
                  {alerts.samples.ledger_mismatches.map((row) => (
                    <tr key={row.user_id}>
                      <td>
                        @{row.username}
                        <div className={styles.note}>{row.email}</div>
                      </td>
                      <td>
                        {fmt(row.wallet_stars)} / debt {fmt(row.wallet_debt)}
                      </td>
                      <td>
                        {fmt(row.ledger_stars)} / debt {fmt(row.ledger_debt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </article>
        <article className={styles.card}>
          <h2>Weekly & streak rewards</h2>
          <div className={styles.statList}>
            <div className={styles.statRow}>
              <span>Unclaimed weekly awards</span>
              <span>{fmt(rewards?.summary.unclaimed_weekly_awards)}</span>
            </div>
            <div className={styles.statRow}>
              <span>Unacked confirmations</span>
              <span>{fmt(rewards?.summary.unacked_confirmations)}</span>
            </div>
            <div className={styles.statRow}>
              <span>Payouts missing confirmation</span>
              <span>{fmt(rewards?.summary.payouts_missing_confirmation)}</span>
            </div>
            <div className={styles.statRow}>
              <span>Confirmations missing payout</span>
              <span>{fmt(rewards?.summary.confirmations_missing_payout)}</span>
            </div>
          </div>
          <p className={styles.note}>Eligibility and payouts are displayed only. No rewards are triggered here.</p>
        </article>
      </section>

      <article className={styles.card}>
        <h2>Transaction history</h2>
        <div className={styles.filterChips}>
          <label className={styles.filterSelect}>
            <span className={styles.filterLabel}>Type</span>
            <select
              className={styles.select}
              value={txnType}
              onChange={(e) => {
                setOffset(0)
                setTxnType(e.target.value)
              }}
            >
              {TXN_TYPES.map((t) => (
                <option key={t || 'all'} value={t}>
                  {t || 'All types'}
                </option>
              ))}
            </select>
          </label>
          <label className={styles.filterSelect}>
            <span className={styles.filterLabel}>Search</span>
            <input
              className={styles.select}
              value={txnQ}
              onChange={(e) => setTxnQ(e.target.value)}
              onBlur={() => setOffset(0)}
              placeholder="email, username, key, reason"
            />
          </label>
          <label className={styles.filterSelect}>
            <span className={styles.filterLabel}>Opening rows</span>
            <button
              type="button"
              className={`${styles.chip} ${includeOpening ? styles.chipActive : ''}`}
              onClick={() => {
                setIncludeOpening((v) => !v)
                setOffset(0)
              }}
            >
              {includeOpening ? 'Included' : 'Hidden'}
            </button>
          </label>
        </div>
        <div className={styles.tableWrap}>
          <table>
            <thead>
              <tr>
                <th>When</th>
                <th>User</th>
                <th>Type</th>
                <th>Feature</th>
                <th>Δ</th>
                <th>Balance after</th>
              </tr>
            </thead>
            <tbody>
              {(txns?.items || []).map((row) => (
                <tr key={row.id}>
                  <td>{row.created_at ? new Date(row.created_at).toLocaleString('en-IL') : '—'}</td>
                  <td>
                    @{row.username || '—'}
                    <div className={styles.note}>{row.email}</div>
                  </td>
                  <td>
                    {row.txn_type}
                    {row.is_opening_balance ? ' · opening' : ''}
                  </td>
                  <td>{row.feature || '—'}</td>
                  <td>{fmt(row.amount_signed)}</td>
                  <td>{fmt(row.balance_after)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className={styles.note}>
          {fmt(txns?.total)} rows · showing {fmt((txns?.items || []).length)} from offset {fmt(txns?.offset)}
        </p>
        <div className={styles.chipRow}>
          <button
            type="button"
            className={styles.chip}
            disabled={!txns || txns.offset <= 0}
            onClick={() => setOffset(Math.max(0, offset - pageSize))}
          >
            Previous
          </button>
          <button
            type="button"
            className={styles.chip}
            disabled={!txns?.has_more}
            onClick={() => setOffset(offset + pageSize)}
          >
            Next
          </button>
        </div>
      </article>

      <article className={styles.card}>
        <h2>Per-user wallet</h2>
        <div className={styles.filterChips}>
          <label className={styles.filterSelect}>
            <span className={styles.filterLabel}>User UUID</span>
            <input
              className={styles.select}
              value={walletQ}
              onChange={(e) => setWalletQ(e.target.value)}
              placeholder="Paste user id"
            />
          </label>
          <button type="button" className={styles.refresh} onClick={() => void openWallet()}>
            Load wallet
          </button>
        </div>
        {wallet ? (
          <>
            <div className={styles.statList}>
              <div className={styles.statRow}>
                <span>@{wallet.user.username}</span>
                <span>{wallet.user.email}</span>
              </div>
              <div className={styles.statRow}>
                <span>Balance / debt / reserved</span>
                <span>
                  {fmt(wallet.wallet.ai_stars)} / {fmt(wallet.wallet.ai_stars_iap_debt)} /{' '}
                  {fmt(wallet.wallet.reserved)}
                </span>
              </div>
              <div className={styles.statRow}>
                <span>Ledger match</span>
                <span>{wallet.ledger_match ? 'yes' : wallet.mismatch_detail}</span>
              </div>
              <div className={styles.statRow}>
                <span>Opening cutover</span>
                <span>
                  {wallet.opening_balance
                    ? `${fmt(wallet.opening_balance.balance_after)} Stars`
                    : 'no opening row'}
                </span>
              </div>
              <div className={styles.statRow}>
                <span>Reward streak</span>
                <span>{fmt(wallet.rewards.streak?.reward_streak)}</span>
              </div>
            </div>
            <p className={styles.note}>Omitted: {(wallet.omitted_fields || []).join(', ')}</p>
            <div className={styles.tableWrap}>
              <table>
                <thead>
                  <tr>
                    <th>Ledger</th>
                    <th>Type</th>
                    <th>Δ</th>
                    <th>After</th>
                  </tr>
                </thead>
                <tbody>
                  {wallet.transactions.slice(0, 20).map((row) => (
                    <tr key={row.id}>
                      <td>{row.created_at ? new Date(row.created_at).toLocaleString('en-IL') : '—'}</td>
                      <td>{row.txn_type}</td>
                      <td>{fmt(row.amount_signed)}</td>
                      <td>{fmt(row.balance_after)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <p className={styles.note}>Load a customer UUID from the Customers directory to inspect the ledger.</p>
        )}
      </article>
    </>
  )
}
