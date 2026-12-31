import { describe, expect, it } from 'vitest'
import { ArtworkDocument } from '../engine/artworkDocument'
import { buttonCenters, makeButtonRow, shapeFromDrag, DEFAULT_SHAPE_STYLE } from '../engine/shapeModel'
import { StudioEngine } from '../engine/studioEngine'
import { createTestCanvas } from '../engine/testCanvas'
import { DesignTool } from './designTool'

function setup() {
  const canvas = createTestCanvas(360, 420)
  const doc = new ArtworkDocument({ width: 300, height: 400, tileSize: 64, createCanvas: createTestCanvas })
  const engine = new StudioEngine(canvas, { document: doc, createCanvas: createTestCanvas })
  engine.resize(360, 420, 1)
  return { doc, engine, tool: new DesignTool(engine) }
}

function drag(tool: DesignTool, from: { x: number; y: number }, to: { x: number; y: number }): void {
  tool.start(from)
  tool.move(to)
  tool.end()
}

describe('design tool', () => {
  it('resizes every shape in a group', () => {
    const { doc, tool } = setup()
    const a = shapeFromDrag('rect', { x: 40, y: 40 }, { x: 80, y: 80 }, DEFAULT_SHAPE_STYLE)
    const b = shapeFromDrag('rect', { x: 100, y: 40 }, { x: 140, y: 80 }, DEFAULT_SHAPE_STYLE)
    doc.replaceItems(doc.activeLayer.id, [a, b], { x: 0, y: 0, w: 300, h: 400 })
    tool.open('select')
    tool.setDetail({ selectMode: 'rect' })
    drag(tool, { x: 20, y: 20 }, { x: 160, y: 100 })
    expect(tool.getState().selected).toHaveLength(2)
    tool.group()
    expect(doc.activeLayer.items).toHaveLength(1)
    expect(doc.activeLayer.items[0]?.kind).toBe('group')
    tool.setDetail({ selectMode: 'tap' })
    drag(tool, { x: 60, y: 60 }, { x: 60, y: 60 })
    const box = { x: 40, y: 40, w: 100, h: 40 }
    drag(tool, { x: box.x + box.w, y: box.y + box.h }, { x: box.x + box.w + 40, y: box.y + box.h + 20 })
    const group = doc.activeLayer.items[0]
    expect(group?.kind).toBe('group')
    if (group?.kind !== 'group') return
    const widths = group.items.map((item) => (item.kind === 'shape' ? item.w : 0))
    expect(widths[0]).toBeGreaterThan(40)
    expect(widths[1]).toBeGreaterThan(40)
  })

  it('detaches one button and keeps the rest in the row', () => {
    const { doc, tool } = setup()
    const row = makeButtonRow({ x: 40, y: 80 }, { x: 160, y: 80 }, 4, 16, 'round', DEFAULT_SHAPE_STYLE, 0, false, null)
    doc.replaceItems(doc.activeLayer.id, [row], { x: 0, y: 0, w: 300, h: 400 })
    tool.open('select')
    drag(tool, { x: 40, y: 80 }, { x: 40, y: 80 })
    tool.detachButton()
    const items = doc.activeLayer.items
    expect(items).toHaveLength(4)
    expect(items.every((item) => item.kind === 'shape' && item.detail?.role === 'button')).toBe(true)
    const centers = buttonCenters(row)
    for (const center of centers) {
      expect(
        items.some(
          (item) => item.kind === 'shape' && Math.hypot(item.x + item.w / 2 - center.x, item.y + item.h / 2 - center.y) < 0.01,
        ),
      ).toBe(true)
    }
  })

  it('leaves the other buttons in place when a middle button is detached', () => {
    const { doc, tool } = setup()
    const row = makeButtonRow({ x: 40, y: 80 }, { x: 160, y: 80 }, 4, 16, 'round', DEFAULT_SHAPE_STYLE, 0, false, null)
    const before = buttonCenters(row)
    doc.replaceItems(doc.activeLayer.id, [row], { x: 0, y: 0, w: 300, h: 400 })
    tool.open('select')
    drag(tool, { x: before[2]!.x, y: before[2]!.y }, { x: before[2]!.x, y: before[2]!.y })
    tool.detachButton()
    const centers = doc.activeLayer.items.flatMap((item) => (item.kind === 'shape' ? [{ x: item.x + item.w / 2, y: item.y + item.h / 2 }] : []))
    expect(centers).toHaveLength(4)
    for (const center of before) {
      expect(centers.some((item) => Math.hypot(item.x - center.x, item.y - center.y) < 0.01)).toBe(true)
    }
  })

  it('drops an unfinished move when undo is pressed', () => {
    const { doc, engine, tool } = setup()
    const rect = shapeFromDrag('rect', { x: 40, y: 40 }, { x: 90, y: 90 }, DEFAULT_SHAPE_STYLE)
    doc.replaceItems(doc.activeLayer.id, [rect], { x: 0, y: 0, w: 300, h: 400 })
    tool.open('select')
    drag(tool, { x: 60, y: 60 }, { x: 60, y: 60 })
    tool.start({ x: 60, y: 60 })
    tool.move({ x: 120, y: 60 })
    engine.undo()
    const shape = doc.activeLayer.items[0]
    expect(shape?.kind === 'shape' ? shape.x : -1).toBe(rect.x)
    expect(doc.canUndo).toBe(true)
    tool.end()
    const after = doc.activeLayer.items[0]
    expect(after?.kind === 'shape' ? after.x : -1).toBe(rect.x)
  })

  it('does not rewrite a selected button when snap is turned off', () => {
    const { doc, tool } = setup()
    const button = shapeFromDrag('rect', { x: 40, y: 40 }, { x: 64, y: 64 }, DEFAULT_SHAPE_STYLE)
    button.detail = { role: 'button', button: 'round', diameter: 24, garmentId: null }
    doc.replaceItems(doc.activeLayer.id, [button], { x: 0, y: 0, w: 300, h: 400 })
    tool.open('select')
    drag(tool, { x: 52, y: 52 }, { x: 52, y: 52 })
    tool.setDetail({ snap: false })
    expect(doc.activeLayer.items).toHaveLength(1)
    doc.undo()
    expect(doc.activeLayer.items).toHaveLength(0)
  })

  it('deletes the page now on screen after the other side is shown', () => {
    const { doc, engine, tool } = setup()
    const front = shapeFromDrag('rect', { x: 40, y: 40 }, { x: 90, y: 90 }, DEFAULT_SHAPE_STYLE)
    doc.replaceItems(doc.activeLayer.id, [front], { x: 0, y: 0, w: 300, h: 400 })
    tool.open('select')
    drag(tool, { x: 60, y: 60 }, { x: 60, y: 60 })
    const back = new ArtworkDocument({ width: 300, height: 400, tileSize: 64, createCanvas: createTestCanvas })
    const kept = shapeFromDrag('rect', { x: 120, y: 40 }, { x: 170, y: 90 }, DEFAULT_SHAPE_STYLE)
    back.replaceItems(back.activeLayer.id, [kept], { x: 0, y: 0, w: 300, h: 400 })
    engine.openDocument(back)
    tool.remove()
    expect(doc.activeLayer.items.map((item) => item.id)).toEqual([front.id])
    expect(back.activeLayer.items.map((item) => item.id)).toEqual([kept.id])
  })

  it('deletes a selection that sits on two layers', () => {
    const { doc, tool } = setup()
    const lower = shapeFromDrag('rect', { x: 40, y: 40 }, { x: 80, y: 80 }, DEFAULT_SHAPE_STYLE)
    doc.replaceItems(doc.activeLayer.id, [lower], { x: 0, y: 0, w: 300, h: 400 })
    const upper = doc.addLayer('Top')
    expect(upper).toBeTruthy()
    const top = shapeFromDrag('rect', { x: 100, y: 40 }, { x: 140, y: 80 }, DEFAULT_SHAPE_STYLE)
    doc.replaceItems(upper!.id, [top], { x: 0, y: 0, w: 300, h: 400 })
    tool.open('select')
    tool.setDetail({ selectMode: 'rect' })
    drag(tool, { x: 20, y: 20 }, { x: 160, y: 100 })
    expect(tool.getState().selected).toHaveLength(2)
    tool.remove()
    expect(doc.layers.flatMap((layer) => layer.items)).toHaveLength(0)
  })

  it('aligns two shapes on their vertical middle', () => {
    const { doc, tool } = setup()
    const a = shapeFromDrag('rect', { x: 40, y: 40 }, { x: 80, y: 80 }, DEFAULT_SHAPE_STYLE)
    const b = shapeFromDrag('rect', { x: 120, y: 120 }, { x: 160, y: 160 }, DEFAULT_SHAPE_STYLE)
    doc.replaceItems(doc.activeLayer.id, [a, b], { x: 0, y: 0, w: 300, h: 400 })
    tool.open('select')
    tool.setDetail({ selectMode: 'rect' })
    drag(tool, { x: 20, y: 20 }, { x: 180, y: 180 })
    expect(tool.getState().selected).toHaveLength(2)
    tool.align('middle')
    const shapes = doc.activeLayer.items.filter((item) => item.kind === 'shape')
    const centers = shapes.map((item) => (item.kind === 'shape' ? item.y + item.h / 2 : 0))
    expect(centers[0]).toBeCloseTo(centers[1]!, 5)
  })

  it('does not finish a stitch on the other side after the page is turned', () => {
    const { doc, engine, tool } = setup()
    tool.open('shape')
    tool.setPlace('stitch')
    for (const point of [
      { x: 40, y: 40 },
      { x: 80, y: 40 },
      { x: 80, y: 90 },
    ]) {
      tool.start(point)
      tool.end()
    }
    const back = new ArtworkDocument({ width: 300, height: 400, tileSize: 64, createCanvas: createTestCanvas })
    engine.openDocument(back)
    tool.finishPath()
    expect(doc.activeLayer.items).toHaveLength(0)
    expect(back.activeLayer.items).toHaveLength(0)
  })
})
