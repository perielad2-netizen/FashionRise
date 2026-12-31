import type { Point } from './viewport'

/** Speeds in screen pixels per millisecond. */
const SLOW = 0.15
const FAST = 2.2
const PRESSED = 0.72
const LIGHT = 0.22
/** Screen distance over which pressure follows a change of speed. */
const FOLLOW_DISTANCE = 26
/** Strokes start light and reach their weight within this distance. */
const LEAD_IN = 16

/**
 * Stands in for pressure when drawing with a finger or mouse: slow lines are heavy
 * and quick ones light, as with a real pen. The change follows distance, not time,
 * so it does not depend on how often the device reports positions.
 */
export class FingerDynamics {
  private last: (Point & { time: number }) | null = null
  private pressure = 0.5
  private travelled = 0

  start(point: Point, time: number, response: number): number {
    this.last = { ...point, time }
    this.pressure = 0.5
    this.travelled = 0
    return this.value(response)
  }

  move(point: Point, time: number, response: number): number {
    const last = this.last
    if (!last) return this.start(point, time, response)
    const distance = Math.hypot(point.x - last.x, point.y - last.y)
    const elapsed = time - last.time
    if (distance > 0 && elapsed > 0) {
      const speed = distance / elapsed
      const t = Math.min(1, Math.max(0, (speed - SLOW) / (FAST - SLOW)))
      const target = PRESSED + (LIGHT - PRESSED) * Math.sqrt(t)
      this.pressure += (target - this.pressure) * (1 - Math.exp(-distance / FOLLOW_DISTANCE))
      this.last = { ...point, time }
    }
    this.travelled += distance
    return this.value(response)
  }

  private value(response: number): number {
    const lead = 0.35 + 0.65 * Math.min(1, this.travelled / LEAD_IN)
    return 0.5 + (this.pressure * lead - 0.5) * response
  }
}
