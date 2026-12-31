import { BRUSHES, usesDabs } from './brushes'
import type { StrokeRecord, StrokeStyle } from './types'

/** Raw input: x, y, pressure, tilt. */
export const SAMPLE_STRIDE = 4
/** Drawn geometry: x, y, radius, flow. */
export const MARK_STRIDE = 4

const PRESSURE_FOLLOW = 0.5
const MIN_SAMPLE_DISTANCE = 0.3
const MIN_RADIUS = 0.25
const MIN_DAB_SPACING = 0.75
const FLATTEN_TOLERANCE = 0.1
const MAX_FLATTEN_STEPS = 32

type Vertex = { x: number; y: number; r: number; a: number }

const clamp01 = (value: number) => Math.min(1, Math.max(0, value))

function flattenQuad(out: number[], from: Vertex, cx: number, cy: number, to: Vertex): void {
  const deviation = Math.hypot(from.x - 2 * cx + to.x, from.y - 2 * cy + to.y) / 4
  const steps = Math.min(
    MAX_FLATTEN_STEPS,
    Math.max(1, Math.ceil(Math.sqrt(deviation / FLATTEN_TOLERANCE))),
  )
  for (let i = 1; i <= steps; i += 1) {
    const t = i / steps
    const u = 1 - t
    out.push(
      u * u * from.x + 2 * u * t * cx + t * t * to.x,
      u * u * from.y + 2 * u * t * cy + t * t * to.y,
      from.r + (to.r - from.r) * t,
      from.a + (to.a - from.a) * t,
    )
  }
}

/** Places dabs at even distances along a polyline, continuing across calls. */
class DabWalker {
  private readonly spacing: number
  private last: Vertex
  /** Distance still to travel before the next dab. */
  private left: number

  constructor(spacing: number, start: Vertex, left?: number) {
    this.spacing = spacing
    this.last = start
    this.left = left ?? this.step(start)
  }

  clone(): DabWalker {
    return new DabWalker(this.spacing, this.last, this.left)
  }

  private step(at: Vertex): number {
    return Math.max(MIN_DAB_SPACING, this.spacing * 2 * at.r)
  }

  walk(polyline: number[], out: number[]): void {
    for (let i = 0; i < polyline.length; i += MARK_STRIDE) {
      const from = this.last
      const to = { x: polyline[i]!, y: polyline[i + 1]!, r: polyline[i + 2]!, a: polyline[i + 3]! }
      const length = Math.hypot(to.x - from.x, to.y - from.y)
      let travelled = 0
      while (length - travelled >= this.left) {
        travelled += this.left
        const t = travelled / length
        const dab = {
          x: from.x + (to.x - from.x) * t,
          y: from.y + (to.y - from.y) * t,
          r: from.r + (to.r - from.r) * t,
          a: from.a + (to.a - from.a) * t,
        }
        out.push(dab.x, dab.y, dab.r, dab.a)
        this.left = this.step(dab)
      }
      this.left -= length - travelled
      this.last = to
    }
  }
}

/**
 * Turns raw samples into marks: the points of a variable-width line, or dabs.
 *
 * Emitted marks are never revised, so a live renderer only paints what was added
 * since its last frame. The span between the smoothed line and the pointer is
 * exposed separately through `tail()` and must be redrawn each frame. Replaying
 * the same samples always yields the same marks.
 */
export class StrokeBuilder {
  readonly marks: number[] = []
  readonly samples: number[] = []
  private readonly style: StrokeStyle
  private readonly follow: number
  /** End of the smoothed line emitted so far. */
  private end: Vertex = { x: 0, y: 0, r: 0, a: 0 }
  private walker: DabWalker | null = null
  /** Where the string has pulled the brush. */
  private px = 0
  private py = 0
  private sx = 0
  private sy = 0
  private sp = 0
  private st = 0
  private finished = false

  constructor(style: StrokeStyle) {
    this.style = style
    this.follow = 1 - 0.9 * clamp01(style.smoothing)
  }

  private vertex(x: number, y: number, pressure: number, tilt: number): Vertex {
    const brush = BRUSHES[this.style.brush]
    return {
      x,
      y,
      r: Math.max(MIN_RADIUS, (this.style.size / 2) * brush.radius(pressure, tilt)),
      a: clamp01(brush.dab(pressure, tilt) * this.style.flow),
    }
  }

  push(rawX: number, rawY: number, rawPressure: number, rawTilt = 0): boolean {
    if (this.finished) return false
    // Records keep 32-bit floats, so the live stroke must use the same values.
    const x = Math.fround(rawX)
    const y = Math.fround(rawY)
    const p = Math.fround(clamp01(rawPressure))
    const t = Math.fround(clamp01(rawTilt))
    if (![x, y, p, t].every(Number.isFinite)) return false

    const n = this.samples.length
    if (n === 0) {
      this.samples.push(x, y, p, t)
      this.px = this.sx = x
      this.py = this.sy = y
      this.sp = p
      this.st = t
      this.end = this.vertex(x, y, p, t)
      this.marks.push(this.end.x, this.end.y, this.end.r, this.end.a)
      if (usesDabs(this.style)) {
        this.walker = new DabWalker(BRUSHES[this.style.brush].spacing, this.end)
      }
      return true
    }
    const moved = Math.hypot(x - this.samples[n - 4]!, y - this.samples[n - 3]!)
    if (moved < MIN_SAMPLE_DISTANCE) return false

    this.samples.push(x, y, p, t)
    const slack = Math.hypot(x - this.px, y - this.py)
    if (slack <= this.style.string) return true
    const pull = (slack - this.style.string) / slack
    this.px += (x - this.px) * pull
    this.py += (y - this.py) * pull

    const [prevX, prevY, prevP, prevT] = [this.sx, this.sy, this.sp, this.st]
    this.sx += (this.px - this.sx) * this.follow
    this.sy += (this.py - this.sy) * this.follow
    this.sp += (p - this.sp) * PRESSURE_FOLLOW
    this.st += (t - this.st) * PRESSURE_FOLLOW

    const next = this.vertex(
      (prevX + this.sx) / 2,
      (prevY + this.sy) / 2,
      (prevP + this.sp) / 2,
      (prevT + this.st) / 2,
    )
    if (this.walker) {
      const line: number[] = []
      flattenQuad(line, this.end, prevX, prevY, next)
      this.walker.walk(line, this.marks)
    } else flattenQuad(this.marks, this.end, prevX, prevY, next)
    this.end = next
    return true
  }

  /**
   * Provisional marks from the emitted line to the brush. For a line the first
   * mark repeats the last emitted one, so the two join.
   */
  tail(): number[] {
    if (this.samples.length <= SAMPLE_STRIDE || this.finished) return []
    const { x, y, r, a } = this.end
    const line: number[] = []
    flattenQuad(line, this.end, this.sx, this.sy, this.vertex(this.px, this.py, this.sp, this.st))
    if (!this.walker) return [x, y, r, a, ...line]
    const dabs: number[] = []
    this.walker.clone().walk(line, dabs)
    return dabs
  }

  finish(): void {
    if (this.finished) return
    const tail = this.tail()
    for (let i = this.walker ? 0 : MARK_STRIDE; i < tail.length; i += 1) this.marks.push(tail[i]!)
    this.finished = true
  }
}

export function marksForRecord(record: StrokeRecord): Float32Array {
  const builder = new StrokeBuilder(record)
  const { points } = record
  for (let i = 0; i < points.length; i += SAMPLE_STRIDE) {
    builder.push(points[i]!, points[i + 1]!, points[i + 2]!, points[i + 3]!)
  }
  builder.finish()
  return Float32Array.from(builder.marks)
}
