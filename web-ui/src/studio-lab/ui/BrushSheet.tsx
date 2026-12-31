import { RotateCcw } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { BRUSHES, DETAIL_BRUSHES, DRAWING_BRUSHES, type BrushDefinition, type BrushSettings } from '../engine/brushes'
import { isDetail } from '../engine/details'
import { drawBrushPreview } from '../engine/brushPreview'
import type { EngineState, StudioEngine } from '../engine/studioEngine'
import { createDomCanvas } from '../engine/types'
import { isLight } from './color'
import { IconButton, RangeRow, Segments, Sheet } from './controls'
import { sizeAt, sliderAt } from './brushSize'
import styles from './studio.module.css'

export function BrushSheet(props: { engine: StudioEngine; state: EngineState; onClose: () => void }) {
  const { engine, state } = props
  const brush = BRUSHES[state.brush]
  const erasing = brush.id === 'eraser'
  const [tab, setTab] = useState<'draw' | 'details'>(isDetail(brush.id) ? 'details' : 'draw')
  const details = !erasing && tab === 'details'
  return (
    <Sheet
      title={erasing ? 'Eraser' : 'Brushes'}
      onClose={props.onClose}
      tools={
        <IconButton
          label={`Reset ${brush.name} settings`}
          onClick={() => engine.setStyle({ ...brush.defaults })}
        >
          <RotateCcw />
        </IconButton>
      }
    >
      {!erasing && (
        <Segments<'draw' | 'details'>
          label="Brush group" value={tab} options={[[ 'draw', 'Draw' ], [ 'details', 'Details' ]]}
          onChange={setTab}
        />
      )}
      {erasing ? (
        <div className={styles.brushList}>
          <BrushCard {...{ engine, state, brush }} />
        </div>
      ) : (
        <div className={styles.brushList} role="radiogroup" aria-label="Brush">
          {(details ? DETAIL_BRUSHES : DRAWING_BRUSHES).map((b) => (
            <BrushCard onPick={details ? props.onClose : undefined} key={b.id} {...{ engine, state, brush: b }} />
          ))}
        </div>
      )}
      {details ? <p>Drag to draw a row. With Small circles, tap once for a single ring.</p> :
        <BrushSettingsPanel {...{ engine, state, brush }} />}
    </Sheet>
  )
}

function BrushCard({ engine, state, brush, onPick }: { onPick?: () => void; engine: StudioEngine; state: EngineState; brush: BrushDefinition }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const settings = state.settings[brush.id]
  const { color } = state
  useEffect(() => {
    const canvas = ref.current!
    const ratio = Math.min(3, window.devicePixelRatio || 1)
    canvas.width = Math.round(canvas.clientWidth * ratio)
    canvas.height = Math.round(canvas.clientHeight * ratio)
    drawBrushPreview(
      canvas,
      engine.painter,
      createDomCanvas,
      brush.id,
      brush.id === 'eraser' ? '#8c93a8' : color,
      settings,
      (isDetail(brush.id) ? Math.max(0.48, engine.cssScale) : engine.cssScale) * ratio,
    )
  }, [engine, brush, color, settings])
  return (
    <button
      type="button"
      className={styles.brushCard}
      role="radio"
      aria-checked={state.brush === brush.id}
      onClick={() => {
        engine.setStyle({ brush: brush.id })
        onPick?.()
        if (brush.id === 'rings') engine.setNotice('Tap for one circle · Drag for a row · Top slider sets size')
      }}
    >
      <canvas ref={ref} data-dark={isLight(color) && brush.id !== 'eraser'} />
      <strong>{brush.name}</strong>
      {!isDetail(brush.id) && <small>{brush.use}</small>}
    </button>
  )
}

function BrushSettingsPanel(props: { engine: StudioEngine; state: EngineState; brush: BrushDefinition }) {
  const { engine, brush } = props
  const settings = props.state.settings[brush.id]
  const set = (patch: Partial<BrushSettings>) => engine.setStyle(patch)
  return (
    <div className={styles.settings}>
      <h3>{brush.name}</h3>
      <RangeRow
        label="Size"
        value={sliderAt(brush, settings.size)}
        shown={`${settings.size} px`}
        onChange={(v) => set({ size: sizeAt(brush, v) })}
      />
      <RangeRow
        label={brush.id === 'eraser' ? 'Strength' : 'Opacity'}
        min={0.02}
        value={settings.opacity}
        onChange={(opacity) => set({ opacity })}
      />
      {brush.adjusts.includes('flow') ? (
        <RangeRow label="Flow" min={0.02} value={settings.flow} onChange={(flow) => set({ flow })} />
      ) : null}
      {brush.adjusts.includes('hardness') ? (
        <RangeRow label="Hardness" value={settings.hardness} onChange={(hardness) => set({ hardness })} />
      ) : null}
      <RangeRow label="Smoothing" value={settings.smoothing} onChange={(smoothing) => set({ smoothing })} />
      <RangeRow
        label="Stabilizer"
        value={settings.stabilization}
        shown={settings.stabilization === 0 ? 'Off' : undefined}
        onChange={(stabilization) => set({ stabilization })}
      />
    </div>
  )
}
