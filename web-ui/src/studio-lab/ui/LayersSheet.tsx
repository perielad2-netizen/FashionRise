import {
  ArrowDown,
  ArrowDownToLine,
  ArrowUp,
  Copy,
  CornerLeftDown,
  Eraser,
  Eye,
  EyeOff,
  Lock,
  LockOpen,
  Pencil,
  Plus,
  Redo2,
  Trash2,
  Undo2,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { EngineState, LayerState, StudioEngine } from '../engine/studioEngine'
import type { BlendMode, GarmentRegion } from '../engine/types'
import { IconButton, RangeRow, Segments, Sheet, Switch } from './controls'
import styles from './studio.module.css'

const BLENDS: [BlendMode, string][] = [
  ['normal', 'Normal'],
  ['multiply', 'Multiply'],
  ['screen', 'Screen'],
]

export function LayersSheet(props: { engine: StudioEngine; state: EngineState; onClose: () => void }) {
  const { engine, state } = props
  const topFirst = [...state.layers].reverse()
  return (
    <Sheet
      title="Layers"
      onClose={props.onClose}
      tools={
        <>
          <IconButton label="Undo on this layer" disabled={!state.canUndoLayer} onClick={() => engine.undoLayer()}>
            <Undo2 />
          </IconButton>
          <IconButton label="Redo on this layer" disabled={!state.canRedoLayer} onClick={() => engine.redoLayer()}>
            <Redo2 />
          </IconButton>
          <IconButton label="Add layer" onClick={() => engine.addLayer()}>
            <Plus />
          </IconButton>
        </>
      }
    >
      <ul className={styles.layers}>
        {topFirst.map((layer, index) => (
          <LayerRow
            key={layer.id}
            engine={engine}
            layer={layer}
            active={layer.id === state.activeLayerId}
            isTop={index === 0}
            isBottom={index === topFirst.length - 1}
            revision={state.revision}
            garment={state.regions.find((r) => r.id === layer.regionId)}
          />
        ))}
      </ul>
    </Sheet>
  )
}

function LayerRow(props: {
  engine: StudioEngine
  layer: LayerState
  active: boolean
  isTop: boolean
  isBottom: boolean
  revision: number
  garment: GarmentRegion | undefined
}) {
  const { engine, layer, active, isTop, isBottom } = props
  const [renaming, setRenaming] = useState(false)
  const rename = (name: string) => {
    setRenaming(false)
    if (name.trim()) engine.updateLayer(layer.id, { name: name.trim().slice(0, 40) })
  }
  return (
    <li data-active={active} data-clipped={layer.clipped && !isBottom}>
      <div className={styles.layerRow}>
        <Thumbnail engine={engine} id={layer.id} revision={props.revision} />
        {renaming ? (
          <input
            className={styles.rename}
            aria-label="Layer name"
            defaultValue={layer.name}
            maxLength={40}
            autoFocus
            onFocus={(e) => e.target.select()}
            onBlur={(e) => rename(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && rename(e.currentTarget.value)}
          />
        ) : (
          <button
            type="button"
            className={styles.layerName}
            aria-pressed={active}
            onClick={() => (active ? setRenaming(true) : engine.selectLayer(layer.id))}
          >
            {layer.clipped && !isBottom ? <CornerLeftDown aria-label="Clipped to the layer below" /> : null}
            <span>{layer.name}</span>
            <small>{describe(layer, props.garment)}</small>
          </button>
        )}
        <IconButton
          label={layer.locked ? `Unlock ${layer.name}` : `Lock ${layer.name}`}
          onClick={() => engine.updateLayer(layer.id, { locked: !layer.locked })}
        >
          {layer.locked ? <Lock /> : <LockOpen className={styles.quiet} />}
        </IconButton>
        <IconButton
          label={layer.visible ? `Hide ${layer.name}` : `Show ${layer.name}`}
          onClick={() => engine.updateLayer(layer.id, { visible: !layer.visible })}
        >
          {layer.visible ? <Eye /> : <EyeOff className={styles.quiet} />}
        </IconButton>
      </div>
      {active ? (
        <div className={styles.layerTools}>
          <RangeRow
            label="Opacity"
            value={layer.opacity}
            onChange={(opacity) => engine.updateLayer(layer.id, { opacity })}
          />
          <Segments
            label="Blending"
            value={layer.blend}
            options={BLENDS}
            onChange={(blend) => engine.updateLayer(layer.id, { blend })}
          />
          {isBottom ? null : (
            <Switch
              label="Clip to layer below"
              on={layer.clipped}
              onChange={(clipped) => engine.updateLayer(layer.id, { clipped })}
            />
          )}
          <div className={styles.actions}>
            <IconButton label="Rename layer" onClick={() => setRenaming(true)}>
              <Pencil />
            </IconButton>
            <IconButton label="Duplicate layer" onClick={() => engine.duplicateLayer(layer.id)}>
              <Copy />
            </IconButton>
            <IconButton label="Merge down" disabled={isBottom} onClick={() => engine.mergeDown(layer.id)}>
              <ArrowDownToLine />
            </IconButton>
            <IconButton label="Move layer up" disabled={isTop} onClick={() => engine.moveLayer(layer.id, 1)}>
              <ArrowUp />
            </IconButton>
            <IconButton label="Move layer down" disabled={isBottom} onClick={() => engine.moveLayer(layer.id, -1)}>
              <ArrowDown />
            </IconButton>
            <IconButton label="Clear layer" disabled={layer.empty} onClick={() => engine.clearLayer(layer.id)}>
              <Eraser />
            </IconButton>
            <IconButton label="Delete layer" disabled={isTop && isBottom} onClick={() => engine.deleteLayer(layer.id)}>
              <Trash2 />
            </IconButton>
          </div>
        </div>
      ) : null}
    </li>
  )
}

function describe({ opacity, blend, fill }: LayerState, garment: GarmentRegion | undefined): string {
  const source = fill?.fabric?.source
  const parts = [
    ...(fill ? [source ? `Fabric: ${source.kind === 'builtin' ? source.id : source.name}` : 'Garment color'] : []),
    ...(garment && !fill ? [`Inside ${garment.name}`] : []),
    ...(blend === 'normal' ? [] : [BLENDS.find(([id]) => id === blend)![1]]),
    ...(opacity === 1 ? [] : [`${Math.round(opacity * 100)}%`]),
  ]
  return parts.join(', ')
}

function Thumbnail({ engine, id, revision }: { engine: StudioEngine; id: string; revision: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const { width, height } = engine.getState().documentSize
  useEffect(() => engine.drawThumbnail(id, ref.current!), [engine, id, revision])
  return <canvas ref={ref} className={styles.thumbnail} width={96} height={Math.round((96 * height) / width)} />
}
