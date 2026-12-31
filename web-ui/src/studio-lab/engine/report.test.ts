import { afterEach, describe, expect, it, vi } from 'vitest'
import { recordEngineWork } from './interruptions'
import { PerfMonitor } from './perfMonitor'
import { buildReport, type DeviceInfo } from './report'

const device: DeviceInfo = {
  build: 'abc12345',
  date: '2026-12-30 18:00 UTC',
  userAgent: 'Phone',
  screen: '390x844 @3',
  idleHz: 60,
  gpu: 'GPU',
  mergedSamples: true,
}

function recorded(frameMs: number, releases: number[]) {
  const perf = new PerfMonitor()
  for (let i = 0; i < 100; i += 1) perf.frame(i * frameMs, 1, 1, null)
  for (const ms of releases) perf.strokeRelease(0, ms)
  perf.strokeInput(120, { min: 0.1, max: 0.9 })
  return perf.snapshot()
}

describe('buildReport', () => {
  it('gives median, p95 and maximum release delays for real input', () => {
    const none = new PerfMonitor().snapshot()
    const releases = Array.from({ length: 20 }, (_, i) => i + 1)
    const text = buildReport(device, null, {
      touch: recorded(16.7, releases),
      pen: recorded(40, [30]),
      mouse: none,
      zoom: none,
    })
    expect(text).toContain('Drawing: 60 FPS, 60 Hz display, 0.0% over 20 ms, 0.0% late - on target')
    expect(text).toContain('Stroke release: median 10, p95 19, max 20 ms')
    expect(text).toContain('Drawing: 25 FPS, display rate unclear, 100.0% over 20 ms')
    expect(text).toContain('Pressure range: 0.10 to 0.90')
    expect(text).toContain('Two-finger zoom: not tested')
    expect(text).not.toContain('Mouse')
  })

  it('says plainly what was not tested', () => {
    expect(buildReport(device, null, null).match(/Not tested yet/g)).toHaveLength(2)
  })
})

describe('PerfMonitor', () => {
  const run = (gaps: number[], busy: number[] = []) => {
    const perf = new PerfMonitor()
    let at = 1000
    perf.frame(at, 0, 0, null)
    gaps.forEach((gap, i) => {
      recordEngineWork(at, at + (busy[i] ?? 0))
      perf.frame((at += gap), 0, 0, null)
    })
    return perf.snapshot()
  }
  const repeat = (gap: number, count: number) => Array.from({ length: count }, () => gap)

  const rates = (gaps: number[]) => run(gaps).displayRates.map((r) => r.hz)

  it('finds the real display rate even when most frames are missed', () => {
    expect(rates(repeat(8.33, 50))).toEqual([120])
    expect(rates(repeat(16.7, 50))).toEqual([60])
    expect(rates([...repeat(16.7, 14), ...repeat(8.4, 8), ...repeat(16.7, 14)])).toEqual([120])
  })

  it('reports each rate of an adaptive display and judges frames by the rate at that moment', () => {
    const { displayRates, lateFramePercent } = run([...repeat(8.33, 200), ...repeat(16.7, 100)])
    expect(displayRates.map((r) => r.hz)).toEqual([120, 60])
    expect(displayRates.reduce((sum, r) => sum + r.percent, 0)).toBeCloseTo(100)
    // Only the frames around the change are unclear.
    expect(lateFramePercent).toBeLessThan(8)
  })

  it('counts a frame as late by the display it was drawn on', () => {
    const fast = run([...repeat(8.33, 90), ...repeat(16.7, 10)])
    expect(fast.lateFramePercent).toBe(10)
    expect(fast.missedFramePercent).toBe(0)
    expect(run(repeat(16.7, 100)).lateFramePercent).toBe(0)
  })

  it('does not take a steady half rate for a slower display', () => {
    expect(run(repeat(33.3, 100))).toMatchObject({ displayRates: [], lateFramePercent: 100 })
  })

  it('blames the engine for a release that waited for its own slow frame', () => {
    const perf = new PerfMonitor()
    recordEngineWork(90_000, 90_200)
    perf.strokeRelease(90_010, 90_220)
    expect(perf.snapshot().pauses.map((p) => p.cause)).toEqual(['engine'])
  })

  it('tells a stopped page from its own script, and says when the browser cannot', () => {
    const { pauses, fps, steadyFps } = run([...repeat(16.7, 20), 300, 16.7, 400], [...repeat(0, 20), 280, 0, 5])
    expect(pauses.map((p) => p.cause)).toEqual(['engine', 'unknown'])
    expect(fps).toBeLessThan(30)
    expect(steadyFps).toBeCloseTo(60, 0)
  })

  describe('with a running page', () => {
    afterEach(() => void vi.useRealTimers())

    it('sees that only the picture was late, and names the work that came before', async () => {
      vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'performance'], now: 0 })
      // A fresh copy, because the timer of the shared one runs on real time.
      vi.resetModules()
      const { recordActivity } = await import('./interruptions')
      const perf = new (await import('./perfMonitor')).PerfMonitor()
      vi.advanceTimersByTime(5000)
      recordActivity('opening artwork', performance.now() - 200)
      perf.frame(performance.now(), 0, 0, null)
      vi.advanceTimersByTime(600)
      perf.frame(performance.now(), 0, 0, null)
      expect(perf.snapshot().pauses).toEqual([
        { ms: 600, cause: 'graphics', after: 'opening artwork', during: 'drawing' },
      ])
    })
  })

  it('gives every run its own id', () => {
    const perf = new PerfMonitor()
    const first = perf.snapshot().run.id
    expect(perf.snapshot().run.id).toBe(first)
    perf.reset()
    expect(perf.snapshot().run.id).not.toBe(first)
  })
})
