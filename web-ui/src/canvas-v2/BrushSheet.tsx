import { useEffect, useRef, useState } from 'react'
import { BRUSHES, DETAIL_BRUSHES, DRAWING_BRUSHES } from './engine/brushes'
import { drawBrushPreview } from './engine/brushPreview'
import { BrushPainter } from './engine/brushPainter'
import { createDomCanvas } from './engine/types'
import type { BrushId } from './engine/types'
import styles from './canvas.module.css'

const painter = new BrushPainter(createDomCanvas)

function Preview({ brush, color }: { brush: BrushId; color: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    canvas.width = 180
    canvas.height = 42
    const settings = BRUSHES[brush].defaults
    drawBrushPreview(canvas, painter, createDomCanvas, brush, color, settings, 1)
  }, [brush, color])
  return <canvas ref={ref} />
}

const LEGACY = [
  { id: 'tapered', name: 'Ink' },
  { id: 'charcoal', name: 'Charcoal' },
  { id: 'airbrush', name: 'Airbrush' },
] as const

export function BrushSheet(props: {
  color: string
  legacyBrush: 'tapered' | 'charcoal' | 'airbrush'
  drawBrush: BrushId | null
  onLegacy: (kind: 'tapered' | 'charcoal' | 'airbrush') => void
  onDraw: (brush: BrushId) => void
  onClose: () => void
}) {
  const [tab, setTab] = useState<'draw' | 'details'>(props.drawBrush && DETAIL_BRUSHES.some((b) => b.id === props.drawBrush) ? 'details' : 'draw')
  return (
    <div className={styles.sheet} role="dialog" aria-label="Brushes">
      <button type="button" className={styles.tab} aria-selected={tab === 'draw'} onClick={() => setTab('draw')}>Draw</button>
      <button type="button" className={styles.tab} aria-selected={tab === 'details'} onClick={() => setTab('details')}>Details</button>
      <button type="button" onClick={props.onClose}>Close</button>
      <div className={styles.grid}>
        {tab === 'draw' ? LEGACY.map((brush) => (
          <button key={brush.id} type="button" className={styles.card} aria-pressed={!props.drawBrush && props.legacyBrush === brush.id} onClick={() => props.onLegacy(brush.id)}>
            {brush.name}
          </button>
        )) : null}
        {(tab === 'draw' ? DRAWING_BRUSHES : DETAIL_BRUSHES).map((brush) => (
          <button key={brush.id} type="button" className={styles.card} aria-pressed={props.drawBrush === brush.id} onClick={() => props.onDraw(brush.id)}>
            <Preview brush={brush.id} color={props.color} />
            {brush.name}
          </button>
        ))}
      </div>
    </div>
  )
}
