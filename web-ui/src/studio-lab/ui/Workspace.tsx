import {
  Brush,
  Eraser,
  FlipHorizontal2,
  LayoutGrid,
  Layers,
  Maximize2,
  Minimize2,
  MoreHorizontal,
  PaintBucket,
  ScanSearch,
  PersonStanding,
  Redo2,
  Undo2,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { ArtworkDocument } from '../engine/artworkDocument'
import { BRUSHES } from '../engine/brushes'
import { runDeviceTest, type DeviceTest } from '../engine/deviceTest'
import { buildReport, readDevice, type RealInputResult } from '../engine/report'
import { fillWithStress } from '../engine/stressScene'
import { DEFAULT_DOCUMENT, type StudioEngine } from '../engine/studioEngine'
import type { BrushId } from '../engine/types'
import { messageOf, type SaveStatus, type SessionState } from '../project/session'
import type { Studio } from '../StudioLabPage'
import { BrushSheet } from './BrushSheet'
import { nudgeSize, sizeAt, sliderAt } from './brushSize'
import { ColorSheet } from './ColorSheet'
import { IconButton, QuickSlider } from './controls'
import { CroquisSheet } from './CroquisSheet'
import { DesignPanel } from './DesignPanel'
import { GarmentPanel } from './GarmentPanel'
import { LayersSheet } from './LayersSheet'
import { MenuSheet } from './MenuSheet'
import { ProjectsScreen } from './ProjectsScreen'
import styles from './studio.module.css'
import { InputTestPanel, PerfPanel, ReportDialog } from './TestPanels'

const PRECISION_HINT = 'Precision on · Drag slowly, hold to snap'
type Panel = 'brush' | 'color' | 'layers' | 'croquis' | 'menu' | 'projects' | null

const NO_SESSION: SessionState = { project: null, save: 'unsaved', problem: null, reference: null, projects: [] }
const noSession = { subscribe: () => () => undefined, getState: () => NO_SESSION }

const SAVE_TEXT: Record<SaveStatus, string> = {
  saved: 'Saved',
  saving: 'Saving…',
  unsaved: 'Not saved yet',
  failed: 'Not saved',
}
const NOTICE_MS = 5000

export function Workspace({ engine, input, session, garments, design }: Studio) {
  const state = useSyncExternalStore(engine.subscribe, engine.getState)
  const { subscribe, getState } = session ?? noSession
  const saved = useSyncExternalStore(subscribe, getState)
  const garment = useSyncExternalStore(garments.subscribe, garments.getState)
  const drawing = useSyncExternalStore(design.subscribe, design.getState)
  const filling = garment.open
  const [panel, setPanel] = useState<Panel>(null)
  const [immersive, setImmersive] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [showPerf, setShowPerf] = useState(false)
  const [precision, setPrecision] = useState(false)
  const erasing = state.brush === 'eraser'
  const [lastBrush, setLastBrush] = useState<BrushId>(erasing ? 'ink' : state.brush)
  if (!erasing && lastBrush !== state.brush) setLastBrush(state.brush)

  const running = useRef(false)
  const run = useCallback(
    async (label: string, task: () => Promise<void>) => {
      if (running.current) return
      running.current = true
      setBusy(label)
      try {
        await task()
      } catch (error) {
        engine.setNotice(messageOf(error))
      } finally {
        running.current = false
        setBusy(null)
      }
    },
    [engine],
  )
  const start = useCallback(
    (label: string, task: () => Promise<void>) => {
      void run(label, task)
    },
    [run],
  )
  const tests = useDeviceTests({ engine, input }, run, setBusy)
  const testing = tests.aside !== null
  useEffect(() => {
    input.precision = precision && !testing && drawing.mode === 'off' && !filling
  }, [input, precision, testing, drawing.mode, filling])

  useEffect(() => {
    if (!session) {
      engine.setNotice('This browser does not allow saving here, so drawings are lost when you close the page.')
      return
    }
    start('Opening your design', async () => {
      const result = await session.start()
      if (result === 'list') setPanel('projects')
      if (result === 'new') setPanel('croquis')
      // A damaged design has more to say about itself.
      if (result === 'recovered' && !engine.getState().notice) engine.setNotice('Your drawing was recovered after the page closed unexpectedly.')
    })
  }, [engine, session, start])

  useEffect(() => {
    if (!state.notice) return
    const timer = window.setTimeout(() => engine.setNotice(null), NOTICE_MS)
    return () => window.clearTimeout(timer)
  }, [engine, state.notice])

  const close = useCallback(() => setPanel(null), [])
  const toggle = (next: Panel) => {
    garments.close()
    setPanel((current) => (current === next ? null : next))
  }
  /** While a garment is being shaped, undo takes back its last step first. */
  const undo = useCallback(() => {
    if (!garments.undo()) engine.undo()
  }, [engine, garments])
  const redo = useCallback(() => {
    if (!garments.getState().draft) engine.redo()
  }, [engine, garments])
  /** The first tap picks the tool, a tap on the picked tool opens its settings. */
  const pickTool = useCallback(
    (eraser: boolean) => {
      design.close()
      if (eraser === (engine.brush === 'eraser')) setPanel((p) => (p === 'brush' ? null : 'brush'))
      else engine.setStyle({ brush: eraser ? 'eraser' : lastBrush })
    },
    [engine, lastBrush, design],
  )

  const setFullscreen = useCallback((on: boolean) => {
    garments.close()
    setImmersive(on)
    setPanel(null)
    // Phones without this call still get the emptier screen.
    if (on) void document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => undefined)
    else if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined)
  }, [garments])
  useEffect(() => {
    const onChange = () => !document.fullscreenElement && setImmersive(false)
    document.addEventListener('fullscreenchange', onChange)
    return () => document.removeEventListener('fullscreenchange', onChange)
  }, [])

  const mustChoose = session !== null && saved.project === null && busy === null
  const blocked = busy !== null || testing || panel === 'projects' || mustChoose
  useShortcuts(engine, blocked, undo, redo, pickTool)
  const active = state.layers.find((l) => l.id === state.activeLayerId)
  const inside = active && !active.fill ? state.regions.find((r) => r.id === active.regionId) : undefined

  const exportPng = (options: { paper: boolean; reference: boolean }) =>
    start('Exporting', async () => {
      const url = URL.createObjectURL(await engine.exportPng(options))
      const link = document.createElement('a')
      link.href = url
      const name = (saved.project?.name ?? 'design').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '')
      link.download = `${name || 'design'}-${saved.project?.side ?? 'front'}.png`
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
      setPanel(null)
    })

  const brush = BRUSHES[state.brush]
  const settings = state.settings[state.brush]
  const chrome = !testing
  const setOpacity = (value: number) =>
    engine.setStyle({ opacity: Math.max(0.02, Math.round(value * 100) / 100) })

  return (
    <>
      <div className={styles.interface} data-filling={filling} inert={busy !== null}>
      {chrome && !immersive ? (
        <>
          <header className={styles.top}>
            <button
              type="button"
              className={styles.title}
              aria-label="Designs"
              disabled={!session}
              onClick={() => {
                garments.close()
                setPanel('projects')
                void session?.saveNow(true).then(() => session.refreshList())
              }}
            >
              <LayoutGrid />
              <span>
                <strong>{saved.project?.name ?? 'Studio Lab'}</strong>
                <small data-state={saved.save} role="status">
                  {SAVE_TEXT[saved.save]}
                </small>
              </span>
            </button>
            <div className={styles.pill}>
              <IconButton label="Undo" disabled={!state.canUndo && !garment.draft} onClick={undo}>
                <Undo2 />
              </IconButton>
              <IconButton label="Redo" disabled={!state.canRedo || garment.draft !== null} onClick={redo}>
                <Redo2 />
              </IconButton>
              <IconButton label="Full screen" onClick={() => setFullscreen(true)}>
                <Maximize2 />
              </IconButton>
              <IconButton label="Export and tools" expanded={panel === 'menu'} onClick={() => toggle('menu')}>
                <MoreHorizontal />
              </IconButton>
            </div>
          </header>

          {filling ? <GarmentPanel tool={garments} {...{ engine, session, state }} run={start} /> : null}
          {!filling ? <DesignPanel tool={design} state={drawing} engine={engine} /> : null}

          <div className={styles.dock} hidden={filling} role="toolbar" aria-label="Drawing tools">
            <IconButton
              label={BRUSHES[erasing ? lastBrush : state.brush].name}
              active={!erasing && drawing.mode === 'off'}
              expanded={panel === 'brush' && !erasing}
              onClick={() => pickTool(false)}
            >
              <Brush />
            </IconButton>
            <IconButton
              label="Eraser"
              active={erasing && drawing.mode === 'off'}
              expanded={panel === 'brush' && erasing}
              onClick={() => pickTool(true)}
            >
              <Eraser />
            </IconButton>
            <IconButton
              label="Precision pen"
              active={precision && drawing.mode === 'off'}
              onClick={() => {
                design.close()
                close()
                const enable = !precision || drawing.mode !== 'off'
                if (enable && erasing) engine.setStyle({ brush: lastBrush })
                setPrecision(enable)
                engine.setNotice(enable ? PRECISION_HINT : null)
              }}
            >
              <ScanSearch />
            </IconButton>
            <IconButton label="Color" expanded={panel === 'color'} onClick={() => toggle('color')}>
              <span className={styles.colorDot} style={{ background: state.color }} />
            </IconButton>
            <IconButton
              label="Fill garments"
              onClick={() => {
                setPanel(null)
                design.close()
                garments.open()
              }}
            >
              <PaintBucket />
            </IconButton>
            <IconButton label="Layers" expanded={panel === 'layers'} onClick={() => toggle('layers')}>
              <Layers />
            </IconButton>
            {session ? (
              <>
                <IconButton label="Croquis" expanded={panel === 'croquis'} onClick={() => toggle('croquis')}>
                  <PersonStanding className={styles.large} />
                </IconButton>
                <button
                  type="button"
                  className={styles.side}
                  aria-label={`Showing the ${saved.project?.side ?? 'front'}. Switch side`}
                  onClick={() =>
                    start('Turning over', () => {
                      design.cancel()
                      design.cancelPending()
                      return session.switchSide(saved.project?.side === 'front' ? 'back' : 'front')
                    })
                  }
                >
                  <FlipHorizontal2 />
                  {saved.project?.side === 'back' ? 'Back' : 'Front'}
                </button>
              </>
            ) : null}
          </div>

          {inside && !filling ? (
            <button
              type="button"
              className={styles.inside}
              aria-label={`Stop painting inside ${inside.name}`}
              onClick={() => engine.leaveGarment()}
            >
              Painting inside {inside.name} only <X />
            </button>
          ) : null}

          <div className={styles.quickBar} hidden={filling}>
            <QuickSlider
              label="Brush size"
              value={sliderAt(brush, settings.size)}
              shown={`${settings.size} px`}
              onChange={(v) => engine.setStyle({ size: sizeAt(brush, v) })}
              onStep={(by) => engine.setStyle({ size: nudgeSize(brush, settings.size, by) })}
              bubble={<SizeDot size={settings.size * engine.cssScale} color={erasing ? '#ffffff' : state.color} />}
            />
            <QuickSlider
              label={erasing ? 'Eraser strength' : 'Brush opacity'}
              value={settings.opacity}
              shown={`${Math.round(settings.opacity * 100)}%`}
              onChange={setOpacity}
              onStep={(by) => setOpacity(Math.min(1, settings.opacity + by))}
            />
          </div>
        </>
      ) : null}

      {chrome && immersive ? (
        <div className={styles.cluster} role="toolbar" aria-label="Full screen tools">
          <IconButton label="Leave full screen" onClick={() => setFullscreen(false)}>
            <Minimize2 />
          </IconButton>
          <IconButton label="Undo" disabled={!state.canUndo} onClick={() => engine.undo()}>
            <Undo2 />
          </IconButton>
          <IconButton
            label={erasing ? 'Eraser. Switch to brush' : 'Brush. Switch to eraser'}
            onClick={() => engine.setStyle({ brush: erasing ? lastBrush : 'eraser' })}
          >
            {erasing ? <Eraser /> : <Brush />}
          </IconButton>
        </div>
      ) : null}

      {chrome && state.angle !== 0 ? (
        <button type="button" className={styles.angle} onClick={() => engine.fit()}>
          {state.angle > 180 ? state.angle - 360 : state.angle}° · Straighten
        </button>
      ) : null}

      {panel === 'brush' ? <BrushSheet {...{ engine, state }} onClose={close} /> : null}
      {panel === 'color' ? <ColorSheet {...{ engine, state }} onClose={close} /> : null}
      {panel === 'layers' ? <LayersSheet {...{ engine, state }} onClose={close} /> : null}
      {panel === 'croquis' && session ? (
        <CroquisSheet session={session} state={saved} run={start} onClose={close} />
      ) : null}
      {panel === 'menu' ? (
        <MenuSheet
          onAdvanced={(mode) => {
            close()
            design.open(mode)
          }}
          hasReference={saved.reference?.visible === true}
          hasReport={tests.hasReport}
          showPerf={showPerf}
          onExport={exportPng}
          onFit={() => {
            engine.fit()
            close()
          }}
          onFingers={() => {
            input.forgetPen()
            close()
          }}
          onDeviceTest={() => {
            close()
            tests.testDevice()
          }}
          onInputTest={() => {
            close()
            tests.startInputTest()
          }}
          onReport={() => {
            close()
            tests.showReport()
          }}
          onTogglePerf={() => setShowPerf(!showPerf)}
          onClose={close}
        />
      ) : null}
      {session && (panel === 'projects' || mustChoose) ? (
        <ProjectsScreen
          session={session}
          state={saved}
          run={start}
          onOpened={(isNew) => setPanel(isNew ? 'croquis' : null)}
          onClose={close}
        />
      ) : null}

      {showPerf && chrome ? <PerfPanel engine={engine} /> : null}
      {testing ? <InputTestPanel engine={engine} onFinish={() => void tests.finishInputTest()} /> : null}
      {tests.report ? (
        <ReportDialog
          report={tests.report}
          missing={tests.missing}
          onNext={tests.next}
          onClose={tests.closeReport}
        />
      ) : null}
      {saved.problem ? (
        <div className={styles.problem} role="alert">
          <span>{saved.problem}</span>
          <button type="button" onClick={() => void session?.saveNow()}>
            Try again
          </button>
        </div>
      ) : null}
      {state.notice && !(panel && state.notice === PRECISION_HINT) ? (
        <div className={styles.notice} role="status">
          {state.notice}
        </div>
      ) : null}
      </div>
      {busy ? (
        <div className={styles.busy} role="status">
          <span>{busy}…</span>
        </div>
      ) : null}
    </>
  )
}

function SizeDot({ size, color }: { size: number; color: string }) {
  const shown = Math.min(180, Math.max(1, size))
  return <i style={{ width: shown, height: shown, background: color }} />
}

function useShortcuts(
  engine: StudioEngine,
  blocked: boolean,
  undo: () => void,
  redo: () => void,
  pickTool: (eraser: boolean) => void,
) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const { target } = event
      if (blocked || (target instanceof HTMLInputElement && target.type !== 'range')) return
      if (target instanceof HTMLTextAreaElement) return
      const key = event.key.toLowerCase()
      if (event.ctrlKey || event.metaKey) {
        if (key !== 'z' && key !== 'y') return
        event.preventDefault()
        if (key === 'y' || event.shiftKey) redo()
        else undo()
        return
      }
      if (key === 'b' || key === 'e') pickTool(key === 'e')
      if (key === '0') engine.fit()
      if (key === '[' || key === ']') {
        const { brush, settings } = engine.getState()
        const by = key === ']' ? 0.04 : -0.04
        engine.setStyle({ size: nudgeSize(BRUSHES[brush], settings[brush].size, by) })
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [engine, blocked, undo, redo, pickTool])
}

/** The two device tests. Both draw on pages of their own and put the design back afterwards. */
function useDeviceTests(
  { engine, input }: Pick<Studio, 'engine' | 'input'>,
  run: (label: string, task: () => Promise<void>) => Promise<void>,
  setBusy: (label: string) => void,
) {
  const [results, setResults] = useState<DeviceTest | null>(null)
  const [realInput, setRealInput] = useState<RealInputResult | null>(null)
  const [report, setReport] = useState<string | null>(null)
  const [aside, setAside] = useState<{ doc: ArtworkDocument; brush: BrushId } | null>(null)

  const testDevice = () =>
    void run('Testing this device', async () => {
      const center = { x: window.innerWidth / 2, y: window.innerHeight / 2 }
      const next = await runDeviceTest(engine, center, (label) => setBusy(`Testing this device: ${label}`))
      setResults(next)
      setReport(buildReport(await readDevice(), next, realInput))
    })

  const startInputTest = () =>
    void run('Preparing the test drawing', async () => {
      const doc = engine.createDocument(DEFAULT_DOCUMENT)
      await fillWithStress(doc, 1000, 4)
      engine.setTesting(true)
      setAside({ doc: engine.openDocument(doc), brush: engine.brush })
      engine.selectLayer(doc.layers[1]!.id)
      engine.setStyle({ brush: 'ink' })
      input.forgetPen()
      engine.resetRealInput()
    })

  const finishInputTest = async () => {
    if (!aside) return
    const { touch, pen, mouse, zoom } = engine.realInput
    const measured: RealInputResult = {
      touch: touch.snapshot(),
      pen: pen.snapshot(),
      mouse: mouse.snapshot(),
      zoom: zoom.snapshot(),
    }
    engine.openDocument(aside.doc).dispose()
    engine.setStyle({ brush: aside.brush })
    engine.setTesting(false)
    engine.fit()
    setAside(null)
    setRealInput(measured)
    setReport(buildReport(await readDevice(), results, measured))
  }

  return {
    aside,
    report,
    hasReport: results !== null || realInput !== null,
    missing: results ? (realInput ? null : ('input' as const)) : ('device' as const),
    testDevice,
    startInputTest,
    finishInputTest,
    showReport: () => void readDevice().then((d) => setReport(buildReport(d, results, realInput))),
    closeReport: () => setReport(null),
    next: () => {
      setReport(null)
      if (results) startInputTest()
      else testDevice()
    },
  }
}
