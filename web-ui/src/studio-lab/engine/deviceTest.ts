import type { PerfSnapshot } from './perfMonitor'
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
    layers: 8,
    strokes: 1500,
    drawnStrokes: 8,
    strokeMs: 700,
  },
]

export type DeviceTestResult = {
  scene: DeviceTestScene
  loadMs: number
  draw: PerfSnapshot
  navigate: PerfSnapshot
  history: PerfSnapshot['history']
  memoryMb: { layers: number; history: number; screen: number }
}

/** Matches a fast digitizer: several samples arrive for every displayed frame. */
const SAMPLES_PER_SECOND = 240
const NAVIGATE_MS = 1500

function nextFrame(): Promise<number> {
  return new Promise((resolve) => requestAnimationFrame(resolve))
}

async function drawScriptedStroke(
  engine: StudioEngine,
  path: number[],
  durationMs: number,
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
    await nextFrame()
  }
  engine.endStroke()
  await nextFrame()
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
    await nextFrame()
  }
  engine.setNavigating(false)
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
    await nextFrame()
    await nextFrame()

    const random = seededRandom(99)
    const unit = scene.document.width / 2048
    engine.perf.reset()
    for (let i = 0; i < scene.drawnStrokes; i += 1) {
      engine.setStyle({ tool: i % 5 === 4 ? 'eraser' : 'pen', size: 14 * unit })
      const samples = Math.round((scene.strokeMs / 1000) * SAMPLES_PER_SECOND)
      const path = wanderingPath(random, scene.document, samples, 14 * unit)
      await drawScriptedStroke(engine, path, scene.strokeMs)
    }
    const draw = engine.perf.snapshot()
    const memory = engine.memoryBytes()

    engine.perf.reset()
    for (let i = 0; i < scene.drawnStrokes; i += 1) {
      engine.undo()
      await nextFrame()
    }
    for (let i = 0; i < scene.drawnStrokes; i += 1) {
      engine.redo()
      await nextFrame()
    }
    const history = engine.perf.snapshot().history

    engine.perf.reset()
    await navigate(engine, center)
    const navigation = engine.perf.snapshot()

    const mb = (bytes: number) => Math.round(bytes / 1024 / 1024)
    return {
      scene,
      loadMs,
      draw,
      navigate: navigation,
      history,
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
): Promise<DeviceTestResult[]> {
  const style = engine.style
  const results: DeviceTestResult[] = []
  try {
    for (const scene of DEVICE_TEST_SCENES) {
      onProgress(scene.label)
      results.push(await runScene(engine, scene, center))
    }
  } finally {
    engine.setStyle(style)
    engine.perf.reset()
  }
  return results
}
