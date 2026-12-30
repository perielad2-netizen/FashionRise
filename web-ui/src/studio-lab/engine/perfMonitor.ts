import {
  activityNear,
  canSeeScript,
  engineMs,
  keepHeartbeat,
  scriptMs,
  stoppedMs,
  wasHidden,
  type Activity,
  type Span,
} from './interruptions'

/** One 60 Hz frame plus scheduling jitter. Kept so results compare with earlier phases. */
const SLOW_FRAME_MS = 20
/** Gaps this long are noticeable, so they are listed with their cause. */
const PAUSE_MS = 80
/** Rates below 60 are left out: they would excuse an engine that manages only half the frames. */
const DISPLAY_RATES = [240, 165, 144, 120, 96, 90, 80, 72, 60]
/** Adaptive displays change rate within a gesture, so the rate is judged from frames this near. */
const RATE_WINDOW = 20

export type Distribution = {
  count: number
  mean: number
  p50: number
  p95: number
  p99: number
  max: number
}

/**
 * - engine: the engine's own scripts filled most of the pause
 * - graphics: the page kept running but the picture was not ready. Usually the studio's own
 *   queued drawing, which `after` names when it is known.
 * - page: another script on this page filled it
 * - stopped: the whole page stood still, as in browser clean-up or a busy phone
 * - unknown: it stood still, and this browser does not say whether script was the reason
 * - hidden: the page was in the background
 */
export type PauseCause = 'engine' | 'graphics' | 'page' | 'stopped' | 'unknown' | 'hidden'

export type Pause = { ms: number; cause: PauseCause; after: Activity | null; during: 'drawing' | 'release' }

export type RateShare = { hz: number; percent: number }

export type PerfSnapshot = {
  /** Identifies one uninterrupted measurement, so results cannot be mixed up. */
  run: { id: string; startedAt: string | null; activeSeconds: number }
  /** Refresh rates the display really used, by share of the time, most used first. */
  displayRates: RateShare[]
  /** Time between consecutive animation frames while drawing or navigating. */
  frameInterval: Distribution
  fps: number
  /** The same without the listed pauses, to tell steady speed from single interruptions. */
  steadyFps: number
  /** Share of active frames longer than 20 ms. */
  missedFramePercent: number
  /** Share of active frames that came later than the display could have shown them, at the rate it ran at then. */
  lateFramePercent: number
  /** Pauses while active, with their cause. Pauses in the background are not in the frame rate. */
  pauses: Pause[]
  /** Main-thread JavaScript spent inside the engine's frame callback. */
  renderCpu: Distribution
  /** Oldest pointer sample in the frame to the end of its draw calls. Excludes display latency. */
  inputToDraw: Distribution
  /** Main-thread JavaScript that turns a finished stroke into tiles. */
  commit: Distribution
  /** Pointer release until the frame showing the finished stroke has been painted. */
  strokeRelease: Distribution
  /** The same for the sharp repaint when a pan or zoom ends. */
  navigationRelease: Distribution
  history: Distribution
  /** Rebuilding the below/above caches after navigation or a layer change. */
  caches: Distribution
  samplesPerFrame: number
  /** Samples the device delivered per second, merged ones included. */
  samplesPerSecond: Distribution
  pressure: { min: number; max: number } | null
}

export function distribution(values: number[]): Distribution {
  if (values.length === 0) return { count: 0, mean: 0, p50: 0, p95: 0, p99: 0, max: 0 }
  const sorted = [...values].sort((a, b) => a - b)
  const at = (q: number) => sorted[Math.min(sorted.length - 1, Math.ceil(q * sorted.length) - 1)]!
  return {
    count: sorted.length,
    mean: sorted.reduce((s, v) => s + v, 0) / sorted.length,
    p50: at(0.5),
    p95: at(0.95),
    p99: at(0.99),
    max: sorted[sorted.length - 1]!,
  }
}

function nearestRate(interval: number): number {
  const best = DISPLAY_RATES.reduce((a, b) => (Math.abs(interval - 1000 / a) <= Math.abs(interval - 1000 / b) ? a : b))
  const expected = 1000 / best
  return Math.abs(interval - expected) < expected * 0.07 ? best : 0
}

/**
 * The refresh rate behind each frame gap. Animation frames start on display refreshes,
 * so gaps are whole multiples of the refresh interval. The shortest gap that keeps coming
 * back nearby is that interval, even when the engine misses most frames. 0 is unknown.
 */
export function localRates(intervals: number[]): number[] {
  const nearest = intervals.map(nearestRate)
  let known = 0
  const rates = intervals.map((_, i) => {
    const counts = new Map<number, number>()
    for (const hz of nearest.slice(Math.max(0, i - RATE_WINDOW), i + RATE_WINDOW + 1)) {
      if (hz > 0) counts.set(hz, (counts.get(hz) ?? 0) + 1)
    }
    const found = [...counts].filter(([, count]) => count >= 4).map(([hz]) => hz)
    if (found.length > 0) known = Math.max(...found)
    return known
  })
  const first = rates.find((hz) => hz > 0) ?? 0
  return rates.map((hz) => hz || first)
}

function rateShares(intervals: number[], rates: number[]): RateShare[] {
  const time = new Map<number, number>()
  let total = 0
  intervals.forEach((v, i) => {
    // A pause says nothing about the display.
    if (v > PAUSE_MS || rates[i] === 0) return
    time.set(rates[i]!, (time.get(rates[i]!) ?? 0) + v)
    total += v
  })
  return [...time]
    .map(([hz, spent]) => ({ hz, percent: (100 * spent) / total }))
    .filter(({ percent }) => percent >= 1)
    .sort((a, b) => b.percent - a.percent)
}

const LIMIT = 6000

function push<T>(list: T[], value: T): void {
  if (list.length >= LIMIT) list.shift()
  list.push(value)
}

export function causeOf(delay: Span): PauseCause {
  const half = (delay.to - delay.from) / 2
  if (wasHidden(delay)) return 'hidden'
  const own = engineMs(delay)
  if (own >= half) return 'engine'
  if (scriptMs(delay) - own >= half) return 'page'
  if (stoppedMs(delay) - own < half) return 'graphics'
  return canSeeScript() ? 'stopped' : 'unknown'
}

const ms = ({ from, to }: Span) => to - from

function createRunId(): string {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  return Array.from({ length: 5 }, () => letters[Math.floor(Math.random() * letters.length)]).join('')
}

export class PerfMonitor {
  private runId = createRunId()
  private startedAt: string | null = null
  private intervals: Span[] = []
  private render: number[] = []
  private latency: number[] = []
  private commits: number[] = []
  private strokeReleases: Span[] = []
  private navigationReleases: Span[] = []
  private sampleRates: number[] = []
  private pressure: { min: number; max: number } | null = null
  private history: number[] = []
  private caches: number[] = []
  private samples = 0
  private sampledFrames = 0
  private lastFrameAt: number | null = null

  frame(frameAt: number, renderMs: number, samples: number, oldestSampleAt: number | null): void {
    keepHeartbeat()
    this.startedAt ??= new Date().toISOString()
    if (this.lastFrameAt !== null) {
      push(this.intervals, { from: this.lastFrameAt, to: frameAt })
    }
    this.lastFrameAt = frameAt
    push(this.render, renderMs)
    if (samples > 0) {
      this.samples += samples
      this.sampledFrames += 1
    }
    if (oldestSampleAt !== null) {
      push(this.latency, Math.max(0, performance.now() - oldestSampleAt))
    }
  }

  /** The next frame starts a new run of frames, so its gap is not counted. */
  breakRun(): void {
    this.lastFrameAt = null
  }

  commit(spentMs: number): void {
    push(this.commits, spentMs)
  }

  strokeInput(samplesPerSecond: number, pressure: { min: number; max: number }): void {
    push(this.sampleRates, samplesPerSecond)
    this.pressure = {
      min: Math.min(this.pressure?.min ?? 1, pressure.min),
      max: Math.max(this.pressure?.max ?? 0, pressure.max),
    }
  }

  strokeRelease(from: number, to: number): void {
    push(this.strokeReleases, { from, to })
  }

  navigationRelease(from: number, to: number): void {
    push(this.navigationReleases, { from, to })
  }

  historyStep(spentMs: number): void {
    push(this.history, spentMs)
  }

  cache(spentMs: number): void {
    push(this.caches, spentMs)
  }

  reset(): void {
    this.runId = createRunId()
    this.startedAt = null
    this.intervals = []
    this.render = []
    this.latency = []
    this.commits = []
    this.strokeReleases = []
    this.navigationReleases = []
    this.sampleRates = []
    this.pressure = null
    this.history = []
    this.caches = []
    this.samples = 0
    this.sampledFrames = 0
    this.lastFrameAt = null
  }

  /** Finished strokes and gestures, cheap enough to read while they are measured. */
  get finished(): { strokes: number; gestures: number } {
    return { strokes: this.strokeReleases.length, gestures: this.navigationReleases.length }
  }

  snapshot(): PerfSnapshot {
    const visible = (delays: Span[]) => delays.filter((d) => !wasHidden(d)).map(ms)
    const intervals = visible(this.intervals)
    const frameInterval = distribution(intervals)
    const rates = localRates(intervals)
    const late = intervals.filter((v, i) => v > 1500 / (rates[i] || 60)).length
    const steady = distribution(intervals.filter((v) => v <= PAUSE_MS)).mean
    const share = (limit: number) =>
      intervals.length > 0 ? (100 * intervals.filter((v) => v > limit).length) / intervals.length : 0
    const pausesIn = (delays: Span[], during: Pause['during']): Pause[] =>
      delays
        .filter((d) => ms(d) > PAUSE_MS)
        .map((d) => ({ ms: ms(d), cause: causeOf(d), after: activityNear(d), during }))
    return {
      run: {
        id: this.runId,
        startedAt: this.startedAt,
        activeSeconds: intervals.reduce((sum, v) => sum + v, 0) / 1000,
      },
      displayRates: rateShares(intervals, rates),
      frameInterval,
      fps: frameInterval.mean > 0 ? 1000 / frameInterval.mean : 0,
      steadyFps: steady > 0 ? 1000 / steady : 0,
      missedFramePercent: share(SLOW_FRAME_MS),
      lateFramePercent: intervals.length > 0 ? (100 * late) / intervals.length : 0,
      pauses: [
        ...pausesIn(this.intervals, 'drawing'),
        ...pausesIn([...this.strokeReleases, ...this.navigationReleases], 'release'),
      ],
      renderCpu: distribution(this.render),
      inputToDraw: distribution(this.latency),
      commit: distribution(this.commits),
      strokeRelease: distribution(visible(this.strokeReleases)),
      navigationRelease: distribution(visible(this.navigationReleases)),
      history: distribution(this.history),
      caches: distribution(this.caches),
      samplesPerFrame: this.sampledFrames > 0 ? this.samples / this.sampledFrames : 0,
      samplesPerSecond: distribution(this.sampleRates),
      pressure: this.pressure,
    }
  }
}

/**
 * Runs after the browser has painted the next frame. A canvas records drawing
 * commands and may only rasterize them when the frame is produced, so timing the
 * JavaScript alone would hide most of the cost.
 */
export function afterNextPaint(callback: () => void): void {
  requestAnimationFrame(() => {
    const channel = new MessageChannel()
    channel.port1.onmessage = () => {
      channel.port1.close()
      callback()
    }
    channel.port2.postMessage(null)
  })
}
