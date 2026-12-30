/**
 * Benchmark page, built only by scripts/studio-lab/benchmark.mjs. It mounts either
 * the current DrawingCanvas or the lab engine, full screen, in a production build,
 * so both receive the same browser input and neither pays for React's dev mode.
 */
import { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { DrawingCanvas } from '@/components/studio/DrawingCanvas'
import { DEFAULT_BRUSH_ENGINE, type BrushKind } from '@/lib/professionalBrushes'
import type { FillOp } from '@/lib/fills'
import type { Stroke } from '@/lib/strokes'
import { fitPage, type ViewportState } from '@/lib/viewportTransform'
import type { ArtworkDocument } from '../engine/artworkDocument'
import { InputController } from '../engine/inputController'
import { createStressStrokes } from '../engine/stressScene'
import { StudioEngine } from '../engine/studioEngine'
import type { BrushId } from '../engine/types'

type BenchApi = {
  ready: boolean
  /** Input samples stored for the most recent stroke. */
  lastStrokeSamples: () => number
  strokeCount: () => number
}

declare global {
  interface Window {
    studioLabBench: BenchApi
  }
}

const params = new URLSearchParams(window.location.search)
const existing = Number(params.get('strokes') ?? 0)
const brush = (params.get('brush') ?? 'tapered') as BrushKind
// Stable references, as in the real studio: DrawingCanvas re-rasterizes all artwork
// whenever the fills array identity changes, and its own default is new every render.
const NO_FILLS: FillOp[] = []
const BRUSH_ENGINE = { ...DEFAULT_BRUSH_ENGINE, brushKind: brush }

function publish(api: BenchApi): void {
  window.studioLabBench = api
}

function CurrentEngine() {
  const [strokes, setStrokes] = useState<Stroke[]>(() =>
    createStressStrokes(existing, { width: 768, height: 1024 }).map((s) => ({
      id: s.id,
      tool: s.brush === 'eraser' ? 'erase' : 'draw',
      points: [...s.points].filter((_, i) => i % 4 !== 3),
      color: s.color,
      size: s.size,
      opacity: s.opacity,
    })),
  )
  const [viewport, setViewport] = useState<ViewportState>(() =>
    fitPage({ width: window.innerWidth, height: window.innerHeight }),
  )
  useEffect(() => {
    publish({
      ready: true,
      lastStrokeSamples: () => (strokes.at(-1)?.points.length ?? 0) / 3,
      strokeCount: () => strokes.length,
    })
  }, [strokes])
  return (
    <div style={{ width: '100%', height: '100%', background: '#f8f4f0' }}>
      <DrawingCanvas
        strokes={strokes}
        fills={NO_FILLS}
        activeTool="draw"
        brushColor="#1a1a1f"
        brushSize={4}
        brushOpacity={1}
        brushEngine={BRUSH_ENGINE}
        referenceUrl={null}
        referenceOpacity={1}
        onStrokeComplete={(stroke) => setStrokes((all) => [...all, stroke])}
        framed={false}
        immersive
        viewport={viewport}
        onViewportChange={setViewport}
      />
    </div>
  )
}

function lastPoints(doc: ArtworkDocument): number {
  const last = doc.activeLayer.items.at(-1)
  return last?.kind === 'stroke' ? last.points.length : 0
}

function LabEngine() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current!
    const engine = new StudioEngine(canvas)
    const labBrush = (params.get('labBrush') ?? 'ink') as BrushId
    engine.setStyle({ brush: labBrush, ...(labBrush === 'ink' ? { size: 10.67 } : {}) })
    if (params.has('hardness')) engine.setStyle({ hardness: Number(params.get('hardness')) })
    engine.resize(window.innerWidth, window.innerHeight, window.devicePixelRatio)
    const doc = engine.createDocument({ width: 2048, height: 2732 })
    doc.loadStrokes(doc.activeLayer, createStressStrokes(existing, doc))
    engine.openDocument(doc).dispose()
    const input = new InputController(canvas.parentElement!, engine)
    publish({
      ready: true,
      lastStrokeSamples: () => lastPoints(doc) / 4,
      strokeCount: () => doc.strokeCount,
    })
    return () => {
      input.dispose()
      engine.dispose()
    }
  }, [])
  return (
    <div style={{ position: 'relative', height: '100%', overflow: 'hidden', touchAction: 'none' }}>
      <canvas ref={ref} style={{ display: 'block', width: '100%', height: '100%' }} />
    </div>
  )
}

createRoot(document.getElementById('root')!).render(
  params.get('engine') === 'current' ? <CurrentEngine /> : <LabEngine />,
)
