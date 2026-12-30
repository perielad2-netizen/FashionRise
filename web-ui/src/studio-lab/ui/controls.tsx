import { X } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import styles from './studio.module.css'

export function IconButton(props: {
  label: string
  active?: boolean
  /** Set when the button opens a sheet. */
  expanded?: boolean
  disabled?: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      className={styles.icon}
      aria-label={props.label}
      title={props.label}
      aria-pressed={props.active}
      aria-expanded={props.expanded}
      disabled={props.disabled}
      onClick={props.onClick}
    >
      {props.children}
    </button>
  )
}

const DRAG_TO_CHANGE = 48

/**
 * A panel over the canvas: a bottom sheet in portrait that can be pulled up or down, a
 * side panel in landscape. Touching the canvas closes it without leaving a mark.
 */
export function Sheet(props: {
  title: string
  tools?: ReactNode
  onClose: () => void
  children: ReactNode
}) {
  const { onClose } = props
  const [tall, setTall] = useState(false)
  const [pull, setPull] = useState(0)
  const start = useRef<{ y: number; onHandle: boolean } | null>(null)

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const endPull = () => {
    const tapped = start.current?.onHandle && Math.abs(pull) < 6
    start.current = null
    setPull(0)
    if (tapped) setTall(!tall)
    else if (pull < -DRAG_TO_CHANGE) setTall(true)
    else if (pull > DRAG_TO_CHANGE && tall) setTall(false)
    else if (pull > DRAG_TO_CHANGE) onClose()
  }

  return (
    <>
      <div className={styles.backdrop} onPointerDown={onClose} />
      <section
        className={styles.sheet}
        data-tall={tall}
        role="dialog"
        aria-label={props.title}
        style={pull === 0 ? undefined : { transform: `translateY(${pull}px)`, transition: 'none' }}
      >
        <div
          className={styles.sheetHead}
          onPointerDown={(e) => {
            const button = (e.target as Element).closest('button')
            const onHandle = button?.className === styles.handle
            if (button && !onHandle) return
            start.current = { y: e.clientY, onHandle }
            e.currentTarget.setPointerCapture(e.pointerId)
          }}
          onPointerMove={(e) => {
            if (start.current) setPull(Math.max(tall ? 0 : -90, e.clientY - start.current.y))
          }}
          onPointerUp={endPull}
          onPointerCancel={endPull}
        >
          <button
            type="button"
            className={styles.handle}
            aria-label={tall ? 'Make panel smaller' : 'Make panel larger'}
            // Pointers are handled above; this is for the keyboard.
            onClick={(e) => e.detail === 0 && setTall(!tall)}
          />
          <h2>{props.title}</h2>
          {props.tools}
          <IconButton label="Close" onClick={onClose}>
            <X />
          </IconButton>
        </div>
        <div className={styles.sheetBody}>{props.children}</div>
      </section>
    </>
  )
}

export function RangeRow(props: {
  label: string
  value: number
  min?: number
  max?: number
  /** A hundredth of the range by default. */
  step?: number
  /** Text shown for the value; percent by default. */
  shown?: string
  /** Pulls a dragged value to common ones. Arrow keys still reach every value. */
  snap?: (value: number) => number
  onChange: (value: number) => void
}) {
  const id = useId()
  const isDragged = useRef(false)
  const { min = 0, max = 1, value, snap } = props
  return (
    <div className={styles.row}>
      <label htmlFor={id}>{props.label}</label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={props.step ?? (max - min) / 100}
        value={value}
        style={{ '--fill': `${((value - min) / (max - min)) * 100}%` } as React.CSSProperties}
        onPointerDown={() => (isDragged.current = true)}
        onKeyDown={() => (isDragged.current = false)}
        onChange={(e) => {
          const next = Number(e.target.value)
          props.onChange(snap && isDragged.current ? snap(next) : next)
        }}
      />
      <output htmlFor={id}>{props.shown ?? `${Math.round(value * 100)}%`}</output>
    </div>
  )
}

export function Switch(props: { label: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button
      type="button"
      className={styles.switch}
      role="switch"
      aria-checked={props.on}
      onClick={() => props.onChange(!props.on)}
    >
      <span>{props.label}</span>
      <i />
    </button>
  )
}

/** One of a few choices, side by side. */
export function Segments<T extends string>(props: {
  label: string
  value: T
  options: readonly (readonly [T, ReactNode])[]
  onChange: (value: T) => void
}) {
  return (
    <div className={styles.segments} role="radiogroup" aria-label={props.label}>
      {props.options.map(([value, name]) => (
        <button
          key={value}
          type="button"
          role="radio"
          aria-checked={props.value === value}
          onClick={() => props.onChange(value)}
        >
          {name}
        </button>
      ))}
    </div>
  )
}

/** Tall slider at the screen edge for one-thumb changes while drawing. */
export function QuickSlider(props: {
  label: string
  /** 0–1. */
  value: number
  shown: string
  onChange: (value: number) => void
  /** One key press; `by` is part of the slider's length. */
  onStep: (by: number) => void
  /** Shown beside the thumb while dragging. */
  bubble?: ReactNode
}) {
  const [dragging, setDragging] = useState(false)
  const { value, onChange } = props
  const set = (next: number) => onChange(Math.min(1, Math.max(0, next)))
  const fromPointer = (event: React.PointerEvent<HTMLDivElement>) => {
    const { top, height } = event.currentTarget.getBoundingClientRect()
    const thumb = 24
    set(1 - (event.clientY - top - thumb / 2) / (height - thumb))
  }
  return (
    <div
      className={styles.quick}
      role="slider"
      tabIndex={0}
      aria-label={props.label}
      aria-orientation="vertical"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(value * 100)}
      aria-valuetext={props.shown}
      style={{ '--value': value } as React.CSSProperties}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        setDragging(true)
        fromPointer(e)
      }}
      onPointerMove={(e) => dragging && fromPointer(e)}
      onPointerUp={() => setDragging(false)}
      onPointerCancel={() => setDragging(false)}
      onKeyDown={(e) => {
        const step = { ArrowUp: 0.02, ArrowRight: 0.02, ArrowDown: -0.02, ArrowLeft: -0.02 }[e.key]
        if (!step) return
        e.preventDefault()
        props.onStep(step)
      }}
    >
      <i />
      <b />
      {dragging ? (
        <div className={styles.bubble}>
          {props.bubble}
          <span>{props.shown}</span>
        </div>
      ) : null}
    </div>
  )
}
