import { ArtworkDocument, type DocumentChange } from './artworkDocument'
import { afterNextPaint, PerfMonitor } from './perfMonitor'
import { PAPER_COLOR, StudioRenderer } from './renderer'
import { StrokeBuilder } from './strokeBuilder'
import {
  context2d,
  createDomCanvas,
  type CanvasFactory,
  type LabView,
  type Rect,
  type StrokeStyle,
} from './types'
import { clampView, fitView, pinchView, zoomView, type Point, type Size } from './viewport'

export const DEFAULT_DOCUMENT: Size = { width: 2048, height: 2732 }
/** Keeps five screen-sized buffers affordable on 3× phones and large tablets. */
const MAX_SCREEN_PIXELS = 4_200_000

export type EngineOptions = {
  document?: ArtworkDocument
  createCanvas?: CanvasFactory
}

/** Real input is measured per device, apart from the scripted test. */
export type InputSource = 'touch' | 'pen' | 'mouse'

type StrokeInput = {
  samples: number
  firstAt: number
  lastAt: number
  pressure: { min: number; max: number }
}

/** State the UI renders. A new object is published only when one of these changes. */
export type EngineState = {
  revision: number
  layers: { id: string; name: string; visible: boolean; opacity: number; strokes: number }[]
  activeLayerId: string
  canUndo: boolean
  canRedo: boolean
  documentSize: Size
  notice: string | null
}

/**
 * Owns the document, renderer and frame loop. Pointer samples only append to the
 * live stroke and request a frame; React is notified after a stroke is committed,
 * never per sample.
 */
export class StudioEngine {
  readonly perf = new PerfMonitor()
  readonly realInput = {
    touch: new PerfMonitor(),
    pen: new PerfMonitor(),
    mouse: new PerfMonitor(),
    zoom: new PerfMonitor(),
  }
  style: StrokeStyle = { tool: 'pen', color: '#1a1a1f', size: 10, opacity: 1 }

  private doc: ArtworkDocument
  private readonly renderer: StudioRenderer
  private readonly createCanvas: CanvasFactory
  private readonly listeners = new Set<() => void>()
  private state: EngineState
  private notice: string | null = null
  private builder: StrokeBuilder | null = null
  /** Style the current stroke started with; later style changes apply to the next one. */
  private strokeStyle: StrokeStyle = this.style
  private screen: Size = { width: 1, height: 1 }
  private pixelRatio = 1
  private fitted = true
  private disposed = false

  private frameId: number | null = null
  private viewDirty = false
  private navigating = false
  /** Monitors that record the current stroke or gesture. */
  private monitors: PerfMonitor[] = [this.perf]
  private strokeInput: StrokeInput = emptyStrokeInput()
  private pendingRect: Rect | null = null
  private pendingSamples = 0
  private oldestSampleAt: number | null = null

  constructor(canvas: HTMLCanvasElement, options: EngineOptions = {}) {
    this.createCanvas = options.createCanvas ?? createDomCanvas
    this.doc =
      options.document ??
      new ArtworkDocument({ ...DEFAULT_DOCUMENT, createCanvas: this.createCanvas })
    this.renderer = new StudioRenderer(canvas, this.doc, this.createCanvas)
    this.state = this.buildState(0)
  }

  // --- React bridge --------------------------------------------------------

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  readonly getState = (): EngineState => this.state

  private buildState(revision: number): EngineState {
    return {
      revision,
      layers: this.doc.layers.map((l) => ({
        id: l.id,
        name: l.name,
        visible: l.visible,
        opacity: l.opacity,
        strokes: l.strokes.length,
      })),
      activeLayerId: this.doc.activeLayerId,
      canUndo: this.doc.canUndo,
      canRedo: this.doc.canRedo,
      documentSize: { width: this.doc.width, height: this.doc.height },
      notice: this.notice,
    }
  }

  private publish(): void {
    this.state = this.buildState(this.state.revision + 1)
    for (const listener of this.listeners) listener()
  }

  // --- Viewport ------------------------------------------------------------

  resize(cssWidth: number, cssHeight: number, devicePixelRatio: number): void {
    if (cssWidth < 1 || cssHeight < 1) return
    // Rotating the device mid-stroke should keep what was drawn so far.
    this.endStroke()
    const budget = Math.sqrt(MAX_SCREEN_PIXELS / (cssWidth * cssHeight))
    this.pixelRatio = Math.min(devicePixelRatio, budget)
    this.screen = {
      width: Math.round(cssWidth * this.pixelRatio),
      height: Math.round(cssHeight * this.pixelRatio),
    }
    this.renderer.resize(this.screen.width, this.screen.height, this.pixelRatio)
    if (this.fitted) this.fit()
    else this.applyView(clampView(this.renderer.view, this.doc, this.screen))
    // Resizing cleared the canvas; repaint now so no blank frame is shown.
    this.flush()
  }

  fit(): void {
    this.applyView(fitView(this.doc, this.screen))
    this.fitted = true
  }

  zoomBy(factor: number, cssAnchor?: Point): void {
    const anchor = cssAnchor
      ? this.toDevice(cssAnchor)
      : { x: this.screen.width / 2, y: this.screen.height / 2 }
    this.applyView(zoomView(this.renderer.view, this.doc, this.screen, factor, anchor))
  }

  panBy(cssDx: number, cssDy: number): void {
    const { scale, tx, ty } = this.renderer.view
    this.applyView(
      clampView(
        { scale, tx: tx + cssDx * this.pixelRatio, ty: ty + cssDy * this.pixelRatio },
        this.doc,
        this.screen,
      ),
    )
  }

  pinch(from: [Point, Point], to: [Point, Point]): void {
    this.applyView(
      pinchView(
        this.renderer.view,
        this.doc,
        this.screen,
        [this.toDevice(from[0]), this.toDevice(from[1])],
        [this.toDevice(to[0]), this.toDevice(to[1])],
      ),
    )
  }

  /** Gestures move the finished picture; a sharp repaint and new caches follow on release. */
  setNavigating(active: boolean, source?: InputSource): void {
    if (this.navigating === active) return
    if (active) {
      this.flush()
      this.navigating = true
      this.renderer.beginNavigation()
      this.record(source ? this.realInput.zoom : null)
    } else {
      this.navigating = false
      this.renderer.endNavigation()
      this.viewDirty = true
      this.timeRelease('navigationRelease', performance.now())
    }
    this.breakRun()
    this.schedule()
  }

  resetRealInput(): void {
    for (const monitor of Object.values(this.realInput)) monitor.reset()
  }

  private record(extra: PerfMonitor | null): void {
    this.monitors = extra ? [this.perf, extra] : [this.perf]
  }

  private breakRun(): void {
    for (const monitor of this.monitors) monitor.breakRun()
  }

  private timeRelease(kind: 'strokeRelease' | 'navigationRelease', releasedAt: number): void {
    const monitors = this.monitors
    afterNextPaint(() => {
      const ms = performance.now() - releasedAt
      for (const monitor of monitors) monitor[kind](ms)
    })
  }

  getView(): LabView {
    return this.renderer.view
  }

  cssToDocument(point: Point): Point {
    const { scale, tx, ty } = this.renderer.view
    const device = this.toDevice(point)
    return { x: (device.x - tx) / scale, y: (device.y - ty) / scale }
  }

  private toDevice(point: Point): Point {
    return { x: point.x * this.pixelRatio, y: point.y * this.pixelRatio }
  }

  private applyView(view: LabView): void {
    this.cancelStroke()
    this.renderer.setView(view)
    this.fitted = false
    this.viewDirty = true
    this.schedule()
  }

  // --- Drawing -------------------------------------------------------------

  get isDrawing(): boolean {
    return this.builder !== null
  }

  beginStroke(point: Point, pressure: number, sampledAt: number, source?: InputSource): boolean {
    if (this.builder) return false
    if (!this.doc.activeLayer.visible) {
      this.setNotice('This layer is hidden. Show it to draw on it.')
      return false
    }
    this.flush()
    this.prepareCaches()
    this.builder = new StrokeBuilder(this.style.size)
    this.strokeStyle = this.style
    this.renderer.beginStroke(this.builder, this.strokeStyle)
    this.record(source ? this.realInput[source] : null)
    this.breakRun()
    this.strokeInput = emptyStrokeInput()
    this.addSample(point, pressure, sampledAt)
    return true
  }

  addSample(point: Point, pressure: number, sampledAt: number): void {
    if (!this.builder) return
    this.builder.push(point.x, point.y, pressure)
    this.pendingSamples += 1
    this.oldestSampleAt = Math.min(this.oldestSampleAt ?? sampledAt, sampledAt)
    const input = this.strokeInput
    if (input.samples === 0) input.firstAt = sampledAt
    input.samples += 1
    input.lastAt = sampledAt
    input.pressure.min = Math.min(input.pressure.min, pressure)
    input.pressure.max = Math.max(input.pressure.max, pressure)
    this.schedule()
  }

  endStroke(releasedAt?: number): void {
    const builder = this.builder
    if (!builder) return
    const startedAt = performance.now()
    builder.finish()
    this.builder = null
    const liveArea = this.renderer.endStroke()
    let change: DocumentChange = { rect: null, structural: false }
    try {
      change = this.doc.commitStroke(this.strokeStyle, builder.samples, builder.poly)
    } catch (error) {
      this.setNotice(error instanceof Error ? error.message : 'The stroke could not be saved.')
    }
    this.renderer.renderDocumentRect(change.rect ?? { x: 0, y: 0, w: 0, h: 0 }, liveArea)
    const commitMs = performance.now() - startedAt
    const { samples, firstAt, lastAt, pressure } = this.strokeInput
    for (const monitor of this.monitors) {
      monitor.commit(commitMs)
      // A tap has no duration to derive a rate from.
      if (lastAt > firstAt) monitor.strokeInput((1000 * (samples - 1)) / (lastAt - firstAt), pressure)
    }
    this.timeRelease('strokeRelease', Math.min(releasedAt || startedAt, startedAt))
    this.clearPendingSamples()
    this.breakRun()
    if (change.rect) this.publish()
  }

  cancelStroke(): void {
    if (!this.builder) return
    this.builder = null
    this.renderer.cancelStroke()
    this.clearPendingSamples()
    this.breakRun()
  }

  private clearPendingSamples(): void {
    this.pendingSamples = 0
    this.oldestSampleAt = null
  }

  setStyle(patch: Partial<StrokeStyle>): void {
    this.style = { ...this.style, ...patch }
  }

  // --- Document edits ------------------------------------------------------

  undo(): void {
    // Mid-stroke, undo means "not this stroke" rather than removing the previous one too.
    if (this.builder) this.cancelStroke()
    else this.historyStep(() => this.doc.undo())
  }

  redo(): void {
    if (!this.builder) this.historyStep(() => this.doc.redo())
  }

  private historyStep(step: () => DocumentChange | null): void {
    const startedAt = performance.now()
    const change = step()
    if (!change) return
    if (change.structural) this.repaintLayers()
    else if (change.rect) {
      this.pendingRect = change.rect
      this.schedule()
    }
    this.flush()
    this.perf.historyStep(performance.now() - startedAt)
    this.publish()
  }

  selectLayer(id: string): void {
    if (id === this.doc.activeLayerId || !this.doc.layers.some((l) => l.id === id)) return
    this.cancelStroke()
    this.doc.activeLayerId = id
    this.repaintLayers()
    this.publish()
  }

  setLayerVisible(id: string, visible: boolean): void {
    this.editLayer(id, (layer) => {
      layer.visible = visible
    })
  }

  setLayerOpacity(id: string, opacity: number): void {
    this.editLayer(id, (layer) => {
      layer.opacity = Math.min(1, Math.max(0, opacity))
    })
  }

  private editLayer(id: string, edit: (layer: ArtworkDocument['layers'][number]) => void): void {
    const layer = this.doc.layers.find((l) => l.id === id)
    if (!layer) return
    this.cancelStroke()
    edit(layer)
    this.repaintLayers()
    this.publish()
  }

  addLayer(): void {
    this.structuralEdit(() => this.doc.addLayer() !== null)
  }

  deleteLayer(id: string): void {
    this.structuralEdit(() => this.doc.deleteLayer(id))
  }

  moveLayer(id: string, delta: 1 | -1): void {
    this.structuralEdit(() => this.doc.moveLayer(id, delta))
  }

  clearLayer(id: string): void {
    this.structuralEdit(() => this.doc.clearLayer(id))
  }

  private structuralEdit(edit: () => boolean): void {
    this.cancelStroke()
    if (!edit()) return
    this.repaintLayers()
    this.publish()
  }

  private repaintLayers(): void {
    this.renderer.invalidateLayers()
    this.viewDirty = true
    this.schedule()
  }

  /** Show another document and return the previous one, which the caller must dispose. */
  openDocument(doc: ArtworkDocument): ArtworkDocument {
    if (this.disposed) {
      doc.dispose()
      return doc
    }
    this.cancelStroke()
    const previous = this.doc
    this.renderer.setDocument(doc)
    this.doc = doc
    this.pendingRect = null
    this.fit()
    this.flush()
    this.publish()
    return previous
  }

  createDocument(size: Size): ArtworkDocument {
    return new ArtworkDocument({ ...size, createCanvas: this.createCanvas })
  }

  memoryBytes(): { layers: number; history: number; screen: number } {
    return {
      layers: this.doc.layerByteSize(),
      history: this.doc.historyByteSize() + this.doc.pooledByteSize(),
      screen: this.screen.width * this.screen.height * 4 * 6,
    }
  }

  setNotice(notice: string | null): void {
    if (this.notice === notice) return
    this.notice = notice
    this.publish()
  }

  async exportPng(): Promise<Blob> {
    this.cancelStroke()
    const canvas = this.createCanvas(this.doc.width, this.doc.height)
    try {
      this.doc.flatten(context2d(canvas), PAPER_COLOR)
      return await new Promise((resolve, reject) => {
        canvas.toBlob(
          (blob) => (blob ? resolve(blob) : reject(new Error('This artwork is too large to export on this device.'))),
          'image/png',
        )
      })
    } finally {
      canvas.width = 0
      canvas.height = 0
    }
  }

  // --- Frame loop ----------------------------------------------------------

  private schedule(): void {
    if (this.frameId !== null || this.disposed) return
    this.frameId = requestAnimationFrame((at) => {
      this.frameId = null
      this.renderFrame(at)
    })
  }

  /** Paint outstanding view or document changes now, outside the frame loop. */
  private flush(): void {
    if (this.pendingRect && this.navigating) {
      // Undo during a gesture makes the captured image out of date.
      this.renderer.endNavigation()
      this.viewDirty = true
    }
    if (this.viewDirty) {
      this.viewDirty = false
      this.pendingRect = null
      this.renderer.renderNavigation()
    }
    if (this.pendingRect) {
      this.renderer.renderDocumentRect(this.pendingRect)
      this.pendingRect = null
    }
  }

  private renderFrame(at: number): void {
    const startedAt = performance.now()
    const drawing = this.builder !== null
    const repainted = this.viewDirty
    this.flush()
    if (drawing && this.pendingSamples > 0) this.renderer.renderLive()

    if (drawing || this.navigating) {
      const renderMs = performance.now() - startedAt
      for (const monitor of this.monitors) {
        monitor.frame(at, renderMs, this.pendingSamples, this.oldestSampleAt)
      }
      // Keep ticking even without input, so a still finger is not mistaken for a slow frame.
      this.schedule()
    } else if (repainted) {
      // Wheel zoom has no release event, so caches wait for the first frame without a view change.
      this.schedule()
    } else {
      this.prepareCaches()
    }
    this.clearPendingSamples()
  }

  private prepareCaches(): void {
    if (this.renderer.cachesReady) return
    const startedAt = performance.now()
    this.renderer.prepareCaches()
    this.perf.cache(performance.now() - startedAt)
  }

  get isDisposed(): boolean {
    return this.disposed
  }

  dispose(): void {
    if (this.frameId !== null) cancelAnimationFrame(this.frameId)
    this.frameId = null
    this.disposed = true
    this.builder = null
    this.listeners.clear()
    this.renderer.dispose()
    this.doc.dispose()
  }
}

function emptyStrokeInput(): StrokeInput {
  return { samples: 0, firstAt: 0, lastAt: 0, pressure: { min: 1, max: 0 } }
}
