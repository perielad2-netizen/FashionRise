import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ArtworkDocument } from './artworkDocument'
import { InputController } from './inputController'
import { StudioEngine } from './studioEngine'
import { createTestCanvas, largestDifference, onScreen, pixels, rgbaAt } from './testCanvas'

const WIDTH = 360
const HEIGHT = 420
let frames: FrameRequestCallback[] = []

function flushFrames(): void {
  for (let i = 0; i < 5 && frames.length > 0; i += 1) {
    const batch = frames
    frames = []
    for (const callback of batch) callback(performance.now())
  }
}

function setup(historyBytes?: number) {
  const canvas = createTestCanvas(WIDTH, HEIGHT)
  // 300 is not a multiple of the tile size, so edge tiles overhang the paper.
  const doc = new ArtworkDocument({
    width: 300,
    height: 400,
    tileSize: 64,
    historyBytes,
    createCanvas: createTestCanvas,
  })
  const engine = new StudioEngine(canvas, { document: doc, createCanvas: createTestCanvas })
  engine.resize(WIDTH, HEIGHT, 1)
  flushFrames()
  return { canvas, doc, engine }
}

function stroke(engine: StudioEngine, points: [number, number][], finish = true): void {
  engine.beginStroke({ x: points[0]![0], y: points[0]![1] }, 0.5, performance.now())
  points.slice(1).forEach(([x, y], i) => {
    engine.addSample({ x, y }, 0.5, performance.now())
    if (i % 3 === 0) flushFrames()
  })
  flushFrames()
  if (finish) engine.endStroke()
  flushFrames()
}

const diagonal = (offset: number): [number, number][] =>
  Array.from({ length: 30 }, (_, i) => [offset + i * 8, 40 + i * 11])

/** What a from-scratch repaint of the same state looks like. */
function repainted(engine: StudioEngine, canvas: HTMLCanvasElement): Uint8ClampedArray {
  engine.resize(WIDTH, HEIGHT, 1)
  flushFrames()
  return pixels(canvas)
}

/** Share of pixels that differ by more than anti-aliasing would explain. */
function shareDiffering(a: Uint8ClampedArray, b: Uint8ClampedArray): number {
  let differing = 0
  for (let i = 0; i < a.length; i += 4) {
    if (Math.max(...[0, 1, 2].map((c) => Math.abs(a[i + c]! - b[i + c]!))) > 40) differing += 1
  }
  return differing / (a.length / 4)
}

beforeEach(() => {
  frames = []
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => frames.push(callback))
  vi.stubGlobal('cancelAnimationFrame', () => {
    frames = []
  })
})
afterEach(() => vi.unstubAllGlobals())

describe('StudioEngine rendering', () => {
  it('leaves partial repaints identical to a full repaint after every step', () => {
    const { canvas, engine, doc } = setup()
    const check = () => {
      const incremental = pixels(canvas)
      expect(largestDifference(incremental, repainted(engine, canvas))).toBeLessThanOrEqual(2)
    }
    engine.setStyle({ color: '#cc3366', size: 26 })
    stroke(engine, diagonal(10))
    check()
    // Runs off the right edge of the paper, into the overhanging part of the last tiles.
    stroke(engine, diagonal(120))
    check()
    engine.addLayer()
    engine.setStyle({ color: '#224488', opacity: 0.5 })
    stroke(engine, diagonal(40))
    check()
    engine.addLayer()
    stroke(engine, diagonal(-60))
    check()
    engine.selectLayer(doc.layers[1]!.id)
    engine.setLayerOpacity(doc.layers[1]!.id, 0.7)
    engine.setLayerOpacity(doc.layers[2]!.id, 0.4)
    flushFrames()
    stroke(engine, diagonal(20))
    check()
    engine.setStyle({ tool: 'eraser', opacity: 1 })
    stroke(engine, diagonal(35))
    check()
    engine.undo()
    check()
    engine.redo()
    check()
  })

  it.each([
    ['from the whole page', 1],
    ['from a close-up that hides part of the page', 2.5],
  ])('shows the right picture during a gesture and a sharp one after it, %s', (_, zoom) => {
    const { canvas, engine } = setup()
    engine.setStyle({ color: '#224488', size: 50 })
    stroke(engine, diagonal(10))
    engine.addLayer()
    engine.setStyle({ color: '#cc3366', opacity: 0.5 })
    stroke(engine, diagonal(-50))
    if (zoom !== 1) engine.zoomBy(zoom)
    flushFrames()

    const painted = pixels(canvas)
    engine.setNavigating(true)
    engine.zoomBy(0.8)
    engine.panBy(-60, -90)
    flushFrames()
    const during = onScreen(canvas, '#0c1220')
    // The point of the technique: the gesture itself paints nothing.
    expect(largestDifference(pixels(canvas), painted)).toBe(0)
    engine.setNavigating(false)
    flushFrames()
    const after = pixels(canvas)
    expect(largestDifference(onScreen(canvas, '#0c1220'), after)).toBe(0)

    expect(shareDiffering(during, after)).toBeLessThan(0.02)
    engine.zoomBy(1.0001)
    flushFrames()
    expect(shareDiffering(after, pixels(canvas))).toBeLessThan(0.001)
  })

  it('shows an undo made during a gesture', () => {
    const { canvas, engine } = setup()
    const blank = pixels(canvas)
    engine.setStyle({ size: 60 })
    stroke(engine, diagonal(10))
    engine.setNavigating(true)
    engine.undo()
    flushFrames()
    expect(largestDifference(pixels(canvas), blank)).toBe(0)
    engine.panBy(1, 0)
    engine.panBy(-1, 0)
    flushFrames()
    expect(largestDifference(onScreen(canvas, '#0c1220'), blank)).toBe(0)
  })

  it('does not show old artwork when a second gesture follows an edit', () => {
    const { canvas, engine } = setup()
    engine.setStyle({ color: '#cc3366', size: 60 })
    engine.zoomBy(2.5)
    const zoomOut = () => {
      engine.setNavigating(true)
      engine.zoomBy(0.4)
      flushFrames()
      const during = onScreen(canvas, '#0c1220')
      engine.setNavigating(false)
      flushFrames()
      expect(shareDiffering(during, pixels(canvas))).toBeLessThan(0.02)
      engine.zoomBy(2.5)
      flushFrames()
    }
    zoomOut()
    stroke(engine, diagonal(10))
    zoomOut()
    engine.undo()
    zoomOut()
    engine.redo()
    zoomOut()
  })

  it('undo during a stroke drops only that stroke', () => {
    const { doc, engine } = setup()
    stroke(engine, diagonal(10))
    stroke(engine, diagonal(60), false)
    engine.redo()
    expect(engine.isDrawing).toBe(true)
    engine.undo()
    expect(engine.isDrawing).toBe(false)
    expect(doc.strokeCount).toBe(1)
  })

  it('keeps the stroke when the screen rotates while drawing', () => {
    const { doc, engine } = setup()
    stroke(engine, diagonal(10), false)
    engine.resize(HEIGHT, WIDTH, 1)
    expect(doc.strokeCount).toBe(1)
  })

  it('reports a stroke that did not fit in memory and removes its preview', () => {
    const { canvas, doc, engine } = setup()
    const before = pixels(canvas)
    vi.spyOn(doc, 'commitStroke').mockImplementation(() => {
      throw new Error('This artwork has reached the memory limit.')
    })
    stroke(engine, diagonal(10))
    expect(engine.getState().notice).toMatch(/memory limit/)
    expect(largestDifference(pixels(canvas), before)).toBe(0)
  })

  it('measures long freezes but not a finger held still', () => {
    const { engine } = setup()
    const tick = (at: number) => {
      const batch = frames
      frames = []
      for (const callback of batch) callback(at)
    }
    engine.beginStroke({ x: 20, y: 20 }, 0.5, 0)
    for (let i = 0; i < 60; i += 1) tick(1000 + i * 16)
    expect(engine.perf.snapshot().missedFramePercent).toBe(0)
    expect(engine.perf.snapshot().frameInterval.count).toBe(59)
    tick(1000 + 59 * 16 + 2500)
    expect(engine.perf.snapshot().frameInterval.max).toBe(2500)
  })

  it('stops scheduling and frees documents opened after it was disposed', () => {
    const { engine } = setup()
    engine.dispose()
    const late = new ArtworkDocument({ width: 64, height: 64, createCanvas: createTestCanvas })
    const dispose = vi.spyOn(late, 'dispose')
    engine.openDocument(late)
    engine.fit()
    expect(dispose).toHaveBeenCalled()
    expect(frames).toHaveLength(0)
  })

  it('never paints outside the paper', () => {
    const { canvas, engine } = setup()
    engine.setStyle({ color: '#ff0000', size: 40 })
    stroke(engine, diagonal(120))
    const view = engine.getView()
    const x = Math.round(300 * view.scale + view.tx) + 4
    const y = Math.round(287 * view.scale + view.ty)
    expect(rgbaAt(pixels(canvas), WIDTH, x - 8, y)).toEqual([255, 0, 0, 255])
    const workspace = rgbaAt(pixels(canvas), WIDTH, WIDTH - 1, 0)
    expect(rgbaAt(pixels(canvas), WIDTH, x, y)).toEqual(workspace)
    expect(rgbaAt(repainted(engine, canvas), WIDTH, x, y)).toEqual(workspace)
  })

  it('shows the live stroke before it is committed', () => {
    const { canvas, engine } = setup()
    engine.setStyle({ color: '#ff0000', size: 30 })
    const view = engine.getView()
    stroke(engine, diagonal(10), false)
    const x = Math.round((10 + 10 * 8) * view.scale + view.tx)
    const y = Math.round((40 + 10 * 11) * view.scale + view.ty)
    expect(rgbaAt(pixels(canvas), WIDTH, x, y)).toEqual([255, 0, 0, 255])
    expect(engine.getState().canUndo).toBe(false)
  })

  it.each(['pen', 'eraser'] as const)('previews a live %s stroke as it will be committed', (tool) => {
    const { canvas, doc, engine } = setup()
    engine.setStyle({ color: '#224488', size: 60 })
    stroke(engine, diagonal(10))
    engine.addLayer()
    stroke(engine, diagonal(-40))
    engine.selectLayer(doc.layers[0]!.id)
    engine.setLayerOpacity(doc.layers[0]!.id, 0.4)
    flushFrames()

    // Sharp corners leave the provisional tail far from the smoothed line.
    const zigzag = Array.from({ length: 24 }, (_, i): [number, number] => [
      20 + i * 11,
      i % 2 ? 80 : 300,
    ])
    engine.setStyle({ tool, color: '#dd2222', size: 12, opacity: 0.6 })
    engine.beginStroke({ x: 20, y: 300 }, 0.5, 0)
    for (const [x, y] of zigzag) {
      engine.addSample({ x, y }, 0.5, 0)
      flushFrames()
    }
    const live = pixels(canvas)
    engine.endStroke()
    const committed = pixels(canvas)

    expect(shareDiffering(live, committed)).toBeLessThan(0.002)
  })

  it('removes every trace of a cancelled stroke', () => {
    const { canvas, engine } = setup()
    stroke(engine, diagonal(30))
    const before = pixels(canvas)
    engine.setStyle({ opacity: 0.5, color: '#00aa55', size: 40 })
    stroke(engine, diagonal(0), false)
    expect(largestDifference(pixels(canvas), before)).toBeGreaterThan(50)
    engine.cancelStroke()
    expect(largestDifference(pixels(canvas), before)).toBe(0)
  })

  it('keeps the style a stroke started with', () => {
    const { doc, engine } = setup()
    engine.setStyle({ color: '#ff0000' })
    stroke(engine, diagonal(10), false)
    engine.setStyle({ color: '#0000ff', tool: 'eraser' })
    engine.endStroke()
    expect(doc.activeLayer.strokes[0]).toMatchObject({ color: '#ff0000', tool: 'pen' })
  })

  it('notifies the UI once per stroke, never per sample', () => {
    const { engine } = setup()
    const listener = vi.fn()
    engine.subscribe(listener)
    stroke(engine, diagonal(10), false)
    expect(listener).not.toHaveBeenCalled()
    engine.endStroke()
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('explains why a hidden layer cannot be drawn on', () => {
    const { doc, engine } = setup()
    engine.setLayerVisible(doc.activeLayerId, false)
    expect(engine.beginStroke({ x: 10, y: 10 }, 0.5, 0)).toBe(false)
    expect(engine.getState().notice).toMatch(/hidden/)
  })
})

type FakePointer = {
  pointerId?: number
  pointerType?: string
  x: number
  y: number
  pressure?: number
  coalesced?: FakePointer[]
  buttons?: number
}

function pointerEvent(type: string, p: FakePointer): Event {
  const event = new Event(type, { cancelable: true, bubbles: true })
  Object.defineProperties(event, {
    pointerId: { value: p.pointerId ?? 1 },
    pointerType: { value: p.pointerType ?? 'touch' },
    clientX: { value: p.x },
    clientY: { value: p.y },
    pressure: { value: p.pressure ?? 0.5 },
    button: { value: 0 },
    buttons: { value: p.buttons ?? 1 },
    getCoalescedEvents: {
      value: () => (p.coalesced ?? []).map((c) => pointerEvent(type, { ...p, ...c })),
    },
  })
  return event
}

describe('InputController', () => {
  function setupInput() {
    const base = setup()
    const element = document.createElement('div')
    const input = new InputController(element, base.engine)
    const fire = (type: string, p: FakePointer) => {
      element.dispatchEvent(pointerEvent(type, p))
      flushFrames()
    }
    return { ...base, input, fire }
  }

  it('draws with one finger and uses every merged sample', () => {
    const { doc, fire } = setupInput()
    fire('pointerdown', { x: 100, y: 100 })
    fire('pointermove', {
      x: 160,
      y: 100,
      coalesced: [
        { x: 120, y: 100 },
        { x: 140, y: 110 },
        { x: 160, y: 100 },
      ],
    })
    fire('pointerup', { x: 160, y: 100 })
    expect(doc.activeLayer.strokes).toHaveLength(1)
    expect(doc.activeLayer.strokes[0]!.points).toHaveLength(12)
  })

  it('cancels the stroke and zooms when a second finger lands', () => {
    const { doc, engine, fire } = setupInput()
    const before = engine.getView().scale
    fire('pointerdown', { pointerId: 1, x: 150, y: 200 })
    fire('pointermove', { pointerId: 1, x: 140, y: 200 })
    fire('pointerdown', { pointerId: 2, x: 200, y: 200 })
    fire('pointermove', { pointerId: 2, x: 320, y: 200 })
    expect(engine.getView().scale).toBeGreaterThan(before * 2)
    fire('pointerup', { pointerId: 2, x: 320, y: 200 })
    fire('pointermove', { pointerId: 1, x: 60, y: 300 })
    fire('pointerup', { pointerId: 1, x: 60, y: 300 })
    expect(doc.strokeCount).toBe(0)

    fire('pointerdown', { pointerId: 3, x: 150, y: 200 })
    fire('pointermove', { pointerId: 3, x: 190, y: 220 })
    fire('pointerup', { pointerId: 3, x: 190, y: 220 })
    expect(doc.strokeCount).toBe(1)
  })

  it('records pen pressure and stops fingers from drawing afterwards', () => {
    const { doc, engine, fire } = setupInput()
    fire('pointerdown', { pointerId: 9, x: 200, y: 300 })
    fire('pointerdown', { pointerId: 1, pointerType: 'pen', x: 100, y: 100, pressure: 0.1 })
    fire('pointermove', { pointerId: 9, x: 220, y: 320 })
    fire('pointermove', { pointerId: 1, pointerType: 'pen', x: 150, y: 120, pressure: 0.9 })
    fire('pointerup', { pointerId: 1, pointerType: 'pen', x: 150, y: 120, pressure: 0 })
    fire('pointerup', { pointerId: 9, x: 220, y: 320 })
    expect(doc.strokeCount).toBe(1)
    const points = doc.activeLayer.strokes[0]!.points
    expect(points[2]).toBeCloseTo(0.1)
    expect(points[5]).toBeCloseTo(0.9)

    const before = engine.getView()
    fire('pointerdown', { pointerId: 10, x: 200, y: 200 })
    fire('pointermove', { pointerId: 10, x: 230, y: 210 })
    fire('pointerup', { pointerId: 10, x: 230, y: 210 })
    expect(doc.strokeCount).toBe(1)
    expect(engine.getView().tx).toBeCloseTo(before.tx + 30)
  })

  it.each(['pointercancel', 'lostpointercapture'])('discards the stroke on %s', (type) => {
    const { doc, engine, fire } = setupInput()
    fire('pointerdown', { x: 100, y: 100 })
    fire('pointermove', { x: 150, y: 120 })
    fire(type, { x: 150, y: 120 })
    expect(engine.isDrawing).toBe(false)
    expect(doc.strokeCount).toBe(0)
  })

  it('discards the stroke when the window loses focus or the page closes', () => {
    const { engine, input, fire } = setupInput()
    fire('pointerdown', { x: 100, y: 100 })
    window.dispatchEvent(new Event('blur'))
    expect(engine.isDrawing).toBe(false)
    fire('pointerup', { x: 100, y: 100 })
    fire('pointerdown', { x: 100, y: 100 })
    expect(engine.isDrawing).toBe(true)
    input.dispose()
    expect(engine.isDrawing).toBe(false)
  })

  it('finishes a mouse stroke whose release happened outside the window', () => {
    const { doc, engine, fire } = setupInput()
    fire('pointerdown', { pointerType: 'mouse', x: 100, y: 100 })
    fire('pointermove', { pointerType: 'mouse', x: 150, y: 120 })
    fire('pointermove', { pointerType: 'mouse', x: 200, y: 120, buttons: 0 })
    expect(engine.isDrawing).toBe(false)
    expect(doc.strokeCount).toBe(1)
  })

  it('measures finger, pen and zoom separately, from release to painted frame', async () => {
    const { engine, fire } = setupInput()
    const line = (pointerType: string, pointerId: number) => {
      fire('pointerdown', { pointerId, pointerType, x: 100, y: 100, pressure: 0.2 })
      fire('pointermove', { pointerId, pointerType, x: 150, y: 120, pressure: 0.8 })
      flushFrames()
      fire('pointerup', { pointerId, pointerType, x: 150, y: 120 })
    }
    line('touch', 1)
    fire('pointerdown', { pointerId: 2, x: 100, y: 200 })
    fire('pointerdown', { pointerId: 3, x: 200, y: 200 })
    fire('pointermove', { pointerId: 3, x: 260, y: 200 })
    flushFrames()
    fire('pointerup', { pointerId: 2, x: 100, y: 200 })
    fire('pointerup', { pointerId: 3, x: 260, y: 200 })
    line('pen', 4)

    const { touch, pen, mouse, zoom } = engine.realInput
    await vi.waitFor(() => {
      flushFrames()
      expect(touch.snapshot().strokeRelease.count).toBe(1)
      expect(pen.snapshot().strokeRelease.count).toBe(1)
      expect(zoom.snapshot().navigationRelease.count).toBe(1)
    })
    expect(mouse.snapshot().strokeRelease.count).toBe(0)
    expect(pen.snapshot().pressure!.min).toBeCloseTo(0.2)
    expect(pen.snapshot().pressure!.max).toBeCloseTo(0.8)

    engine.resetRealInput()
    expect(engine.realInput.touch.snapshot().strokeRelease.count).toBe(0)
  })
})
