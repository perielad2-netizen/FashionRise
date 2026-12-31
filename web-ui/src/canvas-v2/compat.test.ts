import { createCanvas, Path2D as NapiPath2D } from '@napi-rs/canvas'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  compositeLogicalLayers,
  paintLogicalArtworkLayers,
} from '@/lib/professionalBrushes'
import { PAPER_HEIGHT, PAPER_ORIGIN_X, PAPER_ORIGIN_Y, PAPER_WIDTH } from '@/lib/paperBounds'
import { paintArtwork } from './paint'
import { LEGACY_FIXTURE } from './legacyFixture'
import {
  DamagedCanvasError,
  NewerCanvasError,
  documentFromLegacyCopy,
  emptyDocument,
  makeV2Stroke,
  readStroke,
} from './model'
import { readDocument } from './model'

const g = globalThis as typeof globalThis & { Path2D: typeof Path2D; document: Document }
let previousPath2D: typeof Path2D | undefined
let previousCreate: typeof document.createElement | undefined

beforeAll(() => {
  previousPath2D = g.Path2D
  previousCreate = document.createElement.bind(document)
  g.Path2D = NapiPath2D as unknown as typeof Path2D
  document.createElement = ((tag: string) => {
    if (tag === 'canvas') return createCanvas(PAPER_WIDTH, PAPER_HEIGHT) as unknown as HTMLCanvasElement
    return previousCreate!(tag)
  }) as typeof document.createElement
})

afterAll(() => {
  if (previousPath2D) g.Path2D = previousPath2D
  if (previousCreate) document.createElement = previousCreate
})

function pixels(paint: (ctx: CanvasRenderingContext2D) => void): Uint8ClampedArray {
  const canvas = createCanvas(PAPER_WIDTH, PAPER_HEIGHT)
  const ctx = canvas.getContext('2d')
  paint(ctx as unknown as CanvasRenderingContext2D)
  return ctx.getImageData(0, 0, PAPER_WIDTH, PAPER_HEIGHT).data
}

function differentPixels(a: Uint8ClampedArray, b: Uint8ClampedArray): number {
  let count = 0
  for (let i = 0; i < a.length; i += 4) {
    if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2] || a[i + 3] !== b[i + 3]) count += 1
  }
  return count
}

describe('Canvas 2.0 compatibility', () => {
  it('paints a copied legacy design with the production painters', () => {
    const strokes = LEGACY_FIXTURE.strokes
    const original = pixels((ctx) => {
      const layers = paintLogicalArtworkLayers(PAPER_WIDTH, PAPER_HEIGHT, strokes, {
        originX: PAPER_ORIGIN_X,
        originY: PAPER_ORIGIN_Y,
        fills: [],
      })
      compositeLogicalLayers(ctx, layers, PAPER_WIDTH, PAPER_HEIGHT)
    })
    const upgraded = pixels((ctx) => paintArtwork(ctx, strokes, []))
    expect(differentPixels(original, upgraded)).toBe(0)
  })

  it('paints a versioned detail stroke onto otherwise empty paper', () => {
    const stroke = makeV2Stroke({
      id: 'rings-1',
      brush: 'rings',
      color: '#1C1C1E',
      size: 24,
      opacity: 1,
      samples: [200, 300, 0.5, 0, 280, 340, 0.5, 0, 360, 300, 0.5, 0],
    })
    const painted = pixels((ctx) => paintArtwork(ctx, [stroke], []))
    let ink = 0
    for (let i = 3; i < painted.length; i += 4) if (painted[i]! > 0) ink += 1
    expect(ink).toBeGreaterThan(20)
  })

  it('keeps canvasV2 marks and rejects a damaged mark', () => {
    const stroke = makeV2Stroke({
      id: 'pearl-1',
      brush: 'pearl',
      color: '#F8F4F0',
      size: 34,
      opacity: 1,
      samples: [10, 10, 0.5, 0, 40, 18, 0.6, 0],
    })
    expect(readStroke(stroke)?.canvasV2?.brush).toBe('pearl')
    expect(readStroke({ ...stroke, canvasV2: { ...stroke.canvasV2, renderer: 9 } })).toBeNull()
  })

  it('refuses a newer document and a copied damaged design', () => {
    const doc = emptyDocument()
    expect(() => readDocument({ ...doc, version: 2 })).toThrow(NewerCanvasError)
    expect(() => documentFromLegacyCopy({ strokes: [{ id: 'bad' }] })).toThrow(DamagedCanvasError)
    const opened = documentFromLegacyCopy(LEGACY_FIXTURE)
    expect(opened.front.strokes).toHaveLength(4)
    expect(opened.back.strokes[0]?.color).toBe('#1E3A8A')
    expect(opened.front.strokes.every((stroke) => stroke.canvasV2 == null)).toBe(true)
  })
})
