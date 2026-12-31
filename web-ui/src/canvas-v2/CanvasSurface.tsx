import { useEffect, useRef, useState } from 'react'
import { floodFillRegion } from '@/lib/floodFill'
import type { FillOp, FillStyle } from '@/lib/fills'
import { PAPER_HEIGHT, PAPER_ORIGIN_X, PAPER_ORIGIN_Y, PAPER_WIDTH, clampPointToPaper } from '@/lib/paperBounds'
import { pressureForPointer } from '@/lib/pointerSession'
import {
  DEFAULT_BRUSH_ENGINE,
  applyBrushEngineToStroke,
  paintEraseOnContext,
  paintProfessionalDrawStroke,
  type BrushEngineState,
} from '@/lib/professionalBrushes'
import { DESIGN_HEIGHT, DESIGN_WIDTH, createStrokeId } from '@/lib/strokes'
import {
  clampPan,
  fitPage,
  panBy,
  safeViewport,
  screenToDesign,
  zoomAt,
  type ViewportState,
} from '@/lib/viewportTransform'
import { BRUSHES } from './engine/brushes'
import { FingerDynamics } from './engine/fingerDynamics'
import { StrokeBuilder } from './engine/strokeBuilder'
import { createDomCanvas, resetContext } from './engine/types'
import { appendStroke, paintArtwork, paintV2Stroke } from './paint'
import { isCanvasV2, makeV2Stroke, type CanvasStroke } from './model'
import type { BrushId } from './engine/types'
import styles from './canvas.module.css'

type Tool = 'draw' | 'erase' | 'fill' | 'eyedropper' | 'pan'

type Props = {
  strokes: CanvasStroke[]
  fills: FillOp[]
  tool: Tool
  color: string
  size: number
  opacity: number
  brushEngine: BrushEngineState
  drawBrush: BrushId | null
  referenceUrl: string | null
  fillStyle: FillStyle
  onStroke: (stroke: CanvasStroke) => void
  onFill: (fill: FillOp) => void
  onFillError: (message: string) => void
  onSample: (color: string) => void
}

export function CanvasSurface(props: Props) {
  const hostRef = useRef<HTMLDivElement>(null)
  const paperRef = useRef<HTMLCanvasElement>(null)
  const liveRef = useRef<HTMLCanvasElement>(null)
  const croquisRef = useRef<HTMLImageElement>(null)
  const artRef = useRef<HTMLCanvasElement | null>(null)
  const strokesRef = useRef(props.strokes)
  const fillsRef = useRef(props.fills)
  const viewRef = useRef<ViewportState>(fitPage({ width: 360, height: 520 }))
  const [view, setView] = useState(viewRef.current)
  const gesture = useRef(false)
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const pinch = useRef<{ dist: number; x: number; y: number } | null>(null)
  const panLast = useRef<{ x: number; y: number } | null>(null)
  const drawing = useRef(false)
  const builder = useRef<StrokeBuilder | null>(null)
  const samples = useRef<number[]>([])
  const legacyPoints = useRef<number[]>([])
  const finger = useRef(new FingerDynamics())
  const frame = useRef(0)
  const propsRef = useRef(props)
  propsRef.current = props

  const place = (next: ViewportState, commit: boolean) => {
    const host = hostRef.current
    const paper = paperRef.current
    const live = liveRef.current
    if (!host || !paper || !live) return
    const box = safeViewport({ width: host.clientWidth, height: host.clientHeight })
    const clamped = clampPan(next, box)
    viewRef.current = clamped
    const css = `translate(${clamped.panX + PAPER_ORIGIN_X * clamped.scale}px, ${clamped.panY + PAPER_ORIGIN_Y * clamped.scale}px) scale(${clamped.scale})`
    paper.style.transform = css
    live.style.transform = css
    const image = croquisRef.current
    if (image) {
      image.style.width = `${DESIGN_WIDTH * clamped.scale}px`
      image.style.height = `${DESIGN_HEIGHT * clamped.scale}px`
      image.style.transform = `translate(${clamped.panX}px, ${clamped.panY}px)`
    }
    if (commit) setView(clamped)
  }

  const blit = () => {
    const paper = paperRef.current
    const art = artRef.current
    if (!paper || !art) return
    const ctx = paper.getContext('2d')
    if (!ctx) return
    resetContext(ctx)
    ctx.clearRect(0, 0, paper.width, paper.height)
    ctx.drawImage(art, 0, 0)
  }

  const rebuild = () => {
    const art = artRef.current ?? createDomCanvas(PAPER_WIDTH, PAPER_HEIGHT)
    artRef.current = art
    const ctx = art.getContext('2d')
    if (!ctx) return
    paintArtwork(ctx, strokesRef.current, fillsRef.current)
    blit()
  }

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    const measure = () => {
      place(fitPage({ width: host.clientWidth, height: host.clientHeight }), true)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(host)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const previous = strokesRef.current
    const added = props.strokes.length === previous.length + 1 ? props.strokes[props.strokes.length - 1] : null
    strokesRef.current = props.strokes
    fillsRef.current = props.fills
    const art = artRef.current
    const ctx = art?.getContext('2d')
    if (added && ctx && fillsRef.current === props.fills && appendStroke(ctx, previous, added, props.fills)) {
      blit()
      return
    }
    rebuild()
  }, [props.strokes, props.fills])

  const designPoint = (event: PointerEvent) => {
    const host = hostRef.current
    if (!host) return null
    const rect = host.getBoundingClientRect()
    const point = screenToDesign(event.clientX - rect.left, event.clientY - rect.top, viewRef.current)
    const clamped = clampPointToPaper(point.x, point.y)
    return { x: clamped.x, y: clamped.y }
  }

  const paintLive = () => {
    frame.current = 0
    const live = liveRef.current
    const current = builder.current
    if (!live || !current) return
    const ctx = live.getContext('2d')
    if (!ctx) return
    resetContext(ctx)
    ctx.clearRect(0, 0, live.width, live.height)
    const stroke = makeV2Stroke({
      id: 'live',
      brush: propsRef.current.drawBrush ?? 'fineliner',
      color: propsRef.current.color,
      size: propsRef.current.size,
      opacity: propsRef.current.opacity,
      samples: [...current.samples],
    })
    if (isCanvasV2(stroke)) paintV2Stroke(ctx, stroke)
  }

  const paintLegacyLive = () => {
    frame.current = 0
    const live = liveRef.current
    if (!live || legacyPoints.current.length < 3) return
    const ctx = live.getContext('2d')
    if (!ctx) return
    resetContext(ctx)
    ctx.clearRect(0, 0, live.width, live.height)
    ctx.translate(-PAPER_ORIGIN_X, -PAPER_ORIGIN_Y)
    const current = propsRef.current
    const stroke = applyBrushEngineToStroke({
      id: 'live',
      tool: current.tool === 'erase' ? 'erase' : 'draw',
      points: legacyPoints.current,
      color: current.color,
      size: current.size,
      opacity: current.opacity,
    }, current.tool === 'erase' ? DEFAULT_BRUSH_ENGINE : current.brushEngine)
    if (stroke.tool === 'erase') paintEraseOnContext(ctx, stroke)
    else paintProfessionalDrawStroke(ctx, stroke)
  }

  const scheduleLive = (legacy: boolean) => {
    if (frame.current) return
    frame.current = requestAnimationFrame(legacy ? paintLegacyLive : paintLive)
  }

  const finishStroke = () => {
    if (!drawing.current) return
    drawing.current = false
    if (frame.current) cancelAnimationFrame(frame.current)
    frame.current = 0
    const live = liveRef.current
    live?.getContext('2d')?.clearRect(0, 0, live.width, live.height)
    const current = propsRef.current
    if (current.drawBrush && current.tool === 'draw') {
      if (samples.current.length >= 4) {
        current.onStroke(makeV2Stroke({
          id: createStrokeId(),
          brush: current.drawBrush,
          color: current.color,
          size: current.size,
          opacity: current.opacity,
          samples: samples.current,
        }))
      }
    } else if (legacyPoints.current.length >= 3) {
      current.onStroke(applyBrushEngineToStroke({
        id: createStrokeId(),
        tool: current.tool === 'erase' ? 'erase' : 'draw',
        points: legacyPoints.current,
        color: current.color,
        size: current.size,
        opacity: current.opacity,
      }, current.tool === 'erase' ? DEFAULT_BRUSH_ENGINE : current.brushEngine))
    }
    builder.current = null
    samples.current = []
    legacyPoints.current = []
  }

  const cancelStroke = () => {
    drawing.current = false
    builder.current = null
    samples.current = []
    legacyPoints.current = []
    const live = liveRef.current
    live?.getContext('2d')?.clearRect(0, 0, live.width, live.height)
  }

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    const onDown = (event: PointerEvent) => {
      host.setPointerCapture(event.pointerId)
      pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
      if (pointers.current.size === 2) {
        cancelStroke()
        gesture.current = true
        panLast.current = null
        const [a, b] = [...pointers.current.values()]
        pinch.current = { dist: Math.hypot(a!.x - b!.x, a!.y - b!.y), x: (a!.x + b!.x) / 2, y: (a!.y + b!.y) / 2 }
        return
      }
      if (gesture.current || pointers.current.size !== 1) return
      if (propsRef.current.tool === 'pan') {
        panLast.current = { x: event.clientX, y: event.clientY }
        return
      }
      const point = designPoint(event)
      if (!point) return
      const current = propsRef.current
      if (current.tool === 'fill' || current.tool === 'eyedropper') return
      drawing.current = true
      const pressure = event.pointerType === 'pen'
        ? pressureForPointer(event.pointerType, event.pressure)
        : finger.current.start(point, event.timeStamp, current.drawBrush ? BRUSHES[current.drawBrush].speedResponse : 0)
      if (current.drawBrush && current.tool === 'draw') {
        const brush = current.drawBrush
        const settings = BRUSHES[brush].defaults
        builder.current = new StrokeBuilder({
          brush,
          color: current.color,
          size: current.size,
          opacity: current.opacity,
          hardness: settings.hardness,
          flow: settings.flow,
          smoothing: settings.smoothing,
          string: 0,
        })
        builder.current.push(point.x, point.y, pressure, 0)
        samples.current = [point.x, point.y, pressure, 0]
        scheduleLive(false)
      } else {
        legacyPoints.current = [point.x, point.y, pressure]
        scheduleLive(true)
      }
    }
    const onMove = (event: PointerEvent) => {
      if (!pointers.current.has(event.pointerId)) return
      pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY })
      if (gesture.current && pointers.current.size >= 2 && pinch.current) {
        const [a, b] = [...pointers.current.values()]
        const dist = Math.hypot(a!.x - b!.x, a!.y - b!.y)
        const midX = (a!.x + b!.x) / 2
        const midY = (a!.y + b!.y) / 2
        const hostBox = host.getBoundingClientRect()
        const factor = pinch.current.dist > 0 ? dist / pinch.current.dist : 1
        const zoomed = zoomAt(viewRef.current, safeViewport({ width: host.clientWidth, height: host.clientHeight }), viewRef.current.scale * factor, midX - hostBox.left, midY - hostBox.top)
        place({
          scale: zoomed.scale,
          panX: zoomed.panX + (midX - pinch.current.x),
          panY: zoomed.panY + (midY - pinch.current.y),
        }, false)
        pinch.current = { dist, x: midX, y: midY }
        return
      }
      if (panLast.current && propsRef.current.tool === 'pan') {
        const box = safeViewport({ width: host.clientWidth, height: host.clientHeight })
        place(panBy(viewRef.current, box, event.clientX - panLast.current.x, event.clientY - panLast.current.y), false)
        panLast.current = { x: event.clientX, y: event.clientY }
        return
      }
      if (!drawing.current) return
      const events = event.getCoalescedEvents?.() ?? [event]
      const current = propsRef.current
      for (const item of events) {
        const point = designPoint(item)
        if (!point) continue
        const pressure = item.pointerType === 'pen'
          ? pressureForPointer(item.pointerType, item.pressure)
          : finger.current.move(point, item.timeStamp, current.drawBrush ? BRUSHES[current.drawBrush].speedResponse : 0)
        if (builder.current) {
          builder.current.push(point.x, point.y, pressure, 0)
          samples.current.push(point.x, point.y, pressure, 0)
        } else {
          legacyPoints.current.push(point.x, point.y, pressure)
        }
      }
      scheduleLive(!builder.current)
    }
    const onUp = (event: PointerEvent) => {
      pointers.current.delete(event.pointerId)
      panLast.current = null
      if (gesture.current) {
        if (pointers.current.size < 2) {
          gesture.current = false
          pinch.current = null
          place(viewRef.current, true)
        }
        return
      }
      if (propsRef.current.tool === 'pan') {
        place(viewRef.current, true)
        return
      }
      const current = propsRef.current
      if ((current.tool === 'fill' || current.tool === 'eyedropper') && drawing.current === false) {
        const point = designPoint(event)
        if (!point) return
        if (current.tool === 'fill') {
          const result = floodFillRegion({
            strokes: strokesRef.current,
            x: point.x,
            y: point.y,
            style: current.fillStyle,
          })
          if (!result.ok) current.onFillError(result.message)
          else current.onFill(result.fill)
        } else {
          const art = artRef.current
          const ctx = art?.getContext('2d')
          if (!ctx) return
          const px = Math.round(point.x - PAPER_ORIGIN_X)
          const py = Math.round(point.y - PAPER_ORIGIN_Y)
          const pixel = ctx.getImageData(px, py, 1, 1).data
          if (pixel[3]! > 0) {
            const hex = `#${[pixel[0], pixel[1], pixel[2]].map((n) => n!.toString(16).padStart(2, '0')).join('')}`
            current.onSample(hex.toUpperCase())
          }
        }
        return
      }
      finishStroke()
    }
    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      const box = host.getBoundingClientRect()
      const factor = event.deltaY < 0 ? 1.08 : 1 / 1.08
      place(zoomAt(viewRef.current, safeViewport({ width: host.clientWidth, height: host.clientHeight }), viewRef.current.scale * factor, event.clientX - box.left, event.clientY - box.top), true)
    }
    host.addEventListener('pointerdown', onDown)
    host.addEventListener('pointermove', onMove)
    host.addEventListener('pointerup', onUp)
    host.addEventListener('pointercancel', onUp)
    host.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      host.removeEventListener('pointerdown', onDown)
      host.removeEventListener('pointermove', onMove)
      host.removeEventListener('pointerup', onUp)
      host.removeEventListener('pointercancel', onUp)
      host.removeEventListener('wheel', onWheel)
    }
  }, [])

  const croquis = props.referenceUrl
  useEffect(() => {
    const image = croquisRef.current
    if (!image) return
    image.style.width = `${DESIGN_WIDTH * view.scale}px`
    image.style.height = `${DESIGN_HEIGHT * view.scale}px`
    image.style.transform = `translate(${view.panX}px, ${view.panY}px)`
  }, [view, croquis])
  return (
    <div ref={hostRef} className={styles.stage} data-testid="canvas-v2-stage">
      {croquis ? <img ref={croquisRef} className={styles.croquis} alt="" src={croquis} /> : null}
      <canvas ref={paperRef} className={styles.paper} width={PAPER_WIDTH} height={PAPER_HEIGHT} />
      <canvas ref={liveRef} className={styles.paper} width={PAPER_WIDTH} height={PAPER_HEIGHT} />
    </div>
  )
}
