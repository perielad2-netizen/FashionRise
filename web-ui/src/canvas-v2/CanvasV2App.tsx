import { useEffect, useMemo, useRef, useState } from 'react'
import { canvasSrcForModel, modelHasRearAsset, type ModelChoice } from '@/assets/modelLibrary'
import { FABRIC_PRESETS, fabricStyle, solidStyle, type FillOp, type FillStyle } from '@/lib/fills'
import {
  DEFAULT_BRUSH_ENGINE,
  defaultSizeForBrushKind,
  defaultsForBrushKind,
  type BrushEngineState,
} from '@/lib/professionalBrushes'
import { INK_SWATCHES } from '@/lib/strokes'
import { preloadDefaultFabricTiles } from '@/lib/defaultFabricTiles'
import { CanvasSurface } from './CanvasSurface'
import { BrushSheet } from './BrushSheet'
import { runDeviceComparison } from './deviceTest'
import { BRUSHES } from './engine/brushes'
import { exportCanvasPng } from './exportImage'
import { LEGACY_FIXTURE } from './legacyFixture'
import { documentFromLegacyCopy, emptyDocument, type CanvasDocument, type CanvasStroke } from './model'
import { DamagedCanvasError, NewerCanvasError } from './model'
import { loadDocument, saveDocument } from './storage'
import type { BrushId } from './engine/types'
import styles from './canvas.module.css'

const userId = () => document.querySelector('meta[name="fr-canvas-user"]')?.getAttribute('content') || 'local'

export function CanvasV2App() {
  const [doc, setDoc] = useState<CanvasDocument>(() => emptyDocument())
  const [past, setPast] = useState<CanvasDocument[]>([])
  const [future, setFuture] = useState<CanvasDocument[]>([])
  const [sheet, setSheet] = useState(false)
  const [materials, setMaterials] = useState(false)
  const [pan, setPan] = useState(false)
  const [fillStyle, setFillStyle] = useState<FillStyle>(solidStyle('#1C1C1E'))
  const [engine, setEngine] = useState<BrushEngineState>(DEFAULT_BRUSH_ENGINE)
  const [notice, setNotice] = useState('Opening your design')
  const [report, setReport] = useState('')
  const [blocked, setBlocked] = useState(false)
  const ready = useRef(false)
  const stageHost = useRef<HTMLDivElement>(null)

  const side = doc.activeSide === 'back' ? doc.back : doc.front
  const reference = canvasSrcForModel(doc.model as ModelChoice, doc.activeSide)
  const sizeMax = doc.brush.drawBrush ? BRUSHES[doc.brush.drawBrush].sizeRange[1] : 40
  const sizeMin = doc.brush.drawBrush ? BRUSHES[doc.brush.drawBrush].sizeRange[0] : 0.5

  const commit = (next: CanvasDocument) => {
    setPast((items) => [...items, doc])
    setFuture([])
    setDoc(next)
  }

  const patchSide = (strokes: CanvasStroke[], fills: FillOp[]) => {
    const nextSide = { strokes, fills }
    commit(doc.activeSide === 'back' ? { ...doc, back: nextSide } : { ...doc, front: nextSide })
  }

  useEffect(() => {
    void preloadDefaultFabricTiles()
    void loadDocument(userId()).then((saved) => {
      if (saved) setDoc(saved)
      ready.current = true
      setNotice('Saved on this device only')
    }).catch((error: unknown) => {
      if (error instanceof NewerCanvasError || error instanceof DamagedCanvasError) {
        setBlocked(true)
        setNotice(`${error.message} Start a new preview drawing only if you want to replace the copy kept on this device.`)
        return
      }
      ready.current = true
      setNotice('This browser cannot save the preview. Drawings stay until the page closes.')
    })
  }, [])

  useEffect(() => {
    if (!ready.current || blocked) return
    const timer = window.setTimeout(() => {
          void saveDocument(userId(), doc).then(() => setNotice((current) => current.startsWith('Copied sample') ? current : 'Saved on this device only')).catch((error: unknown) => {
        setNotice(error instanceof Error ? error.message : 'The design could not be saved. The previous copy was left as it was.')
      })
    }, 800)
    return () => window.clearTimeout(timer)
  }, [doc, blocked])

  const download = async (background: string | null, croquis: boolean) => {
    const blob = await exportCanvasPng({ side, model: doc.model, activeSide: doc.activeSide, background, croquis })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'fashionrise-canvas-v2.png'
    link.click()
    URL.revokeObjectURL(url)
  }

  const models = useMemo(() => ['female-straight', 'male-straight'] as const, [])

  return (
    <div className={styles.app}>
      <header className={styles.bar}>
        <strong>Canvas 2.0</strong>
        <span>{notice}</span>
        <a href="/canvas-v2/baseline.html">Original canvas</a>
        <button type="button" onClick={() => {
          const previous = past[past.length - 1]
          if (!previous) return
          setPast(past.slice(0, -1))
          setFuture([doc, ...future])
          setDoc(previous)
        }}>Undo</button>
        <button type="button" onClick={() => {
          const next = future[0]
          if (!next) return
          setFuture(future.slice(1))
          setPast([...past, doc])
          setDoc(next)
        }}>Redo</button>
        <button type="button" onClick={() => patchSide([], [])}>Clear</button>
      </header>
      {blocked ? (
        <button type="button" onClick={() => {
          setBlocked(false)
          ready.current = true
          setDoc(emptyDocument())
          setNotice('Started a new preview drawing. The unreadable copy was kept.')
        }}>Start a new preview drawing</button>
      ) : null}
      <div ref={stageHost} className={styles.stageHost}>
        <CanvasSurface
          strokes={side.strokes}
          fills={side.fills}
          tool={pan ? 'pan' : doc.brush.tool}
          color={doc.brush.color}
          size={doc.brush.size}
          opacity={doc.brush.opacity}
          brushEngine={engine}
          drawBrush={doc.brush.drawBrush}
          referenceUrl={reference}
          fillStyle={fillStyle}
          onStroke={(stroke) => patchSide([...side.strokes, stroke], side.fills)}
          onFill={(fill) => patchSide(side.strokes, [...side.fills, fill])}
          onFillError={setNotice}
          onSample={(color) => setDoc({ ...doc, brush: { ...doc.brush, color, tool: 'draw' } })}
        />
      </div>
      {sheet ? (
        <BrushSheet
          color={doc.brush.color}
          legacyBrush={doc.brush.brushKind}
          drawBrush={doc.brush.drawBrush}
          onLegacy={(kind) => {
            setEngine({ ...DEFAULT_BRUSH_ENGINE, ...defaultsForBrushKind(kind) })
            setDoc({ ...doc, brush: { ...doc.brush, brushKind: kind, drawBrush: null, tool: 'draw', size: defaultSizeForBrushKind(kind) } })
            setPan(false)
            setSheet(false)
          }}
          onDraw={(brush: BrushId) => {
            const size = BRUSHES[brush].defaults.size
            setDoc({ ...doc, brush: { ...doc.brush, drawBrush: brush, tool: 'draw', size } })
            setPan(false)
            setSheet(false)
          }}
          onClose={() => setSheet(false)}
        />
      ) : null}
      {materials ? (
        <div className={styles.sheet} role="dialog" aria-label="Color and fabric">
          {INK_SWATCHES.map((swatch) => (
            <button key={swatch.id} type="button" onClick={() => {
              setFillStyle(solidStyle(swatch.color))
              setDoc({ ...doc, brush: { ...doc.brush, color: swatch.color } })
            }}>{swatch.label}</button>
          ))}
          {FABRIC_PRESETS.filter((fabric) => fabric.tileUrl).map((fabric) => (
            <button key={fabric.id} type="button" onClick={() => {
              const style = fabricStyle(fabric.id)
              if (style) setFillStyle(style)
              setDoc({ ...doc, brush: { ...doc.brush, tool: 'fill' } })
              setMaterials(false)
            }}>{fabric.label}</button>
          ))}
          <button type="button" onClick={() => setMaterials(false)}>Close</button>
        </div>
      ) : null}
      <div className={styles.tools}>
        {(['draw', 'erase', 'fill', 'eyedropper'] as const).map((tool) => (
          <button key={tool} type="button" aria-pressed={!pan && doc.brush.tool === tool} onClick={() => {
            setPan(false)
            setDoc({ ...doc, brush: { ...doc.brush, tool } })
          }}>
            {tool === 'draw' ? 'Draw' : tool === 'erase' ? 'Eraser' : tool === 'fill' ? 'Fill' : 'Color'}
          </button>
        ))}
        <button type="button" aria-pressed={pan} onClick={() => setPan(true)}>Hand</button>
        <button type="button" onClick={() => setSheet(true)}>Brushes</button>
        <button type="button" onClick={() => setMaterials(true)}>Fabric</button>
        <label>Size
          <input type="range" min={sizeMin} max={sizeMax} step={0.25} value={Math.min(sizeMax, Math.max(sizeMin, doc.brush.size))} onChange={(event) => setDoc({ ...doc, brush: { ...doc.brush, size: Number(event.target.value) } })} />
        </label>
        <label>Opacity
          <input type="range" min={0.1} max={1} step={0.05} value={doc.brush.opacity} onChange={(event) => setDoc({ ...doc, brush: { ...doc.brush, opacity: Number(event.target.value) } })} />
        </label>
        {models.map((model) => (
          <button key={model} type="button" aria-pressed={doc.model === model} onClick={() => setDoc({ ...doc, model, activeSide: 'front' })}>
            {model === 'female-straight' ? 'Female' : 'Male'}
          </button>
        ))}
        <button type="button" onClick={() => {
          if (doc.activeSide === 'front' && !modelHasRearAsset(doc.model as ModelChoice)) {
            setNotice('This croquis has no back view.')
            return
          }
          setDoc({ ...doc, activeSide: doc.activeSide === 'front' ? 'back' : 'front' })
        }}>{doc.activeSide === 'front' ? 'Front' : 'Back'}</button>
        <button type="button" onClick={() => {
          const copied = documentFromLegacyCopy(LEGACY_FIXTURE)
          commit(copied)
          setNotice('Copied sample loaded. Production drawings were not opened.')
        }}>Sample</button>
        <button type="button" onClick={() => void download('#F8F4F0', true)}>Export</button>
        <button type="button" onClick={() => void download(null, false)}>PNG</button>
        <button type="button" onClick={() => {
          const stage = stageHost.current?.querySelector('[data-testid="canvas-v2-stage"]')
          void runDeviceComparison(stage instanceof HTMLElement ? stage : null, 'Canvas 2.0').then(setReport)
        }}>Test</button>
        {report ? <button type="button" onClick={() => void navigator.clipboard.writeText(report)}>Copy report</button> : null}
      </div>
      {report ? <pre className={styles.report}>{report}</pre> : null}
      <p className={styles.note}>Private preview. Production drawings are not opened or changed here.</p>
    </div>
  )
}
