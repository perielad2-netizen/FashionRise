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
    expect(items).toHaveLength(2)
    const kept = items.find((item) => item.kind === 'shape' && item.detail?.role === 'buttonRow')
    const loose = items.find((item) => item.kind === 'shape' && item.detail?.role === 'button')
    expect(kept?.kind === 'shape' ? buttonCenters(kept) : []).toHaveLength(3)
    expect(loose?.kind).toBe('shape')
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
})
