import { useRef, useState } from 'react'
import { DrawingCanvas } from '@/components/studio/DrawingCanvas'
import { canvasSrcForModel, type ModelChoice } from '@/assets/modelLibrary'
import { DEFAULT_BRUSH_ENGINE, type BrushEngineState } from '@/lib/professionalBrushes'
import type { FillOp } from '@/lib/fills'
import type { Stroke, ToolKind } from '@/lib/strokes'
import { runDeviceComparison } from './deviceTest'
import styles from './canvas.module.css'
import '@/styles/global.css'
import '@/components/studio/DrawingCanvas.module.css'

export function BaselineApp() {
  const [strokes, setStrokes] = useState<Stroke[]>([])
  const [fills, setFills] = useState<FillOp[]>([])
  const [tool, setTool] = useState<ToolKind>('draw')
  const [past, setPast] = useState<Stroke[][]>([])
  const [report, setReport] = useState('')
  const engine: BrushEngineState = DEFAULT_BRUSH_ENGINE
  const host = useRef<HTMLDivElement>(null)
  const reference = canvasSrcForModel('female-straight' as ModelChoice, 'front')

  return (
    <div className={styles.app}>
      <header className={styles.bar}>
        <strong>Original canvas</strong>
        <a href="/canvas-v2/">Canvas 2.0</a>
        <button type="button" onClick={() => {
          const previous = past[past.length - 1]
          if (!previous) return
          setPast(past.slice(0, -1))
          setStrokes(previous)
        }}>Undo</button>
        <button type="button" onClick={() => { setStrokes([]); setFills([]) }}>Clear</button>
      </header>
      <div ref={host} className={styles.stageHost} data-testid="baseline-stage">
        <DrawingCanvas
          strokes={strokes}
          fills={fills}
          activeTool={tool}
          brushColor="#1C1C1E"
          brushSize={1.75}
          brushEngine={engine}
          referenceUrl={reference}
          referenceOpacity={0.9}
          immersive
          framed={false}
          onStrokeComplete={(stroke) => {
            setPast((items) => [...items, strokes])
            setStrokes((items) => [...items, stroke])
          }}
          onFillComplete={(fill) => setFills((items) => [...items, fill])}
        />
      </div>
      <div className={styles.tools}>
        <button type="button" aria-pressed={tool === 'draw'} onClick={() => setTool('draw')}>Draw</button>
        <button type="button" aria-pressed={tool === 'erase'} onClick={() => setTool('erase')}>Eraser</button>
        <button type="button" onClick={() => {
          const stage = host.current
          void runDeviceComparison(stage, 'Original canvas').then(setReport)
        }}>Test</button>
        {report ? <button type="button" onClick={() => void navigator.clipboard.writeText(report)}>Copy report</button> : null}
      </div>
      {report ? <pre className={styles.report}>{report}</pre> : null}
      <p className={styles.note}>Original FashionRise canvas, isolated for comparison. Nothing here is saved to production.</p>
    </div>
  )
}
