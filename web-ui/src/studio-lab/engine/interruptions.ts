/**
 * What the browser says about pauses the engine did not cause. Without this, a phone
 * call or a busy page would look like a slow drawing engine.
 */
export type Span = { from: number; to: number }

/** Enough to explain every frame the monitors keep. */
const LIMIT = 20_000
const hidden: Span[] = []
const longTasks: Span[] = []
const engineWork: Span[] = []
let hiddenSince: number | null = null
let watching = false

function add(list: Span[], span: Span): void {
  if (list.length >= LIMIT) list.splice(0, LIMIT / 4)
  list.push(span)
}

/** The engine's own script. */
export function recordEngineWork(from: number, to = performance.now()): void {
  add(engineWork, { from, to })
}

export function watchInterruptions(): void {
  if (watching || typeof document === 'undefined') return
  watching = true
  document.addEventListener('visibilitychange', () => {
    const now = performance.now()
    if (document.visibilityState === 'hidden') hiddenSince ??= now
    else if (hiddenSince !== null) {
      add(hidden, { from: hiddenSince, to: now })
      hiddenSince = null
    }
  })
  // Chrome only. Elsewhere such pauses are reported as "browser".
  if (typeof PerformanceObserver === 'undefined') return
  if (!PerformanceObserver.supportedEntryTypes?.includes('longtask')) return
  new PerformanceObserver((list) => {
    for (const { startTime, duration } of list.getEntries()) {
      add(longTasks, { from: startTime, to: startTime + duration })
    }
  }).observe({ entryTypes: ['longtask'] })
}

const overlap = (list: Span[], { from, to }: Span) =>
  list.reduce((sum, s) => sum + Math.max(0, Math.min(to, s.to) - Math.max(from, s.from)), 0)

export function wasHidden(span: Span): boolean {
  return overlap(hidden, span) > 0 || (hiddenSince !== null && hiddenSince < span.to)
}

/** Time in tasks over 50 ms on the page's main thread, the engine's own included. */
export function longTaskMs(span: Span): number {
  return overlap(longTasks, span)
}

export function engineMs(span: Span): number {
  return overlap(engineWork, span)
}
