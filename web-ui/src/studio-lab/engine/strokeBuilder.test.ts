import { describe, expect, it } from 'vitest'
import { polylineForRecord, radiusForPressure, StrokeBuilder } from './strokeBuilder'
import { bucketSegments, tileKey } from './strokeRaster'

function curve(count: number): [number, number, number][] {
  return Array.from({ length: count }, (_, i) => [
    20 + i * 5,
    100 + 40 * Math.sin(i / 3),
    0.3 + (i / count) * 0.5,
  ])
}

describe('StrokeBuilder', () => {
  it('never revises geometry it has already emitted', () => {
    const builder = new StrokeBuilder(12)
    let settled: number[] = []
    for (const [x, y, p] of curve(60)) {
      builder.push(x, y, p)
      builder.tail()
      expect(builder.poly.slice(0, settled.length)).toEqual(settled)
      settled = [...builder.poly]
    }
  })

  it('replays stored samples to exactly the geometry drawn live', () => {
    const builder = new StrokeBuilder(12)
    for (const [x, y, p] of curve(60)) builder.push(x + 1 / 3, y, p)
    builder.finish()
    const replayed = polylineForRecord({
      id: 's',
      tool: 'pen',
      color: '#000',
      size: 12,
      opacity: 1,
      points: Float32Array.from(builder.samples),
    })
    expect(replayed).toEqual(builder.poly)
  })

  it('reaches the real pointer position when the stroke ends', () => {
    const builder = new StrokeBuilder(8)
    for (const [x, y, p] of curve(20)) builder.push(x, y, p)
    const [lastX, lastY] = curve(20)[19]!
    builder.finish()
    expect(builder.poly.at(-3)).toBeCloseTo(lastX, 3)
    expect(builder.poly.at(-2)).toBeCloseTo(lastY, 3)
  })

  it('widens with pressure and keeps the nominal size at neutral pressure', () => {
    expect(radiusForPressure(20, 0.5)).toBe(10)
    expect(radiusForPressure(20, 1)).toBeGreaterThan(radiusForPressure(20, 0.2) * 3)
  })

  it('ignores invalid samples', () => {
    const builder = new StrokeBuilder(8)
    expect(builder.push(Number.NaN, 0, 0.5)).toBe(false)
    builder.push(10, 10, 0.5)
    expect(builder.push(10, Infinity, 0.5)).toBe(false)
    expect(builder.poly).toHaveLength(3)
  })
})

describe('bucketSegments', () => {
  it('lists every tile a segment touches and nothing outside the document', () => {
    const buckets = bucketSegments([-50, 60, 4, 300, 60, 4], 128, 2, 2)
    expect([...buckets.keys()].sort()).toEqual([tileKey(0, 0), tileKey(1, 0)].sort())
  })
})
