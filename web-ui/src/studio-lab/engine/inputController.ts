import { BRUSHES } from './brushes'
import { Loupe } from './loupe'
import { finePoint, HOLD_MS } from './precision'
import { FingerDynamics } from './fingerDynamics'
import { recordEngineWork } from './interruptions'
import type { InputSource, StudioEngine } from './studioEngine'
import { twist, type Point } from './viewport'

type Touch = { id: number; at: Point }

const DEGREES = 180 / Math.PI
/** Leaning less than this is how a pen is normally held. */
const UPRIGHT_TILT = 40
const FLAT_TILT = 72
/** Fingers turn a little while zooming, so the page only turns once it is clearly meant. */
const TURN_THRESHOLD = 12 / DEGREES

type Pen = Pick<PointerEvent, 'tiltX' | 'tiltY'> & { altitudeAngle?: number }

/** 0 for a normally held pen, 1 for one lying almost flat. */
export function tiltOf({ altitudeAngle, tiltX = 0, tiltY = 0 }: Pen): number {
  const lean =
    altitudeAngle !== undefined && (altitudeAngle > 0 || (tiltX === 0 && tiltY === 0))
      ? 90 - altitudeAngle * DEGREES
      : Math.atan(Math.hypot(Math.tan(tiltX / DEGREES), Math.tan(tiltY / DEGREES))) * DEGREES
  return Math.min(1, Math.max(0, (lean - UPRIGHT_TILT) / (FLAT_TILT - UPRIGHT_TILT)))
}

function sourceOf(event: PointerEvent): InputSource {
  return event.pointerType === 'pen' || event.pointerType === 'mouse' ? event.pointerType : 'touch'
}

/**
 * Listens on the element around the canvas, because the canvas itself moves during
 * a gesture. One pointer draws and two fingers move, zoom and turn the page. A second
 * finger cancels the stroke the first one started. Once a pen has been used, fingers
 * only navigate, so a resting palm cannot draw.
 */
export class InputController {
  private readonly engine: StudioEngine
  private readonly element: HTMLElement
  private readonly abort = new AbortController()
  private rect: DOMRect
  private drawingPointer: number | null = null
  private drawingType = ''
  private touches: Touch[] = []
  private penSeen = false
  /** The active pointer moves a tool and draws no stroke. */
  private usingTool = false
  private panning: { id: number; at: Point } | null = null
  /** After navigating, remaining fingers are ignored until all have lifted. */
  private waitForLift = false
  private readonly dynamics = new FingerDynamics()
  private twisted = 0
  precision = false
  private origin: Point | null = null
  private loupe?: Loupe
  private hold?: ReturnType<typeof setTimeout>
  private anchor: Point | null = null
  private snapped = false

  private stopAssist(): void {
    clearTimeout(this.hold)
    this.anchor = this.origin = null
    this.snapped = false
    this.loupe?.hide()
  }

  private assist(finger: Point, tip: Point): void {
    if (this.origin) this.loupe?.show(finger, tip, this.rect)
    if (this.snapped || !['ink', 'pencil', 'fineliner'].includes(this.engine.brush)) return
    if (this.anchor && Math.hypot(finger.x - this.anchor.x, finger.y - this.anchor.y) < 3) return
    this.anchor = finger
    clearTimeout(this.hold)
    this.hold = setTimeout(() => {
      this.snapped = this.engine.trySnap(this.origin ? 3 : 14)
      if (this.snapped && this.origin) this.loupe?.show(finger, tip, this.rect)
    }, HOLD_MS)
  }

  constructor(element: HTMLElement, engine: StudioEngine) {
    this.element = element
    this.engine = engine
    this.rect = element.getBoundingClientRect()
    const options = { passive: false, signal: this.abort.signal }
    element.addEventListener('pointerdown', this.onDown, options)
    element.addEventListener('pointermove', this.onMove, options)
    element.addEventListener('pointerup', this.onUp, options)
    element.addEventListener('pointercancel', this.onCancel, options)
    element.addEventListener('lostpointercapture', this.onCancel, options)
    element.addEventListener('wheel', this.onWheel, options)
    element.addEventListener('contextmenu', (e) => e.preventDefault(), options)
    window.addEventListener('blur', this.reset, options)
  }

  /** Lets fingers draw again, for example when a tablet changes hands. */
  forgetPen(): void {
    this.reset()
    this.penSeen = false
  }

  /** Call after layout changes; reading the rect per event would force layout. */
  updateBounds(): void {
    this.rect = this.element.getBoundingClientRect()
  }

  dispose(): void {
    this.reset()
    this.loupe?.dispose()
    this.abort.abort()
  }

  private local(event: { clientX: number; clientY: number }): Point {
    return { x: event.clientX - this.rect.left, y: event.clientY - this.rect.top }
  }

  private readonly onDown = (event: PointerEvent): void => {
    event.preventDefault()
    // A name being typed is kept once its field is left, which `preventDefault` stops from happening.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    this.updateBounds()
    this.capture(event.pointerId)

    if (event.pointerType === 'mouse' && event.button === 1) {
      this.cancelDrawing()
      this.startPan(event)
      return
    }
    if (event.pointerType === 'mouse' && event.button !== 0) return

    if (event.pointerType === 'pen') {
      this.penSeen = true
      // The palm often lands first; the pen takes over whatever it started.
      this.stopTouchInput()
      this.startStroke(event)
      return
    }
    if (event.pointerType === 'touch') {
      if (this.drawingPointer !== null && this.drawingType === 'pen') return
      this.touches.push({ id: event.pointerId, at: this.local(event) })
      if (this.touches.length >= 2) {
        this.cancelDrawing()
        this.panning = null
        this.waitForLift = true
        this.twisted = 0
        this.engine.setNavigating(true, 'touch')
      } else if (this.penSeen) {
        this.startPan(event)
      } else if (!this.waitForLift) {
        this.startStroke(event)
      }
      return
    }
    this.startStroke(event)
  }

  private startStroke(event: PointerEvent): void {
    if (this.drawingPointer !== null) return
    const at = this.local(event)
    const point = this.engine.cssToDocument(at)
    if (this.engine.tool) {
      if (!this.engine.tool.start(point)) return
      this.drawingPointer = event.pointerId
      this.drawingType = event.pointerType
      this.usingTool = true
      return
    }
    const response = BRUSHES[this.engine.brush].speedResponse
    const [pressure, tilt] =
      event.pointerType === 'pen'
        ? [event.pressure, tiltOf(event)]
        : [this.dynamics.start(at, event.timeStamp, response), 0]
    if (this.engine.beginStroke(point, pressure, event.timeStamp, sourceOf(event), tilt)) {
      this.drawingPointer = event.pointerId
      this.drawingType = event.pointerType
      if (this.precision) {
        this.origin = at
        this.loupe ??= new Loupe(this.element, this.engine)
        this.loupe.show(at, at, this.rect)
      }
    }
  }

  private startPan(event: PointerEvent): void {
    this.panning = { id: event.pointerId, at: this.local(event) }
    this.engine.setNavigating(true, sourceOf(event))
  }

  private readonly onMove = (event: PointerEvent): void => {
    if (event.pointerId === this.drawingPointer) {
      event.preventDefault()
      if (event.pointerType === 'mouse' && (event.buttons & 1) === 0) {
        this.finishStroke(event)
        return
      }
      const touch = this.touches.find((t) => t.id === event.pointerId)
      if (this.usingTool) {
        const merged = event.getCoalescedEvents?.() ?? []
        for (const sample of merged.length > 0 ? merged : [event]) {
          this.engine.tool?.move(this.engine.cssToDocument(this.local(sample)))
        }
        if (touch) touch.at = this.local(event)
        return
      }
      // The browser merges fast input into one event per frame; the merged samples
      // are what keep quick curves round. Unavailable outside secure contexts.
      const merged = event.getCoalescedEvents?.() ?? []
      if (this.snapped && this.anchor) {
        const finger = this.local(event)
        if (touch) touch.at = finger
        if (Math.hypot(finger.x - this.anchor.x, finger.y - this.anchor.y) < 8) return
        this.engine.resumeFreehand()
        this.snapped = false
      }
      const startedAt = performance.now()
      const response = BRUSHES[this.engine.brush].speedResponse
      for (const sample of merged.length > 0 ? merged : [event]) {
        const raw = this.local(sample)
        const at = this.origin ? finePoint(this.origin, raw) : raw
        const time = sample.timeStamp || event.timeStamp
        const [pressure, tilt] =
          event.pointerType === 'pen'
            ? [sample.pressure, tiltOf(sample)]
            : [this.dynamics.move(at, time, response), 0]
        this.engine.addSample(this.engine.cssToDocument(at), pressure, time, tilt)
      }
      const finger = this.local(event)
      this.assist(finger, this.origin ? finePoint(this.origin, finger) : finger)
      recordEngineWork(startedAt)
      // A second finger may land next, and the gesture starts from where this one is now.
      if (touch) touch.at = this.local(event)
      return
    }

    if (this.panning?.id === event.pointerId) {
      const at = this.local(event)
      this.engine.panBy(at.x - this.panning.at.x, at.y - this.panning.at.y)
      this.panning.at = at
      const touch = this.touches.find((t) => t.id === event.pointerId)
      if (touch) touch.at = at
      return
    }

    const index = this.touches.findIndex((t) => t.id === event.pointerId)
    if (index < 0) return
    const at = this.local(event)
    if (index < 2 && this.touches.length >= 2) {
      const [a, b] = [this.touches[0]!.at, this.touches[1]!.at]
      const next: [Point, Point] = index === 0 ? [at, b] : [a, at]
      this.twisted += twist([a, b], next)
      this.engine.pinch([a, b], next, this.engine.isTurning || Math.abs(this.twisted) > TURN_THRESHOLD)
    }
    this.touches[index]!.at = at
  }

  private readonly onUp = (event: PointerEvent): void => {
    if (event.pointerId === this.drawingPointer) this.finishStroke(event)
    this.release(event.pointerId)
  }

  private readonly onCancel = (event: PointerEvent): void => {
    if (event.pointerId === this.drawingPointer) {
      this.cancelDrawing()
    }
    this.release(event.pointerId)
  }

  private finishStroke(event: PointerEvent): void {
    this.stopAssist()
    this.drawingPointer = null
    if (this.usingTool) this.engine.tool?.end()
    else this.engine.endStroke(event.timeStamp)
    this.usingTool = false
  }

  private cancelDrawing(): void {
    this.stopAssist()
    this.drawingPointer = null
    if (this.usingTool) this.engine.tool?.cancel()
    else this.engine.cancelStroke()
    this.usingTool = false
  }

  private release(pointerId: number): void {
    this.touches = this.touches.filter((t) => t.id !== pointerId)
    if (this.panning?.id === pointerId) this.panning = null
    if (this.touches.length === 0) this.waitForLift = false
    if (this.touches.length < 2 && !this.panning) this.engine.setNavigating(false)
  }

  private stopTouchInput(): void {
    if (this.drawingPointer !== null) {
      this.cancelDrawing()
    }
    this.touches = []
    this.panning = null
    this.waitForLift = false
    this.engine.setNavigating(false)
  }

  private readonly reset = (): void => {
    this.stopTouchInput()
  }

  private readonly onWheel = (event: WheelEvent): void => {
    event.preventDefault()
    if (this.drawingPointer !== null) return
    this.updateBounds()
    if (event.ctrlKey || event.metaKey) {
      this.engine.zoomBy(Math.exp(-event.deltaY * 0.01), this.local(event))
    } else {
      this.engine.panBy(-event.deltaX, -event.deltaY)
    }
  }

  private capture(pointerId: number): void {
    try {
      this.element.setPointerCapture(pointerId)
    } catch {
      // The pointer can already be gone; drawing still works without capture.
    }
  }
}
