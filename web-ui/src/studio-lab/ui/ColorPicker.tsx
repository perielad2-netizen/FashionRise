import { useEffect, useRef, useState } from 'react'
import { toHex, toHsv, type Hsv } from './color'
import { PALETTE } from './palette'
import styles from './studio.module.css'

/** Shade, hue, code and palette for one colour. */
export function ColorPicker({ color, onChange }: { color: string; onChange: (color: string) => void }) {
  // Kept apart from the colour itself, because grey and black have no hue of their own.
  const [hsv, setHsv] = useState<Hsv>(() => toHsv(color))
  const [typed, setTyped] = useState<string | null>(null)

  // Undo changes the colour from outside.
  const known = useRef(color)
  useEffect(() => {
    if (color === known.current) return
    known.current = color
    setHsv(toHsv(color))
  }, [color])

  const change = (next: string) => {
    known.current = next
    onChange(next)
  }
  const pick = (next: string) => {
    const picked = toHsv(next)
    setHsv(picked.s === 0 ? { ...picked, h: hsv.h } : picked)
    change(next)
  }
  const adjust = (patch: Partial<Hsv>) => {
    const next = { ...hsv, ...patch }
    setHsv(next)
    change(toHex(next))
  }

  return (
    <>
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
        <span style={{ background: color }} />
        <input
          aria-label="Color code"
          value={typed ?? color}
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
      <Swatches color={color} onPick={pick} />
    </>
  )
}

export function Swatches(props: { color: string | null; inRow?: boolean; onPick: (color: string) => void }) {
  return (
    <div className={styles.swatches} data-row={props.inRow}>
      {PALETTE.map(([name, value]) => (
        <button
          key={value}
          type="button"
          aria-label={name}
          aria-pressed={props.color === value}
          className={styles.swatch}
          style={{ background: value }}
          onClick={() => props.onPick(value)}
        />
      ))}
    </div>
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
