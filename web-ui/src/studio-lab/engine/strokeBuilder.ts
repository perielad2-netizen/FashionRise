import type { StrokeRecord } from './types'

/** Share of each new sample blended into the smoothed position. Lower is steadier. */
const POSITION_FOLLOW = 0.6
const PRESSURE_FOLLOW = 0.5
/** Width swing at full pressure: 0.8 gives 0.2×–1.8× of the nominal size. */
const PRESSURE_THINNING = 0.8
const MIN_SAMPLE_DISTANCE = 0.3
const FLATTEN_TOLERANCE = 0.1
const MAX_FLATTEN_STEPS = 32

export function radiusForPressure(size: number, pressure: number): number {
  const p = Math.min(1, Math.max(0, pressure))
  return Math.max(0.25, (size / 2) * (1 + PRESSURE_THINNING * (2 * p - 1)))
}

function flattenQuad(
  out: number[],
  x0: number,
  y0: number,
  r0: number,
  cx: number,
  cy: number,
  x1: number,
  y1: number,
  r1: number,
): void {
  const deviation = Math.hypot(x0 - 2 * cx + x1, y0 - 2 * cy + y1) / 4
  const steps = Math.min(
    MAX_FLATTEN_STEPS,
    Math.max(1, Math.ceil(Math.sqrt(deviation / FLATTEN_TOLERANCE))),
  )
  for (let i = 1; i <= steps; i += 1) {
    const t = i / steps
    const u = 1 - t
    out.push(
      u * u * x0 + 2 * u * t * cx + t * t * x1,
      u * u * y0 + 2 * u * t * cy + t * t * y1,
      r0 + (r1 - r0) * t,
    )
  }
}

/**
 * Turns raw samples into a smoothed variable-width polyline (x, y, radius, …).
 *
 * Emitted geometry is never revised, so a live renderer only paints what was
 * added since its last frame. The span between the smoothed line and the real
 * pointer is exposed separately through `tail()` and must be redrawn each frame.
 * Replaying the same samples always yields the same polyline.
 */
export class StrokeBuilder {
  readonly poly: number[] = []
  readonly samples: number[] = []
  private readonly size: number
  private sx = 0
  private sy = 0
  private sp = 0.5
  private finished = false

  constructor(size: number) {
    this.size = size
  }

  push(rawX: number, rawY: number, rawPressure: number): boolean {
    if (this.finished) return false
    const x = Math.fround(rawX)
    const y = Math.fround(rawY)
    const p = Math.fround(rawPressure)
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(p)) return false

    const n = this.samples.length
    if (n === 0) {
      this.samples.push(x, y, p)
      this.sx = x
      this.sy = y
      this.sp = p
      this.poly.push(x, y, radiusForPressure(this.size, p))
      return true
    }
    if (Math.hypot(x - this.samples[n - 3]!, y - this.samples[n - 2]!) < MIN_SAMPLE_DISTANCE) {
      return false
    }

    this.samples.push(x, y, p)
    const prevX = this.sx
    const prevY = this.sy
    const prevP = this.sp
    this.sx += (x - this.sx) * POSITION_FOLLOW
    this.sy += (y - this.sy) * POSITION_FOLLOW
    this.sp += (p - this.sp) * PRESSURE_FOLLOW

    const k = this.poly.length
    flattenQuad(
      this.poly,
      this.poly[k - 3]!,
      this.poly[k - 2]!,
      this.poly[k - 1]!,
      prevX,
      prevY,
      (prevX + this.sx) / 2,
      (prevY + this.sy) / 2,
      radiusForPressure(this.size, (prevP + this.sp) / 2),
    )
    return true
  }

  /** Provisional geometry from the last emitted point to the actual pointer. */
  tail(): number[] {
    const k = this.poly.length
    const n = this.samples.length
    if (n <= 3 || this.finished) return []
    const x0 = this.poly[k - 3]!
    const y0 = this.poly[k - 2]!
    const r0 = this.poly[k - 1]!
    const out = [x0, y0, r0]
    flattenQuad(
      out,
      x0,
      y0,
      r0,
      this.sx,
      this.sy,
      this.samples[n - 3]!,
      this.samples[n - 2]!,
      radiusForPressure(this.size, this.sp),
    )
    return out
  }

  finish(): void {
    if (this.finished) return
    const tail = this.tail()
    for (let i = 3; i < tail.length; i += 1) this.poly.push(tail[i]!)
    this.finished = true
  }
}

export function polylineForRecord(record: StrokeRecord): number[] {
  const builder = new StrokeBuilder(record.size)
  const { points } = record
  for (let i = 0; i < points.length; i += 3) {
    builder.push(points[i]!, points[i + 1]!, points[i + 2]!)
  }
  builder.finish()
  return builder.poly
}
