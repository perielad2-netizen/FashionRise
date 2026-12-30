import { useState } from 'react'
import type { EngineState, StudioEngine } from '../engine/studioEngine'
import { toHex, toHsv, type Hsv } from './color'
import { Sheet } from './controls'
import styles from './studio.module.css'

const PALETTE = [
  ['Ink', '#1a1a1f'],
  ['Graphite', '#6b7385'],
  ['Silver', '#c3c8d4'],
  ['White', '#ffffff'],
  ['Ivory', '#f4ead7'],
  ['Skin light', '#f3cdb4'],
  ['Skin medium', '#c98d67'],
  ['Skin deep', '#7a4a30'],
  ['Blush', '#f3b8c8'],
  ['Rose', '#d63384'],
  ['Scarlet', '#c8202f'],
  ['Burgundy', '#6d1a36'],
  ['Camel', '#a97142'],
  ['Gold', '#d4a437'],
  ['Olive', '#6b6b34'],
  ['Emerald', '#1f7a5a'],
  ['Denim', '#456b95'],
  ['Navy', '#1f3a68'],
  ['Lilac', '#b7a2d8'],
  ['Violet', '#5b3a8c'],
] as const

export function ColorSheet(props: { engine: StudioEngine; state: EngineState; onClose: () => void }) {
  const { engine, state } = props
  // Kept apart from the colour itself, because grey and black have no hue of their own.
  const [hsv, setHsv] = useState<Hsv>(() => toHsv(state.color))
  const [typed, setTyped] = useState<string | null>(null)

  const pick = (color: string, next = toHsv(color)) => {
    setHsv(next.s === 0 ? { ...next, h: hsv.h } : next)
    engine.setStyle({ color })
  }
  const adjust = (patch: Partial<Hsv>) => {
    const next = { ...hsv, ...patch }
    setHsv(next)
    engine.setStyle({ color: toHex(next) })
  }

  return (
    <Sheet title="Color" onClose={props.onClose}>
      <div className={styles.colorTools}>
        <Field
          label="Shade"
          className={styles.shade!}
          style={{ '--hue': toHex({ h: hsv.h, s: 1, v: 1 }), '--x': hsv.s, '--y': 1 - hsv.v }}
          onPick={(x, y) => adjust({ s: x, v: 1 - y })}
          onStep={(x, y) => adjust({ s: clamp(hsv.s + x * 0.03), v: clamp(hsv.v - y * 0.03) })}
        />
        <Field
          label="Hue"
          className={styles.hue!}
          style={{ '--x': hsv.h / 360, '--y': 0.5 }}
          onPick={(x) => adjust({ h: Math.min(359.9, x * 360) })}
          onStep={(x) => adjust({ h: (hsv.h + x * 5 + 360) % 360 })}
        />
      </div>
      <div className={styles.hex}>
        <span style={{ background: state.color }} />
        <input
          aria-label="Color code"
          value={typed ?? state.color}
          maxLength={7}
          autoCapitalize="none"
          spellCheck={false}
          onChange={(e) => {
            const value = e.target.value.trim().toLowerCase()
            setTyped(value)
            if (/^#[0-9a-f]{6}$/.test(value)) pick(value)
          }}
          onBlur={() => setTyped(null)}
        />
      </div>
      <div className={styles.swatches}>
        {PALETTE.map(([name, color]) => (
          <button
            key={color}
            type="button"
            aria-label={name}
            aria-pressed={state.color === color}
            className={styles.swatch}
            style={{ background: color }}
            onClick={() => pick(color)}
          />
        ))}
      </div>
    </Sheet>
  )
}

const clamp = (value: number) => Math.min(1, Math.max(0, value))

function Field(props: {
  label: string
  className: string
  style: Record<string, string | number>
  onPick: (x: number, y: number) => void
  onStep: (x: number, y: number) => void
}) {
  const pick = (event: React.PointerEvent<HTMLDivElement>) => {
    const { left, top, width, height } = event.currentTarget.getBoundingClientRect()
    props.onPick(clamp((event.clientX - left) / width), clamp((event.clientY - top) / height))
  }
  return (
    <div
      className={props.className}
      role="slider"
      tabIndex={0}
      aria-label={props.label}
      aria-valuenow={Math.round(Number(props.style['--x']) * 100)}
      style={props.style as React.CSSProperties}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        pick(e)
      }}
      onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && pick(e)}
      onKeyDown={(e) => {
        const x = Number(e.key === 'ArrowRight') - Number(e.key === 'ArrowLeft')
        const y = Number(e.key === 'ArrowDown') - Number(e.key === 'ArrowUp')
        if (x === 0 && y === 0) return
        e.preventDefault()
        props.onStep(x, y)
      }}
    >
      <i />
    </div>
  )
}
