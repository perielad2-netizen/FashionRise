import { describe, expect, it } from 'vitest'
import { ArtworkDocument } from './artworkDocument'
import { defaultStyle } from './brushes'
import { FabricLibrary, repeatsCleanly } from './fabricLibrary'
import { makeFabric, MAP_SIZE, makeSwatch } from './fabricMaps'
import { LayerCompositor } from './layerCompositor'
import type { Rings } from './shapes'
import { StrokeBuilder } from './strokeBuilder'
import { createTestCanvas, largestDifference, pixels, rgbaAt } from './testCanvas'
import { context2d, FABRIC_IDS, type FabricFill, type GarmentRegion, type LayerFill } from './types'

const W = 300
const H = 260
const box = (x: number, y: number, w: number, h: number) =>
  new Float32Array([x, y, x + w, y, x + w, y + h, x, y + h])
/** A blouse with an opening in the middle. */
const BLOUSE: GarmentRegion = {
  ...{ id: 'blouse', name: 'Blouse', material: null },
  rings: [box(20, 20, 100, 100), box(60, 60, 20, 20)],
}
const TROUSERS: GarmentRegion = { id: 'trousers', name: 'Trousers', material: null, rings: [box(20, 140, 100, 100)] }
const plain = (color: string): LayerFill => ({ color, fabric: null, lining: false })
const fabric = (id: (typeof FABRIC_IDS)[number], change: Partial<FabricFill> = {}): FabricFill => ({
  ...{ source: { kind: 'builtin', id }, tint: null, scale: 1, angle: 0, x: 0, y: 0, opacity: 1, repeat: 'straight' },
  ...change,
})

const makeDocument = () => new ArtworkDocument({ width: W, height: H, tileSize: 64, createCanvas: createTestCanvas })

function draw(doc: ArtworkDocument, y: number, color = '#000000', size = 10): void {
  const style = { ...defaultStyle('ink', color), size, smoothing: 0 }
  const builder = new StrokeBuilder(style)
  for (let x = 5; x < W - 5; x += 10) builder.push(x, y, 0.5)
  builder.finish()
  doc.commitStroke(style, builder.samples, builder.marks)
}

function look(doc: ArtworkDocument, fabrics: FabricLibrary | null = null): Uint8ClampedArray {
  const canvas = createTestCanvas(W, H)
  const area = { x: 0, y: 0, w: W, h: H }
  new LayerCompositor(createTestCanvas, fabrics).draw(
    context2d(canvas), doc, { scale: 1, tx: 0, ty: 0 }, doc.shownLayers, area,
  )
  return pixels(canvas)
}

function add(doc: ArtworkDocument, region: GarmentRegion, fill: LayerFill): string {
  doc.showDraft(region, { fill, above: null })
  expect(doc.keepDraft()).toBe(true)
  return doc.fillLayer(region.id)!.id
}

describe('garments', () => {
  it('colors independent garments under the lines and keeps openings clear', () => {
    const doc = makeDocument()
    draw(doc, 40)
    const lines = doc.activeLayerId
    add(doc, BLOUSE, plain('#2040c0'))
    add(doc, TROUSERS, plain('#c02030'))
    const data = look(doc)
    expect(doc.activeLayerId).toBe(lines)
    expect(rgbaAt(data, W, 30, 100)).toEqual([0x20, 0x40, 0xc0, 255])
    expect(rgbaAt(data, W, 30, 200)).toEqual([0xc0, 0x20, 0x30, 255])
    expect(rgbaAt(data, W, 30, 40)).toEqual([0, 0, 0, 255])
    for (const [x, y] of [[70, 70], [30, 130], [200, 200]] as const) expect(rgbaAt(data, W, x, y)[3]).toBe(0)
  })

  it('shows a garment that is being shaped without changing the drawing', () => {
    const doc = makeDocument()
    const { revision } = doc
    doc.showDraft(BLOUSE, { fill: plain('#2040c0'), above: null })
    expect(rgbaAt(look(doc), W, 30, 30)[3]).toBe(255)
    expect(doc.layers).toHaveLength(1)
    expect(doc.regions).toHaveLength(0)
    expect(doc.revision).toBe(revision)
    doc.showDraft(null)
    expect(rgbaAt(look(doc), W, 30, 30)[3]).toBe(0)
  })

  it('undoes and redoes adding, recoloring, reshaping and removing', () => {
    const doc = makeDocument()
    draw(doc, 40)
    const states = [look(doc)]
    const step = (change: () => unknown) => {
      expect(change()).toBeTruthy()
      states.push(look(doc))
    }
    step(() => add(doc, BLOUSE, plain('#2040c0')))
    step(() => doc.updateLayer(doc.fillLayer('blouse')!.id, { fill: plain('#20c040') }))
    step(() => doc.updateRegion('blouse', { rings: [box(20, 20, 60, 60)] }))
    step(() => doc.paintInside('blouse'))
    step(() => (draw(doc, 60, '#ffff00'), true))
    step(() => doc.deleteRegion('blouse'))
    for (let i = states.length - 2; i >= 0; i -= 1) {
      doc.undo()
      expect(largestDifference(look(doc), states[i]!)).toBe(0)
    }
    expect(doc.regions).toHaveLength(0)
    for (const state of states.slice(1)) {
      doc.redo()
      expect(largestDifference(look(doc), state)).toBe(0)
    }
  })

  it('keeps painting inside the garment and its openings clear', () => {
    const doc = makeDocument()
    add(doc, BLOUSE, plain('#2040c0'))
    const layer = doc.paintInside('blouse')!
    expect(doc.activeLayer).toBe(layer)
    expect(doc.paintInside('blouse')).toBe(layer)
    draw(doc, 70, '#ffff00', 20)
    const data = look(doc)
    expect(rgbaAt(data, W, 40, 70)).toEqual([255, 255, 0, 255])
    expect(rgbaAt(data, W, 70, 70)[3]).toBe(0)
    expect(rgbaAt(data, W, 200, 70)[3]).toBe(0)
    // The stroke itself is complete, so a larger garment shows more of it.
    doc.updateRegion('blouse', { rings: [box(20, 20, 250, 100)] })
    expect(rgbaAt(look(doc), W, 200, 70)).toEqual([255, 255, 0, 255])
  })

  it('makes one undo step of a color drag', () => {
    const doc = makeDocument()
    const id = add(doc, BLOUSE, plain('#2040c0'))
    for (const color of ['#2041c0', '#2050c0', '#20ffc0']) doc.updateLayer(id, { fill: plain(color) })
    doc.undo()
    expect(doc.layer(id)!.fill!.color).toBe('#2040c0')
  })

  it('does not merge garment colors into drawn layers', () => {
    const doc = makeDocument()
    draw(doc, 40)
    add(doc, BLOUSE, plain('#2040c0'))
    expect(doc.mergeProblem(doc.layers[1]!.id)).toMatch(/editable/)
  })

  it('does not clip a bottom layer to the garment placed under it', () => {
    const doc = makeDocument()
    draw(doc, 200)
    doc.updateLayer(doc.activeLayerId, { clipped: true })
    add(doc, BLOUSE, plain('#2040c0'))
    expect(rgbaAt(look(doc), W, 200, 200)).toEqual([0, 0, 0, 255])
  })
})

describe('fabrics', () => {
  const library = () => new FabricLibrary(createTestCanvas, (id) => Promise.resolve(makeFabric(id)))

  it('keeps lines, openings and outline when a color becomes denim', async () => {
    const doc = makeDocument()
    draw(doc, 40)
    const id = add(doc, BLOUSE, plain('#c02030'))
    const fabrics = library()
    const red = look(doc, fabrics)
    doc.updateLayer(id, { fill: { ...plain('#c02030'), fabric: fabric('denim') } })
    // The color stands in for the fabric until it is ready.
    expect(largestDifference(look(doc, fabrics), red)).toBe(0)
    expect(await fabrics.prepare(doc.layers.map((l) => l.fill))).toBe(true)
    const data = look(doc, fabrics)
    const [r, , b, a] = rgbaAt(data, W, 40, 100)
    expect(a).toBe(255)
    expect(b).toBeGreaterThan(r!)
    expect(rgbaAt(data, W, 40, 40)).toEqual([0, 0, 0, 255])
    expect(rgbaAt(data, W, 70, 70)[3]).toBe(0)
    expect(rgbaAt(data, W, 200, 200)[3]).toBe(0)
  })

  it('looks the same painted onto the page and through a buffer', async () => {
    const doc = makeDocument()
    const id = add(doc, BLOUSE, { ...plain('#c02030'), fabric: fabric('satin') })
    const fabrics = library()
    await fabrics.prepare(doc.layers.map((l) => l.fill))
    const direct = look(doc, fabrics)
    doc.updateLayer(id, { opacity: 0.999 })
    expect(largestDifference(look(doc, fabrics), direct)).toBeLessThanOrEqual(3)
  })

  it('shows the page through lace, unless it is lined', async () => {
    const doc = makeDocument()
    const id = add(doc, TROUSERS, { ...plain('#c02030'), fabric: fabric('lace') })
    const fabrics = library()
    await fabrics.prepare(doc.layers.map((l) => l.fill))
    const alphas = () => {
      const data = look(doc, fabrics)
      return Array.from({ length: 2000 }, (_, i) => rgbaAt(data, W, 30 + (i % 80), 150 + Math.floor(i / 80))[3]!)
    }
    expect(Math.min(...alphas())).toBeLessThan(60)
    expect(Math.max(...alphas())).toBeGreaterThan(180)
    doc.updateLayer(id, { fill: { ...doc.layer(id)!.fill!, lining: true } })
    expect(Math.min(...alphas())).toBe(255)
  })

  it.each(FABRIC_IDS)('%s repeats without a seam', (id) => {
    const { map } = makeFabric(id)
    const onGrey = map.map((v, i) => 128 + ((v - 128) * map[i | 3]!) / 255)
    expect(repeatsCleanly(onGrey, MAP_SIZE, MAP_SIZE)).toBe(true)
  })

  it('makes a small picture of a material', () => {
    const swatch = makeSwatch('denim', 48, 48)
    expect(swatch).toHaveLength(48 * 48 * 4)
    expect(new Set(swatch).size).toBeGreaterThan(20)
  })
})

describe('uploaded fabrics', () => {
  /** Red on the left, a hole on the right. */
  const upload = () => {
    const picture = createTestCanvas(32, 32)
    const ctx = context2d(picture)
    ctx.fillStyle = '#ff0000'
    ctx.fillRect(0, 0, 16, 32)
    return picture
  }
  const source = { kind: 'import', assetId: 'a' } as const

  it.each([
    ['as it is', {}, false],
    ['tinted', { tint: '#808080' }, false],
    ['lined', {}, true],
    ['tinted and lined', { tint: '#808080' }, true],
    ['half see-through', { opacity: 0.5 }, false],
  ] as const)('leaves everything around the garment alone when %s', async (_, change, lining) => {
    const doc = makeDocument()
    draw(doc, 130, '#3060c0', 260)
    const behind = look(doc)
    const fabrics = new FabricLibrary(createTestCanvas, (id) => Promise.resolve(makeFabric(id)))
    fabrics.addUpload('a', upload())
    const fill = { ...plain('#c02030'), fabric: fabric('denim', { source, ...change }), lining }
    doc.showDraft(BLOUSE, { fill, above: doc.activeLayer })
    expect(doc.keepDraft()).toBe(true)
    expect(await fabrics.prepare(doc.layers.map((l) => l.fill))).toBe(true)
    const data = look(doc, fabrics)
    for (const [x, y] of [[70, 70], [200, 60], [30, 200], [10, 10]] as const) {
      expect(rgbaAt(data, W, x, y)).toEqual(rgbaAt(behind, W, x, y))
    }
    expect(largestDifference(data, behind)).toBeGreaterThan(100)
  })
})

describe('garment steps', () => {
  it('counts dragging the color of a fabric as one step, and no change as none', () => {
    const doc = makeDocument()
    const at = (color: string): LayerFill => ({ ...plain(color), fabric: fabric('cotton', { tint: color }) })
    const id = add(doc, BLOUSE, at('#2040c0'))
    for (const color of ['#2041c0', '#2050c0', '#20ffc0']) expect(doc.updateLayer(id, { fill: at(color) })).toBe(true)
    const { revision } = doc
    expect(doc.updateLayer(id, { fill: at('#20ffc0') })).toBe(false)
    expect(doc.revision).toBe(revision)
    doc.undo()
    expect(doc.layer(id)!.fill).toEqual(at('#2040c0'))
  })

  it('puts a new color right above the paint that was tapped, below other lines', () => {
    const doc = makeDocument()
    draw(doc, 40, '#c02030', 60)
    const paint = doc.activeLayer
    const lines = doc.addLayer()!
    doc.activeLayerId = lines.id
    draw(doc, 90)
    expect(doc.paintedLayerAt({ x: 40, y: 40 })).toBe(paint)
    expect(doc.paintedLayerAt({ x: 40, y: 90 })).toBe(lines)
    expect(doc.paintedLayerAt({ x: 40, y: 230 })).toBeNull()
    doc.showDraft(BLOUSE, { fill: plain('#2040c0'), above: paint })
    doc.keepDraft()
    expect(doc.layers.map((l) => l.id)).toEqual([paint.id, doc.fillLayer('blouse')!.id, lines.id])
    const data = look(doc)
    expect(rgbaAt(data, W, 40, 40)).toEqual([0x20, 0x40, 0xc0, 255])
    expect(rgbaAt(data, W, 40, 90)).toEqual([0, 0, 0, 255])
  })

  it('keeps the outline when there is no room for another layer', () => {
    const doc = makeDocument()
    while (doc.addLayer());
    doc.showDraft(BLOUSE, { fill: plain('#2040c0'), above: null })
    expect(doc.keepDraft()).toBe(false)
    expect(rgbaAt(look(doc), W, 30, 30)[3]).toBe(255)
  })
})

describe('shapes', () => {
  it('uses the same outline for colors at any zoom', () => {
    const rings: Rings = BLOUSE.rings
    const doc = makeDocument()
    add(doc, { ...BLOUSE, rings }, plain('#2040c0'))
    const canvas = createTestCanvas(W * 2, H * 2)
    new LayerCompositor(createTestCanvas).draw(
      context2d(canvas), doc, { scale: 2, tx: 0, ty: 0 }, doc.layers, { x: 0, y: 0, w: W * 2, h: H * 2 },
    )
    const data = pixels(canvas)
    expect(rgbaAt(data, W * 2, 42, 42)[3]).toBe(255)
    expect(rgbaAt(data, W * 2, 38, 38)[3]).toBe(0)
    expect(rgbaAt(data, W * 2, 140, 140)[3]).toBe(0)
  })
})
