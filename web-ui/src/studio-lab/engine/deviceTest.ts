import { BRUSHES } from './brushes'
import { distribution, PerfMonitor, type Distribution, type PerfSnapshot } from './perfMonitor'
import { fillWithStress, seededRandom, wanderingPath } from './stressScene'
import type { StudioEngine } from './studioEngine'
import { DEFAULT_SHAPE_STYLE, makeButtonRow, moveShape, shapeFromDrag } from './shapeModel'
import { boundsOfItems } from './artworkDocument'
import { createId, type BrushId, type FabricId, type LayerFill, type ShapeRecord } from './types'
import type { Point, Size } from './viewport'

export type DeviceTestScene = {
  id: string
  label: string
  document: Size
  layers: number
  strokes: number
  drawnStrokes: number
  strokeMs: number
}

export const DEVICE_TEST_SCENES: DeviceTestScene[] = [
  {
    id: 'rapid',
    label: 'Rapid strokes',
    document: { width: 2048, height: 2732 },
    layers: 1,
    strokes: 0,
    drawnStrokes: 20,
    strokeMs: 350,
  },
  {
    id: 'complex',
    label: 'Complex artwork',
    document: { width: 2048, height: 2732 },
    layers: 4,
    strokes: 1000,
    drawnStrokes: 8,
    strokeMs: 700,
  },
  {
    id: 'large',
    label: 'Large document',
    document: { width: 4096, height: 5461 },
    // Every layer is covered edge to edge here, which is the worst case for memory.
    layers: 3,
    strokes: 1500,
    drawnStrokes: 8,
    strokeMs: 700,
  },
]

/** `first` is one stroke right after picking the brush, with none of its textures prepared. */
export type BrushTestResult = { brush: BrushId; first: PerfSnapshot; draw: PerfSnapshot }

export type GarmentTestResult = {
  scene: DeviceTestScene
  /** From a tap to the shape on the screen. */
  tap: Distribution
  /** The same after a slider moved. */
  refine: Distribution
  recolor: PerfSnapshot
  /** Moving, turning and resizing a fabric. */
  fabric: PerfSnapshot
  /** Drawing lines above three garments with fabrics. */
  over: PerfSnapshot
  /** Drawing on a layer that only shows inside a garment. */
  inside: PerfSnapshot
  navigate: PerfSnapshot
  memoryMb: number
}

export type DeviceTest = {
  scenes: (DeviceTestResult | DeviceTestFailure)[]
  brushes: BrushTestResult[]
  garments: (GarmentTestResult | DeviceTestFailure)[]
  shapes: ShapeTestResult[]
}

export type ShapeTestResult = {
  label: string
  placeMs: number
  draw: PerfSnapshot
  moveMs: number
  memoryMb: number
}

export type DeviceTestFailure = { scene: DeviceTestScene; error: string }

export type DeviceTestResult = {
  scene: DeviceTestScene
  loadMs: number
  /** One stroke in the moment the artwork has opened. */
  first: PerfSnapshot
  draw: PerfSnapshot
  navigate: PerfSnapshot
  /** Undo and redo by swapping kept tiles. */
  history: Distribution
  /** The same steps after their pixels were dropped, so tiles are rebuilt from vectors. */
  historyRebuild: Distribution
  /** The most in use while drawing without a pause, and once a pause let the engine save some. */
  memoryMb: { drawing: number; resting: number }
}

/** Matches a fast digitizer: several samples arrive for every displayed frame. */
const SAMPLES_PER_SECOND = 240
const NAVIGATE_MS = 1500
const FIRST_STROKE_MS = 700
const ZOOM_GESTURES = 5

/** Gives the frame's own time. Stops the test when the page is closed while it runs. */
async function nextFrame(engine: StudioEngine): Promise<number> {
  const at = await new Promise<number>((resolve) => requestAnimationFrame(resolve))
  if (engine.isDisposed) throw new Error('The device test was stopped.')
  return at
}

async function drawScriptedStroke(
  engine: StudioEngine,
  path: number[],
  durationMs: number,
  liftAfterMs: number,
): Promise<void> {
  const total = path.length / 4
  const startedAt = performance.now()
  let sent = 0
  while (sent < total) {
    const now = performance.now()
    const due = Math.min(total, Math.floor(((now - startedAt) / durationMs) * total) + 1)
    for (; sent < due; sent += 1) {
      const point = { x: path[sent * 4]!, y: path[sent * 4 + 1]! }
      const pressure = path[sent * 4 + 2]!
      // Stamp each sample with when a real digitizer would have produced it.
      const sampledAt = startedAt + (sent / total) * durationMs
      if (sent === 0) engine.beginStroke(point, pressure, sampledAt)
      else engine.addSample(point, pressure, sampledAt)
    }
    await nextFrame(engine)
  }
  // Fingers lift at any moment within a frame, not right after one.
  await new Promise((resolve) => setTimeout(resolve, liftAfterMs))
  engine.endStroke()
  await nextFrame(engine)
}

async function navigate(engine: StudioEngine, center: Point): Promise<void> {
  engine.setNavigating(true)
  const startedAt = performance.now()
  let spread = 60
  for (;;) {
    const t = (performance.now() - startedAt) / NAVIGATE_MS
    if (t >= 1) break
    const next = 60 + 90 * Math.sin(Math.PI * t)
    engine.pinch(
      [
        { x: center.x - spread, y: center.y },
        { x: center.x + spread, y: center.y },
      ],
      [
        { x: center.x - next + 1, y: center.y + 1 },
        { x: center.x + next + 1, y: center.y + 1 },
      ],
    )
    spread = next
    await nextFrame(engine)
  }
  engine.setNavigating(false)
  await nextFrame(engine)
}

async function undoRedoAll(engine: StudioEngine, steps: number): Promise<Distribution> {
  engine.perf.reset()
  for (const step of ['undo', 'redo'] as const) {
    for (let i = 0; i < steps; i += 1) {
      engine[step]()
      await nextFrame(engine)
    }
  }
  return engine.perf.snapshot().history
}

function totalMemory(engine: StudioEngine): number {
  const { layers, history, screen } = engine.memoryBytes()
  return Math.round((layers + history + screen) / 1024 / 1024)
}

const REST_CHECK_MS = 700
const REST_AT_MOST_MS = 8000

/** Waits until the engine stops giving memory back. */
async function memoryAtRest(engine: StudioEngine): Promise<number> {
  const until = performance.now() + REST_AT_MOST_MS
  let last = -1
  for (let now = totalMemory(engine); now !== last && performance.now() < until; now = totalMemory(engine)) {
    last = now
    await new Promise((resolve) => setTimeout(resolve, REST_CHECK_MS))
    await nextFrame(engine)
  }
  return totalMemory(engine)
}

const STEADY_FRAMES = 12
const STEADY_AT_MOST_MS = 4000

/** Waits for a run of even frames, so what came before is not measured again. */
async function untilSteady(engine: StudioEngine): Promise<void> {
  engine.document.finishGraphics()
  const until = performance.now() + STEADY_AT_MOST_MS
  let even = 0
  let last = performance.now()
  let shortest = Infinity
  while (even < STEADY_FRAMES && performance.now() < until) {
    await nextFrame(engine)
    const now = performance.now()
    const gap = now - last
    last = now
    if (gap > 4) shortest = Math.min(shortest, gap)
    even = gap < Math.max(shortest * 1.6, 20) ? even + 1 : 0
  }
}

/** One stroke on its own, to show what the user meets at that moment. */
async function measureFirstStroke(engine: StudioEngine, page: Size, unit: number): Promise<PerfSnapshot> {
  engine.perf.reset()
  const samples = Math.round((FIRST_STROKE_MS / 1000) * SAMPLES_PER_SECOND)
  await drawScriptedStroke(engine, wanderingPath(seededRandom(5), page, samples, 14 * unit), FIRST_STROKE_MS, 5)
  await nextFrame(engine)
  await nextFrame(engine)
  return engine.perf.snapshot()
}

export async function runScene(
  engine: StudioEngine,
  scene: DeviceTestScene,
  center: Point,
): Promise<DeviceTestResult> {
  const doc = engine.createDocument(scene.document)
  const loadStart = performance.now()
  await fillWithStress(doc, scene.strokes, scene.layers)
  const loadMs = performance.now() - loadStart
  const previous = engine.openDocument(doc)
  try {
    // Draw in the middle of the stack so layers above and below both matter.
    engine.selectLayer(doc.layers[Math.floor(doc.layers.length / 2)]!.id)
    await nextFrame(engine)
    await nextFrame(engine)

    const unit = scene.document.width / 2048
    engine.setStyle({ brush: 'ink', size: 14 * unit })
    const first = await measureFirstStroke(engine, scene.document, unit)
    await untilSteady(engine)

    const random = seededRandom(99)
    engine.perf.reset()
    for (let i = 0; i < scene.drawnStrokes; i += 1) {
      engine.setStyle({ brush: i % 5 === 4 ? 'eraser' : 'ink', size: 14 * unit })
      const samples = Math.round((scene.strokeMs / 1000) * SAMPLES_PER_SECOND)
      const path = wanderingPath(random, scene.document, samples, 14 * unit)
      await drawScriptedStroke(engine, path, scene.strokeMs, (i * 5) % 16)
    }
    await nextFrame(engine)
    const draw = engine.perf.snapshot()
    const drawing = totalMemory(engine)
    const resting = await memoryAtRest(engine)

    const history = await undoRedoAll(engine, scene.drawnStrokes)
    doc.dropHistoryPixels()
    const historyRebuild = await undoRedoAll(engine, scene.drawnStrokes)

    engine.perf.reset()
    for (let i = 0; i < ZOOM_GESTURES; i += 1) await navigate(engine, center)
    await nextFrame(engine)
    await nextFrame(engine)
    const navigation = engine.perf.snapshot()

    return {
      scene,
      loadMs,
      first,
      draw,
      navigate: navigation,
      history,
      historyRebuild,
      memoryMb: { drawing, resting },
    }
  } finally {
    engine.openDocument(previous).dispose()
  }
}

const BRUSH_PAGE: Size = { width: 2048, height: 2732 }
const BRUSH_STROKES = 3
const BRUSH_STROKE_MS = 700

/** Every brush at its normal size, on artwork of 1,000 strokes. */
export async function runBrushScene(engine: StudioEngine): Promise<BrushTestResult[]> {
  const doc = engine.createDocument(BRUSH_PAGE)
  await fillWithStress(doc, 1000, 4)
  const previous = engine.openDocument(doc)
  const results: BrushTestResult[] = []
  try {
    engine.selectLayer(doc.layers[1]!.id)
    for (const { id, defaults } of Object.values(BRUSHES)) {
      const random = seededRandom(41)
      await untilSteady(engine)
      engine.painter.textures.dispose()
      engine.setStyle({ brush: id, ...defaults, ...(id === 'eraser' ? { hardness: 0.3 } : {}) })
      await nextFrame(engine)
      const first = await measureFirstStroke(engine, BRUSH_PAGE, 1)
      await untilSteady(engine)
      engine.perf.reset()
      for (let i = 0; i < BRUSH_STROKES; i += 1) {
        const samples = Math.round((BRUSH_STROKE_MS / 1000) * SAMPLES_PER_SECOND)
        const path = wanderingPath(random, BRUSH_PAGE, samples, 14)
        await drawScriptedStroke(engine, path, BRUSH_STROKE_MS, (i * 5) % 16)
      }
      await nextFrame(engine)
      await nextFrame(engine)
      results.push({ brush: id, first, draw: engine.perf.snapshot() })
    }
    return results
  } finally {
    engine.openDocument(previous).dispose()
  }
}

const GARMENT_STROKES = 4
const GARMENT_STROKE_MS = 700
const DRAG_MS = 1500
const TAPS = 4

/** Garments the size of real ones: a top, trousers and a wide skirt. */
const GARMENTS: { shape: number[]; fabric: FabricId }[] = [
  { shape: [0.3, 0.18, 0.7, 0.18, 0.74, 0.42, 0.26, 0.42], fabric: 'silk' },
  { shape: [0.32, 0.44, 0.68, 0.44, 0.72, 0.92, 0.55, 0.92, 0.5, 0.55, 0.45, 0.92, 0.28, 0.92], fabric: 'denim' },
  { shape: [0.04, 0.5, 0.24, 0.5, 0.26, 0.86, 0.02, 0.86], fabric: 'lace' },
]

/** Calls `change` before every frame, as a finger on a slider does. */
async function drag(engine: StudioEngine, change: (t: number) => void): Promise<PerfSnapshot> {
  await untilSteady(engine)
  const perf = new PerfMonitor()
  const startedAt = performance.now()
  for (let t = 0; t < 1; t = (performance.now() - startedAt) / DRAG_MS) {
    change(t)
    perf.frame(await nextFrame(engine), 0, 0, null)
  }
  return perf.snapshot()
}

async function drawSome(engine: StudioEngine, page: Size, unit: number): Promise<PerfSnapshot> {
  await untilSteady(engine)
  const random = seededRandom(23)
  engine.perf.reset()
  for (let i = 0; i < GARMENT_STROKES; i += 1) {
    const samples = Math.round((GARMENT_STROKE_MS / 1000) * SAMPLES_PER_SECOND)
    await drawScriptedStroke(engine, wanderingPath(random, page, samples, 14 * unit), GARMENT_STROKE_MS, (i * 5) % 16)
  }
  await nextFrame(engine)
  await nextFrame(engine)
  return engine.perf.snapshot()
}

/** Finding, colouring and dressing garments on artwork that is already heavy. */
export async function runGarmentScene(
  engine: StudioEngine,
  scene: DeviceTestScene,
  center: Point,
): Promise<GarmentTestResult> {
  const page = scene.document
  const doc = engine.createDocument(page)
  await fillWithStress(doc, scene.strokes, scene.layers)
  const previous = engine.openDocument(doc)
  try {
    const unit = page.width / 2048
    engine.setStyle({ brush: 'ink', size: 14 * unit })
    await untilSteady(engine)

    const taps: number[] = []
    const refines: number[] = []
    for (let i = 0; i < TAPS; i += 1) {
      const step = { mode: 'add', kind: 'tap', x: page.width * (0.2 + 0.2 * i), y: page.height * 0.5 } as const
      const find = (grow: number) =>
        engine.worker.findArea({
          ...{ page, base: null, steps: [step], allowOpen: true },
          settings: { tolerance: 0.35, gap: 24, grow, smooth: 2 },
        })
      const startedAt = performance.now()
      await engine.worker.setPicture(await engine.samplePicture('visible'))
      await find(0)
      await nextFrame(engine)
      taps.push(performance.now() - startedAt)
      const refinedAt = performance.now()
      await find(4)
      await nextFrame(engine)
      refines.push(performance.now() - refinedAt)
    }

    const fills = GARMENTS.map(({ shape, fabric }, i) => {
      const id = createId('garment')
      const rings = [Float32Array.from(shape, (v, at) => v * (at % 2 ? page.height : page.width))]
      const fill: LayerFill = {
        color: '#7fa6cf',
        lining: false,
        fabric: {
          ...{ source: { kind: 'builtin', id: fabric }, repeat: 'straight', tint: null },
          ...{ scale: 1, angle: 0, opacity: 1, x: page.width / 2, y: page.height / 2 },
        },
      }
      engine.showDraft({ id, name: `Garment ${i + 1}`, rings, material: null }, { fill, above: null })
      engine.editGarments((d) => d.keepDraft())
      return { id, rings, fill, layerId: doc.fillLayer(id)!.id }
    })
    await engine.fabricsReady()

    const trousers = fills[1]!
    const { fabric } = trousers.fill
    engine.focusGarment(trousers.rings, trousers.layerId)
    const recolor = await drag(engine, (t) => {
      const red = Math.round(255 * t).toString(16).padStart(2, '0')
      engine.setFill(trousers.layerId, { ...trousers.fill, color: `#${red}5080`, fabric: null })
    })
    const dressed = await drag(engine, (t) => {
      const placed = { ...fabric!, x: page.width * (0.4 + 0.2 * t), scale: 0.5 + 1.5 * t, angle: Math.round(90 * t) }
      engine.setFill(trousers.layerId, { ...trousers.fill, fabric: placed })
    })
    engine.focusGarment(null)

    engine.selectLayer(doc.layers.filter((l) => !l.fill).at(-1)!.id)
    const over = await drawSome(engine, page, unit)
    engine.editGarments((d) => d.paintInside(trousers.id) !== null)
    const inside = await drawSome(engine, page, unit)
    engine.perf.reset()
    for (let i = 0; i < ZOOM_GESTURES; i += 1) await navigate(engine, center)
    await nextFrame(engine)
    await nextFrame(engine)
    return {
      ...{ scene, tap: distribution(taps), refine: distribution(refines), recolor, fabric: dressed, over, inside },
      navigate: engine.perf.snapshot(),
      memoryMb: totalMemory(engine),
    }
  } finally {
    engine.focusGarment(null)
    engine.openDocument(previous).dispose()
    void engine.worker.setPicture(null)
  }
}

async function dressPage(engine: StudioEngine, page: Size): Promise<void> {
  for (const [i, { shape, fabric }] of GARMENTS.slice(0, 2).entries()) {
    const id = createId('garment')
    const rings = [Float32Array.from(shape, (v, at) => v * (at % 2 ? page.height : page.width))]
    const fill: LayerFill = {
      color: '#7fa6cf',
      lining: false,
      fabric: {
        ...{ source: { kind: 'builtin', id: fabric }, repeat: 'straight', tint: null },
        ...{ scale: 1, angle: 0, opacity: 1, x: page.width / 2, y: page.height / 2 },
      },
    }
    engine.showDraft({ id, name: `Garment ${i + 1}`, rings, material: null }, { fill, above: null })
    engine.editGarments((d) => d.keepDraft())
  }
  await engine.fabricsReady()
}

async function runShapeScene(
  engine: StudioEngine,
  label: string,
  page: Size,
  count: number,
  details = false,
  strokes = 0,
  dressed = false,
): Promise<ShapeTestResult> {
  const doc = engine.createDocument(page)
  if (strokes > 0) await fillWithStress(doc, strokes, 2)
  const previous = engine.openDocument(doc)
  try {
    if (dressed) {
      await dressPage(engine, page)
      const ink = doc.layers.filter((layer) => !layer.fill).at(-1)
      if (ink) engine.selectLayer(ink.id)
    }
    const shapes: ShapeRecord[] = []
    const cols = Math.ceil(Math.sqrt(count))
    for (let i = 0; i < count; i += 1) {
      const x = 40 + (i % cols) * ((page.width - 80) / cols)
      const y = 40 + Math.floor(i / cols) * ((page.height - 80) / cols)
      shapes.push(shapeFromDrag('circle', { x, y }, { x: x + 28, y: y + 28 }, DEFAULT_SHAPE_STYLE))
    }
    if (details) {
      shapes.push(
        makeButtonRow({ x: 200, y: 400 }, { x: 900, y: 700 }, 8, 22, 'fourHole', DEFAULT_SHAPE_STYLE, 40, true, null),
      )
    }
    const started = performance.now()
    const pageBounds = { x: 0, y: 0, w: page.width, h: page.height }
    doc.replaceItems(doc.activeLayer.id, [...doc.activeLayer.items, ...shapes], pageBounds)
    const placeMs = performance.now() - started
    engine.refresh()
    await untilSteady(engine)
    if (details) engine.symmetry = { axis: 'vertical', at: page.width / 2 }
    const draw = await drawSome(engine, page, page.width / 2048)
    engine.symmetry = null
    const moveStart = performance.now()
    const moved = shapes.map((shape) => moveShape(shape, 6, 4))
    const kept = doc.activeLayer.items.filter((item) => item.kind !== 'shape')
    doc.replaceItems(doc.activeLayer.id, [...kept, ...moved], boundsOfItems([...shapes, ...moved]))
    const moveMs = performance.now() - moveStart
    return { label, placeMs, draw, moveMs, memoryMb: totalMemory(engine) }
  } finally {
    engine.symmetry = null
    engine.openDocument(previous).dispose()
  }
}

/** Runs everything on temporary documents, then restores the user's brush. */
export async function runDeviceTest(
  engine: StudioEngine,
  center: Point,
  onProgress: (label: string) => void,
): Promise<DeviceTest> {
  const { brush, color, settings } = engine.getState()
  const test: DeviceTest = { scenes: [], brushes: [], garments: [], shapes: [] }
  engine.setTesting(true)
  try {
    for (const scene of DEVICE_TEST_SCENES) {
      onProgress(scene.label)
      try {
        test.scenes.push(await runScene(engine, scene, center))
      } catch (error) {
        if (engine.isDisposed) throw error
        // Not fitting on this device is a result too; keep the scenes that did.
        test.scenes.push({ scene, error: error instanceof Error ? error.message : 'Failed' })
      }
    }
    onProgress('Brushes')
    test.brushes = await runBrushScene(engine)
    for (const scene of DEVICE_TEST_SCENES.filter((s) => s.strokes > 0)) {
      onProgress(`Garments, ${scene.label.toLowerCase()}`)
      try {
        test.garments.push(await runGarmentScene(engine, scene, center))
      } catch (error) {
        if (engine.isDisposed) throw error
        test.garments.push({ scene, error: error instanceof Error ? error.message : 'Failed' })
      }
    }
    for (const count of [100, 500, 1000]) {
      onProgress(`${count} shapes`)
      test.shapes.push(await runShapeScene(engine, `${count} shapes`, { width: 2048, height: 2732 }, count))
    }
    onProgress('Button row, mirror and a 4K page')
    test.shapes.push(await runShapeScene(engine, 'Button row and mirrored drawing', { width: 2048, height: 2732 }, 24, true))
    test.shapes.push(await runShapeScene(engine, 'Moving a selection', { width: 2048, height: 2732 }, 80, false, 200))
    test.shapes.push(await runShapeScene(engine, 'Shapes over fabrics', { width: 2048, height: 2732 }, 40, true, 0, true))
    test.shapes.push(await runShapeScene(engine, '4K page with shapes', { width: 4096, height: 5461 }, 200))
    test.shapes.push(
      await runShapeScene(engine, '4K page with garments, fabrics and shapes', { width: 4096, height: 5461 }, 120, true, 80, true),
    )
    return test
  } finally {
    for (const id of Object.values(BRUSHES).map((b) => b.id)) {
      engine.setStyle({ brush: id, ...settings[id] })
    }
    engine.setStyle({ brush, color })
    engine.setTesting(false)
    engine.perf.reset()
  }
}
