import { describe, expect, it } from 'vitest'
import { ArtworkDocument } from '../engine/artworkDocument'
import { defaultStyle } from '../engine/brushes'
import type { LayerItem, StrokeRecord } from '../engine/types'
import { createTestCanvas } from '../engine/testCanvas'
import { FormatError, loadSide, readManifest, saveSide, saveStroke, strokesIn } from './format'

const stroke = (id: string): StrokeRecord => ({
  ...defaultStyle('ink', '#102030'),
  kind: 'stroke',
  id,
  points: new Float32Array([10, 10, 0.5, 0, 60, 80, 0.75, 0.25]),
})

const layer = (id: string, items: LayerItem[]) => ({
  ...{ id, name: id, visible: true, locked: false, opacity: 0.5, blend: 'multiply' as const, clipped: false },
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
    const doc = documentWith(layer('a', [stroke('good'), stroke('lost'), stroke('broken')]))
    const strokes = savedStrokes(doc)
    strokes.delete('lost')
    strokes.set('broken', { ...strokes.get('broken')!, points: new Float32Array(3) })
    const { layers, missing } = loadSide(saveSide(doc), strokes)
    expect(missing).toBe(2)
    expect(layers[0].items.map((i) => i.id)).toEqual(['good'])
  })
})

describe('checking a manifest', () => {
  it('keeps sections it does not know', () => {
    const technical = { elements: [{ type: 'measurement' }] }
    expect(readManifest(manifest({ technical }))).toMatchObject({ technical })
  })

  it('refuses a newer version', () => {
    expect(() => readManifest(manifest({ version: 2 }))).toThrow(/newer version/)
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
