import { useLayoutEffect, useRef, useState } from 'react'
import { NOT_COVERED, type StudioEngine } from '../engine/studioEngine'
import type { DesignTool, PlaceKind } from '../tools/designTool'
import type { ButtonStyle, Dash, PocketStyle, ShapeKind, StitchStyle } from '../engine/shapeModel'
import styles from './studio.module.css'

const SHAPES: [PlaceKind, string][] = [
  ['line', 'Line'],
  ['circle', 'Circle'],
  ['ellipse', 'Ellipse'],
  ['rect', 'Rectangle'],
  ['roundRect', 'Rounded'],
  ['square', 'Square'],
  ['triangle', 'Triangle'],
  ['polygon', 'Polygon'],
  ['bezier', 'Curve'],
  ['path', 'Path'],
]

const BUTTONS: [ButtonStyle, string][] = [
  ['round', 'Round'],
  ['twoHole', 'Two-hole'],
  ['fourHole', 'Four-hole'],
  ['snap', 'Snap'],
]

const POCKETS: [PocketStyle, string][] = [
  ['patch', 'Patch'],
  ['rounded', 'Rounded'],
  ['pointed', 'Pointed'],
  ['flap', 'Flap'],
  ['welt', 'Welt'],
  ['jeans', 'Jeans'],
]

const STITCHES: [StitchStyle, string][] = [
  ['single', 'Single'],
  ['double', 'Double'],
  ['dashed', 'Dashed'],
  ['zigzag', 'Zigzag'],
  ['decorative', 'Decorative'],
]

export function DesignPanel(props: {
  tool: DesignTool
  state: ReturnType<DesignTool['getState']>
  engine: StudioEngine
}) {
  const { tool, state, engine } = props
  const [collapsed, setCollapsed] = useState(false)
  const section = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    if (state.mode === 'off') {
      engine.setCovered(NOT_COVERED)
      return
    }
    const measure = () => {
      const box = section.current?.getBoundingClientRect()
      if (!box) return
      const beside = window.innerWidth > window.innerHeight
      engine.setCovered({
        ...NOT_COVERED,
        ...(beside ? { right: window.innerWidth - box.left } : { top: 62, bottom: window.innerHeight - box.top }),
      })
    }
    measure()
    window.addEventListener('resize', measure)
    return () => {
      window.removeEventListener('resize', measure)
      engine.setCovered(NOT_COVERED)
    }
  }, [engine, state.mode, state.pending, collapsed])
  if (state.mode === 'off') return null
  const selecting = state.mode === 'select'
  return (
    <section ref={section} className={styles.design} aria-label={selecting ? 'Selection' : 'Shapes and details'}>
      <div className={styles.designHead}>
        <h2>{selecting ? 'Selection' : 'Shapes and details'}</h2>
        <button type="button" onClick={() => setCollapsed(!collapsed)}>
          {collapsed ? 'Show' : 'Hide'}
        </button>
        {state.pending ? (
          <>
            <button type="button" onClick={() => tool.cancelPending()}>
              Cancel
            </button>
            {state.place === 'buttonRow' ? null : (
              <button type="button" className={styles.primary} onClick={() => tool.finishPath()}>
                Finish
              </button>
            )}
          </>
        ) : null}
        <button type="button" className={styles.primary} onClick={() => tool.close()}>
          Done
        </button>
      </div>
      {collapsed ? null : (
      <div className={styles.designBody}>
        {selecting ? <SelectActions tool={tool} state={state} /> : <PlaceActions tool={tool} state={state} />}
        {selecting ? <SelectedDetail tool={tool} /> : null}
        <Look tool={tool} state={state} />
        <Symmetry tool={tool} state={state} />
      </div>
      )}
    </section>
  )
}

function PlaceActions(props: { tool: DesignTool; state: ReturnType<DesignTool['getState']> }) {
  const { tool, state } = props
  return (
    <>
      <div className={styles.chips} role="group" aria-label="Shapes">
        {SHAPES.map(([id, label]) => (
          <button key={id} type="button" aria-pressed={state.place === id} onClick={() => tool.setPlace(id as ShapeKind)}>
            {label}
          </button>
        ))}
      </div>
      <div className={styles.chips} role="group" aria-label="Fashion details">
        <button type="button" aria-pressed={state.place === 'button'} onClick={() => tool.setPlace('button')}>
          Button
        </button>
        <button type="button" aria-pressed={state.place === 'buttonRow'} onClick={() => tool.setPlace('buttonRow')}>
          Button row
        </button>
        <button type="button" aria-pressed={state.place === 'pocket'} onClick={() => tool.setPlace('pocket')}>
          Pocket
        </button>
        <button type="button" aria-pressed={state.place === 'stitch'} onClick={() => tool.setPlace('stitch')}>
          Stitch
        </button>
      </div>
      {state.place === 'button' || state.place === 'buttonRow' ? (
        <>
          <div className={styles.chips}>
            {BUTTONS.map(([id, label]) => (
              <button key={id} type="button" aria-pressed={state.button === id} onClick={() => tool.setDetail({ button: id })}>
                {label}
              </button>
            ))}
          </div>
          <label className={styles.field}>
            Size
            <input
              type="range"
              min={8}
              max={48}
              value={state.diameter}
              onChange={(e) => tool.setDetail({ diameter: Number(e.target.value) })}
            />
          </label>
          {state.place === 'buttonRow' ? (
            <>
              <label className={styles.field}>
                Count
                <input
                  type="range"
                  min={2}
                  max={12}
                  value={state.count}
                  onChange={(e) => tool.setDetail({ count: Number(e.target.value) })}
                />
              </label>
              <label className={styles.field}>
                Curve
                <input
                  type="range"
                  min={-80}
                  max={80}
                  value={state.curve}
                  onChange={(e) => tool.setDetail({ curve: Number(e.target.value) })}
                />
              </label>
              <p className={styles.hint}>Tap the first button, then the last. The buttons are spaced evenly.</p>
            </>
          ) : null}
          <label className={styles.switchLine}>
            <input type="checkbox" checked={state.thread} onChange={(e) => tool.setDetail({ thread: e.target.checked })} />
            Thread
          </label>
        </>
      ) : null}
      {state.place === 'roundRect' ? (
        <label className={styles.field}>
          Corners
          <input
            type="range"
            min={0}
            max={48}
            value={state.style.cornerRadius}
            onChange={(e) => tool.setStyle({ cornerRadius: Number(e.target.value) })}
          />
        </label>
      ) : null}
      {state.place === 'pocket' ? (
        <div className={styles.chips}>
          {POCKETS.map(([id, label]) => (
            <button key={id} type="button" aria-pressed={state.pocket === id} onClick={() => tool.setDetail({ pocket: id })}>
              {label}
            </button>
          ))}
        </div>
      ) : null}
      {state.place === 'stitch' ? (
        <>
          <div className={styles.chips}>
            {STITCHES.map(([id, label]) => (
              <button key={id} type="button" aria-pressed={state.stitch === id} onClick={() => tool.setDetail({ stitch: id })}>
                {label}
              </button>
            ))}
          </div>
          <p className={styles.hint}>Tap along the seam, then Finish.</p>
        </>
      ) : null}
      {state.place === 'polygon' || state.place === 'path' || state.place === 'bezier' ? (
        <p className={styles.hint}>
          {state.place === 'bezier' ? 'Drag to place a curve, then move its handles.' : 'Tap each point, then Finish.'}
        </p>
      ) : null}
    </>
  )
}

function SelectActions(props: { tool: DesignTool; state: ReturnType<DesignTool['getState']> }) {
  const { tool, state } = props
  return (
    <>
      <div className={styles.chips}>
        {(
          [
            ['tap', 'Tap'],
            ['rect', 'Rectangle'],
            ['lasso', 'Lasso'],
          ] as const
        ).map(([id, label]) => (
          <button key={id} type="button" aria-pressed={state.selectMode === id} onClick={() => tool.setDetail({ selectMode: id })}>
            {label}
          </button>
        ))}
      </div>
      <div className={styles.pair}>
        <button type="button" onClick={() => tool.duplicate()} disabled={state.selected.length === 0}>
          Duplicate
        </button>
        <button type="button" onClick={() => tool.remove()} disabled={state.selected.length === 0}>
          Delete
        </button>
        <button type="button" onClick={() => tool.flip('horizontal')} disabled={state.selected.length === 0}>
          Flip across
        </button>
        <button type="button" onClick={() => tool.flip('vertical')} disabled={state.selected.length === 0}>
          Flip down
        </button>
        <button type="button" onClick={() => tool.group()} disabled={state.selected.length < 2}>
          Group
        </button>
        <button type="button" onClick={() => tool.ungroup()} disabled={state.selected.length === 0}>
          Ungroup
        </button>
        <button type="button" onClick={() => tool.arrange('front')}>
          Bring forward
        </button>
        <button type="button" onClick={() => tool.arrange('back')}>
          Send back
        </button>
        <button type="button" onClick={() => tool.align('left')}>
          Align left
        </button>
        <button type="button" onClick={() => tool.align('center')}>
          Align centre
        </button>
        <button type="button" onClick={() => tool.align('right')}>
          Align right
        </button>
        <button type="button" onClick={() => tool.align('top')}>
          Align top
        </button>
        <button type="button" onClick={() => tool.align('bottom')}>
          Align bottom
        </button>
        <button type="button" onClick={() => tool.align('middle')}>
          Align middle
        </button>
        <button type="button" onClick={() => tool.distribute()}>
          Space evenly
        </button>
        <button type="button" onClick={() => tool.mirrorCopy()} disabled={state.symmetry === 'off'}>
          Mirror copy
        </button>
        <button type="button" onClick={() => tool.detachButton()}>
          Detach button
        </button>
      </div>
      <div className={styles.pair}>
        <button type="button" onClick={() => tool.nudge(-2, 0)}>
          Nudge left
        </button>
        <button type="button" onClick={() => tool.nudge(2, 0)}>
          Nudge right
        </button>
        <button type="button" onClick={() => tool.nudge(0, -2)}>
          Nudge up
        </button>
        <button type="button" onClick={() => tool.nudge(0, 2)}>
          Nudge down
        </button>
      </div>
      <SizeFields tool={tool} />
      <label className={styles.switchLine}>
        <input type="checkbox" checked={state.lockAspect} onChange={(e) => tool.setDetail({ lockAspect: e.target.checked })} />
        Keep proportions
      </label>
    </>
  )
}

function SizeFields(props: { tool: DesignTool }) {
  const shape = props.tool.selectedShape()
  if (!shape) return null
  return (
    <>
      <label className={styles.field}>
        Width
        <input
          key={`${shape.id}-w-${Math.round(shape.w)}`}
          type="number"
          min={4}
          defaultValue={Math.round(shape.w)}
          onBlur={(e) => {
            const width = Number(e.target.value)
            if (Number.isFinite(width) && Math.round(shape.w) !== Math.round(width)) props.tool.setNumber({ w: width })
          }}
        />
      </label>
      <label className={styles.field}>
        Height
        <input
          key={`${shape.id}-h-${Math.round(shape.h)}`}
          type="number"
          min={4}
          defaultValue={Math.round(shape.h)}
          onBlur={(e) => {
            const height = Number(e.target.value)
            if (Number.isFinite(height) && Math.round(shape.h) !== Math.round(height)) props.tool.setNumber({ h: height })
          }}
        />
      </label>
      <label className={styles.field}>
        Turn
        <input
          key={`${shape.id}-r-${Math.round((shape.rotation * 180) / Math.PI)}`}
          type="number"
          defaultValue={Math.round((shape.rotation * 180) / Math.PI)}
          onBlur={(e) => {
            const turn = Number(e.target.value)
            const shown = Math.round((shape.rotation * 180) / Math.PI)
            if (Number.isFinite(turn) && shown !== Math.round(turn)) props.tool.setNumber({ rotation: (turn * Math.PI) / 180 })
          }}
        />
      </label>
    </>
  )
}

function SelectedDetail(props: { tool: DesignTool }) {
  const shape = props.tool.selectedShape()
  const detail = shape?.detail
  if (!shape || !detail) {
    if (shape?.shape === 'roundRect') {
      return (
        <label className={styles.field}>
          Corners
          <input
            type="range"
            min={0}
            max={48}
            value={shape.cornerRadius}
            onChange={(e) => props.tool.setStyle({ cornerRadius: Number(e.target.value) })}
          />
        </label>
      )
    }
    return null
  }
  return (
    <>
      {detail.role === 'button' || detail.role === 'buttonRow' ? (
        <>
          <div className={styles.chips}>
            {BUTTONS.map(([id, label]) => (
              <button key={id} type="button" aria-pressed={detail.button === id} onClick={() => props.tool.setDetail({ button: id })}>
                {label}
              </button>
            ))}
          </div>
          <label className={styles.field}>
            Size
            <input
              type="range"
              min={8}
              max={48}
              value={detail.diameter ?? 18}
              onChange={(e) => props.tool.setDetail({ diameter: Number(e.target.value) })}
            />
          </label>
          {detail.role === 'buttonRow' ? (
            <>
              <label className={styles.field}>
                Count
                <input
                  type="range"
                  min={2}
                  max={12}
                  value={detail.count ?? 4}
                  onChange={(e) => props.tool.setDetail({ count: Number(e.target.value) })}
                />
              </label>
              <label className={styles.field}>
                Curve
                <input
                  type="range"
                  min={-80}
                  max={80}
                  value={detail.curve ?? 0}
                  onChange={(e) => props.tool.setDetail({ curve: Number(e.target.value) })}
                />
              </label>
            </>
          ) : null}
          <label className={styles.switchLine}>
            <input
              type="checkbox"
              checked={detail.thread === true}
              onChange={(e) => props.tool.setDetail({ thread: e.target.checked })}
            />
            Thread
          </label>
        </>
      ) : null}
      {detail.role === 'pocket' ? (
        <div className={styles.chips}>
          {POCKETS.map(([id, label]) => (
            <button key={id} type="button" aria-pressed={detail.pocket === id} onClick={() => props.tool.setDetail({ pocket: id })}>
              {label}
            </button>
          ))}
        </div>
      ) : null}
      {detail.role === 'stitch' ? (
        <>
          <div className={styles.chips}>
            {STITCHES.map(([id, label]) => (
              <button key={id} type="button" aria-pressed={detail.stitch === id} onClick={() => props.tool.setDetail({ stitch: id })}>
                {label}
              </button>
            ))}
          </div>
          <label className={styles.field}>
            Stitch length
            <input
              type="range"
              min={2}
              max={24}
              value={detail.stitchLength ?? 7}
              onChange={(e) => props.tool.setStitch({ stitchLength: Number(e.target.value) })}
            />
          </label>
          <label className={styles.field}>
            Spacing
            <input
              type="range"
              min={1}
              max={16}
              value={detail.spacing ?? 5}
              onChange={(e) => props.tool.setStitch({ spacing: Number(e.target.value) })}
            />
          </label>
          <label className={styles.field}>
            Stitch width
            <input
              type="range"
              min={0.6}
              max={8}
              step={0.2}
              value={detail.stitchWidth ?? 2}
              onChange={(e) => props.tool.setStitch({ stitchWidth: Number(e.target.value) })}
            />
          </label>
          <label className={styles.field}>
            Offset
            <input
              type="range"
              min={-12}
              max={12}
              value={detail.offset ?? 0}
              onChange={(e) => props.tool.setStitch({ offset: Number(e.target.value) })}
            />
          </label>
        </>
      ) : null}
    </>
  )
}

function Look(props: { tool: DesignTool; state: ReturnType<DesignTool['getState']> }) {
  const { tool, state } = props
  const dashes: Dash[] = ['solid', 'dashed', 'dotted']
  return (
    <>
      <label className={styles.field}>
        Line
        <input type="color" value={state.style.stroke} onChange={(e) => tool.setStyle({ stroke: e.target.value })} />
      </label>
      <label className={styles.field}>
        Fill
        <input
          type="color"
          value={state.style.fill ?? '#ffffff'}
          onChange={(e) => tool.setStyle({ fill: e.target.value })}
        />
      </label>
      <div className={styles.chips}>
        <button type="button" aria-pressed={state.style.fill === null} onClick={() => tool.setStyle({ fill: null })}>
          No fill
        </button>
        {dashes.map((dash) => (
          <button key={dash} type="button" aria-pressed={state.style.dash === dash} onClick={() => tool.setStyle({ dash })}>
            {dash}
          </button>
        ))}
      </div>
      <label className={styles.field}>
        Weight
        <input
          type="range"
          min={0.5}
          max={16}
          step={0.5}
          value={state.style.strokeWidth}
          onChange={(e) => tool.setStyle({ strokeWidth: Number(e.target.value) })}
        />
      </label>
      <label className={styles.field}>
        Opacity
        <input
          type="range"
          min={0.1}
          max={1}
          step={0.05}
          value={state.style.opacity}
          onChange={(e) => tool.setStyle({ opacity: Number(e.target.value) })}
        />
      </label>
    </>
  )
}

function Symmetry(props: { tool: DesignTool; state: ReturnType<DesignTool['getState']> }) {
  const { tool, state } = props
  return (
    <>
      <div className={styles.chips} role="group" aria-label="Symmetry">
        <button type="button" aria-pressed={state.symmetry === 'off'} onClick={() => tool.setSymmetry('off')}>
          No mirror
        </button>
        <button type="button" aria-pressed={state.symmetry === 'vertical'} onClick={() => tool.setSymmetry('vertical')}>
          Mirror left-right
        </button>
        <button type="button" aria-pressed={state.symmetry === 'horizontal'} onClick={() => tool.setSymmetry('horizontal')}>
          Mirror up-down
        </button>
      </div>
      {state.symmetry !== 'off' ? (
        <label className={styles.field}>
          Axis
          <input
            type="range"
            min={0}
            max={state.symmetry === 'vertical' ? tool.pageSize().width : tool.pageSize().height}
            value={state.axis}
            onChange={(e) => tool.setAxis(Number(e.target.value))}
          />
        </label>
      ) : null}
      <label className={styles.switchLine}>
        <input type="checkbox" checked={state.snap} onChange={(e) => tool.setDetail({ snap: e.target.checked })} />
        Snap
      </label>
      <label className={styles.switchLine}>
        <input type="checkbox" checked={state.guides} onChange={(e) => tool.setDetail({ guides: e.target.checked })} />
        Guides
      </label>
    </>
  )
}
