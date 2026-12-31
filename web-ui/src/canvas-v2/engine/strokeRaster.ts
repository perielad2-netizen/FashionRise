import { BRUSHES, usesDabs } from './brushes'
import { MARK_STRIDE } from './strokeBuilder'
import type { Rect, StrokeStyle } from './types'

type PathTarget = Pick<CanvasRenderingContext2D, 'moveTo' | 'arc' | 'closePath'>
export type Marks = ArrayLike<number>

const TAU = Math.PI * 2

function traceCircle(ctx: PathTarget, x: number, y: number, r: number): void {
  ctx.moveTo(x + r, y)
  ctx.arc(x, y, r, 0, TAU)
  ctx.closePath()
}

/**
 * Convex hull of two circles. Every capsule winds the same way, so filling many
 * of them as one nonzero path yields their union with no overlap darkening.
 */
export function traceCapsule(
  ctx: PathTarget,
  x0: number,
  y0: number,
  r0: number,
  x1: number,
  y1: number,
  r1: number,
): void {
  const d = Math.hypot(x1 - x0, y1 - y0)
  if (d <= Math.abs(r0 - r1) + 1e-6) {
    if (r0 >= r1) traceCircle(ctx, x0, y0, r0)
    else traceCircle(ctx, x1, y1, r1)
    return
  }
  const heading = Math.atan2(y1 - y0, x1 - x0)
  const spread = Math.acos((r0 - r1) / d)
  const a = heading + spread
  const b = heading - spread
  ctx.moveTo(x0 + Math.cos(a) * r0, y0 + Math.sin(a) * r0)
  ctx.arc(x0, y0, r0, a, b + TAU)
  ctx.arc(x1, y1, r1, b, a)
  ctx.closePath()
}

/** How far a mark can paint from its centre, with a 1px antialias margin. */
function reachOf(style: StrokeStyle, radius: number): number {
  return radius * (usesDabs(style) ? BRUSHES[style.brush].reach : 1) + 1
}

/** Bounds of marks `from`…; for a line that includes the mark they connect to. */
export function marksBounds(style: StrokeStyle, marks: Marks, from = 0): Rect | null {
  const count = marks.length / MARK_STRIDE
  if (from >= count) return null
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (let i = usesDabs(style) ? from : Math.max(0, from - 1); i < count; i += 1) {
    const x = marks[i * MARK_STRIDE]!
    const y = marks[i * MARK_STRIDE + 1]!
    const r = reachOf(style, marks[i * MARK_STRIDE + 2]!)
    minX = Math.min(minX, x - r)
    minY = Math.min(minY, y - r)
    maxX = Math.max(maxX, x + r)
    maxY = Math.max(maxY, y + r)
  }
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY }
}

const KEY_STRIDE = 4096

export function tileKey(col: number, row: number): number {
  return row * KEY_STRIDE + col
}

export function tileCol(key: number): number {
  return key % KEY_STRIDE
}

export function tileRow(key: number): number {
  return Math.floor(key / KEY_STRIDE)
}

/**
 * Group mark indexes by the tiles they touch, so each tile rasterizes only its
 * own part of a long stroke. Tiles outside the document are dropped.
 */
export function bucketMarks(
  style: StrokeStyle,
  marks: Marks,
  tileSize: number,
  cols: number,
  rows: number,
): Map<number, number[]> {
  const buckets = new Map<number, number[]>()
  const count = marks.length / MARK_STRIDE
  const linked = !usesDabs(style)
  for (let i = 0; i < count; i += 1) {
    const at = i * MARK_STRIDE
    const x1 = marks[at]!
    const y1 = marks[at + 1]!
    const r1 = reachOf(style, marks[at + 2]!)
    const j = linked && i > 0 ? at - MARK_STRIDE : at
    const x0 = marks[j]!
    const y0 = marks[j + 1]!
    const r0 = j === at ? r1 : reachOf(style, marks[j + 2]!)
    const c0 = Math.max(0, Math.floor(Math.min(x0 - r0, x1 - r1) / tileSize))
    const c1 = Math.min(cols - 1, Math.floor(Math.max(x0 + r0, x1 + r1) / tileSize))
    const w0 = Math.max(0, Math.floor(Math.min(y0 - r0, y1 - r1) / tileSize))
    const w1 = Math.min(rows - 1, Math.floor(Math.max(y0 + r0, y1 + r1) / tileSize))
    for (let row = w0; row <= w1; row += 1) {
      for (let col = c0; col <= c1; col += 1) {
        const key = tileKey(col, row)
        const list = buckets.get(key)
        if (list) list.push(i)
        else buckets.set(key, [i])
      }
    }
  }
  return buckets
}
