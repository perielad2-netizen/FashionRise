import {
  Brush,
  Check,
  ChevronDown,
  ChevronUp,
  Hand,
  ImagePlus,
  Palette,
  Plus,
  RotateCcw,
  Scissors,
  Trash2,
  X,
} from 'lucide-react'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { MATERIALS } from '../engine/fabricMaps'
import { NOT_COVERED, type EngineState, type StudioEngine } from '../engine/studioEngine'
import { FABRIC_IDS, type FabricId, type LayerFill } from '../engine/types'
import type { ProjectSession } from '../project/session'
import { EDGE_MAX, GAP_MAX, SMOOTH_MAX, type GarmentTool, type GarmentToolState } from '../tools/garmentTool'
import { ColorPicker, Swatches } from './ColorPicker'
import { IconButton, RangeRow, Segments, Switch } from './controls'
import styles from './studio.module.css'

const NAMES = ['Top', 'Blouse', 'Trousers', 'Skirt', 'Dress', 'Jacket', 'Shoes', 'Bag']
const SHAPES = [
  ['tap', 'Tap'],
  ['lasso', 'Draw around'],
] as const
const MODES = [
  ['add', 'Add'],
  ['remove', 'Remove'],
] as const
const SOURCES = [
  ['visible', 'All visible layers'],
  ['active', 'Active layer'],
] as const
const TABS = [
  ['color', 'Color'],
  ['fabric', 'Fabric'],
  ['garment', 'Garment'],
] as const
/** Fabric sizes go from a quarter to four times, evenly on both sides of 100%. */
const SIZE_STEPS = 2
/** Height of the bar at the top of the screen. */
const HEADER = 62

/** Fabric is mostly laid straight, crossways or on the bias. */
function nearUsualAngle(angle: number): number {
  const near = Math.round(angle / 45) * 45
  return Math.abs(angle - near) < 3 ? near : angle
}

/** Replaces the drawing tools while garments are filled. The page above it stays usable. */
export function GarmentPanel(props: {
  tool: GarmentTool
  engine: StudioEngine
  session: ProjectSession | null
  state: EngineState
  run: (label: string, task: () => Promise<void>) => void
}) {
  const { tool, engine } = props
  const state = useSyncExternalStore(tool.subscribe, tool.getState)
  const [closed, setClosed] = useState(false)
  const { draft } = state
  // A problem with the area needs an answer.
  const collapsed = closed && !draft?.problem
  const garment = tool.selected
  const section = useRef<HTMLElement>(null)
  useEffect(() => {
    // The largest height it can have, so the page keeps still while its contents change.
    const measure = () => {
      const { offsetHeight, offsetWidth } = section.current!
      const isBeside = window.innerWidth > window.innerHeight
      const height = collapsed ? offsetHeight : parseFloat(getComputedStyle(section.current!).maxHeight)
      engine.setCovered({ ...NOT_COVERED, ...(isBeside ? { right: offsetWidth } : { top: HEADER, bottom: height }) })
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [engine, collapsed])
  useEffect(() => () => engine.setCovered(NOT_COVERED), [engine])
  const title = draft ? (draft.isNew ? 'New garment' : `Shape of ${garment?.name}`) : (garment?.name ?? 'Fill garments')

  return (
    <>
      <LassoLine tool={tool} engine={engine} />
      <section ref={section} className={styles.garment} aria-label="Garments" data-collapsed={collapsed}>
        <div className={styles.garmentHead}>
          {draft ? (
            <IconButton label="Cancel changes" onClick={() => tool.discard()}>
              <X />
            </IconButton>
          ) : (
            <button
              type="button"
              className={styles.primary}
              onClick={() => tool.close()}
            >
              Done
            </button>
          )}
          <h2>{state.finding ? 'Finding the area…' : title}</h2>
          {garment && !draft ? (
            <IconButton label="New garment" onClick={() => tool.startAnother()}>
              <Plus />
            </IconButton>
          ) : null}
          <IconButton
            label={collapsed ? 'Show settings' : 'Hide settings'}
            expanded={!collapsed}
            onClick={() => setClosed(!collapsed)}
          >
            {collapsed ? <ChevronUp /> : <ChevronDown />}
          </IconButton>
          {draft ? (
            <button
              type="button"
              className={styles.primary}
              disabled={draft.rings.length === 0 || state.finding}
              onClick={() => tool.keep()}
            >
              <Check /> Apply
            </button>
          ) : null}
        </div>
        {collapsed ? null : (
          <div className={styles.garmentBody}>
            {draft?.problem === 'open' ? (
              <OpenArea tool={tool} state={state} />
            ) : null}
            {draft?.problem === 'line' ? (
              <div className={styles.openArea} role="alert">
                <p>With these settings an area you tapped counts as a line. Raise the tolerance, or tap somewhere else.</p>
              </div>
            ) : null}
            {draft || !garment ? (
              <Shaping tool={tool} state={state} regions={props.state.regions} />
            ) : (
              <Selected key={garment.id} {...props} toolState={state} fill={tool.selectedFill} name={garment.name} />
            )}
          </div>
        )}
      </section>
    </>
  )
}

/** The line being drawn, straight into the page because it changes with every movement. */
function LassoLine({ tool, engine }: { tool: GarmentTool; engine: StudioEngine }) {
  const ref = useRef<SVGPolygonElement>(null)
  useEffect(() => {
    return tool.followLasso((points) => {
      const shown: string[] = []
      for (let i = 0; i < points.length; i += 2) {
        const { x, y } = engine.documentToCss({ x: points[i]!, y: points[i + 1]! })
        shown.push(`${x.toFixed(1)},${y.toFixed(1)}`)
      }
      ref.current?.setAttribute('points', shown.join(' '))
    })
  }, [tool, engine])
  return (
    <svg className={styles.lasso} aria-hidden="true">
      <polygon ref={ref} />
    </svg>
  )
}

function OpenArea({ tool, state }: { tool: GarmentTool; state: GarmentToolState }) {
  const next = [60, GAP_MAX].find((g) => g > state.settings.gap)
  return (
    <div className={styles.openArea} role="alert">
      <p>The lines around this area are open, so the color would run over the page. Close the line, or:</p>
      <div>
        {next ? (
          <button type="button" onClick={() => tool.refine({ gap: next })}>
            Close larger gaps
          </button>
        ) : null}
        <button type="button" onClick={() => tool.setOptions({ shape: 'lasso' })}>
          Draw around it
        </button>
        <button type="button" onClick={() => tool.fillAnyway()}>
          Fill anyway
        </button>
      </div>
    </div>
  )
}

function Shaping(props: { tool: GarmentTool; state: GarmentToolState; regions: EngineState['regions'] }) {
  const { tool, state, regions } = props
  const { draft, settings } = state
  const [choosing, setChoosing] = useState(false)
  const taps = draft?.steps.some((s) => s.kind === 'tap')
  const percent = (value: number) => `${Math.round(value * 100)}%`
  return (
    <>
      {draft ? null : (
        <p className={styles.lead}>
          {state.shape === 'tap'
            ? 'Tap inside an area of your drawing to color it.'
            : 'Draw a line around the area to color it.'}
        </p>
      )}
      <div className={styles.shaping}>
        {draft ? (
          <Segments label="Next area" value={state.mode} options={MODES} onChange={(mode) => tool.setOptions({ mode })} />
        ) : null}
        <Segments
          label="How to select"
          value={state.shape}
          options={SHAPES}
          onChange={(shape) => tool.setOptions({ shape })}
        />
      </div>
      {!draft && regions.length > 0 ? (
        <div className={styles.chips} role="group" aria-label="Garments on this side">
          {regions.map((r) => (
            <button key={r.id} type="button" onClick={() => tool.select(r.id)}>
              {r.name}
            </button>
          ))}
        </div>
      ) : null}
      {!draft || draft.isNew ? (
        <ColorRow color={state.color} open={choosing} onOpen={setChoosing} onChange={(c) => tool.setColor(c)} />
      ) : null}
      {taps ? (
        <>
          <RangeRow
            label="Close gaps"
            max={GAP_MAX}
            value={settings.gap}
            shown={`${Math.round(settings.gap)}`}
            onChange={(gap) => tool.refine({ gap })}
          />
          <RangeRow
            label="Tolerance"
            min={0.05}
            max={0.95}
            value={settings.tolerance}
            shown={percent(settings.tolerance)}
            onChange={(tolerance) => tool.refine({ tolerance })}
          />
        </>
      ) : null}
      {draft ? (
        <>
          <RangeRow
            label="Edge"
            min={-EDGE_MAX}
            max={EDGE_MAX}
            step={1}
            value={settings.grow}
            shown={`${settings.grow > 0 ? '+' : ''}${Math.round(settings.grow)}`}
            onChange={(grow) => tool.refine({ grow })}
          />
          <RangeRow
            label="Smooth"
            max={SMOOTH_MAX}
            value={settings.smooth}
            shown={`${Math.round(settings.smooth)}`}
            onChange={(smooth) => tool.refine({ smooth })}
          />
        </>
      ) : null}
      {taps ? (
        <Segments label="Lines to follow" value={state.source} options={SOURCES} onChange={(s) => tool.setSource(s)} />
      ) : null}
    </>
  )
}

function ColorRow(props: {
  color: string
  open: boolean
  onOpen: (open: boolean) => void
  onChange: (color: string) => void
}) {
  return (
    <>
      <div className={styles.colorRow}>
        <button
          type="button"
          aria-label="More colors"
          aria-expanded={props.open}
          style={{ background: props.color }}
          onClick={() => props.onOpen(!props.open)}
        >
          <Palette />
        </button>
        {props.open ? null : <Swatches inRow color={props.color} onPick={props.onChange} />}
      </div>
      {props.open ? <ColorPicker color={props.color} onChange={props.onChange} /> : null}
    </>
  )
}

function Selected(props: {
  tool: GarmentTool
  session: ProjectSession | null
  toolState: GarmentToolState
  fill: LayerFill | null
  name: string
  engine: StudioEngine
  run: (label: string, task: () => Promise<void>) => void
}) {
  const { tool, fill } = props
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('color')
  const [choosing, setChoosing] = useState(false)
  const color = fill?.color ?? props.toolState.color
  return (
    <>
      <Segments
        label="Settings of this garment"
        value={tab}
        options={TABS}
        onChange={(next) => {
          setTab(next)
          tool.setOptions({ placing: false })
        }}
      />
      {tab === 'color' ? (
        <ColorRow color={color} open={choosing} onOpen={setChoosing} onChange={(c) => tool.setColor(c)} />
      ) : null}
      {tab === 'fabric' ? <FabricTab {...props} /> : null}
      {tab === 'garment' ? <GarmentTab tool={tool} name={props.name} /> : null}
    </>
  )
}

function FabricTab(props: {
  tool: GarmentTool
  engine: StudioEngine
  session: ProjectSession | null
  toolState: GarmentToolState
  fill: LayerFill | null
  run: (label: string, task: () => Promise<void>) => void
}) {
  const { tool, session, fill, toolState } = props
  const file = useRef<HTMLInputElement>(null)
  const fabric = fill?.fabric ?? null
  const chosen = fabric?.source
  const seeThrough = fabric !== null && (fabric.opacity < 1 || chosen?.kind === 'import' || MATERIALS[chosen!.id].sheer)
  return (
    <>
      <div className={styles.fabrics} role="group" aria-label="Fabrics">
        <button type="button" aria-pressed={fabric === null} onClick={() => tool.setMaterial(null)}>
          <span style={{ background: fill?.color ?? toolState.color }} />
          Plain
        </button>
        {FABRIC_IDS.map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={chosen?.kind === 'builtin' && chosen.id === id}
            onClick={() => tool.setMaterial(id)}
          >
            <FabricSwatch engine={props.engine} id={id} />
            {id[0]!.toUpperCase() + id.slice(1)}
          </button>
        ))}
        {session ? (
          <button type="button" aria-pressed={chosen?.kind === 'import'} onClick={() => file.current?.click()}>
            <span>
              <ImagePlus />
            </span>
            {chosen?.kind === 'import' ? 'Replace' : 'My fabric'}
          </button>
        ) : null}
        <input
          ref={file}
          type="file"
          accept="image/*"
          hidden
          aria-label="Fabric picture"
          onChange={(e) => {
            const picked = e.target.files?.[0]
            e.target.value = ''
            if (!picked || !session) return
            props.run('Preparing your fabric', async () => {
              const upload = await session.importFabric(picked, picked.name)
              if (upload) tool.useUpload(upload)
            })
          }}
        />
      </div>
      {fabric ? (
        <>
          <RangeRow
            label="Pattern size"
            min={-SIZE_STEPS}
            max={SIZE_STEPS}
            value={Math.log2(fabric.scale)}
            shown={`${Math.round(fabric.scale * 100)}%`}
            snap={(v) => (Math.abs(v) < 0.05 ? 0 : v)}
            onChange={(v) => tool.setFabric({ scale: 2 ** v })}
          />
          <RangeRow
            label="Turn"
            min={-180}
            max={180}
            step={1}
            value={fabric.angle}
            shown={`${Math.round(fabric.angle)}°`}
            snap={nearUsualAngle}
            onChange={(angle) => tool.setFabric({ angle })}
          />
          <RangeRow
            label="Opacity"
            min={0.05}
            value={fabric.opacity}
            onChange={(opacity) => tool.setFabric({ opacity })}
          />
          <div className={styles.pair}>
            <button
              type="button"
              aria-pressed={toolState.placing}
              onClick={() => tool.setOptions({ placing: !toolState.placing })}
            >
              <Hand /> {toolState.placing ? 'Drag it on the page' : 'Move pattern'}
            </button>
            <button type="button" onClick={() => tool.resetFabric()}>
              <RotateCcw /> Reset
            </button>
          </div>
          <Switch
            label="Use the garment color"
            on={fabric.tint !== null}
            onChange={(on) => tool.setFabric({ tint: on ? fill!.color : null })}
          />
          {seeThrough ? (
            <Switch
              label="Lining behind the fabric"
              on={fill!.lining}
              onChange={(lining) => tool.setFill({ ...fill!, lining })}
            />
          ) : null}
        </>
      ) : null}
    </>
  )
}

const SWATCH = 96
const swatches = new Map<FabricId, Promise<Uint8ClampedArray>>()

function FabricSwatch({ engine, id }: { engine: StudioEngine; id: FabricId }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    let gone = false
    let picture = swatches.get(id)
    if (!picture) swatches.set(id, (picture = engine.worker.makeSwatch(id, SWATCH, SWATCH)))
    picture.then(
      (pixels) => {
        const ctx = ref.current?.getContext('2d')
        if (gone || !ctx) return
        const image = ctx.createImageData(SWATCH, SWATCH)
        image.data.set(pixels)
        ctx.putImageData(image, 0, 0)
      },
      () => swatches.delete(id),
    )
    return () => {
      gone = true
    }
  }, [engine, id])
  return <canvas ref={ref} width={SWATCH} height={SWATCH} style={{ background: MATERIALS[id].natural }} />
}

function GarmentTab({ tool, name }: { tool: GarmentTool; name: string }) {
  const [typed, setTyped] = useState<string | null>(null)
  const note = tool.selected?.material?.note ?? ''
  const rename = (next: string) => {
    setTyped(null)
    const trimmed = next.trim().slice(0, 40)
    if (trimmed && trimmed !== name) tool.update({ name: trimmed })
  }
  const setNote = (next: string) => {
    const trimmed = next.trim().slice(0, 120)
    if (trimmed !== note) tool.update({ material: trimmed ? { note: trimmed } : null })
  }
  const enter = (event: React.KeyboardEvent<HTMLInputElement>) => event.key === 'Enter' && event.currentTarget.blur()
  return (
    <>
      <div className={styles.pair}>
        <button type="button" onClick={() => tool.reshape()}>
          <Scissors /> Change shape
        </button>
        <button type="button" onClick={() => tool.paintInside()}>
          <Brush /> Paint inside
        </button>
      </div>
      <label className={styles.field}>
        Name
        <input
          className={styles.rename}
          value={typed ?? name}
          maxLength={40}
          onChange={(e) => setTyped(e.target.value)}
          onBlur={(e) => rename(e.target.value)}
          onKeyDown={enter}
        />
      </label>
      <div className={styles.chips} role="group" aria-label="Common names">
        {NAMES.map((n) => (
          <button key={n} type="button" aria-pressed={n === name} onClick={() => rename(n)}>
            {n}
          </button>
        ))}
      </div>
      <label className={styles.field}>
        Material
        <input
          key={note}
          className={styles.rename}
          defaultValue={note}
          maxLength={120}
          placeholder="For example: 98% cotton, 2% elastane"
          onBlur={(e) => setNote(e.target.value)}
          onKeyDown={enter}
        />
      </label>
      <button type="button" className={styles.wide} onClick={() => tool.remove()}>
        <Trash2 /> Remove this garment&rsquo;s color and shape
      </button>
    </>
  )
}
