import { paintFillsWithErasers } from '@/lib/exportCanvas'
import {
  compositeLogicalLayers,
  paintLogicalArtworkLayers,
} from '@/lib/professionalBrushes'
import { PAPER_HEIGHT, PAPER_ORIGIN_X, PAPER_ORIGIN_Y, PAPER_WIDTH } from '@/lib/paperBounds'
import type { Stroke } from '@/lib/strokes'
import { paintArtwork } from './paint'
import type { CanvasStroke } from './model'

export type FrameSample = {
  frames: number
  fps: number
  over20: number
  worstMs: number
  medianMs: number
  refreshHz: number | null
}

function median(values: number[]): number {
  if (values.length === 0) return 0
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)]!
}

export function summarizeFrames(deltas: number[]): FrameSample {
  const usable = deltas.filter((ms) => ms > 0 && ms < 1000)
  const fps = usable.length ? 1000 / (usable.reduce((sum, ms) => sum + ms, 0) / usable.length) : 0
  const refresh = median(usable)
  return {
    frames: usable.length,
    fps,
    over20: usable.length ? usable.filter((ms) => ms > 20).length / usable.length : 0,
    worstMs: usable.length ? Math.max(...usable) : 0,
    medianMs: median(usable),
    refreshHz: refresh > 0 ? Math.round(1000 / refresh) : null,
  }
}

export function legacyStrokes(count: number): Stroke[] {
  const strokes: Stroke[] = []
  for (let i = 0; i < count; i += 1) {
    const y = 40 + (i % 40) * 22
    const x = 30 + (i % 12) * 8
    strokes.push({
      id: `legacy-${i}`,
      tool: 'draw',
      points: [x, y, 0.55, x + 180, y + 12, 0.7, x + 320, y - 8, 0.45],
      color: '#1C1C1E',
      size: 1.75,
      opacity: 1,
      brushKind: i % 7 === 0 ? 'charcoal' : i % 5 === 0 ? 'airbrush' : 'tapered',
      charcoalRenderer: i % 7 === 0 ? 4 : undefined,
    })
  }
  return strokes
}

function paintOriginal(strokes: Stroke[]): number {
  const started = performance.now()
  const canvas = document.createElement('canvas')
  canvas.width = PAPER_WIDTH
  canvas.height = PAPER_HEIGHT
  const ctx = canvas.getContext('2d')
  if (!ctx) return -1
  ctx.translate(-PAPER_ORIGIN_X, -PAPER_ORIGIN_Y)
  paintFillsWithErasers(ctx, [], strokes)
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  const layers = paintLogicalArtworkLayers(PAPER_WIDTH, PAPER_HEIGHT, strokes, {
    originX: PAPER_ORIGIN_X,
    originY: PAPER_ORIGIN_Y,
    fills: [],
  })
  compositeLogicalLayers(ctx, layers, PAPER_WIDTH, PAPER_HEIGHT)
  return performance.now() - started
}

function paintUpgraded(strokes: CanvasStroke[]): number {
  const started = performance.now()
  const canvas = document.createElement('canvas')
  canvas.width = PAPER_WIDTH
  canvas.height = PAPER_HEIGHT
  const ctx = canvas.getContext('2d')
  if (!ctx) return -1
  paintArtwork(ctx, strokes, [])
  return performance.now() - started
}

async function measureFrames(ms: number, during: () => void): Promise<FrameSample> {
  const deltas: number[] = []
  let last = performance.now()
  let running = true
  const tick = (now: number) => {
    deltas.push(now - last)
    last = now
    if (running) requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
  const end = performance.now() + ms
  while (performance.now() < end) {
    during()
    await new Promise((resolve) => requestAnimationFrame(() => resolve(null)))
  }
  running = false
  return summarizeFrames(deltas.slice(1))
}

function dispatchStroke(stage: HTMLElement, steps: number): void {
  const box = stage.getBoundingClientRect()
  const startX = box.left + box.width * 0.3
  const startY = box.top + box.height * 0.35
  const fire = (type: string, x: number, y: number) => {
    stage.dispatchEvent(new PointerEvent(type, {
      bubbles: true,
      pointerId: 1,
      pointerType: 'pen',
      pressure: 0.6,
      clientX: x,
      clientY: y,
    }))
  }
  fire('pointerdown', startX, startY)
  for (let i = 1; i <= steps; i += 1) {
    fire('pointermove', startX + i * 3, startY + Math.sin(i / 4) * 18)
  }
  fire('pointerup', startX + steps * 3, startY)
}

export async function runDeviceComparison(stage: HTMLElement | null, label: string): Promise<string> {
  const lines = [
    'Canvas 2.0 device report',
    `page ${label}`,
    `build ${(import.meta.env.VITE_BUILD_SHA || 'development').slice(0, 8)}`,
    `user agent ${navigator.userAgent}`,
    `viewport ${window.innerWidth}x${window.innerHeight} dpr ${window.devicePixelRatio}`,
    'These numbers are from this browser. They are Samsung results only if this page ran on the phone.',
  ]
  for (const count of [100, 500, 1000, 2000]) {
    const strokes = legacyStrokes(count)
    lines.push(`original paint ${count} strokes ${paintOriginal(strokes).toFixed(1)} ms`)
    lines.push(`canvas 2.0 paint ${count} strokes ${paintUpgraded(strokes).toFixed(1)} ms`)
  }
  if (stage) {
    const drawn = await measureFrames(1200, () => dispatchStroke(stage, 8))
    lines.push(
      `scripted draw fps ${drawn.fps.toFixed(1)}`,
      `frames over 20 ms ${(drawn.over20 * 100).toFixed(1)}%`,
      `median frame ${drawn.medianMs.toFixed(1)} ms`,
      `worst frame ${drawn.worstMs.toFixed(1)} ms`,
      `estimated refresh from median frame ${drawn.refreshHz ?? 'unknown'} Hz`,
      `frame count ${drawn.frames}`,
    )
  }
  const memory = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory
  lines.push(memory ? `js heap ${Math.round(memory.usedJSHeapSize / 1048576)} MB` : 'js heap not exposed by this browser')
  return lines.join('\n')
}
