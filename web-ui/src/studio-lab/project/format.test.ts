import { describe, expect, it } from 'vitest'
import { ArtworkDocument } from '../engine/artworkDocument'
import { defaultStyle } from '../engine/brushes'
import type { GarmentRegion, LayerFill, LayerItem, StrokeRecord } from '../engine/types'
import { createTestCanvas } from '../engine/testCanvas'
import { FormatError, loadSide, readManifest, saveSide, saveStroke, strokesIn, versionFor } from './format'

const stroke = (id: string): StrokeRecord => ({
  ...defaultStyle('ink', '#102030'),
  kind: 'stroke',
  id,
  points: new Float32Array([10, 10, 0.5, 0, 60, 80, 0.75, 0.25]),
})

const layer = (id: string, items: LayerItem[]) => ({
  ...{ id, name: id, visible: true, locked: false, opacity: 0.5, blend: 'multiply' as const, clipped: false, regionId: null, fill: null },
  items,
})

function documentWith(...layers: ReturnType<typeof layer>[]) {
  const doc = new ArtworkDocument({ width: 200, height: 300, createCanvas: createTestCanvas })
  doc.loadLayers(layers, layers[0].id)
  return doc
}

const savedStrokes = (doc: ArtworkDocument) =>
  new Map(doc.layers.flatMap((l) => [...strokesIn(l.items)]).map((s) => [s.id, saveStroke(s)]))

const manifest = (change: object = {}) => {
  const side = saveSide(documentWith(layer('a', [stroke('s')])))
  return {
    ...{ format: 'fashionrise-studio', version: 1, id: 'p', name: 'Gown', createdAt: 1, updatedAt: 2 },
    canvas: { width: 200, height: 300 },
    activeSide: 'front',
    sides: { front: side, back: side },
    ...change,
  }
}

describe('saving and loading', () => {
  it('returns the same layers, merged groups and strokes', () => {
    const group: LayerItem = {
      ...{ kind: 'group', id: 'g', opacity: 0.4, blend: 'screen', clipped: true },
      items: [stroke('in-group')],
    }
    const doc = documentWith(layer('a', [stroke('s1'), group]), layer('b', [stroke('s2')]))
    const loaded = loadSide(saveSide(doc), savedStrokes(doc))
    expect(loaded.missing).toBe(0)
    expect(loaded.layers.map((l) => l.items)).toEqual(doc.layers.map((l) => l.items))
    expect(loaded.layers[0]).toMatchObject({ id: 'a', opacity: 0.5, blend: 'multiply' })
  })

  it('keeps strokes shared between duplicated layers', () => {
    const shared = stroke('s')
    const doc = documentWith(layer('a', [shared]), layer('b', [shared]))
    const { layers } = loadSide(saveSide(doc), savedStrokes(doc))
    expect(layers[0].items[0]).toBe(layers[1].items[0])
  })

  it('keeps fields of sides and layers it does not know', () => {
    const doc = documentWith(layer('a', [stroke('s')]))
    const side = saveSide(doc)
    const stored = { ...side, seams: 3, layers: [{ ...side.layers[0], fabric: 'silk' }] }
    expect(saveSide(doc, stored)).toEqual(stored)
  })

  it('leaves out and counts strokes that are missing or unreadable', () => {
    const doc = documentWith(layer('a', [stroke('good'), stroke('lost'), stroke('broken'), stroke('nan')]))
    const strokes = savedStrokes(doc)
    strokes.delete('lost')
    strokes.set('broken', { ...strokes.get('broken')!, points: new Float32Array(3) })
    strokes.set('nan', { ...strokes.get('nan')!, points: new Float32Array([1, 2, NaN, 0]) })
    const { layers, missing } = loadSide(saveSide(doc), strokes)
    expect(missing).toBe(3)
    expect(layers[0].items.map((i) => i.id)).toEqual(['good'])
  })
})

const region = (change: Partial<GarmentRegion> = {}): GarmentRegion => ({
  ...{ id: 'r', name: 'Blouse', rings: [new Float32Array([0, 0, 50, 0, 50, 50])], material: { note: 'cotton' } },
  ...change,
})
const denim: LayerFill = {
  ...{ color: '#cc2030', lining: false },
  fabric: {
    ...{ source: { kind: 'builtin', id: 'denim' }, tint: null, scale: 1.5, angle: 20 },
    ...{ x: 4, y: 5, opacity: 0.9, repeat: 'straight' },
  },
}

function withGarment(change: Partial<GarmentRegion> = {}, fill: object = denim) {
  const doc = documentWith(layer('lines', [stroke('s')]))
  const colored = { ...layer('fill', []), regionId: 'r', fill: fill as LayerFill }
  doc.loadLayers([colored, ...doc.layers], 'lines', [region(change)])
  return saveSide(doc)
}

describe('garments', () => {
  it('returns the same garments, colors and fabrics', () => {
    const side = withGarment()
    const read = readManifest(manifest({ version: 2, sides: { front: side, back: side } })).sides.front
    expect(read.regions).toEqual([region()])
    expect(loadSide(read, new Map()).layers[0]).toMatchObject({ regionId: 'r', fill: denim })
  })

  it('writes drawings without garments exactly as before', () => {
    const side = saveSide(documentWith(layer('a', [stroke('s')])))
    expect(Object.keys(side)).not.toContain('regions')
    expect(Object.keys(side.layers[0])).not.toContain('fill')
    expect(Object.keys(side.layers[0])).not.toContain('regionId')
    expect(versionFor({ front: side, back: side })).toBe(1)
    expect(versionFor({ front: side, back: withGarment() })).toBe(2)
  })

  it.each([
    ['an outline with a broken point', withGarment({ rings: [new Float32Array([0, 0, 50, NaN, 50, 50])] })],
    ['a color without its garment', { ...withGarment(), regions: [] }],
    ['an unknown material', withGarment({}, { ...denim, fabric: { ...denim.fabric, source: { kind: 'builtin', id: 'wood' } } })],
    ['a color that is none', withGarment({}, { ...denim, color: 'red;' })],
  ])('refuses %s', (_, side) => {
    expect(() => readManifest(manifest({ sides: { front: side, back: side } }))).toThrow(/garment/)
  })
})

describe('checking a manifest', () => {
  it('keeps sections it does not know', () => {
    const technical = { elements: [{ type: 'measurement' }] }
    expect(readManifest(manifest({ technical }))).toMatchObject({ technical })
  })

  it('only raises the version for detail brushes and restores their samples', () => {
    const doc = documentWith(layer('a', [{ ...stroke('d'), brush: 'lace' }]))
    const front = saveSide(doc)
    const back = saveSide(documentWith(layer('b', [])))
    expect(versionFor({ front, back })).toBe(4)
    expect(versionFor({ front: back, back: front })).toBe(4)
    expect(loadSide(front, savedStrokes(doc)).layers[0].items).toEqual(doc.layers[0].items)
  })

  it('protects circle stamps from older readers on either side', () => {
    const doc = documentWith(layer('a', [{ ...stroke('r'), brush: 'rings' }]))
    const front = saveSide(doc)
    const back = saveSide(documentWith(layer('b', [{ ...stroke('p'), brush: 'pearl' }])))
    expect(versionFor({ front, back })).toBe(5)
    expect(versionFor({ front: back, back: front })).toBe(5)
    expect(loadSide(front, savedStrokes(doc)).layers[0].items).toEqual(doc.layers[0].items)
  })

  it('refuses a newer version', () => {
    expect(() => readManifest(manifest({ version: 6 }))).toThrow(/newer version/)
  })

  it.each([
    ['nothing', null],
    ['another format', manifest({ format: 'x' })],
    ['a huge page', manifest({ canvas: { width: 1e6, height: 10 } })],
    ['no layers', manifest({ sides: { front: { layers: [] }, back: { layers: [] } } })],
    ['an unknown side', manifest({ activeSide: 'left' })],
  ])('refuses %s', (_, raw) => {
    expect(() => readManifest(raw)).toThrow(FormatError)
  })
})
