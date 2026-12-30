import { describe, expect, it } from 'vitest'
import { insideRings, outline, paintRings, ringArea, ringsBounds, type Rings } from './shapes'
import { AreaFinder, type AreaRequest, type AreaSettings, type FillPicture } from './smartFill'
import { createTestCanvas } from './testCanvas'

const PAGE = { width: 2048, height: 2048 }
const SCALE = 0.25
const SETTINGS: AreaSettings = { tolerance: 0.35, gap: 24, grow: 0, smooth: 0 }

/** Draws at page coordinates and hands back what the fill would see. */
function picture(draw: (ctx: CanvasRenderingContext2D) => void): FillPicture {
  const size = PAGE.width * SCALE
  const ctx = createTestCanvas(size, size).getContext('2d')! as CanvasRenderingContext2D
  ctx.scale(SCALE, SCALE)
  ctx.lineWidth = 16
  ctx.lineJoin = 'round'
  draw(ctx)
  return { width: size, height: size, scale: SCALE, pixels: ctx.getImageData(0, 0, size, size).data }
}

function search(source: FillPicture, change: Partial<AreaRequest> & { at?: [number, number] }) {
  const finder = new AreaFinder()
  finder.setPicture(source)
  const { at, ...rest } = change
  return finder.find({
    ...{ page: PAGE, base: null, settings: SETTINGS, allowOpen: false },
    steps: at ? [{ mode: 'add', kind: 'tap', x: at[0], y: at[1] }] : [],
    ...rest,
  })
}
const area = (rings: Rings) => Math.abs(rings.reduce((sum, r) => sum + ringArea(r), 0))

const box = (ctx: CanvasRenderingContext2D) => ctx.strokeRect(500, 500, 600, 800)
/** The same box with an opening in its right side. */
const openBox = (gap: number) => (ctx: CanvasRenderingContext2D) => {
  ctx.moveTo(1100, 900 - gap / 2)
  ctx.lineTo(1100, 500)
  ctx.lineTo(500, 500)
  ctx.lineTo(500, 1300)
  ctx.lineTo(1100, 1300)
  ctx.lineTo(1100, 900 + gap / 2)
  ctx.stroke()
}

describe('smart fill', () => {
  it('ends in the middle of the outline', () => {
    const { rings, problem } = search(picture(box), { at: [800, 900] })
    expect(problem).toBeNull()
    expect(rings).toHaveLength(1)
    const { x, y, w, h } = ringsBounds(rings)!
    for (const [is, should] of [[x, 500], [y, 500], [w, 600], [h, 800]]) {
      expect(Math.abs(is! - should!)).toBeLessThanOrEqual(6)
    }
  })

  it.each([20, 60])('closes an opening of %i in the line', (gap) => {
    const { rings } = search(picture(openBox(gap)), { at: [800, 900] })
    expect(area(rings) / (600 * 800)).toBeCloseTo(1, 1)
    expect(insideRings(rings, 1200, 900)).toBe(false)
  })

  it('never fills the page by accident, unless asked to', () => {
    const wide = picture(openBox(500))
    expect(search(wide, { at: [800, 900] })).toMatchObject({ rings: [], problem: 'open' })
    expect(search(wide, { at: [100, 100] }).problem).toBe('open')
    const all = search(wide, { at: [100, 100], allowOpen: true })
    expect(area(all.rings)).toBeGreaterThan(2048 * 2048 * 0.7)
  })

  it('keeps openings clear and joins areas tapped one after the other', () => {
    const source = picture((ctx) => {
      box(ctx)
      ctx.strokeRect(700, 700, 200, 200)
    })
    const { rings } = search(source, { at: [600, 600] })
    expect(rings).toHaveLength(2)
    expect(insideRings(rings, 800, 800)).toBe(false)
    const both = search(source, {
      steps: [
        { mode: 'add', kind: 'tap', x: 600, y: 600 },
        { mode: 'add', kind: 'tap', x: 800, y: 800 },
      ],
    })
    expect(both.rings).toHaveLength(1)
  })

  it('covers shading inside the garment, also where it touches the outline', () => {
    const source = picture((ctx) => {
      box(ctx)
      ctx.fillStyle = 'rgba(40, 40, 60, 0.6)'
      ctx.fillRect(500, 900, 250, 300)
      for (let y = 560; y < 860; y += 30) ctx.strokeRect(850, y, 200, 1)
    })
    const { rings } = search(source, { at: [800, 1250] })
    expect(area(rings) / (600 * 800)).toBeCloseTo(1, 1)
    expect(insideRings(rings, 560, 1000)).toBe(true)
    expect(insideRings(rings, 440, 1000)).toBe(false)
  })

  it('does not run through a painted shape next to the garment', () => {
    const source = picture((ctx) => {
      box(ctx)
      ctx.fillStyle = '#c02030'
      ctx.fillRect(500, 1300, 600, 500)
    })
    const { rings } = search(source, { at: [800, 900] })
    expect(insideRings(rings, 800, 1400)).toBe(false)
    expect(insideRings(rings, 800, 1250)).toBe(true)
  })

  it('selects a painted shape by its colour, and tolerance decides how much', () => {
    const source = picture((ctx) => {
      ctx.fillStyle = '#c02030'
      ctx.fillRect(500, 500, 300, 300)
      ctx.fillStyle = '#c05060'
      ctx.fillRect(800, 500, 300, 300)
    })
    const strict = search(source, { at: [600, 600], settings: { ...SETTINGS, tolerance: 0.05 } })
    expect(insideRings(strict.rings, 1000, 600)).toBe(false)
    const loose = search(source, { at: [600, 600] })
    expect(insideRings(loose.rings, 1000, 600)).toBe(true)
    expect(loose.onPaint).toBe(true)
  })

  it('explains a tap on a line and forgives one beside it', () => {
    const thick = picture((ctx) => {
      ctx.lineWidth = 28
      box(ctx)
    })
    expect(search(thick, { at: [500, 900] }).problem).toBe('line')
    expect(search(picture(box), { at: [508, 900] }).rings).toHaveLength(1)
  })

  it('grows, shrinks and smooths the edge', () => {
    const source = picture(box)
    const at: [number, number] = [800, 900]
    const wide = (grow: number) => ringsBounds(search(source, { at, settings: { ...SETTINGS, grow } }).rings)!.w
    expect(wide(20) - wide(0)).toBeCloseTo(40, -1)
    expect(wide(0) - wide(-20)).toBeCloseTo(40, -1)
    const smooth = search(source, { at, settings: { ...SETTINGS, smooth: 40 } }).rings
    expect(insideRings(smooth, 508, 508)).toBe(false)
    expect(insideRings(smooth, 800, 512)).toBe(true)
  })

  it('adds and removes with a lasso, also one that crosses itself', () => {
    const square = (x: number, y: number, s: number) => new Float32Array([x, y, x + s, y, x + s, y + s, x, y + s])
    const finder = new AreaFinder()
    const twice = new Float32Array([...square(400, 400, 400), ...square(400, 400, 400)])
    const { rings } = finder.find({
      ...{ page: PAGE, base: null, settings: SETTINGS, allowOpen: false },
      steps: [
        { mode: 'add', kind: 'lasso', ring: twice },
        { mode: 'remove', kind: 'lasso', ring: square(500, 500, 100) },
      ],
    })
    expect(area(rings) / (400 * 400 - 100 * 100)).toBeCloseTo(1, 1)
    expect(insideRings(rings, 550, 550)).toBe(false)
  })
})

describe('outlines', () => {
  it('stay the same when they are turned into a mask and back', () => {
    const mask = { width: 200, height: 200, scale: 1, data: new Uint8Array(40_000) }
    const circle = Float32Array.from({ length: 200 }, (_, i) =>
      i % 2 ? 100 + 60 * Math.sin((i >> 1) / (50 / Math.PI)) : 100 + 60 * Math.cos((i >> 1) / (50 / Math.PI)),
    )
    paintRings(mask, [circle], 1)
    const [ring, ...others] = outline(mask)
    expect(others).toHaveLength(0)
    expect(Math.abs(ringArea(ring!)) / Math.abs(ringArea(circle))).toBeCloseTo(1, 1)
    expect(ring!.length).toBeLessThan(400)
  })

  it('reach the edge of the page', () => {
    const mask = { width: 50, height: 50, scale: 1, data: new Uint8Array(2500).fill(1) }
    const { x, y, w, h } = ringsBounds(outline(mask))!
    expect(Math.max(x, y)).toBeLessThanOrEqual(0)
    expect(Math.min(x + w, y + h)).toBeGreaterThanOrEqual(50)
  })

  it('ignores the picture of another page when an area is only drawn around', () => {
    const finder = new AreaFinder()
    finder.setPicture(picture(box))
    const page = { width: 1024, height: 3000 }
    const ring = new Float32Array([100, 2000, 900, 2000, 900, 2800, 100, 2800])
    const { rings } = finder.find({
      ...{ page, base: null, settings: SETTINGS, allowOpen: false },
      steps: [{ mode: 'add', kind: 'lasso', ring }],
    })
    const { x, y, w, h } = ringsBounds(rings)!
    for (const [value, wanted] of [[x, 100], [y, 2000], [w, 800], [h, 800]] as const) expect(Math.abs(value - wanted)).toBeLessThan(6)
  })

  it('names the step that failed and keeps the others', () => {
    const { failed, problem, rings } = search(picture(box), {
      steps: [
        { mode: 'add', kind: 'tap', x: 800, y: 900 },
        { mode: 'add', kind: 'tap', x: 200, y: 200 },
      ],
    })
    expect([failed, problem]).toEqual([1, 'open'])
    expect(area(rings)).toBeGreaterThan(400_000)
  })
})
