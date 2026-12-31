import { describe, expect, it } from 'vitest'
import { finePoint, recognize } from './precision'
import { rotate } from './viewport'

describe('Precision pen', () => {
  it('scales travel around the first contact without accumulating rounding errors', () => {
    const a = { x: 41, y: 75 }
    expect(finePoint(a, a)).toEqual(a)
    expect(finePoint(a, { x: 106, y: 50 })).toEqual({ x: 54, y: 70 })
  })

  it('straightens a wobbly line and leaves a bend alone', () => {
    const path = [{ x: 0, y: 0 }, { x: 20, y: 2 }, { x: 40, y: 0 }]
    expect(recognize(path, 14)).toEqual([path[0], path[2]])
    path[1].y = 14
    expect(recognize(path, 14)).toBeNull()
  })

  it('accepts a small rough button only at sufficient scale and rejects multiple loops', () => {
    const circle = Array.from({ length: 26 }, (_, i) => rotate({ x: 5 + 0.22 * (i % 3), y: 0 }, i * Math.PI / 12.5))
    expect(recognize(circle, 3)).toHaveLength(65)
    expect(recognize(circle, 14)).toBeNull()
    expect(recognize([...circle, ...circle], 3)).toBeNull()
  })

  it('keeps a turned pocket at its drawn angle', () => {
    const path = [[0,0],[20,0],[40,0],[40,12],[40,24],[20,24],[0,24],[0,12],[0,0]]
      .map(([x,y]) => rotate({ x, y }, Math.PI / 6))
    const rect = recognize(path, 14)!
    expect(rect).toHaveLength(5)
    expect(rect[0]).toEqual(rect[4])
    expect(rect[1].x).toBeCloseTo(path[2].x)
  })
})
