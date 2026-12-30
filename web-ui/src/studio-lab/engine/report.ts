import { BRUSHES } from './brushes'
import type { DeviceTest, DeviceTestFailure, DeviceTestResult } from './deviceTest'
import type { Distribution, PauseCause, PerfSnapshot } from './perfMonitor'
import type { InputSource } from './studioEngine'

export type RealInputResult = Record<InputSource | 'zoom', PerfSnapshot>

export type DeviceInfo = {
  build: string
  date: string
  userAgent: string
  screen: string
  /** Measured with nobody touching the screen; many phones run faster while touched. */
  idleHz: number
  gpu: string
  mergedSamples: boolean
}

const TARGET_FPS = 57
const TARGET_MISSED_PERCENT = 5

export async function readDevice(): Promise<DeviceInfo> {
  return {
    build: (import.meta.env.VITE_BUILD_SHA || 'development').slice(0, 8),
    date: new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC',
    userAgent: navigator.userAgent,
    screen: `${window.innerWidth}x${window.innerHeight} @${window.devicePixelRatio}`,
    idleHz: await measureRefreshRate(),
    gpu: readGpu(),
    mergedSamples: typeof PointerEvent !== 'undefined' && 'getCoalescedEvents' in PointerEvent.prototype,
  }
}

/** Battery savers halve the display rate, which would otherwise look like a slow engine. */
async function measureRefreshRate(): Promise<number> {
  const times: number[] = []
  while (times.length < 31) {
    times.push(await new Promise<number>((resolve) => requestAnimationFrame(resolve)))
  }
  const gaps = times.slice(1).map((at, i) => at - times[i]!)
  gaps.sort((a, b) => a - b)
  return Math.round(1000 / gaps[Math.floor(gaps.length / 2)]!)
}

function readGpu(): string {
  const gl = document.createElement('canvas').getContext('webgl')
  const info = gl?.getExtension('WEBGL_debug_renderer_info')
  const name = info ? String(gl!.getParameter(info.UNMASKED_RENDERER_WEBGL)) : 'unknown'
  gl?.getExtension('WEBGL_lose_context')?.loseContext()
  return name
}

const spread = (d: Distribution) =>
  `median ${d.p50.toFixed(0)}, p95 ${d.p95.toFixed(0)}, max ${d.max.toFixed(0)} ms`

const CAUSES: Record<PauseCause, string> = {
  engine: 'drawing engine',
  page: 'other script on the page',
  browser: 'browser, graphics or phone',
  hidden: 'page was in the background',
}

function frames(label: string, perf: PerfSnapshot): string[] {
  const onTarget = perf.fps >= TARGET_FPS && perf.missedFramePercent <= TARGET_MISSED_PERCENT
  const display = perf.displayHz > 0 ? `${perf.displayHz} Hz display` : 'display rate unclear'
  const lines = [
    `  ${label}: ${perf.fps.toFixed(0)} FPS on ${display}, ${perf.missedFramePercent.toFixed(1)}% over 20 ms, ${perf.lateFramePercent.toFixed(1)}% late - ${onTarget ? 'on target' : 'BELOW TARGET'}`,
  ]
  for (const cause of Object.keys(CAUSES) as PauseCause[]) {
    const found = perf.pauses.filter((p) => p.cause === cause)
    if (found.length === 0) continue
    const worst = Math.max(...found.map((p) => p.ms))
    lines.push(`    Pauses caused by ${CAUSES[cause]}: ${found.length}, longest ${worst.toFixed(0)} ms`)
  }
  return lines
}

function runLine({ run }: PerfSnapshot): string {
  const time = run.startedAt ? ` at ${run.startedAt.slice(11, 19)} UTC` : ''
  return `  Run ${run.id}${time}, ${run.activeSeconds.toFixed(1)} s of activity`
}

function deviceLines(result: DeviceTestResult | DeviceTestFailure): string[] {
  const { label, document, layers, strokes } = result.scene
  const title = `${label} (${document.width}x${document.height}, ${layers} ${layers === 1 ? 'layer' : 'layers'}, ${strokes} strokes)`
  if ('error' in result) return [title, `  Did not finish: ${result.error}`]
  const { drawing, resting } = result.memoryMb
  return [
    title,
    runLine(result.draw),
    ...frames('Drawing', result.draw),
    `  Stroke release: ${spread(result.draw.strokeRelease)}`,
    runLine(result.navigate),
    ...frames('Zoom', result.navigate),
    `  Zoom release: ${spread(result.navigate.navigationRelease)}`,
    `  Undo: ${spread(result.history)}`,
    `  Memory: ${drawing} MB while drawing without a pause, ${resting} MB after a pause`,
  ]
}

function strokeLines(label: string, perf: PerfSnapshot, showPressure: boolean): string[] {
  if (perf.strokeRelease.count === 0) return [`${label}: not tested`]
  const lines = [
    `${label} (${perf.strokeRelease.count} strokes)`,
    runLine(perf),
    ...frames('Drawing', perf),
    `  Stroke release: ${spread(perf.strokeRelease)}`,
    `  Touch to draw: ${spread(perf.inputToDraw)}`,
    `  Samples per second: ${perf.samplesPerSecond.p50.toFixed(0)}`,
  ]
  if (showPressure && perf.pressure) {
    const { min, max } = perf.pressure
    lines.push(`  Pressure range: ${min.toFixed(2)} to ${max.toFixed(2)}`)
  }
  return lines
}

/** Plain text, so it survives being pasted into any chat or email. */
export function buildReport(
  device: DeviceInfo,
  test: DeviceTest | null,
  input: RealInputResult | null,
): string {
  const lines = [
    'STUDIO LAB DEVICE REPORT',
    `Build ${device.build}, ${device.date}`,
    device.userAgent,
    `Screen ${device.screen}, ${device.idleHz} Hz at rest`,
    `Graphics ${device.gpu}`,
    `Merged touch samples: ${device.mergedSamples ? 'yes' : 'no'}`,
    '',
    'REAL FINGER AND PEN',
  ]
  if (input) {
    lines.push(...strokeLines('Finger', input.touch, false))
    lines.push(...strokeLines('Pen', input.pen, true))
    if (input.mouse.strokeRelease.count > 0) lines.push(...strokeLines('Mouse', input.mouse, false))
    if (input.zoom.navigationRelease.count > 0) {
      lines.push(
        `Two-finger zoom and pan (${input.zoom.navigationRelease.count} gestures)`,
        runLine(input.zoom),
        ...frames('Zoom', input.zoom),
        `  Zoom release: ${spread(input.zoom.navigationRelease)}`,
      )
    } else lines.push('Two-finger zoom: not tested')
  } else lines.push('Not tested yet')
  lines.push('', 'AUTOMATIC TEST (scripted input)')
  if (test) {
    for (const result of test.scenes) lines.push(...deviceLines(result))
    if (test.brushes.length > 0) lines.push('Each brush on 1,000 strokes')
    for (const { brush, draw } of test.brushes) {
      lines.push(
        ...frames(BRUSHES[brush].name, draw),
        `    Run ${draw.run.id}, release ${spread(draw.strokeRelease)}`,
      )
    }
  } else lines.push('Not tested yet')
  lines.push(
    '',
    `Target: at least ${TARGET_FPS} FPS and at most ${TARGET_MISSED_PERCENT}% of frames over 20 ms.`,
    'Late: a frame that missed a refresh of the display, at the rate it ran at during that test.',
    'Release: from lifting the finger or pen until the finished picture is painted. Display delay is not included.',
  )
  return lines.join('\n')
}
