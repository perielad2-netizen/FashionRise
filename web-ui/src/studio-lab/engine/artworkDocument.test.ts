import { describe, expect, it } from 'vitest'
import { ArtworkDocument } from './artworkDocument'
import { StrokeBuilder } from './strokeBuilder'
import { createStressStrokes } from './stressScene'
import { createTestCanvas, largestDifference, layerPixels, rgbaAt } from './testCanvas'
import type { StrokeStyle } from './types'

const PEN: StrokeStyle = { tool: 'pen', color: '#ff0000', size: 20, opacity: 1 }
const ERASER: StrokeStyle = { ...PEN, tool: 'eraser', size: 30 }

function makeDocument(historyBytes?: number): ArtworkDocument {
  return new ArtworkDocument({
    width: 300,
    height: 260,
    tileSize: 64,
    historyBytes,
    createCanvas: createTestCanvas,
  })
}

function draw(doc: ArtworkDocument, style: StrokeStyle, points: [number, number][]): void {
  const builder = new StrokeBuilder(style.size)
  for (const [x, y] of points) builder.push(x, y, 0.5)
  builder.finish()
  doc.commitStroke(style, builder.samples, builder.poly)
}

const line = (y: number): [number, number][] =>
  Array.from({ length: 25 }, (_, i) => [20 + i * 10, y])

describe('ArtworkDocument', () => {
  it('paints strokes continuously across tile edges', () => {
    const doc = makeDocument()
    draw(doc, PEN, line(64))
    const data = layerPixels(doc)
    for (let x = 30; x < 250; x += 1) expect(rgbaAt(data, 300, x, 64)).toEqual([255, 0, 0, 255])
  })

  it('does not darken a translucent stroke where it crosses itself', () => {
    const doc = makeDocument()
    draw(doc, { ...PEN, opacity: 0.5 }, [...line(100), ...line(100).reverse()])
    expect(rgbaAt(layerPixels(doc), 300, 150, 100)[3]).toBeCloseTo(128, -1)
  })

  it('erases only the active layer', () => {
    const doc = makeDocument()
    const bottom = doc.activeLayer
    draw(doc, PEN, line(100))
    doc.addLayer()
    draw(doc, PEN, line(100))
    draw(doc, ERASER, [
      [150, 60],
      [150, 100],
      [150, 140],
    ])
    expect(rgbaAt(layerPixels(doc), 300, 150, 100)[3]).toBe(0)
    expect(rgbaAt(layerPixels(doc, bottom), 300, 150, 100)[3]).toBe(255)
  })

  it('adds no undo step when nothing changed', () => {
    const doc = makeDocument()
    draw(doc, ERASER, line(100))
    draw(doc, PEN, [
      [-400, -400],
      [-390, -400],
    ])
    expect(doc.canUndo).toBe(false)
    expect(doc.strokeCount).toBe(0)
  })

  it.each([
    ['from tile snapshots', undefined],
    ['from vectors after snapshots were evicted', 0],
  ])('undoes and redoes pixel-exactly %s', (_, historyBytes) => {
    const doc = makeDocument(historyBytes)
    const states = [layerPixels(doc)]
    const styles = [PEN, { ...PEN, color: '#0000ff', opacity: 0.4 }, ERASER, PEN]
    styles.forEach((style, i) => {
      draw(doc, style, line(60 + i * 12))
      states.push(layerPixels(doc))
    })
    if (historyBytes === 0) expect(doc.historyByteSize()).toBe(0)

    for (let i = styles.length - 1; i >= 0; i -= 1) {
      doc.undo()
      expect(largestDifference(layerPixels(doc), states[i]!)).toBe(0)
    }
    for (let i = 1; i <= styles.length; i += 1) {
      doc.redo()
      expect(largestDifference(layerPixels(doc), states[i]!)).toBe(0)
    }
    expect(doc.undo()).not.toBeNull()
  })

  it('stays pixel-exact through random edits under a tight history budget', () => {
    const doc = makeDocument(64 * 64 * 4 * 6)
    const strokes = createStressStrokes(30, doc, 3)
    const states = [layerPixels(doc)]
    for (const s of strokes) {
      const builder = new StrokeBuilder(s.size * 6)
      for (let i = 0; i < s.points.length; i += 3) {
        builder.push(s.points[i]!, s.points[i + 1]!, s.points[i + 2]!)
      }
      builder.finish()
      const before = doc.strokeCount
      doc.commitStroke({ ...s, size: s.size * 6 }, builder.samples, builder.poly)
      if (doc.strokeCount > before) states.push(layerPixels(doc))
      if (states.length % 4 === 0) {
        doc.undo()
        states.pop()
        expect(largestDifference(layerPixels(doc), states.at(-1)!)).toBe(0)
      }
    }
    while (doc.canUndo) {
      doc.undo()
      states.pop()
      expect(largestDifference(layerPixels(doc), states.at(-1)!)).toBe(0)
    }
    expect(doc.layerByteSize()).toBe(0)
  })

  it('keeps every canvas it retains inside the reported budget', () => {
    const tileBytes = 64 * 64 * 4
    const budget = tileBytes * 10
    const created: HTMLCanvasElement[] = []
    const doc = new ArtworkDocument({
      width: 300,
      height: 260,
      tileSize: 64,
      historyBytes: budget,
      createCanvas: (w, h) => {
        const canvas = createTestCanvas(w, h)
        created.push(canvas)
        return canvas
      },
    })
    const check = () => {
      const retained = created.filter((c) => c.width > 0).length * tileBytes
      expect(retained).toBe(doc.layerByteSize() + doc.historyByteSize() + doc.pooledByteSize())
    }
    for (let i = 0; i < 40; i += 1) {
      if (i % 9 === 4) doc.addLayer()
      draw(doc, i % 6 === 5 ? ERASER : PEN, line(40 + (i % 10) * 18))
      expect(doc.historyByteSize()).toBeLessThanOrEqual(budget)
      check()
      if (i % 5 === 3) {
        for (let n = 0; n < 4; n += 1) doc.undo()
        check()
        for (let n = 0; n < 2; n += 1) doc.redo()
        check()
      }
      if (i % 9 === 8) doc.deleteLayer(doc.activeLayerId)
    }
    while (doc.undo()) check()
    while (doc.redo()) check()
    doc.dispose()
    expect(created.every((c) => c.width === 0)).toBe(true)
  })

  it('leaves the layer untouched when memory runs out partway through a stroke', () => {
    let remaining = Infinity
    const doc = new ArtworkDocument({
      width: 300,
      height: 260,
      tileSize: 64,
      createCanvas: (w, h) => {
        if ((remaining -= 1) < 0) throw new Error('out of memory')
        return createTestCanvas(w, h)
      },
    })
    draw(doc, PEN, line(60))
    const before = layerPixels(doc)
    remaining = 2
    expect(() => draw(doc, { ...PEN, color: '#0000ff' }, line(60))).toThrow('out of memory')
    expect(largestDifference(layerPixels(doc), before)).toBe(0)
    expect(doc.strokeCount).toBe(1)
    expect(doc.pooledByteSize()).toBe(2 * 64 * 64 * 4)
    doc.undo()
    expect(doc.layerByteSize()).toBe(0)
  })

  it('refuses strokes past the layer memory limit but still allows edits in place', () => {
    const doc = new ArtworkDocument({
      width: 300,
      height: 260,
      tileSize: 64,
      layerBytes: 64 * 64 * 4 * 5,
      createCanvas: createTestCanvas,
    })
    draw(doc, PEN, line(32))
    expect(() => draw(doc, PEN, line(160))).toThrow(/memory limit/)
    draw(doc, ERASER, line(32))
    expect(doc.strokeCount).toBe(2)
  })

  it.each([undefined, 0])('restores deleted, moved and cleared layers (budget %s)', (budget) => {
    const doc = makeDocument(budget)
    const first = doc.activeLayer
    draw(doc, PEN, line(80))
    const art = layerPixels(doc)
    const second = doc.addLayer()!
    draw(doc, PEN, line(180))
    doc.moveLayer(first.id, 1)
    expect(doc.layers.map((l) => l.id)).toEqual([second.id, first.id])
    doc.deleteLayer(first.id)
    expect(doc.layers).toHaveLength(1)
    doc.undo()
    expect(largestDifference(layerPixels(doc, first), art)).toBe(0)
    doc.undo()
    expect(doc.layers.map((l) => l.id)).toEqual([first.id, second.id])

    doc.clearLayer(first.id)
    expect(first.strokes).toHaveLength(0)
    doc.undo()
    expect(largestDifference(layerPixels(doc, first), art)).toBe(0)
  })

  it('keeps at least one layer', () => {
    const doc = makeDocument()
    expect(doc.deleteLayer(doc.activeLayerId)).toBe(false)
  })

  it('stores only painted tiles', () => {
    const doc = new ArtworkDocument({ width: 4096, height: 5461, createCanvas: createTestCanvas })
    draw(doc, PEN, line(100))
    expect(doc.layerByteSize()).toBeLessThan((4096 * 5461 * 4) / 100)
  })

  it('rejects unsupported sizes', () => {
    expect(() => new ArtworkDocument({ width: 20000, height: 100 })).toThrow(/Unsupported/)
  })
})
