/** One 60 Hz frame plus scheduling jitter; anything longer visibly missed a frame. */
const MISSED_FRAME_MS = 20

export type Distribution = {
  count: number
  mean: number
  p50: number
  p95: number
  p99: number
  max: number
}

export type PerfSnapshot = {
  /** Time between consecutive animation frames while drawing or navigating. */
  frameInterval: Distribution
  fps: number
  /** Share of active frames longer than one 60 Hz frame. */
  missedFramePercent: number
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

const LIMIT = 6000

function push(list: number[], value: number): void {
  if (list.length >= LIMIT) list.shift()
  list.push(value)
}

export class PerfMonitor {
  private intervals: number[] = []
  private render: number[] = []
  private latency: number[] = []
  private commits: number[] = []
  private strokeReleases: number[] = []
  private navigationReleases: number[] = []
  private sampleRates: number[] = []
  private pressure: { min: number; max: number } | null = null
  private history: number[] = []
  private caches: number[] = []
  private samples = 0
  private sampledFrames = 0
  private lastFrameAt: number | null = null

  frame(frameAt: number, renderMs: number, samples: number, oldestSampleAt: number | null): void {
    if (this.lastFrameAt !== null) {
      push(this.intervals, frameAt - this.lastFrameAt)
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

  /** The next frame starts a new run, so its gap is not counted. */
  breakRun(): void {
    this.lastFrameAt = null
  }

  commit(ms: number): void {
    push(this.commits, ms)
  }

  strokeInput(samplesPerSecond: number, pressure: { min: number; max: number }): void {
    push(this.sampleRates, samplesPerSecond)
    this.pressure = {
      min: Math.min(this.pressure?.min ?? 1, pressure.min),
      max: Math.max(this.pressure?.max ?? 0, pressure.max),
    }
  }

  strokeRelease(ms: number): void {
    push(this.strokeReleases, ms)
  }

  navigationRelease(ms: number): void {
    push(this.navigationReleases, ms)
  }

  historyStep(ms: number): void {
    push(this.history, ms)
  }

  cache(ms: number): void {
    push(this.caches, ms)
  }

  reset(): void {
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

  snapshot(): PerfSnapshot {
    const frameInterval = distribution(this.intervals)
    const missed = this.intervals.filter((v) => v > MISSED_FRAME_MS).length
    return {
      frameInterval,
      fps: frameInterval.mean > 0 ? 1000 / frameInterval.mean : 0,
      missedFramePercent: frameInterval.count > 0 ? (100 * missed) / frameInterval.count : 0,
      renderCpu: distribution(this.render),
      inputToDraw: distribution(this.latency),
      commit: distribution(this.commits),
      strokeRelease: distribution(this.strokeReleases),
      navigationRelease: distribution(this.navigationReleases),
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
