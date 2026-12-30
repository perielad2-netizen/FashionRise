import { BRUSHES } from './brushes'
import type { Distribution, PerfSnapshot } from './perfMonitor'
import { fillWithStress, seededRandom, wanderingPath } from './stressScene'
import type { StudioEngine } from './studioEngine'
import type { BrushId } from './types'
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

export type DeviceTest = {
  scenes: (DeviceTestResult | DeviceTestFailure)[]
  brushes: BrushTestResult[]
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

/** Stops the test when the page is closed while it runs. */
async function nextFrame(engine: StudioEngine): Promise<void> {
  await new Promise((resolve) => requestAnimationFrame(resolve))
  if (engine.isDisposed) throw new Error('The device test was stopped.')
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

/** Runs everything on temporary documents, then restores the user's brush. */
export async function runDeviceTest(
  engine: StudioEngine,
  center: Point,
  onProgress: (label: string) => void,
): Promise<DeviceTest> {
  const { brush, color, settings } = engine.getState()
  const test: DeviceTest = { scenes: [], brushes: [] }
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
