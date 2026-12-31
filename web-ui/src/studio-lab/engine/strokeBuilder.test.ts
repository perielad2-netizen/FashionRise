import { describe, expect, it } from 'vitest'
import { BRUSHES, defaultStyle } from './brushes'
import { tiltOf } from './inputController'
import { marksForRecord, StrokeBuilder } from './strokeBuilder'
import { bucketMarks, tileKey } from './strokeRaster'
import type { BrushId } from './types'

const INK = { ...defaultStyle('ink', '#000000'), size: 12 }

function curve(count: number): [number, number, number, number][] {
  return Array.from({ length: count }, (_, i) => [
    20 + i * 5,
    100 + 40 * Math.sin(i / 3),
    0.3 + (i / count) * 0.5,
    (i / count) * 0.8,
  ])
}

const brushes = Object.keys(BRUSHES) as BrushId[]

describe('StrokeBuilder', () => {
  it.each(brushes)('never revises %s marks it has already emitted', (brush) => {
    const builder = new StrokeBuilder({ ...defaultStyle(brush, '#000000'), string: 20 })
    let settled: number[] = []
    for (const sample of curve(60)) {
      builder.push(...sample)
      builder.tail()
      expect(builder.marks.slice(0, settled.length)).toEqual(settled)
      settled = [...builder.marks]
    }
  })

  it.each(brushes)('replays stored %s samples to exactly the marks drawn live', (brush) => {
    const style = { ...defaultStyle(brush, '#000000'), string: 7 }
    const builder = new StrokeBuilder(style)
    for (const [x, y, p, t] of curve(60)) builder.push(x + 1 / 3, y, p, t)
    builder.finish()
    const points = Float32Array.from(builder.samples)
    const replayed = marksForRecord({ ...style, kind: 'stroke', id: 's', points })
    expect(replayed).toEqual(Float32Array.from(builder.marks))
  })

  it('reaches the real pointer position when the stroke ends', () => {
    const builder = new StrokeBuilder(INK)
    for (const sample of curve(20)) builder.push(...sample)
    const [lastX, lastY] = curve(20)[19]!
    builder.finish()
    expect(builder.marks.at(-4)).toBeCloseTo(lastX, 3)
    expect(builder.marks.at(-3)).toBeCloseTo(lastY, 3)
  })

  it('removes jitter with stabilization and trails the pointer by the string', () => {
    const wobble = (string: number) => {
      const builder = new StrokeBuilder({ ...INK, string })
      for (let i = 0; i < 80; i += 1) builder.push(i * 4, 100 + (i % 2 ? 6 : -6), 0.5)
      builder.finish()
      const ys = builder.marks.filter((_, i) => i % 4 === 1).slice(40)
      return { spread: Math.max(...ys) - Math.min(...ys), endX: builder.marks.at(-4)! }
    }
    expect(wobble(40).spread).toBeLessThan(wobble(0).spread / 2)
    expect(wobble(40).endX).toBeLessThan(79 * 4 - 30)
  })

  it('smooths more when asked to', () => {
    const roughness = (smoothing: number) => {
      const builder = new StrokeBuilder({ ...INK, smoothing })
      for (let i = 0; i < 60; i += 1) builder.push(i * 8, i % 2 ? 6 : -6, 0.5)
      const ys = builder.marks.filter((_, i) => i % 4 === 1).slice(60)
      return Math.max(...ys) - Math.min(...ys)
    }
    expect(roughness(0.9)).toBeLessThan(roughness(0.1) / 2)
  })

  it('spaces dabs evenly however fast the pointer moved', () => {
    const count = (step: number) => {
      const builder = new StrokeBuilder({ ...defaultStyle('airbrush', '#000000'), smoothing: 0 })
      for (let x = 0; x <= 1200; x += step) builder.push(x, 50, 0.5)
      builder.finish()
      return builder.marks.length / 4
    }
    expect(Math.abs(count(5) - count(100))).toBeLessThanOrEqual(1)
  })

  it('ignores invalid samples', () => {
    const builder = new StrokeBuilder(INK)
    expect(builder.push(Number.NaN, 0, 0.5)).toBe(false)
    builder.push(10, 10, 0.5)
    expect(builder.push(10, Infinity, 0.5)).toBe(false)
    expect(builder.marks).toHaveLength(4)
  })
})

describe('brushes', () => {
  it('uses pressure for ink width and tilt for pencil width', () => {
    const { ink, pencil, fineliner } = BRUSHES
    expect(ink.radius(0.5, 0)).toBe(1)
    expect(ink.radius(1, 0)).toBeGreaterThan(ink.radius(0.2, 0) * 3)
    expect(pencil.radius(0.5, 1)).toBeGreaterThan(pencil.radius(0.5, 0) * 3)
    expect(fineliner.radius(1, 0) / fineliner.radius(0, 0)).toBeLessThan(1.1)
  })

  it('treats a normally held pen as upright', () => {
    expect(tiltOf({ tiltX: 20, tiltY: 20 })).toBe(0)
    expect(tiltOf({ tiltX: 75, tiltY: 0 })).toBe(1)
    expect(tiltOf({ altitudeAngle: Math.PI / 12, tiltX: 0, tiltY: 0 })).toBe(1)
    expect(tiltOf({ altitudeAngle: Math.PI / 3, tiltX: 0, tiltY: 0 })).toBe(0)
  })
})

describe('bucketMarks', () => {
  it('lists every tile a line touches and nothing outside the document', () => {
    const buckets = bucketMarks(INK, [-50, 60, 4, 1, 300, 60, 4, 1], 128, 2, 2)
    expect([...buckets.keys()].sort()).toEqual([tileKey(0, 0), tileKey(1, 0)].sort())
  })
})
