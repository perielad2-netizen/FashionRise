/**
 * Evidence about pauses. Animation frames only say that a picture came late. What the page
 * was doing meanwhile tells the studio's own delays from those of the browser or the phone.
 */
export type Span = { from: number; to: number }

/** Work that can keep the graphics chip or the main thread busy after it was started. */
export type Activity = 'opening artwork' | 'preparing a brush' | 'saving' | 'restoring detail' | 'freeing memory'

/** Enough to explain every frame the monitors keep. */
const LIMIT = 20_000
const HEARTBEAT_MS = 20
/** The heartbeat outlives the last frame by this long, so it also covers long pauses. */
const HEARTBEAT_AFTER_MS = 5000
/** Graphics work can still be running this long after the script that queued it. */
const AFTERMATH_MS = 1500

const hidden: Span[] = []
const longTasks: Span[] = []
const scripts: Span[] = []
const engineWork: Span[] = []
const activities: (Span & { name: Activity })[] = []
const beats: number[] = []
let hiddenSince: number | null = null
let watching = false
/** Whether the browser tells script apart from its own work on a frame. */
let seesScripts = false
/** Whether it reports slow work at all. */
let seesTasks = false
let heartbeat: ReturnType<typeof setInterval> | null = null
let neededAt = 0

function add<T>(list: T[], item: T): void {
  if (list.length >= LIMIT) list.splice(0, LIMIT / 4)
  list.push(item)
}

/** The engine's own script. */
export function recordEngineWork(from: number, to = performance.now()): void {
  add(engineWork, { from, to })
}

export function recordActivity(name: Activity, from: number, to = performance.now()): void {
  add(activities, { name, from, to })
}

/** Keeps a timer ticking while frames are measured. It goes silent only if the page itself is stopped. */
export function keepHeartbeat(): void {
  neededAt = performance.now()
  if (heartbeat !== null || typeof document === 'undefined') return
  add(beats, neededAt)
  heartbeat = setInterval(() => {
    const now = performance.now()
    add(beats, now)
    if (now - neededAt < HEARTBEAT_AFTER_MS) return
    clearInterval(heartbeat!)
    heartbeat = null
  }, HEARTBEAT_MS)
}

type LongFrame = PerformanceEntry & { scripts?: { startTime: number; duration: number }[] }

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
  // Chrome only. Elsewhere the heartbeat alone has to tell.
  if (typeof PerformanceObserver === 'undefined') return
  const types = PerformanceObserver.supportedEntryTypes ?? []
  const spanOf = (e: { startTime: number; duration: number }) => ({ from: e.startTime, to: e.startTime + e.duration })
  if (types.includes('longtask')) {
    seesTasks = true
    new PerformanceObserver((list) => list.getEntries().forEach((e) => add(longTasks, spanOf(e)))).observe({
      type: 'longtask',
    })
  }
  if (types.includes('long-animation-frame')) {
    seesScripts = true
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as LongFrame[]) {
        for (const script of entry.scripts ?? []) add(scripts, spanOf(script))
      }
    }).observe({ type: 'long-animation-frame' })
  }
}

const overlap = (list: Span[], { from, to }: Span) =>
  list.reduce((sum, s) => sum + Math.max(0, Math.min(to, s.to) - Math.max(from, s.from)), 0)

export function wasHidden(span: Span): boolean {
  return overlap(hidden, span) > 0 || (hiddenSince !== null && hiddenSince < span.to)
}

export function engineMs(span: Span): number {
  return overlap(engineWork, span)
}

/** Script on this page, the engine's own included. */
export function scriptMs(span: Span): number {
  return overlap(seesScripts ? scripts : longTasks, span)
}

/** Without this, other script on the page looks the same as a stopped page. */
export const canSeeScript = () => seesScripts || seesTasks

/** Time in which the page did not run at all, not even its timers. */
export function stoppedMs({ from, to }: Span): number {
  const inside = beats.filter((at) => at > from && at < to)
  const known = [from, ...inside, to]
  return known.slice(1).reduce((sum, at, i) => {
    const silence = at - known[i]!
    return silence > HEARTBEAT_MS * 2.5 ? sum + silence : sum
  }, 0)
}

/** The largest thing the studio was doing during a pause or shortly before it. */
export function activityNear({ from, to }: Span): Activity | null {
  let found: (typeof activities)[number] | null = null
  for (const activity of activities) {
    if (activity.to < from - AFTERMATH_MS || activity.from > to) continue
    if (!found || activity.to - activity.from > found.to - found.from) found = activity
  }
  return found?.name ?? null
}
