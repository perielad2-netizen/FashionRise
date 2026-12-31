import { BRUSHES } from './brushes'
import type { DeviceTest, DeviceTestFailure, DeviceTestResult, DeviceTestScene, GarmentTestResult } from './deviceTest'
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
  engine: 'drawing engine script',
  graphics: 'waiting for the graphics chip',
  page: 'other script on the page',
  stopped: 'whole page stopped (browser clean-up or phone)',
  unknown: 'whole page stopped (this browser does not say why)',
  hidden: 'page was in the background',
}

function rates({ displayRates }: PerfSnapshot): string {
  if (displayRates.length === 0) return 'display rate unclear'
  if (displayRates.length === 1) return `${displayRates[0]!.hz} Hz display`
  return `display at ${displayRates.map((r) => `${r.hz} Hz ${r.percent.toFixed(0)}%`).join(', ')}`
}

function pauseLines({ pauses }: PerfSnapshot): string[] {
  const groups = new Map<string, number[]>()
  for (const { ms, cause, after } of pauses) {
    const name = CAUSES[cause] + (after && cause !== 'hidden' ? `, after ${after}` : '')
    groups.set(name, [...(groups.get(name) ?? []), ms])
  }
  return [...groups].map(
    ([name, list]) => `    Pauses: ${list.length}, longest ${Math.max(...list).toFixed(0)} ms - ${name}`,
  )
}

function frames(label: string, perf: PerfSnapshot): string[] {
  const onTarget = perf.fps >= TARGET_FPS && perf.missedFramePercent <= TARGET_MISSED_PERCENT
  const steady = perf.pauses.length > 0 ? ` (${perf.steadyFps.toFixed(0)} without pauses)` : ''
  return [
    `  ${label}: ${perf.fps.toFixed(0)} FPS${steady}, ${rates(perf)}, ${perf.missedFramePercent.toFixed(1)}% over 20 ms, ${perf.lateFramePercent.toFixed(1)}% late - ${onTarget ? 'on target' : 'BELOW TARGET'}`,
    ...pauseLines(perf),
  ]
}

function firstLines(label: string, perf: PerfSnapshot): string[] {
  return [`  ${label}: longest frame ${perf.frameInterval.max.toFixed(0)} ms`, ...pauseLines(perf)]
}

function runLine({ run }: PerfSnapshot): string {
  const time = run.startedAt ? ` at ${run.startedAt.slice(11, 19)} UTC` : ''
  return `  Run ${run.id}${time}, ${run.activeSeconds.toFixed(1)} s of activity`
}

function titleOf({ label, document, layers, strokes }: DeviceTestScene): string {
  return `${label} (${document.width}x${document.height}, ${layers} ${layers === 1 ? 'layer' : 'layers'}, ${strokes} strokes)`
}

function garmentLines(result: GarmentTestResult | DeviceTestFailure): string[] {
  const title = `Garments and fabrics, ${titleOf(result.scene).toLowerCase()}`
  if ('error' in result) return [title, `  Did not finish: ${result.error}`]
  return [
    title,
    `  Tap to shape: ${spread(result.tap)}`,
    `  Slider to shape: ${spread(result.refine)}`,
    ...frames('Changing the color', result.recolor),
    ...frames('Moving the fabric', result.fabric),
    ...frames('Drawing over three fabrics', result.over),
    `    Release: ${spread(result.over.strokeRelease)}`,
    ...frames('Drawing inside a garment', result.inside),
    `    Release: ${spread(result.inside.strokeRelease)}`,
    ...frames('Zoom', result.navigate),
    `  Memory: ${result.memoryMb} MB`,
  ]
}

function deviceLines(result: DeviceTestResult | DeviceTestFailure): string[] {
  const title = titleOf(result.scene)
  if ('error' in result) return [title, `  Did not finish: ${result.error}`]
  const { drawing, resting } = result.memoryMb
  return [
    title,
    `  Opened in ${(result.loadMs / 1000).toFixed(1)} s`,
    ...firstLines('First stroke after opening', result.first),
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
    for (const { brush, first, draw } of test.brushes) {
      lines.push(
        ...frames(BRUSHES[brush].name, draw),
        ...firstLines('  First stroke with this brush', first),
        `    Run ${draw.run.id}, release ${spread(draw.strokeRelease)}`,
      )
    }
    for (const result of test.garments) lines.push(...garmentLines(result))
    for (const result of test.shapes ?? []) {
      lines.push(
        result.label,
        `  Placed in ${Math.round(result.placeMs)} ms`,
        ...frames('Drawing', result.draw),
        `  Moving the shapes: ${Math.round(result.moveMs)} ms`,
        `  Memory: ${result.memoryMb} MB`,
      )
    }
  } else lines.push('Not tested yet')
  lines.push(
    '',
    `Target: at least ${TARGET_FPS} FPS and at most ${TARGET_MISSED_PERCENT}% of frames over 20 ms.`,
    'Late: a frame that missed a refresh of the display, at the rate the display ran at in that moment.',
    'Display rate: read from the frames themselves. 60 Hz in a mix can also mean every second frame was missed.',
    'After: the last heavy work the studio did before a pause. It usually caused it.',
    'Release: from lifting the finger or pen until the finished picture is painted. Display delay is not included.',
  )
  return lines.join('\n')
}
