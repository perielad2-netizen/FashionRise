import type { InputSource, StudioEngine } from './studioEngine'
import type { Point } from './viewport'

type Touch = { id: number; at: Point }

/** Constant width for inputs without real pressure. */
const NEUTRAL_PRESSURE = 0.5

/**
 * Only a pen reports usable pressure. Finger "pressure" is either constant or a
 * contact-area guess, and a mouse always reports 0.5.
 */
export function pressureOf(event: Pick<PointerEvent, 'pointerType' | 'pressure'>): number {
  if (event.pointerType !== 'pen' || !(event.pressure > 0)) return NEUTRAL_PRESSURE
  return Math.min(1, event.pressure)
}

function sourceOf(event: PointerEvent): InputSource {
  return event.pointerType === 'pen' || event.pointerType === 'mouse' ? event.pointerType : 'touch'
}

/**
 * Listens on the element around the canvas, because the canvas itself moves during
 * a gesture. One pointer draws and two fingers navigate. A second finger cancels the stroke
 * the first one started. Once a pen has been used, fingers only navigate, so a
 * resting palm cannot draw.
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
  private panning: { id: number; at: Point } | null = null
  /** After navigating, remaining fingers are ignored until all have lifted. */
  private waitForLift = false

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
    this.abort.abort()
  }

  private local(event: { clientX: number; clientY: number }): Point {
    return { x: event.clientX - this.rect.left, y: event.clientY - this.rect.top }
  }

  private readonly onDown = (event: PointerEvent): void => {
    event.preventDefault()
    this.updateBounds()
    this.capture(event.pointerId)

    if (event.pointerType === 'mouse' && event.button === 1) {
      this.engine.cancelStroke()
      this.drawingPointer = null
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
        this.engine.cancelStroke()
        this.drawingPointer = null
        this.panning = null
        this.waitForLift = true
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
    const point = this.engine.cssToDocument(this.local(event))
    if (this.engine.beginStroke(point, pressureOf(event), event.timeStamp, sourceOf(event))) {
      this.drawingPointer = event.pointerId
      this.drawingType = event.pointerType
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
      // The browser merges fast input into one event per frame; the merged samples
      // are what keep quick curves round. Unavailable outside secure contexts.
      const merged = event.getCoalescedEvents?.() ?? []
      for (const sample of merged.length > 0 ? merged : [event]) {
        this.engine.addSample(
          this.engine.cssToDocument(this.local(sample)),
          pressureOf(sample),
          sample.timeStamp || event.timeStamp,
        )
      }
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
      this.engine.pinch([a, b], index === 0 ? [at, b] : [a, at])
    }
    this.touches[index]!.at = at
  }

  private readonly onUp = (event: PointerEvent): void => {
    if (event.pointerId === this.drawingPointer) this.finishStroke(event)
    this.release(event.pointerId)
  }

  private readonly onCancel = (event: PointerEvent): void => {
    if (event.pointerId === this.drawingPointer) {
      this.engine.cancelStroke()
      this.drawingPointer = null
    }
    this.release(event.pointerId)
  }

  private finishStroke(event: PointerEvent): void {
    this.drawingPointer = null
    this.engine.endStroke(event.timeStamp)
  }

  private release(pointerId: number): void {
    this.touches = this.touches.filter((t) => t.id !== pointerId)
    if (this.panning?.id === pointerId) this.panning = null
    if (this.touches.length === 0) this.waitForLift = false
    if (this.touches.length < 2 && !this.panning) this.engine.setNavigating(false)
  }

  private stopTouchInput(): void {
    if (this.drawingPointer !== null) {
      this.engine.cancelStroke()
      this.drawingPointer = null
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
