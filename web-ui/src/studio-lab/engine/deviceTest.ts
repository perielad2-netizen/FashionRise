import type { Distribution, PerfSnapshot } from './perfMonitor'
import { fillWithStress, seededRandom, wanderingPath } from './stressScene'
import type { StudioEngine } from './studioEngine'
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

export type DeviceTestFailure = { scene: DeviceTestScene; error: string }

export type DeviceTestResult = {
  scene: DeviceTestScene
  loadMs: number
  draw: PerfSnapshot
  navigate: PerfSnapshot
  /** Undo and redo by swapping kept tiles. */
  history: Distribution
  /** The same steps after their pixels were dropped, so tiles are rebuilt from vectors. */
  historyRebuild: Distribution
  memoryMb: { layers: number; history: number; screen: number }
}

/** Matches a fast digitizer: several samples arrive for every displayed frame. */
const SAMPLES_PER_SECOND = 240
const NAVIGATE_MS = 1500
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
  const total = path.length / 3
  const startedAt = performance.now()
  let sent = 0
  while (sent < total) {
    const now = performance.now()
    const due = Math.min(total, Math.floor(((now - startedAt) / durationMs) * total) + 1)
    for (; sent < due; sent += 1) {
      const point = { x: path[sent * 3]!, y: path[sent * 3 + 1]! }
      const pressure = path[sent * 3 + 2]!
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

    const random = seededRandom(99)
    const unit = scene.document.width / 2048
    engine.perf.reset()
    for (let i = 0; i < scene.drawnStrokes; i += 1) {
      engine.setStyle({ tool: i % 5 === 4 ? 'eraser' : 'pen', size: 14 * unit })
      const samples = Math.round((scene.strokeMs / 1000) * SAMPLES_PER_SECOND)
      const path = wanderingPath(random, scene.document, samples, 14 * unit)
      await drawScriptedStroke(engine, path, scene.strokeMs, (i * 5) % 16)
    }
    await nextFrame(engine)
    const draw = engine.perf.snapshot()
    const memory = engine.memoryBytes()

    const history = await undoRedoAll(engine, scene.drawnStrokes)
    doc.dropHistoryPixels()
    const historyRebuild = await undoRedoAll(engine, scene.drawnStrokes)

    engine.perf.reset()
    for (let i = 0; i < ZOOM_GESTURES; i += 1) await navigate(engine, center)
    await nextFrame(engine)
    await nextFrame(engine)
    const navigation = engine.perf.snapshot()

    const mb = (bytes: number) => Math.round(bytes / 1024 / 1024)
    return {
      scene,
      loadMs,
      draw,
      navigate: navigation,
      history,
      historyRebuild,
      memoryMb: {
        layers: mb(memory.layers),
        history: mb(memory.history),
        screen: mb(memory.screen),
      },
    }
  } finally {
    engine.openDocument(previous).dispose()
  }
}

/** Runs every scene on temporary documents, then restores the user's drawing and brush. */
export async function runDeviceTest(
  engine: StudioEngine,
  center: Point,
  onProgress: (label: string) => void,
): Promise<(DeviceTestResult | DeviceTestFailure)[]> {
  const style = engine.style
  const results: (DeviceTestResult | DeviceTestFailure)[] = []
  try {
    for (const scene of DEVICE_TEST_SCENES) {
      onProgress(scene.label)
      try {
        results.push(await runScene(engine, scene, center))
      } catch (error) {
        if (engine.isDisposed) throw error
        // Not fitting on this device is a result too; keep the scenes that did.
        results.push({ scene, error: error instanceof Error ? error.message : 'Failed' })
      }
    }
  } finally {
    engine.setStyle(style)
    engine.perf.reset()
  }
  return results
}
