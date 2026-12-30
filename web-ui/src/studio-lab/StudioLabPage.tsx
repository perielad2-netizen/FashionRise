import {
  Activity,
  ArrowDown,
  ArrowUp,
  ClipboardCopy,
  Download,
  Eraser,
  Eye,
  EyeOff,
  Hand,
  Gauge,
  Layers,
  Maximize,
  MoreHorizontal,
  PenLine,
  Plus,
  Redo2,
  Trash2,
  Undo2,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { runDeviceTest, type DeviceTestFailure, type DeviceTestResult } from './engine/deviceTest'
import { InputController } from './engine/inputController'
import type { PerfSnapshot } from './engine/perfMonitor'
import { buildReport, readDevice, type RealInputResult } from './engine/report'
import { fillWithStress } from './engine/stressScene'
import type { ArtworkDocument } from './engine/artworkDocument'
import { DEFAULT_DOCUMENT, StudioEngine } from './engine/studioEngine'
import type { StrokeStyle } from './engine/types'
import type { Size } from './engine/viewport'
import styles from './StudioLabPage.module.css'

const COLORS = [
  { name: 'Ink', value: '#1a1a1f' },
  { name: 'Graphite', value: '#6b7385' },
  { name: 'Rose', value: '#d63384' },
  { name: 'Blush', value: '#f3b8c8' },
  { name: 'Skin', value: '#e2b594' },
  { name: 'Camel', value: '#a97142' },
  { name: 'Navy', value: '#1f3a68' },
  { name: 'Emerald', value: '#2f6f4f' },
  { name: 'Gold', value: '#d4a437' },
  { name: 'White', value: '#ffffff' },
]

const DOCUMENT_SIZES: { label: string; size: Size }[] = [
  { label: 'Standard 2048 × 2732', size: { width: 2048, height: 2732 } },
  { label: 'Large 3072 × 4096', size: { width: 3072, height: 4096 } },
  { label: 'Print 4096 × 5461', size: { width: 4096, height: 5461 } },
]

const MIN_SIZE = 1
const MAX_SIZE = 200

/** Squared mapping gives fine control over thin outlines. */
function sizeFromSlider(value: number): number {
  return Math.max(MIN_SIZE, Math.round(MAX_SIZE * (value / 100) ** 2))
}

function sliderFromSize(size: number): number {
  return Math.round(100 * Math.sqrt(size / MAX_SIZE))
}

type Panel = 'layers' | 'brush' | 'menu' | null

export function StudioLabPage() {
  const stageRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [session, setSession] = useState<{ engine: StudioEngine; input: InputController } | null>(null)

  useEffect(() => {
    const stage = stageRef.current
    const canvas = canvasRef.current
    if (!stage || !canvas) return
    const next = new StudioEngine(canvas)
    const input = new InputController(stage, next)
    const measure = () => {
      next.resize(stage.clientWidth, stage.clientHeight, window.devicePixelRatio || 1)
      input.updateBounds()
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(stage)
    setSession({ engine: next, input })
    return () => {
      observer.disconnect()
      input.dispose()
      next.dispose()
      setSession(null)
    }
  }, [])

  return (
    <div className={styles.root} data-testid="studio-lab">
      <div ref={stageRef} className={styles.stage}>
        <canvas ref={canvasRef} className={styles.canvas} aria-label="Drawing canvas" />
      </div>
      {session ? <StudioLabChrome {...session} /> : null}
    </div>
  )
}

function StudioLabChrome({ engine, input }: { engine: StudioEngine; input: InputController }) {
  const state = useSyncExternalStore(engine.subscribe, engine.getState)
  const [style, setStyle] = useState<StrokeStyle>(engine.style)
  const [panel, setPanel] = useState<Panel>(null)
  const [showPerf, setShowPerf] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [results, setResults] = useState<(DeviceTestResult | DeviceTestFailure)[] | null>(null)
  const [realInput, setRealInput] = useState<RealInputResult | null>(null)
  const [report, setReport] = useState<string | null>(null)
  /** The user's drawing, put aside while the finger and pen test uses its own page. */
  const [aside, setAside] = useState<ArtworkDocument | null>(null)

  const patchStyle = (patch: Partial<StrokeStyle>) => {
    engine.setStyle(patch)
    setStyle(engine.style)
  }
  const toggle = (next: Panel) => setPanel((current) => (current === next ? null : next))

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (busy || event.target instanceof HTMLInputElement || !(event.ctrlKey || event.metaKey)) return
      const key = event.key.toLowerCase()
      if (key !== 'z' && key !== 'y') return
      event.preventDefault()
      if (key === 'y' || event.shiftKey) engine.redo()
      else engine.undo()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [engine, busy])

  useEffect(() => {
    if (!state.notice) return
    const timer = window.setTimeout(() => engine.setNotice(null), 4000)
    return () => window.clearTimeout(timer)
  }, [engine, state.notice])

  const run = useCallback(
    async (label: string, task: () => Promise<void>) => {
      setPanel(null)
      setBusy(label)
      try {
        await task()
      } catch (error) {
        engine.setNotice(error instanceof Error ? error.message : 'Something went wrong.')
      } finally {
        setBusy(null)
      }
    },
    [engine],
  )

  const newDocument = (size: Size) => {
    if (state.canUndo && !window.confirm('Start a new document? The current drawing is not saved.')) {
      return
    }
    engine.openDocument(engine.createDocument(size)).dispose()
    setPanel(null)
  }

  const loadStress = () => {
    if (state.canUndo && !window.confirm('Load the test artwork? The current drawing is not saved.')) {
      return
    }
    void run('Loading 1,000 strokes', async () => {
      const doc = engine.createDocument(state.documentSize)
      await fillWithStress(doc, 1000, 4)
      engine.openDocument(doc).dispose()
    })
  }

  const exportPng = () =>
    run('Exporting', async () => {
      const url = URL.createObjectURL(await engine.exportPng())
      const link = document.createElement('a')
      link.href = url
      link.download = 'studio-lab.png'
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
    })

  const testDevice = () =>
    run('Testing this device', async () => {
      const center = { x: window.innerWidth / 2, y: window.innerHeight / 2 }
      const next = await runDeviceTest(engine, center, (label) =>
        setBusy(`Testing this device: ${label}`),
      )
      setResults(next)
      setReport(buildReport(await readDevice(), next, realInput))
    })

  const startInputTest = () =>
    run('Preparing the test drawing', async () => {
      const doc = engine.createDocument(DEFAULT_DOCUMENT)
      await fillWithStress(doc, 1000, 4)
      setAside(engine.openDocument(doc))
      engine.selectLayer(doc.layers[1]!.id)
      patchStyle({ tool: 'pen' })
      input.forgetPen()
      engine.resetRealInput()
    })

  const finishInputTest = async () => {
    if (!aside) return
    const measured: RealInputResult = {
      touch: engine.realInput.touch.snapshot(),
      pen: engine.realInput.pen.snapshot(),
      mouse: engine.realInput.mouse.snapshot(),
      zoom: engine.realInput.zoom.snapshot(),
    }
    engine.openDocument(aside).dispose()
    setAside(null)
    setRealInput(measured)
    setReport(buildReport(await readDevice(), results, measured))
  }

  return (
    <>
      <header className={styles.topBar}>
        <div className={styles.title}>
          <strong>Studio Lab</strong>
          <span className={styles.badge}>Experimental</span>
        </div>
        <div className={styles.actions} hidden={aside !== null}>
          <IconButton label="Undo" disabled={!state.canUndo} onClick={() => engine.undo()}>
            <Undo2 />
          </IconButton>
          <IconButton label="Redo" disabled={!state.canRedo} onClick={() => engine.redo()}>
            <Redo2 />
          </IconButton>
          <IconButton label="Layers" active={panel === 'layers'} onClick={() => toggle('layers')}>
            <Layers />
          </IconButton>
          <IconButton label="More" active={panel === 'menu'} onClick={() => toggle('menu')}>
            <MoreHorizontal />
          </IconButton>
        </div>
      </header>

      <div className={styles.dock} role="toolbar" aria-label="Drawing tools">
        <IconButton
          label="Pen"
          active={style.tool === 'pen'}
          onClick={() => patchStyle({ tool: 'pen' })}
        >
          <PenLine />
        </IconButton>
        <IconButton
          label="Eraser"
          active={style.tool === 'eraser'}
          onClick={() => patchStyle({ tool: 'eraser' })}
        >
          <Eraser />
        </IconButton>
        <button
          type="button"
          className={styles.colorButton}
          aria-label="Color and opacity"
          aria-expanded={panel === 'brush'}
          onClick={() => toggle('brush')}
        >
          <span style={{ background: style.color, opacity: style.opacity }} />
        </button>
        <label className={styles.size}>
          <input
            type="range"
            min={7}
            max={100}
            aria-label="Stroke width"
            value={sliderFromSize(style.size)}
            onChange={(e) => patchStyle({ size: sizeFromSlider(Number(e.target.value)) })}
          />
          <output>{style.size}px</output>
        </label>
      </div>

      {panel === 'brush' ? (
        <Sheet title="Color and opacity" onClose={() => setPanel(null)}>
          <div className={styles.swatches}>
            {COLORS.map((c) => (
              <button
                key={c.value}
                type="button"
                aria-label={c.name}
                aria-pressed={style.color === c.value}
                className={styles.swatch}
                style={{ background: c.value }}
                onClick={() => patchStyle({ color: c.value, tool: 'pen' })}
              />
            ))}
            <input
              type="color"
              aria-label="Custom color"
              className={styles.customColor}
              value={style.color}
              onChange={(e) => patchStyle({ color: e.target.value, tool: 'pen' })}
            />
          </div>
          <label className={styles.row}>
            <span>Opacity</span>
            <input
              type="range"
              min={5}
              max={100}
              value={Math.round(style.opacity * 100)}
              onChange={(e) => patchStyle({ opacity: Number(e.target.value) / 100 })}
            />
            <output>{Math.round(style.opacity * 100)}%</output>
          </label>
        </Sheet>
      ) : null}

      {panel === 'layers' ? (
        <Sheet title="Layers" onClose={() => setPanel(null)} side>
          <button type="button" className={styles.wide} onClick={() => engine.addLayer()}>
            <Plus /> Add layer
          </button>
          <ul className={styles.layers}>
            {[...state.layers].reverse().map((layer, index, list) => {
              const active = layer.id === state.activeLayerId
              return (
                <li key={layer.id} data-active={active}>
                  <div className={styles.layerRow}>
                    <IconButton
                      label={layer.visible ? `Hide ${layer.name}` : `Show ${layer.name}`}
                      onClick={() => engine.setLayerVisible(layer.id, !layer.visible)}
                    >
                      {layer.visible ? <Eye /> : <EyeOff />}
                    </IconButton>
                    <button
                      type="button"
                      className={styles.layerName}
                      aria-pressed={active}
                      onClick={() => engine.selectLayer(layer.id)}
                    >
                      {layer.name}
                      <small>
                        {layer.strokes} {layer.strokes === 1 ? 'stroke' : 'strokes'}
                      </small>
                    </button>
                  </div>
                  {active ? (
                    <div className={styles.layerTools}>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        aria-label={`${layer.name} opacity`}
                        value={Math.round(layer.opacity * 100)}
                        onChange={(e) =>
                          engine.setLayerOpacity(layer.id, Number(e.target.value) / 100)
                        }
                      />
                      <IconButton
                        label="Move layer up"
                        disabled={index === 0}
                        onClick={() => engine.moveLayer(layer.id, 1)}
                      >
                        <ArrowUp />
                      </IconButton>
                      <IconButton
                        label="Move layer down"
                        disabled={index === list.length - 1}
                        onClick={() => engine.moveLayer(layer.id, -1)}
                      >
                        <ArrowDown />
                      </IconButton>
                      <IconButton
                        label="Delete layer"
                        disabled={list.length === 1}
                        onClick={() => engine.deleteLayer(layer.id)}
                      >
                        <Trash2 />
                      </IconButton>
                    </div>
                  ) : null}
                </li>
              )
            })}
          </ul>
        </Sheet>
      ) : null}

      {panel === 'menu' ? (
        <Sheet title="Studio Lab" onClose={() => setPanel(null)} side>
          <button type="button" className={styles.wide} onClick={() => void testDevice()}>
            <Gauge /> Test this device (about 1 minute)
          </button>
          <button type="button" className={styles.wide} onClick={() => void startInputTest()}>
            <Hand /> Test my finger and pen
          </button>
          {results || realInput ? (
            <button
              type="button"
              className={styles.wide}
              onClick={() => {
                setPanel(null)
                void readDevice().then((d) => setReport(buildReport(d, results, realInput)))
              }}
            >
              <ClipboardCopy /> Show the report
            </button>
          ) : null}
          <h3>Drawing</h3>
          <button type="button" className={styles.wide} onClick={() => engine.fit()}>
            <Maximize /> Fit to screen
          </button>
          <button type="button" className={styles.wide} onClick={() => void exportPng()}>
            <Download /> Export PNG
          </button>
          <h3>New document</h3>
          {DOCUMENT_SIZES.map(({ label, size }) => (
            <button
              key={label}
              type="button"
              className={styles.wide}
              aria-pressed={size.width === state.documentSize.width}
              onClick={() => newDocument(size)}
            >
              {label}
            </button>
          ))}
          <h3>Performance</h3>
          <button
            type="button"
            className={styles.wide}
            aria-pressed={showPerf}
            onClick={() => setShowPerf((v) => !v)}
          >
            <Activity /> {showPerf ? 'Hide' : 'Show'} live measurements
          </button>
          <button type="button" className={styles.wide} onClick={loadStress}>
            Load 1,000-stroke artwork
          </button>
        </Sheet>
      ) : null}

      {showPerf && !aside ? <PerfPanel engine={engine} /> : null}
      {aside ? <InputTestPanel engine={engine} onFinish={() => void finishInputTest()} /> : null}
      {report ? (
        <ReportDialog
          report={report}
          missing={results ? (realInput ? null : 'input') : 'device'}
          onNext={() => {
            setReport(null)
            void (results ? startInputTest() : testDevice())
          }}
          onClose={() => setReport(null)}
        />
      ) : null}
      {state.notice ? (
        <div className={styles.notice} role="status">
          {state.notice}
        </div>
      ) : null}
      {busy ? (
        <div className={styles.busy} role="status">
          <span>{busy}…</span>
        </div>
      ) : null}
    </>
  )
}

function IconButton(props: {
  label: string
  active?: boolean
  disabled?: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      className={styles.icon}
      aria-label={props.label}
      aria-pressed={props.active}
      disabled={props.disabled}
      onClick={props.onClick}
    >
      {props.children}
    </button>
  )
}

function Sheet(props: {
  title: string
  side?: boolean
  onClose: () => void
  children: React.ReactNode
}) {
  return (
    <section className={styles.sheet} data-side={props.side} aria-label={props.title}>
      <div className={styles.sheetHead}>
        <h2>{props.title}</h2>
        <IconButton label="Close" onClick={props.onClose}>
          <X />
        </IconButton>
      </div>
      {props.children}
    </section>
  )
}

function PerfPanel({ engine }: { engine: StudioEngine }) {
  const [perf, setPerf] = useState<PerfSnapshot>(() => engine.perf.snapshot())
  useEffect(() => {
    const timer = window.setInterval(() => setPerf(engine.perf.snapshot()), 500)
    return () => window.clearInterval(timer)
  }, [engine])
  const memory = engine.memoryBytes()
  const mb = (bytes: number) => Math.round(bytes / 1024 / 1024)
  return (
    <dl className={styles.perf} data-testid="studio-lab-perf">
      <dt>Frame rate</dt>
      <dd>{perf.fps.toFixed(0)} fps</dd>
      <dt>Frames over 20 ms</dt>
      <dd>{perf.missedFramePercent.toFixed(1)}%</dd>
      <dt>Draw time p95</dt>
      <dd>{perf.renderCpu.p95.toFixed(1)} ms</dd>
      <dt>Input to draw p95</dt>
      <dd>{perf.inputToDraw.p95.toFixed(1)} ms</dd>
      <dt>Release delay p95</dt>
      <dd>{perf.strokeRelease.p95.toFixed(1)} ms</dd>
      <dt>Memory</dt>
      <dd>{mb(memory.layers + memory.history + memory.screen)} MB</dd>
    </dl>
  )
}

const INPUT_STEPS = [
  { key: 'touch', goal: 10, text: 'Draw quick strokes with one finger' },
  { key: 'zoom', goal: 5, text: 'Zoom in and out with two fingers' },
  { key: 'pen', goal: 10, text: 'Draw with your pen, if you have one' },
] as const

function InputTestPanel({ engine, onFinish }: { engine: StudioEngine; onFinish: () => void }) {
  const count = () =>
    INPUT_STEPS.map(({ key }) => {
      const perf = engine.realInput[key].snapshot()
      return key === 'zoom' ? perf.navigationRelease.count : perf.strokeRelease.count
    })
  const [counts, setCounts] = useState(count)
  useEffect(() => {
    const timer = window.setInterval(() => setCounts(count()), 400)
    return () => window.clearInterval(timer)
  })
  return (
    <section className={styles.inputTest} aria-label="Finger and pen test">
      <ol>
        {INPUT_STEPS.map(({ key, goal, text }, i) => (
          <li key={key} data-done={counts[i]! >= goal}>
            <span>{text}</span>
            <output>
              {Math.min(counts[i]!, goal)}/{goal}
            </output>
          </li>
        ))}
      </ol>
      <button type="button" className={styles.primary} onClick={onFinish}>
        Finish and show report
      </button>
    </section>
  )
}

function ReportDialog(props: {
  report: string
  missing: 'device' | 'input' | null
  onNext: () => void
  onClose: () => void
}) {
  const textRef = useRef<HTMLTextAreaElement>(null)
  const [copied, setCopied] = useState(false)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(props.report)
      setCopied(true)
    } catch {
      // Blocked or missing on some mobile browsers; the selection route still works there.
      textRef.current?.select()
      setCopied(document.execCommand('copy'))
    }
  }

  return (
    <div className={styles.dialog} role="dialog" aria-label="Device report">
      <h2>Device report</h2>
      <textarea ref={textRef} readOnly value={props.report} aria-label="Report text" />
      <button type="button" className={styles.primary} onClick={() => void copy()}>
        {copied ? 'Copied' : 'Copy report'}
      </button>
      <div className={styles.dialogActions}>
        {props.missing ? (
          <button type="button" className={styles.wide} onClick={props.onNext}>
            {props.missing === 'input' ? 'Next: finger and pen' : 'Next: device test'}
          </button>
        ) : null}
        <button type="button" className={styles.wide} onClick={props.onClose}>
          Close
        </button>
      </div>
    </div>
  )
}
