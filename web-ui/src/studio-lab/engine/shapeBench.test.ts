import { describe, expect, it } from 'vitest'
import { ArtworkDocument, boundsOfItems } from './artworkDocument'
import { hitShape } from './shapeDraw'
import { DEFAULT_SHAPE_STYLE, makeButtonRow, shapeFromDrag } from './shapeModel'
import { createTestCanvas } from './testCanvas'

function page(width: number, height: number) {
  return new ArtworkDocument({ width, height, createCanvas: createTestCanvas })
}

function circles(count: number, width: number, height: number) {
  const cols = Math.ceil(Math.sqrt(count))
  return Array.from({ length: count }, (_, i) => {
    const x = 20 + (i % cols) * ((width - 40) / cols)
    const y = 20 + Math.floor(i / cols) * ((height - 40) / cols)
    return shapeFromDrag('circle', { x, y }, { x: x + 24, y: y + 24 }, DEFAULT_SHAPE_STYLE)
  })
}

describe('shape benchmarks on this machine', () => {
  it.each([
    [100, 2048, 2732],
    [500, 2048, 2732],
    [1000, 2048, 2732],
    [200, 4096, 5461],
  ])('places and hits %s shapes on %s×%s', (count, width, height) => {
    const doc = page(width, height)
    const shapes = circles(count, width, height)
    const started = performance.now()
    expect(doc.replaceItems(doc.activeLayer.id, shapes, { x: 0, y: 0, w: width, h: height })).toBe(true)
    const placeMs = performance.now() - started
    const hitStart = performance.now()
    let hits = 0
    for (const shape of shapes) if (hitShape(shape, shape.x + 8, shape.y + 8, 2)) hits += 1
    const hitMs = performance.now() - hitStart
    const moved = shapes.map((shape) => ({ ...shape, x: shape.x + 4, points: [...shape.points], handles: [...shape.handles] }))
    const moveStart = performance.now()
    doc.replaceItems(doc.activeLayer.id, moved, boundsOfItems([...shapes, ...moved]))
    const moveMs = performance.now() - moveStart
    console.log(
      `shapes ${count} ${width}x${height}: place ${placeMs.toFixed(1)} ms, hit ${hitMs.toFixed(1)} ms, move ${moveMs.toFixed(1)} ms`,
    )
    expect(hits).toBe(count)
    expect(placeMs).toBeLessThan(8000)
  })

  it('places a button row', () => {
    const doc = page(2048, 2732)
    const row = makeButtonRow({ x: 200, y: 300 }, { x: 800, y: 520 }, 8, 20, 'fourHole', DEFAULT_SHAPE_STYLE, 30, true, null)
    const started = performance.now()
    doc.replaceItems(doc.activeLayer.id, [row], { x: 0, y: 0, w: 2048, h: 2732 })
    console.log(`button row: ${(performance.now() - started).toFixed(1)} ms`)
    expect(doc.activeLayer.items).toHaveLength(1)
  })
})
