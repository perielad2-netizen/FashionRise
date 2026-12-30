import { describe, expect, it } from 'vitest'
import { PerfMonitor } from './perfMonitor'
import { buildReport, type DeviceInfo } from './report'

const device: DeviceInfo = {
  build: 'abc12345',
  date: '2026-12-30 18:00 UTC',
  userAgent: 'Phone',
  screen: '390x844 @3',
  refreshHz: 60,
  gpu: 'GPU',
  mergedSamples: true,
}

function recorded(frameMs: number, releases: number[]) {
  const perf = new PerfMonitor()
  for (let i = 0; i < 100; i += 1) perf.frame(i * frameMs, 1, 1, null)
  for (const ms of releases) perf.strokeRelease(ms)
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
    expect(text).toContain('Finger (20 strokes)\n  Drawing: 60 FPS, 0.0% missed - on target')
    expect(text).toContain('Stroke release: median 10, p95 19, max 20 ms')
    expect(text).toContain('Drawing: 25 FPS, 100.0% missed - BELOW TARGET')
    expect(text).toContain('Pressure range: 0.10 to 0.90')
    expect(text).toContain('Two-finger zoom: not tested')
    expect(text).not.toContain('Mouse')
  })

  it('says plainly what was not tested', () => {
    expect(buildReport(device, null, null).match(/Not tested yet/g)).toHaveLength(2)
  })
})
