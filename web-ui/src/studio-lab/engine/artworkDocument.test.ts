import { describe, expect, it } from 'vitest'
import { ArtworkDocument } from './artworkDocument'
import { BRUSHES, defaultStyle } from './brushes'
import { StrokeBuilder } from './strokeBuilder'
import { createStressStrokes, seededRandom } from './stressScene'
import { LayerCompositor } from './layerCompositor'
import { createTestCanvas, largestDifference, layerPixels, pixels, rgbaAt } from './testCanvas'
import { runToEnd } from './tilePainter'
import { context2d, type BlendMode, type StrokeStyle } from './types'

const PEN: StrokeStyle = { ...defaultStyle('ink', '#ff0000'), size: 20 }
const ERASER: StrokeStyle = { ...PEN, brush: 'eraser', size: 30 }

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
  const builder = new StrokeBuilder(style)
  for (const [x, y] of points) builder.push(x, y, 0.5)
  builder.finish()
  doc.commitStroke(style, builder.samples, builder.marks)
}

const PAGE = { x: 0, y: 0, w: 300, h: 260 }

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
      const style = { ...s, size: s.size * 6 }
      const builder = new StrokeBuilder(style)
      for (let i = 0; i < s.points.length; i += 4) {
        builder.push(s.points[i]!, s.points[i + 1]!, s.points[i + 2]!)
      }
      builder.finish()
      const before = doc.strokeCount
      doc.commitStroke(style, builder.samples, builder.marks)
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
    expect(first.items).toHaveLength(0)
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

describe('brushes in a document', () => {
  it.each(Object.values(BRUSHES).map((b) => b.id))('rebuilds %s strokes pixel-exactly from vectors', (brush) => {
    const doc = makeDocument(0)
    draw(doc, { ...PEN, size: 60 }, line(100))
    const style = {
      ...defaultStyle(brush, '#224488'),
      size: 24,
      ...(brush === 'eraser' ? { hardness: 0.3 } : {}),
    }
    draw(doc, style, line(90))
    draw(doc, { ...style, opacity: 0.5 }, line(110))
    const painted = layerPixels(doc)
    draw(doc, PEN, line(100))
    doc.undo()
    expect(largestDifference(layerPixels(doc), painted)).toBe(0)
    doc.dropPixels()
    doc.undo()
    doc.redo()
    expect(largestDifference(layerPixels(doc), painted)).toBe(0)
  })

  it('limits a building-up stroke to its opacity, and lets the next one go darker', () => {
    const doc = makeDocument()
    const style = { ...defaultStyle('airbrush', '#000000'), size: 60, flow: 1, opacity: 0.5 }
    const back = [...line(100), ...line(100).reverse(), ...line(100), ...line(100).reverse()]
    draw(doc, style, back)
    const once = rgbaAt(layerPixels(doc), 300, 150, 100)[3]!
    expect(once).toBeGreaterThan(110)
    expect(once).toBeLessThanOrEqual(130)
    draw(doc, style, back)
    expect(rgbaAt(layerPixels(doc), 300, 150, 100)[3]).toBeGreaterThan(once + 40)
  })

  it('has an effect at every low airbrush flow', () => {
    const strength = [0.02, 0.05, 0.1, 0.2, 0.3, 0.4].map((flow) => {
      const doc = makeDocument()
      draw(doc, { ...defaultStyle('airbrush', '#000000'), size: 60, flow }, line(100))
      return layerPixels(doc).reduce((sum, v) => sum + v, 0)
    })
    expect(strength).toEqual([...strength].sort((a, b) => a - b))
    expect(new Set(strength).size).toBe(strength.length)
  })

  it('darkens where two marker strokes overlap but not within one', () => {
    const doc = makeDocument()
    const style = { ...defaultStyle('marker', '#cc6688'), size: 40 }
    draw(doc, style, [...line(100), ...line(100).reverse()])
    const once = rgbaAt(layerPixels(doc), 300, 150, 100)
    draw(doc, style, line(100))
    const twice = rgbaAt(layerPixels(doc), 300, 150, 100)
    expect(once[3]).toBeLessThan(170)
    expect(twice[3]).toBeGreaterThan(once[3]! + 30)
  })
})

describe('layers', () => {
  function twoLayers() {
    const doc = makeDocument()
    draw(doc, PEN, line(100))
    const lower = doc.activeLayer
    const upper = doc.addLayer()!
    draw(doc, { ...PEN, color: '#0000ff', size: 40 }, line(110))
    draw(doc, ERASER, line(130))
    return { doc, lower, upper }
  }

  it('undoes and redoes one layer without touching newer work on another', () => {
    const { doc, lower, upper } = twoLayers()
    const art = layerPixels(doc, upper)
    doc.activeLayerId = lower.id
    draw(doc, PEN, line(40))
    doc.activeLayerId = upper.id
    doc.undoLayer()
    doc.undoLayer()
    expect(upper.items).toHaveLength(0)
    expect(lower.items).toHaveLength(2)
    expect(doc.canUndoLayer).toBe(false)
    expect(doc.canUndo).toBe(true)
    // Drawing elsewhere keeps this layer's redo steps.
    doc.activeLayerId = lower.id
    draw(doc, PEN, line(20))
    doc.activeLayerId = upper.id
    doc.redoLayer()
    doc.redoLayer()
    expect(doc.canRedoLayer).toBe(false)
    expect(largestDifference(layerPixels(doc, upper), art)).toBe(0)
  })

  it('survives a long random mix of edits, layer undo and full undo', () => {
    const doc = makeDocument(64 * 64 * 4 * 8)
    const random = seededRandom(5)
    const pick = <T,>(list: T[]) => list[Math.floor(random() * list.length)]!
    for (let i = 0; i < 260; i += 1) {
      const layer = pick(doc.layers)
      const action = random()
      if (action < 0.45) {
        doc.activeLayerId = layer.id
        draw(doc, pick([PEN, ERASER, { ...PEN, opacity: 0.4 }]), line(20 + random() * 220))
      } else if (action < 0.52) doc.addLayer()
      else if (action < 0.56) doc.duplicateLayer(layer.id)
      else if (action < 0.6) doc.mergeDown(layer.id)
      else if (action < 0.63) doc.deleteLayer(layer.id)
      else if (action < 0.66) doc.clearLayer(layer.id)
      else if (action < 0.7) doc.moveLayer(layer.id, pick([1, -1]))
      else if (action < 0.74) doc.updateLayer(layer.id, { opacity: random(), clipped: random() < 0.5 })
      else if (action < 0.78) doc.reduceDetail(null, 0, 20)
      else {
        doc.activeLayerId = layer.id
        pick([() => doc.undoLayer(), () => doc.redoLayer(), () => doc.undo(), () => doc.redo()])()
      }
      expect(doc.layers).toContain(doc.activeLayer)
    }
    const check = () => {
      doc.sharpenArea(PAGE)
      const shown = doc.layers.map((l) => layerPixels(doc, l))
      const fresh = new ArtworkDocument({ width: 300, height: 260, tileSize: 64, createCanvas: createTestCanvas })
      fresh.loadLayers(doc.layers, doc.activeLayerId)
      fresh.sharpenArea(PAGE)
      fresh.layers.forEach((l, i) => {
        expect(largestDifference(layerPixels(fresh, l), shown[i]!)).toBe(0)
      })
    }
    check()
    while (doc.undo());
    check()
    expect(doc.strokeCount).toBe(0)
    while (doc.redo());
    check()
  })

  it('counts painting over a duplicate towards the memory limit', () => {
    const doc = new ArtworkDocument({
      ...{ width: 300, height: 260, tileSize: 64, createCanvas: createTestCanvas },
      layerBytes: 64 * 64 * 4 * 8,
    })
    draw(doc, PEN, line(32))
    doc.duplicateLayer(doc.activeLayerId)
    expect(() => draw(doc, PEN, line(32))).toThrow(/memory limit/)
  })

  it('leaves history as it was when a step runs out of memory', () => {
    const doc = new ArtworkDocument({
      ...{ width: 300, height: 260, tileSize: 64, createCanvas: createTestCanvas },
      ...{ historyBytes: 0, layerBytes: 64 * 64 * 4 * 10 },
    })
    const first = doc.activeLayer
    const second = doc.addLayer()!
    doc.activeLayerId = first.id
    draw(doc, PEN, line(32))
    draw(doc, PEN, line(96))
    doc.undo()
    doc.activeLayerId = second.id
    draw(doc, PEN, line(160))
    doc.activeLayerId = first.id
    expect(() => doc.redoLayer()).toThrow(/memory limit/)
    expect(doc.canRedoLayer).toBe(true)
    expect(first.items).toHaveLength(1)
  })

  it('keeps clipped paint visible when a layer is added under it', () => {
    const { doc, lower, upper } = twoLayers()
    doc.updateLayer(upper.id, { clipped: true })
    doc.activeLayerId = lower.id
    expect(doc.addLayer()!.clipped).toBe(true)
    doc.activeLayerId = upper.id
    expect(doc.addLayer()!.clipped).toBe(false)
  })

  it('refuses merges that would change the picture', () => {
    const { doc, lower, upper } = twoLayers()
    const top = doc.addLayer()!
    doc.updateLayer(top.id, { clipped: true })
    expect(doc.mergeProblem(upper.id)).toMatch(/clipped to this one/)
    doc.updateLayer(top.id, { clipped: false })
    doc.updateLayer(lower.id, { blend: 'multiply' })
    expect(doc.mergeProblem(upper.id)).toMatch(/blends with the page/)
    doc.updateLayer(upper.id, { blend: 'multiply' })
    expect(doc.mergeProblem(upper.id)).toBeNull()
  })

  it('keeps clipping when merging into a bottom layer that is marked clipped itself', () => {
    const { doc, lower, upper } = twoLayers()
    doc.updateLayer(lower.id, { clipped: true })
    doc.updateLayer(upper.id, { clipped: true })
    doc.mergeDown(upper.id)
    expect(doc.activeLayer.items.at(-1)).toMatchObject({ kind: 'group', clipped: true })
  })

  it('saves memory on layers that share pixels, and frees all of a hidden side', () => {
    const doc = makeDocument(64 * 64 * 4 * 2)
    const { id } = doc.activeLayer
    draw(doc, PEN, line(100))
    doc.duplicateLayer(id)
    doc.duplicateLayer(id)
    doc.addLayer()
    const full = doc.layerByteSize()
    while (doc.reduceDetail(null, 0, 1));
    expect(doc.layerByteSize()).toBe(full / 4)
    expect(doc.historyByteSize()).toBeLessThanOrEqual(64 * 64 * 4 * 2)
    doc.dropPixels()
    expect(doc.layerByteSize() + doc.historyByteSize() + doc.pooledByteSize()).toBe(0)
  })

  it('combines an opacity drag into one undo step', () => {
    const doc = makeDocument()
    const { id } = doc.activeLayer
    for (const opacity of [0.9, 0.7, 0.4]) doc.updateLayer(id, { opacity })
    doc.undo()
    expect(doc.activeLayer.opacity).toBe(1)
    expect(doc.canUndo).toBe(false)
    doc.redo()
    expect(doc.activeLayer.opacity).toBe(0.4)
  })

  it('hides and locks without adding undo steps', () => {
    const doc = makeDocument()
    doc.updateLayer(doc.activeLayerId, { visible: false, locked: true })
    expect(doc.canUndo).toBe(false)
  })

  it('duplicates without copying pixels and keeps the copies independent', () => {
    const { doc, upper } = twoLayers()
    const art = layerPixels(doc, upper)
    const bytes = doc.layerByteSize()
    const copy = doc.duplicateLayer(upper.id)!
    expect(doc.layerByteSize()).toBe(bytes)
    draw(doc, PEN, line(110))
    expect(largestDifference(layerPixels(doc, upper), art)).toBe(0)
    expect(copy.items).toHaveLength(3)
    expect(upper.items).toHaveLength(2)
  })

  const cases: { blend: BlendMode; clipped: boolean; lowerOpacity: number }[] = [
    { blend: 'normal', clipped: false, lowerOpacity: 1 },
    { blend: 'multiply', clipped: false, lowerOpacity: 1 },
    { blend: 'screen', clipped: true, lowerOpacity: 1 },
    { blend: 'normal', clipped: true, lowerOpacity: 0.5 },
  ]
  it.each(cases)('merges without changing the picture: %o', async ({ blend, clipped, lowerOpacity }) => {
    const { doc, lower, upper } = twoLayers()
    const look = () => {
      const canvas = createTestCanvas(300, 260)
      const ctx = context2d(canvas)
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, 300, 260)
      const at = { scale: 1, tx: 0, ty: 0 }
      new LayerCompositor(createTestCanvas).draw(ctx, doc, at, doc.layers, { x: 0, y: 0, w: 300, h: 260 })
      return pixels(canvas)
    }
    doc.updateLayer(lower.id, { opacity: lowerOpacity })
    doc.updateLayer(upper.id, { blend, clipped, opacity: 0.7 })
    const before = look()
    expect(doc.mergeDown(upper.id)).toBe('merged')
    expect(doc.layers).toHaveLength(1)
    expect(doc.strokeCount).toBe(3)
    // Only partly covered edge pixels may round differently.
    let changed = 0
    look().forEach((v, i) => (changed += Math.abs(v - before[i]!) > 6 ? 1 : 0))
    expect(changed / before.length).toBeLessThan(0.004)

    const merged = layerPixels(doc)
    doc.dropPixels()
    await doc.restorePixels()
    expect(largestDifference(layerPixels(doc), merged)).toBe(0)
    doc.undo()
    expect(doc.layers).toHaveLength(2)
    expect(largestDifference(look(), before)).toBe(0)
  })

  it.each(['multiply', 'screen'] as const)('refuses to merge %s over artwork it would no longer blend with', (blend) => {
    const { doc, lower, upper } = twoLayers()
    // The lines of the upper layer now lie on paint two layers down, where the middle one is empty.
    draw(doc, PEN, line(200))
    doc.moveLayer(lower.id, 1)
    const middle = doc.addLayer()!
    doc.activeLayerId = middle.id
    draw(doc, { ...PEN, color: '#3060c0' }, line(100))
    doc.activeLayerId = doc.addLayer()!.id
    draw(doc, { ...PEN, color: '#40a060', size: 40 }, line(200))
    const top = doc.activeLayer
    doc.updateLayer(top.id, { blend })
    const { layers, revision } = doc
    expect(doc.mergeDown(top.id)).toBe('would change')
    expect(doc.layers).toBe(layers)
    expect(doc.revision).toBe(revision)
    expect(upper.items.length).toBeGreaterThan(0)
  })

  it('refuses a blended merge that only changes over the croquis', () => {
    const { doc, upper } = twoLayers()
    const image = createTestCanvas(300, 260)
    const ctx = context2d(image)
    ctx.fillStyle = '#d0a080'
    ctx.fillRect(0, 0, 300, 260)
    doc.setReference({
      ...{ source: { kind: 'croquis', id: 'x' }, image, rect: PAGE, opacity: 1, visible: false },
    })
    doc.updateLayer(upper.id, { blend: 'multiply' })
    expect(doc.mergeDown(upper.id)).toBe('would change')
  })

  it('explains why a merge is not possible', () => {
    const { doc, lower, upper } = twoLayers()
    expect(doc.mergeProblem(lower.id)).toMatch(/no layer below/)
    doc.updateLayer(lower.id, { locked: true })
    expect(doc.mergeProblem(upper.id)).toMatch(/Unlock/)
    expect(doc.mergeDown(upper.id)).toBe('refused')
  })

  it('keeps resting layers at a quarter of the memory and restores them exactly', () => {
    const { doc, lower } = twoLayers()
    doc.dropHistoryPixels()
    const art = layerPixels(doc, lower)
    const count = lower.tiles.size
    expect(doc.reduceDetail(null, 0, 100)).toBe(true)
    expect([...lower.tiles.values()].every((t) => t.width === 32)).toBe(true)
    expect(lower.tiles.size).toBe(count)
    // Drawing on a reduced layer sharpens what it touches first.
    doc.activeLayerId = lower.id
    draw(doc, PEN, line(100))
    doc.undo()
    runToEnd(doc.restoreDetail(null))
    expect(largestDifference(layerPixels(doc, lower), art)).toBe(0)
  })
})
