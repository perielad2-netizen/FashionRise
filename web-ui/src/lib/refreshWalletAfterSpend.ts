/**
 * After a billable AI success, update the auth wallet even if a transient
 * /auth/me failure occurs (e.g. API restart → nginx 502).
 */

export type WalletSnapshot = {
  /** Owning account — required so delayed applies cannot paint another wallet. */
  userId: string
  ai_stars?: number | null
  ai_stars_unlimited?: boolean | null
  ai_stars_wallet_revision?: number | null
  /** Client capture time (ms). Defaults to now at apply time when omitted. */
  capturedAt?: number
}

export type WalletRefreshFns = {
  /** Apply Stars from the billable response body when present (no network). */
  applyWalletSnapshot?: (snap: WalletSnapshot) => void
  /** Refresh identity from /auth/me. Returns true when applied. */
  refreshUser: () => Promise<boolean>
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms)
  })
}

/**
 * Prefer an immediate snapshot from the spend response, then retry /auth/me.
 */
export async function refreshWalletAfterSpend(
  fns: WalletRefreshFns,
  snapshot?: WalletSnapshot | null,
  opts?: { retries?: number; delaysMs?: number[] },
): Promise<void> {
  if (
    snapshot &&
    snapshot.userId &&
    (typeof snapshot.ai_stars === 'number' || typeof snapshot.ai_stars_unlimited === 'boolean')
  ) {
    fns.applyWalletSnapshot?.({
      ...snapshot,
      capturedAt: snapshot.capturedAt ?? Date.now(),
    })
  }
  const retries = Math.max(1, opts?.retries ?? 3)
  const delays = opts?.delaysMs ?? [0, 600, 1600]
  for (let i = 0; i < retries; i += 1) {
    const wait = delays[Math.min(i, delays.length - 1)] ?? 0
    if (wait > 0) await sleep(wait)
    const ok = await fns.refreshUser()
    if (ok) return
  }
}
