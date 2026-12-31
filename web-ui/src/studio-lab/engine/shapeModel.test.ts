import { describe, expect, it } from 'vitest'
import { ArtworkDocument } from './artworkDocument'
import { controlPoints, hitShape } from './shapeDraw'
import { readShape } from './shapeModel'
import {
  buttonCenters,
  makeButtonRow,
  makePocket,
  makeStitch,
  flipShape,
  mirrorShape,
  mapPoint,
  resizeBoxed,
  rotateShape,
  scaleShape,
  shapeBounds,
  shapeFromDrag,
  DEFAULT_SHAPE_STYLE,
} from './shapeModel'
import { loadSide, readManifest, saveSide, versionFor } from '../project/format'
import { createTestCanvas } from './testCanvas'

const style = DEFAULT_SHAPE_STYLE

function doc() {
  return new ArtworkDocument({ width: 400, height: 400, createCanvas: createTestCanvas })
}

describe('shapes', () => {
  it('makes a square from a drag without a modifier', () => {
    const square = shapeFromDrag('square', { x: 10, y: 10 }, { x: 40, y: 20 }, style)
    expect(square.w).toBe(square.h)
    expect(square.w).toBe(30)
  })

  it('keeps a whole button inside the row bounds, including a curve', () => {
    const row = makeButtonRow({ x: 40, y: 80 }, { x: 200, y: 80 }, 4, 24, 'round', style, 40, false, null)
    const bounds = shapeBounds(row)
    for (const center of buttonCenters(row)) {
      expect(center.y - 12).toBeGreaterThanOrEqual(bounds.y)
      expect(center.y + 12).toBeLessThanOrEqual(bounds.y + bounds.h)
      expect(hitShape(row, center.x, center.y - 10, 1)).toBe(true)
    }
    expect(bounds.h).toBeGreaterThan(24)
  })

  it('covers a line after it is turned', () => {
    const line = shapeFromDrag('line', { x: 40, y: 40 }, { x: 120, y: 40 }, style)
    const turned = rotateShape(line, Math.PI / 2)
    const bounds = shapeBounds(turned)
    expect(bounds.h).toBeGreaterThan(70)
    expect(bounds.w).toBeLessThan(12)
  })

  it('spaces a button row evenly, including a diagonal', () => {
    const row = makeButtonRow({ x: 0, y: 0 }, { x: 90, y: 30 }, 4, 16, 'fourHole', style, 0, false, 'blouse')
    const centers = buttonCenters(row)
    expect(centers).toHaveLength(4)
    const gap = Math.hypot(centers[1]!.x - centers[0]!.x, centers[1]!.y - centers[0]!.y)
    const next = Math.hypot(centers[2]!.x - centers[1]!.x, centers[2]!.y - centers[1]!.y)
    expect(next).toBeCloseTo(gap, 5)
    expect(row.detail?.garmentId).toBe('blouse')
    expect(row.detail?.quantity).toBe(4)
  })

  it('does not bring a later stroke back when an earlier shape is redone', () => {
    const page = doc()
    const pocket = makePocket('patch', 40, 50, 70, 80, style, null)
    expect(page.replaceItems(page.activeLayer.id, [pocket], { x: 0, y: 0, w: 400, h: 400 })).toBe(true)
    const ink = { brush: 'ink' as const, color: '#111111', size: 8, opacity: 1, hardness: 1, flow: 1, smoothing: 0, string: false }
    const samples = [20, 20, 0.5, 80, 24, 0.5, 140, 30, 0.5]
    const marks = [20, 20, 8, 1, 80, 24, 8, 1, 140, 30, 8, 1]
    page.commitStroke(ink, samples, marks)
    expect(page.activeLayer.items.map((item) => item.kind)).toEqual(['shape', 'stroke'])
    page.undo()
    expect(page.activeLayer.items.map((item) => item.kind)).toEqual(['shape'])
    page.undo()
    expect(page.activeLayer.items).toHaveLength(0)
    page.redo()
    expect(page.activeLayer.items.map((item) => item.kind)).toEqual(['shape'])
    page.redo()
    expect(page.activeLayer.items.map((item) => item.kind)).toEqual(['shape', 'stroke'])
  })

  it('keeps a shape editable after undo, save and reload', () => {
    const page = doc()
    const pocket = makePocket('jeans', 40, 50, 70, 80, style, null)
    const stitch = makeStitch([40, 40, 120, 48, 160, 90], 'double', style, null)
    expect(page.replaceItems(page.activeLayer.id, [pocket, stitch], { x: 0, y: 0, w: 400, h: 400 })).toBe(true)
    expect(page.activeLayer.items).toHaveLength(2)
    page.undo()
    expect(page.activeLayer.items).toHaveLength(0)
    page.redo()
    expect(page.activeLayer.items.map((i) => i.id)).toEqual([pocket.id, stitch.id])

    const side = saveSide(page)
    expect(versionFor({ front: side, back: side })).toBe(3)
    const loaded = loadSide(side, new Map())
    const again = loaded.layers[0]!.items
    expect(again[0]).toMatchObject({ kind: 'shape', id: pocket.id, detail: { role: 'pocket', pocket: 'jeans' } })
    expect(hitShape(again[0] as typeof pocket, 70, 90, 2)).toBe(true)
  })

  it('stretches a turned rectangle along the page, not along its own width', () => {
    const rect = rotateShape(shapeFromDrag('rect', { x: 40, y: 40 }, { x: 80, y: 120 }, style), Math.PI / 2)
    const from = shapeBounds(rect)
    const stretched = scaleShape(rect, from, { ...from, w: from.w * 2 })
    const after = shapeBounds(stretched)
    expect(after.w).toBeGreaterThan(from.w * 1.8)
    expect(after.h).toBeLessThan(from.h * 1.2)
  })

  it('resizes a turned rectangle from its own corner', () => {
    const rect = shapeFromDrag('rect', { x: 40, y: 40 }, { x: 120, y: 80 }, style)
    const turned = rotateShape(rect, Math.PI / 2)
    const cx = turned.x + turned.w / 2
    const cy = turned.y + turned.h / 2
    const corner = mapPoint(turned, turned.x + turned.w, turned.y + turned.h, cx, cy)
    const bigger = resizeBoxed(turned, 2, mapPoint(turned, turned.x + turned.w + 24, turned.y + turned.h + 16, cx, cy), false)
    expect(bigger.rotation).toBeCloseTo(turned.rotation, 5)
    expect(bigger.w).toBeGreaterThan(turned.w)
    expect(bigger.h).toBeGreaterThan(turned.h)
    expect(corner.x).not.toBe(turned.x + turned.w)
  })

  it('turns and flips a pocket by moving its points', () => {
    const pocket = makePocket('patch', 20, 30, 40, 20, style, null)
    const turned = rotateShape(pocket, Math.PI / 2)
    expect(turned.points[0]).toBeCloseTo(50, 5)
    expect(turned.points[1]).toBeCloseTo(20, 5)
    const flipped = flipShape(pocket, 'horizontal')
    expect(flipped.points[0]).toBeCloseTo(60, 5)
    expect(flipped.id).toBe(pocket.id)
  })

  it('mirrors a pocket across a movable axis', () => {
    const pocket = makePocket('patch', 20, 30, 40, 50, style, null)
    const copy = mirrorShape(pocket, 'vertical', 100)
    expect(copy.id).not.toBe(pocket.id)
    expect(copy.x).toBeCloseTo(140, 5)
    expect(copy.detail?.role).toBe('pocket')
  })

  it('still opens a drawing saved before shapes existed', () => {
    const plain = {
      format: 'fashionrise-studio',
      version: 1,
      id: 'p',
      name: 'Old',
      createdAt: 1,
      updatedAt: 1,
      canvas: { width: 400, height: 400 },
      activeSide: 'front',
      sides: {
        front: {
          layers: [{ id: 'l', name: 'Lines', visible: true, locked: false, opacity: 1, blend: 'normal', clipped: false, items: [] }],
          activeLayerId: 'l',
          reference: null,
        },
        back: {
          layers: [{ id: 'b', name: 'Lines', visible: true, locked: false, opacity: 1, blend: 'normal', clipped: false, items: [] }],
          activeLayerId: 'b',
          reference: null,
        },
      },
    }
    expect(readManifest(plain).version).toBe(1)
  })

  it('keeps a shape whose tiles are outside the page', () => {
    const page = doc()
    const away = shapeFromDrag('rect', { x: 480, y: 40 }, { x: 520, y: 80 }, style)
    expect(page.replaceItems(page.activeLayer.id, [away], shapeBounds(away))).toBe(true)
    expect(page.activeLayer.items.map((item) => item.id)).toEqual([away.id])
  })

  it('hits a curve after its handle leaves the straight line', () => {
    const curve = shapeFromDrag('bezier', { x: 40, y: 80 }, { x: 160, y: 80 }, style)
    curve.handles[3] = 20
    expect(shapeBounds(curve).y).toBeLessThan(40)
    expect(hitShape(curve, 100, 57, 6)).toBe(true)
    expect(hitShape(curve, 100, 80, 2)).toBe(false)
    const handles = controlPoints(curve).filter((point) => point.kind === 'handle')
    expect(handles[2]).toMatchObject({ x: curve.handles[4], y: curve.handles[5] })
  })

  it('refuses a shape whose points are not pairs', () => {
    const rect = shapeFromDrag('rect', { x: 10, y: 10 }, { x: 40, y: 40 }, style)
    expect(readShape({ ...rect, type: 'shape', points: [1, 2, 3] })).toBeNull()
    expect(readShape({ ...rect, type: 'shape' })?.id).toBe(rect.id)
  })
})
