import { describe, expect, it } from 'vitest'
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
    expect(text).toContain('Drawing: 60 FPS on 60 Hz display, 0.0% over 20 ms, 0.0% late - on target')
    expect(text).toContain('Stroke release: median 10, p95 19, max 20 ms')
    expect(text).toContain('Drawing: 25 FPS on display rate unclear, 100.0% over 20 ms')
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

  it('finds the real display rate even when most frames are missed', () => {
    expect(run(repeat(8.33, 50)).displayHz).toBe(120)
    expect(run(repeat(16.7, 50)).displayHz).toBe(60)
    expect(run([...repeat(16.7, 40), ...repeat(8.4, 8)]).displayHz).toBe(120)
  })

  it('counts a frame as late by the display it was drawn on', () => {
    const fast = run([...repeat(8.33, 90), ...repeat(16.7, 10)])
    expect(fast.lateFramePercent).toBe(10)
    expect(fast.missedFramePercent).toBe(0)
    expect(run(repeat(16.7, 100)).lateFramePercent).toBe(0)
  })

  it('does not take a steady half rate for a slower display', () => {
    expect(run(repeat(33.3, 100))).toMatchObject({ displayHz: 0, lateFramePercent: 100 })
  })

  it('blames the engine for a release that waited for its own slow frame', () => {
    const perf = new PerfMonitor()
    recordEngineWork(90_000, 90_200)
    perf.strokeRelease(90_010, 90_220)
    expect(perf.snapshot().pauses.map((p) => p.cause)).toEqual(['engine'])
  })

  it('tells engine pauses from browser pauses', () => {
    const { pauses } = run([16.7, 300, 16.7, 400], [0, 280, 0, 5])
    expect(pauses.map((p) => p.cause)).toEqual(['engine', 'browser'])
  })

  it('gives every run its own id', () => {
    const perf = new PerfMonitor()
    const first = perf.snapshot().run.id
    expect(perf.snapshot().run.id).toBe(first)
    perf.reset()
    expect(perf.snapshot().run.id).not.toBe(first)
  })
})
