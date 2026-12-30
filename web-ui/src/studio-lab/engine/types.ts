export type LabTool = 'pen' | 'eraser'

export type StrokeStyle = {
  tool: LabTool
  color: string
  /** Nominal diameter in document pixels at pressure 0.5. */
  size: number
  /** 0–1. For the eraser this is the erase strength. */
  opacity: number
}

/** Vector source of truth for one stroke; tiles can always be rebuilt from it. */
export type StrokeRecord = StrokeStyle & {
  id: string
  /** Raw input samples in document space: x, y, pressure, … */
  points: Float32Array
}

export type Rect = { x: number; y: number; w: number; h: number }

/** Maps document pixels to device pixels: device = doc * scale + t. */
export type LabView = { scale: number; tx: number; ty: number }

export type CanvasFactory = (width: number, height: number) => HTMLCanvasElement

export const createDomCanvas: CanvasFactory = (width, height) => {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas
}

export function context2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas 2D is unavailable')
  return ctx
}

export function unionRect(a: Rect | null, b: Rect | null): Rect | null {
  if (!a) return b
  if (!b) return a
  const x = Math.min(a.x, b.x)
  const y = Math.min(a.y, b.y)
  return {
    x,
    y,
    w: Math.max(a.x + a.w, b.x + b.w) - x,
    h: Math.max(a.y + a.h, b.y + b.h) - y,
  }
}

export function intersectRect(a: Rect, b: Rect): Rect | null {
  const x = Math.max(a.x, b.x)
  const y = Math.max(a.y, b.y)
  const w = Math.min(a.x + a.w, b.x + b.w) - x
  const h = Math.min(a.y + a.h, b.y + b.h) - y
  return w > 0 && h > 0 ? { x, y, w, h } : null
}
