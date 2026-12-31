import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ArtworkDocument } from './artworkDocument'
import { InputController } from './inputController'
import { StudioEngine } from './studioEngine'
import { createTestCanvas, largestDifference, layerPixels, onScreen, pixels, rgbaAt } from './testCanvas'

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

function pointsOf(doc: ArtworkDocument): Float32Array {
  const [item] = doc.activeLayer.items
  if (item?.kind !== 'stroke') throw new Error('expected a stroke')
  return item.points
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
    engine.updateLayer(doc.layers[1]!.id, { opacity: 0.7 })
    engine.updateLayer(doc.layers[2]!.id, { opacity: 0.4 })
    flushFrames()
    stroke(engine, diagonal(20))
    check()
    engine.setStyle({ brush: 'eraser' })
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
    const during = onScreen(canvas, '#171b2b')
    // The point of the technique: the gesture itself paints nothing.
    expect(largestDifference(pixels(canvas), painted)).toBe(0)
    engine.setNavigating(false)
    flushFrames()
    const after = pixels(canvas)
    expect(largestDifference(onScreen(canvas, '#171b2b'), after)).toBe(0)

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
    expect(largestDifference(onScreen(canvas, '#171b2b'), blank)).toBe(0)
  })

  it('does not show old artwork when a second gesture follows an edit', () => {
    const { canvas, engine } = setup()
    engine.setStyle({ color: '#cc3366', size: 60 })
    engine.zoomBy(2.5)
    const zoomOut = () => {
      engine.setNavigating(true)
      engine.zoomBy(0.4)
      flushFrames()
      const during = onScreen(canvas, '#171b2b')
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

  it('leaves partial repaints identical to a full one with blending and clipping', () => {
    const { canvas, engine, doc } = setup()
    const check = () => {
      flushFrames()
      const incremental = pixels(canvas)
      // Scaling a clipped part of a tile can round a few edge pixels differently.
      expect(largestDifference(incremental, repainted(engine, canvas))).toBeLessThanOrEqual(8)
    }
    engine.setStyle({ color: '#ddaa66', size: 90 })
    stroke(engine, diagonal(20))
    engine.addLayer()
    engine.updateLayer(doc.activeLayerId, { clipped: true, blend: 'multiply' })
    engine.setStyle({ color: '#6688cc', size: 40 })
    stroke(engine, diagonal(50))
    check()
    engine.addLayer()
    engine.updateLayer(doc.activeLayerId, { clipped: true, opacity: 0.6 })
    stroke(engine, diagonal(-10))
    check()
    engine.addLayer()
    engine.updateLayer(doc.activeLayerId, { blend: 'screen' })
    stroke(engine, diagonal(-60))
    check()
    // Draw on the base, under everything that is clipped to it or blends with it.
    engine.selectLayer(doc.layers[0]!.id)
    engine.setStyle({ color: '#aa3355', size: 30 })
    stroke(engine, diagonal(90))
    check()
    engine.undoLayer()
    check()
  })

  it('shows clipped paint only on the layer below, live and committed', () => {
    const { canvas, engine, doc } = setup()
    engine.setStyle({ color: '#ff0000', size: 40 })
    stroke(engine, [[40, 200], [120, 200], [150, 200]])
    engine.addLayer()
    engine.updateLayer(doc.activeLayerId, { clipped: true })
    engine.setStyle({ color: '#0000ff', size: 20 })
    const view = engine.getView()
    const at = (x: number) =>
      rgbaAt(pixels(canvas), WIDTH, Math.round(x * view.scale + view.tx), Math.round(200 * view.scale + view.ty))
    stroke(engine, [[60, 200], [160, 200], [280, 200]], false)
    expect(at(100)).toEqual([0, 0, 255, 255])
    expect(at(230)).toEqual([255, 255, 255, 255])
    engine.endStroke()
    expect(at(100)).toEqual([0, 0, 255, 255])
    expect(at(230)).toEqual([255, 255, 255, 255])
  })

  it('draws under the finger when the page is turned, and resets', () => {
    const { canvas, engine, doc } = setup()
    engine.rotateTo(0.6)
    flushFrames()
    expect(engine.getState().angle).toBe(34)
    const finger = { x: 170, y: 230 }
    const place = engine.cssToDocument(finger)
    engine.setStyle({ color: '#ff0000', size: 40 })
    stroke(engine, [[place.x, place.y], [place.x + 1, place.y]])
    const seen = onScreen(canvas, '#171b2b')
    expect(rgbaAt(seen, canvas.width, finger.x, finger.y)).toEqual([255, 0, 0, 255])
    expect(doc.strokeCount).toBe(1)
    engine.fit()
    flushFrames()
    expect(engine.getState().angle).toBe(0)
    expect([canvas.width, canvas.height]).toEqual([WIDTH, HEIGHT])
  })

  it('keeps the middle of the screen in place when an angle snaps to upright', () => {
    const { engine } = setup()
    engine.zoomBy(8)
    const middle = { x: WIDTH / 2, y: HEIGHT / 2 }
    const before = engine.cssToDocument(middle)
    engine.rotateTo((3.5 * Math.PI) / 180)
    const after = engine.cssToDocument(middle)
    expect(engine.getState().angle).toBe(0)
    expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeLessThan(1)
  })

  it('keeps the reference out of the artwork and of exports that leave it out', () => {
    const { canvas, engine, doc } = setup()
    const image = createTestCanvas(10, 10)
    image.getContext('2d')!.fillRect(0, 0, 10, 10)
    doc.setReference({
      source: { kind: 'croquis', id: 'x' },
      image,
      rect: { x: 100, y: 100, w: 100, h: 200 },
      opacity: 0.5,
      visible: true,
    })
    engine.refresh()
    flushFrames()
    const view = engine.getView()
    const x = Math.round(150 * view.scale + view.tx)
    const y = Math.round(200 * view.scale + view.ty)
    expect(rgbaAt(pixels(canvas), WIDTH, x, y)[0]).toBeCloseTo(128, -1)
    engine.setStyle({ color: '#ff0000', size: 60 })
    stroke(engine, [[140, 200], [160, 200]])
    expect(rgbaAt(pixels(canvas), WIDTH, x, y)).toEqual([255, 0, 0, 255])
    expect(rgbaAt(layerPixels(doc), 300, 150, 280)[3]).toBe(0)
  })

  it('refuses to draw on or clear a locked layer', () => {
    const { doc, engine } = setup()
    stroke(engine, diagonal(10))
    engine.updateLayer(doc.activeLayerId, { locked: true })
    expect(engine.beginStroke({ x: 10, y: 10 }, 0.5, 0)).toBe(false)
    expect(engine.getState().notice).toMatch(/locked/)
    engine.clearLayer(doc.activeLayerId)
    expect(doc.strokeCount).toBe(1)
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

  it.each([
    ['ink', 0.002],
    ['fineliner', 0.002],
    ['marker', 0.004],
    ['zigzag', 0.01],
    ['twin', 0.01],
    ['lace', 0.01],
    ['pearl', 0.01],
    ['eraser', 0.002],
    ['airbrush', 0.002],
    // Grain is sampled at another size on screen than in the artwork.
    ['pencil', 0.02],
    ['charcoal', 0.03],
  ] as const)('previews a live %s stroke as it will be committed', (brush, tolerance) => {
    const { canvas, doc, engine } = setup()
    engine.setStyle({ color: '#224488', size: 60 })
    stroke(engine, diagonal(10))
    engine.addLayer()
    stroke(engine, diagonal(-40))
    engine.selectLayer(doc.layers[0]!.id)
    engine.updateLayer(doc.layers[0]!.id, { opacity: 0.4 })
    flushFrames()

    // Sharp corners leave the provisional tail far from the smoothed line.
    const zigzag = Array.from({ length: 24 }, (_, i): [number, number] => [
      20 + i * 11,
      i % 2 ? 80 : 300,
    ])
    engine.setStyle({ brush, color: '#dd2222', size: 12, opacity: 0.6 })
    engine.beginStroke({ x: 20, y: 300 }, 0.5, 0)
    for (const [x, y] of zigzag) {
      engine.addSample({ x, y }, 0.5, 0)
      flushFrames()
    }
    const live = pixels(canvas)
    engine.endStroke()
    const committed = pixels(canvas)

    expect(shareDiffering(live, committed)).toBeLessThan(tolerance)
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

  it('leaves no layer behind when the first stroke on a color is cancelled', () => {
    const { canvas, doc, engine } = setup()
    const ring = new Float32Array([20, 20, 200, 20, 200, 300, 20, 300])
    const region = { id: 'skirt', name: 'Skirt', material: null, rings: [ring] }
    engine.showDraft(region, { fill: { color: '#2040c0', fabric: null, lining: false }, above: null })
    engine.editGarments((d) => d.keepDraft())
    doc.activeLayerId = doc.fillLayer('skirt')!.id
    flushFrames()
    const before = pixels(canvas)
    const { layers } = doc
    stroke(engine, diagonal(30), false)
    expect(doc.layers).toHaveLength(layers.length + 1)
    engine.cancelStroke()
    flushFrames()
    expect(doc.layers).toEqual(layers)
    expect(doc.activeLayerId).toBe(doc.fillLayer('skirt')!.id)
    expect(largestDifference(pixels(canvas), before)).toBe(0)
    stroke(engine, diagonal(30))
    expect(doc.layers).toHaveLength(layers.length + 1)
  })

  it('keeps the style a stroke started with', () => {
    const { doc, engine } = setup()
    engine.setStyle({ color: '#ff0000' })
    stroke(engine, diagonal(10), false)
    engine.setStyle({ color: '#0000ff', brush: 'eraser' })
    engine.endStroke()
    expect(doc.activeLayer.items[0]).toMatchObject({ color: '#ff0000', brush: 'ink' })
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
    engine.updateLayer(doc.activeLayerId, { visible: false })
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
  let lastElement: HTMLElement | null = null

  function setupInput() {
    const base = setup()
    const element = document.createElement('div')
    lastElement = element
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
    expect(doc.activeLayer.items).toHaveLength(1)
    expect(pointsOf(doc)).toHaveLength(16)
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

  it('starts a zoom from where the drawing finger is, not from where it began', () => {
    const { engine, fire } = setupInput()
    fire('pointerdown', { pointerId: 1, x: 100, y: 200 })
    fire('pointermove', { pointerId: 1, x: 220, y: 200 })
    fire('pointerdown', { pointerId: 2, x: 320, y: 200 })
    const before = engine.getView()
    fire('pointermove', { pointerId: 1, x: 221, y: 200 })
    expect(engine.getView().scale / before.scale).toBeCloseTo(0.99, 1)
    expect(Math.abs(engine.getView().tx - before.tx)).toBeLessThan(5)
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
    const points = pointsOf(doc)
    expect(points[2]).toBeCloseTo(0.1)
    expect(points[6]).toBeCloseTo(0.9)

    const before = engine.getView()
    fire('pointerdown', { pointerId: 10, x: 200, y: 200 })
    fire('pointermove', { pointerId: 10, x: 230, y: 210 })
    fire('pointerup', { pointerId: 10, x: 230, y: 210 })
    expect(doc.strokeCount).toBe(1)
    expect(engine.getView().tx).toBeCloseTo(before.tx + 30)
  })

  it('turns the page only after a clear twist, and snaps to upright', () => {
    const { engine, fire } = setupInput()
    const twistTo = (degrees: number) => {
      const r = (degrees * Math.PI) / 180
      fire('pointerdown', { pointerId: 1, x: 180, y: 200 })
      fire('pointerdown', { pointerId: 2, x: 280, y: 200 })
      for (let i = 1; i <= 10; i += 1) {
        const a = (r * i) / 10
        fire('pointermove', { pointerId: 2, x: 180 + 100 * Math.cos(a), y: 200 + 100 * Math.sin(a) })
      }
      fire('pointerup', { pointerId: 1, x: 180, y: 200 })
      fire('pointerup', { pointerId: 2, x: 180, y: 200 })
    }
    twistTo(8)
    expect(engine.getView().angle).toBe(0)
    twistTo(45)
    expect(engine.getState().angle).toBeGreaterThan(25)
    twistTo(-engine.getState().angle - 12)
    expect(engine.getState().angle).toBeLessThan(5)
  })

  it('makes quick finger strokes lighter than slow ones', () => {
    const { doc } = setupInput()
    const line = (msPerStep: number) => {
      let time = 0
      const at = (x: number, type: string) => {
        const event = pointerEvent(type, { x, y: 200 })
        Object.defineProperty(event, 'timeStamp', { value: (time += msPerStep) })
        return event
      }
      return at
    }
    const pressures = [2, 60].map((step) => {
      const at = line(step)
      const element = lastElement!
      element.dispatchEvent(at(80, 'pointerdown'))
      for (let x = 90; x <= 250; x += 10) element.dispatchEvent(at(x, 'pointermove'))
      element.dispatchEvent(at(250, 'pointerup'))
      const item = doc.activeLayer.items.at(-1)!
      return item.kind === 'stroke' ? item.points.at(-2)! : 0
    })
    expect(pressures[0]).toBeLessThan(0.3)
    expect(pressures[1]).toBeGreaterThan(0.6)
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
