import type { Rect } from './types'

type PathTarget = Pick<CanvasRenderingContext2D, 'moveTo' | 'arc' | 'closePath'>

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
function traceCapsule(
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

/** Trace the capsule that ends at polyline point `index` (index 0 is the start dot). */
export function traceSegment(ctx: PathTarget, poly: number[], index: number): void {
  const i = index * 3
  if (index === 0) {
    traceCircle(ctx, poly[0]!, poly[1]!, poly[2]!)
    return
  }
  traceCapsule(ctx, poly[i - 3]!, poly[i - 2]!, poly[i - 1]!, poly[i]!, poly[i + 1]!, poly[i + 2]!)
}

/** Fill polyline points `from`… as one path using the context's current style. */
export function fillPolyline(ctx: CanvasRenderingContext2D, poly: number[], from = 0): void {
  const count = poly.length / 3
  if (from >= count) return
  ctx.beginPath()
  for (let i = from; i < count; i += 1) traceSegment(ctx, poly, i)
  ctx.fill()
}

/** Bounds of the segments ending at points `from`…, including a 1px antialias margin. */
export function polylineBounds(poly: number[], from = 0): Rect | null {
  const count = poly.length / 3
  if (from >= count) return null
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (let i = Math.max(0, from - 1); i < count; i += 1) {
    const x = poly[i * 3]!
    const y = poly[i * 3 + 1]!
    const r = poly[i * 3 + 2]! + 1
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
 * Group segment indexes by the tiles they touch, so each tile rasterizes only
 * its own part of a long stroke. Tiles outside the document are dropped.
 */
export function bucketSegments(
  poly: number[],
  tileSize: number,
  cols: number,
  rows: number,
  only?: ReadonlySet<number>,
): Map<number, number[]> {
  const buckets = new Map<number, number[]>()
  const count = poly.length / 3
  for (let i = 0; i < count; i += 1) {
    const j = i === 0 ? 0 : i - 1
    const x0 = poly[j * 3]!
    const y0 = poly[j * 3 + 1]!
    const r0 = poly[j * 3 + 2]! + 1
    const x1 = poly[i * 3]!
    const y1 = poly[i * 3 + 1]!
    const r1 = poly[i * 3 + 2]! + 1
    const c0 = Math.max(0, Math.floor(Math.min(x0 - r0, x1 - r1) / tileSize))
    const c1 = Math.min(cols - 1, Math.floor(Math.max(x0 + r0, x1 + r1) / tileSize))
    const w0 = Math.max(0, Math.floor(Math.min(y0 - r0, y1 - r1) / tileSize))
    const w1 = Math.min(rows - 1, Math.floor(Math.max(y0 + r0, y1 + r1) / tileSize))
    for (let row = w0; row <= w1; row += 1) {
      for (let col = c0; col <= c1; col += 1) {
        const key = tileKey(col, row)
        if (only && !only.has(key)) continue
        const list = buckets.get(key)
        if (list) list.push(i)
        else buckets.set(key, [i])
      }
    }
  }
  return buckets
}
