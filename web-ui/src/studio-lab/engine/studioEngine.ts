import {
  ArtworkDocument,
  COMFORTABLE_LAYER_BYTES,
  MAX_LAYERS,
  type DocumentChange,
  type LabLayer,
  type LayerProperties,
  type NewFill,
} from './artworkDocument'
import { BRUSHES, type BrushSettings } from './brushes'
import { BrushPainter } from './brushPainter'
import { prepareGrain } from './brushTextures'
import { FabricLibrary, repeatsCleanly } from './fabricLibrary'
import { GraphicsQueue } from './graphicsQueue'
import { recordActivity, recordEngineWork, watchInterruptions } from './interruptions'
import { afterNextPaint, PerfMonitor } from './perfMonitor'
import { groupLayers } from './layerCompositor'
import { StudioRenderer, type Overlay } from './renderer'
import { marksForRecord } from './strokeBuilder'
import { marksBounds } from './strokeRaster'
import { insideRings, ringsBounds, type Rings } from './shapes'
import { fillScale, type FillPicture } from './smartFill'
import { recognize } from './precision'
import { StrokeBuilder } from './strokeBuilder'
import { StudioWorker } from './studioWorker'
import { runFor } from './tilePainter'
import {
  context2d,
  createDomCanvas,
  freeCanvas,
  resetContext,
  createId,
  unionRect,
  type BrushId,
  type CanvasFactory,
  type GarmentRegion,
  type LabView,
  type LayerFill,
  type LayerItem,
  type Repeat,
  type Rect,
  type StrokeRecord,
  type StrokeStyle,
} from './types'
import {
  clampView,
  fitView,
  pinchView,
  snapAngle,
  toDocument,
  zoomView,
  type Point,
  type Size,
  toScreen,
} from './viewport'

export const DEFAULT_DOCUMENT: Size = { width: 2048, height: 2732 }
/** Keeps five screen-sized buffers affordable on 3× phones and large tablets. */
const MAX_SCREEN_PIXELS = 4_200_000
/** Stabilization at 100% drags the brush on a string this long, in screen pixels. */
const MAX_STRING = 60
/** Rows of a page read back at once. */
const SAMPLE_ROWS = 256
/** Pause after the last change before spending time on memory and detail. */
const IDLE_AFTER_MS = 350
const IDLE_SLICE_MS = 7
/** Long enough that dragging through colors does not prepare every one of them. */
const WARM_AFTER_MS = 80
/** Reduced tiles are half size, so their loss shows only above this zoom. */
const REDUCED_SHOWS_ABOVE = 0.55

export type EngineOptions = {
  document?: ArtworkDocument
  createCanvas?: CanvasFactory
}

/** Real input is measured per device, apart from the scripted test. */
export type InputSource = 'touch' | 'pen' | 'mouse'

/** Takes over one-finger input while it is active. Points are on the page. */
export type FingerTool = {
  start: (point: Point) => boolean
  move: (point: Point) => void
  end: () => void
  cancel: () => void
  /** True while a drag is only a preview and has not become an undo step. */
  busy?: () => boolean
}

type Covered = { top: number; right: number; bottom: number }
export const NOT_COVERED: Covered = { top: 0, right: 0, bottom: 0 }

type StrokeInput = {
  samples: number
  firstAt: number
  lastAt: number
  pressure: { min: number; max: number }
}

export type LayerState = LayerProperties & { id: string; empty: boolean }

/** State the UI renders. A new object is published only when one of these changes. */
export type EngineState = {
  /** Changes with every edit to the artwork. */
  revision: number
  layers: LayerState[]
  regions: GarmentRegion[]
  activeLayerId: string
  canUndo: boolean
  canRedo: boolean
  canUndoLayer: boolean
  canRedoLayer: boolean
  documentSize: Size
  brush: BrushId
  color: string
  settings: Record<BrushId, BrushSettings>
  /** Rotation in whole degrees, 0–359. */
  angle: number
  notice: string | null
}

export type StylePatch = Partial<BrushSettings> & { brush?: BrushId; color?: string }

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
  readonly painter: BrushPainter
  readonly worker = new StudioWorker()
  readonly fabrics: FabricLibrary
  brush: BrushId = 'ink'
  /** Null while fingers draw. */
  tool: FingerTool | null = null
  /** When set, each finished stroke is also drawn on the other side of the axis. */
  symmetry: { axis: 'vertical' | 'horizontal'; at: number } | null = null

  private color = '#1a1a1f'
  private testing = false
  private settings = Object.fromEntries(
    Object.values(BRUSHES).map((b) => [b.id, b.defaults]),
  ) as Record<BrushId, BrushSettings>
  private doc: ArtworkDocument
  private readonly renderer: StudioRenderer
  private readonly createCanvas: CanvasFactory
  private readonly listeners = new Set<() => void>()
  private state: EngineState
  private notice: string | null = null
  private builder: StrokeBuilder | null = null
  private freehand: { builder: StrokeBuilder; style: StrokeStyle } | null = null
  /** The current stroke needed a new layer inside a garment. */
  private madeLayer = false
  /** Style the current stroke started with; later style changes apply to the next one. */
  private strokeStyle: StrokeStyle | null = null
  private screen: Size = { width: 1, height: 1 }
  private pixelRatio = 1
  private fitted = true
  private covered: Covered = NOT_COVERED
  private disposed = false

  private frameId: number | null = null
  private viewDirty = false
  /** Layers changed during a stroke or gesture and have to be painted after it. */
  private repaintDue = false
  private navigating = false
  private turning = false
  /** Monitors that record the current stroke or gesture. */
  private monitors: PerfMonitor[] = [this.perf]
  private strokeInput: StrokeInput = emptyStrokeInput()
  private pendingRect: Rect | null = null
  private pendingSamples = 0
  private oldestSampleAt: number | null = null

  private idleTimer: ReturnType<typeof setTimeout> | null = null
  private detailWork: Generator<void, boolean> | null = null
  private warmTimer: ReturnType<typeof setTimeout> | null = null
  private warmed = ''

  constructor(canvas: HTMLCanvasElement, options: EngineOptions = {}) {
    watchInterruptions()
    this.createCanvas = options.createCanvas ?? createDomCanvas
    this.painter = new BrushPainter(this.createCanvas)
    this.fabrics = new FabricLibrary(this.createCanvas, this.worker.makeFabric)
    this.doc = options.document ?? this.createDocument(DEFAULT_DOCUMENT)
    this.renderer = new StudioRenderer(canvas, this.doc, this.painter, this.fabrics, this.createCanvas)
    this.state = this.buildState()
  }

  // --- React bridge --------------------------------------------------------

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  readonly getState = (): EngineState => this.state

  private buildState(): EngineState {
    const { doc } = this
    return {
      revision: doc.revision,
      layers: doc.layers.map(({ id, name, visible, locked, opacity, blend, clipped, fill, regionId, items }) => ({
        ...{ id, name, visible, locked, opacity, blend, clipped, fill, regionId },
        empty: items.length === 0,
      })),
      regions: doc.regions,
      activeLayerId: doc.activeLayer.id,
      canUndo: doc.canUndo,
      canRedo: doc.canRedo,
      canUndoLayer: doc.canUndoLayer,
      canRedoLayer: doc.canRedoLayer,
      documentSize: { width: doc.width, height: doc.height },
      brush: this.brush,
      color: this.color,
      settings: this.settings,
      angle: Math.round((this.renderer.view.angle * 180) / Math.PI) % 360,
      notice: this.notice,
    }
  }

  private publish(): void {
    this.state = this.buildState()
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
    this.renderer.resize(this.screen.width, this.screen.height, this.pixelRatio, MAX_SCREEN_PIXELS)
    if (this.fitted) this.fit()
    else this.applyView(clampView(this.renderer.view, this.doc, this.screen))
    // Resizing cleared the canvas; repaint now so no blank frame is shown.
    this.flush()
  }

  /** Show the whole page, upright. */
  fit(): void {
    const { top, right, bottom } = this.covered
    const free = {
      width: this.screen.width - right * this.pixelRatio,
      height: this.screen.height - (top + bottom) * this.pixelRatio,
    }
    const view = fitView(this.doc, free)
    this.applyView({ ...view, ty: view.ty + top * this.pixelRatio })
    this.fitted = true
    this.publish()
  }

  /** Parts of the screen under a panel, in CSS pixels. A page that is fitted moves out from under it. */
  setCovered(covered: Covered): void {
    this.covered = covered
    if (this.fitted) this.fit()
  }

  zoomBy(factor: number, cssAnchor?: Point): void {
    const anchor = cssAnchor
      ? this.toDevice(cssAnchor)
      : { x: this.screen.width / 2, y: this.screen.height / 2 }
    this.applyView(zoomView(this.renderer.view, this.doc, this.screen, factor, anchor))
  }

  /** Turn the page around the middle of the screen, to an angle in radians. */
  rotateTo(angle: number): void {
    const center = { x: this.screen.width / 2, y: this.screen.height / 2 }
    const { view } = this.renderer
    const to = snapAngle(angle)
    const turned = zoomView(view, this.doc, this.screen, 1, center, center, to - view.angle)
    this.applyView({ ...turned, angle: to })
    this.publish()
  }

  panBy(cssDx: number, cssDy: number): void {
    const { view } = this.renderer
    this.applyView(
      clampView(
        {
          ...view,
          tx: view.tx + cssDx * this.pixelRatio,
          ty: view.ty + cssDy * this.pixelRatio,
        },
        this.doc,
        this.screen,
      ),
    )
  }

  /** Whether the current gesture has started to turn the page. */
  get isTurning(): boolean {
    return this.turning
  }

  pinch(from: [Point, Point], to: [Point, Point], turning = false): void {
    this.turning = turning
    this.applyView(
      pinchView(
        this.renderer.view,
        this.doc,
        this.screen,
        [this.toDevice(from[0]), this.toDevice(from[1])],
        [this.toDevice(to[0]), this.toDevice(to[1])],
        turning,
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
      if (this.turning) this.rotateTo(this.renderer.view.angle)
      this.turning = false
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
      const now = performance.now()
      for (const monitor of monitors) monitor[kind](releasedAt, now)
    })
  }

  getView(): LabView {
    return this.renderer.view
  }

  documentToCss(point: Point): Point {
    const { x, y } = toScreen(this.renderer.view, point)
    return { x: x / this.pixelRatio, y: y / this.pixelRatio }
  }

  cssToDocument(point: Point): Point {
    return toDocument(this.renderer.view, this.toDevice(point))
  }

  /** Screen size of one document pixel. */
  get cssScale(): number {
    return this.renderer.view.scale / this.pixelRatio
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

  setStyle({ brush = this.brush, color = this.color, ...patch }: StylePatch): void {
    this.brush = brush
    this.color = color
    if (Object.keys(patch).length > 0) {
      this.settings = { ...this.settings, [brush]: { ...this.settings[brush], ...patch } }
    }
    this.publish()
    this.planWarmUp()
  }

  private planWarmUp(): void {
    if (this.warmTimer !== null) clearTimeout(this.warmTimer)
    this.warmTimer = setTimeout(() => {
      this.warmTimer = null
      if (!this.isBusy && !this.disposed) this.warmBrush()
    }, WARM_AFTER_MS)
  }

  /** So that the first stroke with a brush is as quick as the next ones. */
  private warmBrush(): void {
    const style = this.currentStyle()
    const scale = this.renderer.paintScale
    const key = [style.brush, style.color, style.hardness, style.flow, scale > 0.6].join()
    if (key === this.warmed) return
    this.warmed = key
    const startedAt = performance.now()
    const canvas = this.createCanvas(128, 128)
    const queue = new GraphicsQueue(this.createCanvas)
    this.painter.warm(canvas, style, [1, scale], this.doc.width / 2048)
    queue.painted(canvas)
    queue.finish()
    freeCanvas(canvas)
    recordActivity('preparing a brush', startedAt)
  }

  private currentStyle(): StrokeStyle {
    const { stabilization, ...settings } = this.settings[this.brush]
    return {
      brush: this.brush,
      color: this.color,
      ...settings,
      string: (stabilization * MAX_STRING) / this.cssScale,
    }
  }

  beginStroke(
    point: Point,
    pressure: number,
    sampledAt: number,
    source?: InputSource,
    tilt = 0,
  ): boolean {
    if (this.builder) return false
    this.madeLayer = false
    const layer = this.layerToPaint()
    if (!layer) return false
    if (!layer.visible || layer.locked) {
      this.setNotice(
        layer.locked
          ? 'This layer is locked. Unlock it to draw on it.'
          : 'This layer is hidden. Show it to draw on it.',
      )
      return false
    }
    this.stopIdleWork()
    this.flush()
    this.prepareCaches()
    this.strokeStyle = this.currentStyle()
    this.builder = new StrokeBuilder(this.strokeStyle)
    this.renderer.beginStroke(this.builder, this.strokeStyle)
    this.record(source ? this.realInput[source] : null)
    this.breakRun()
    this.strokeInput = emptyStrokeInput()
    this.addSample(point, pressure, sampledAt, tilt)
    return true
  }

  /** Colour and fabric layers hold no strokes, so painting on one goes to a layer inside its garment. */
  private layerToPaint(): LabLayer | null {
    if (this.doc.focusId !== null) {
      this.doc.focusId = null
      this.repaintLayers()
    }
    const active = this.doc.activeLayer
    if (!active.fill || !active.regionId || !active.visible || active.locked) return active
    if (this.brush === 'eraser') {
      this.setNotice('The eraser works on drawn layers. Use the garment tool to change this shape.')
      return null
    }
    const { name } = active
    const { layers } = this.doc
    const layer = this.doc.paintInside(active.regionId)
    if (!layer) {
      this.explainLayerLimit()
      return null
    }
    this.madeLayer = this.doc.layers !== layers
    this.repaintLayers()
    this.setNotice(`Painting stays inside ${name}.`)
    return layer
  }

  addSample(point: Point, pressure: number, sampledAt: number, tilt = 0): void {
    if (!this.builder) return
    this.builder.push(point.x, point.y, pressure, tilt)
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

  drawLoupe(ctx: CanvasRenderingContext2D, tip: Point): void {
    this.renderer.drawLoupe(ctx, this.cssToDocument(tip))
  }

  /** Replace only the in-flight geometry. Pinch/cancel still drops it, and a
   * release makes one ordinary stroke with the usual layer, mask and history. */
  trySnap(minCss: number): boolean {
    const { builder, strokeStyle } = this
    if (!builder || !strokeStyle || this.freehand || builder.samples.length > 4096 * 4) return false
    const points: Point[] = []
    for (let i = 0; i < builder.samples.length; i += 4) {
      points.push({ x: builder.samples[i], y: builder.samples[i + 1] })
    }
    // A held button can be smaller than a deliberate straight line. Keep the
    // centre open even at high zoom without changing the next stroke's width.
    const minCircle = Math.max(2, Math.min(6, minCss) / this.cssScale)
    const path = recognize(points, minCss / this.cssScale, minCircle)
    if (!path) return false
    const style = { ...strokeStyle, smoothing: 0, string: 0 }
    if (path.length > 5) {
      const opposite = path[(path.length - 1) / 2]
      const diameter = Math.hypot(path[0].x - opposite.x, path[0].y - opposite.y)
      style.size = Math.min(style.size, diameter / 3)
    }
    const replacement = new StrokeBuilder(style)
    for (const [i, p] of path.entries()) {
      // A point just before each corner limits quadratic rounding to a fraction of a pixel.
      if (path.length === 5 && i > 0) {
        const prev = path[i - 1]
        const length = Math.hypot(prev.x - p.x, prev.y - p.y)
        const t = Math.min(0.5, 0.4 / length)
        replacement.push(p.x + t * (prev.x - p.x), p.y + t * (prev.y - p.y), 0.5)
      }
      replacement.push(p.x, p.y, 0.5)
    }
    this.freehand = { builder, style: strokeStyle }
    this.renderer.cancelStroke()
    this.strokeStyle = style
    this.builder = replacement
    this.renderer.beginStroke(replacement, style)
    this.schedule()
    return true
  }

  resumeFreehand(): void {
    if (!this.freehand) return
    this.renderer.cancelStroke()
    this.builder = this.freehand.builder
    this.strokeStyle = this.freehand.style
    this.freehand = null
    this.renderer.beginStroke(this.builder, this.strokeStyle)
    this.schedule()
  }

  endStroke(releasedAt?: number): void {
    this.freehand = null
    const { builder, strokeStyle } = this
    if (!builder || !strokeStyle) return
    const startedAt = performance.now()
    builder.finish()
    this.builder = null
    const liveArea = this.renderer.endStroke()
    let change: DocumentChange = { rect: null, structural: false }
    try {
      if (this.symmetry && strokeStyle.brush !== 'eraser') {
        change = this.commitMirroredStroke(strokeStyle, builder.samples, builder.marks)
      } else {
        change = this.doc.commitStroke(strokeStyle, builder.samples, builder.marks)
      }
    } catch (error) {
      this.setNotice(error instanceof Error ? error.message : 'The stroke could not be saved.')
    }
    this.renderer.renderDocumentRect(change.rect, liveArea)
    if (this.renderer.overlay) this.renderer.renderAll()
    const commitMs = performance.now() - startedAt
    recordEngineWork(startedAt)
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
    this.freehand = null
    if (!this.builder) return
    this.builder = null
    this.renderer.cancelStroke()
    if (this.madeLayer) {
      // The first finger of a pinch must not leave an empty layer behind.
      this.madeLayer = false
      this.doc.takeBack()
      this.setNotice(null)
      this.repaintLayers()
      this.publish()
    }
    this.clearPendingSamples()
    this.breakRun()
  }

  private clearPendingSamples(): void {
    this.pendingSamples = 0
    this.oldestSampleAt = null
  }

  // --- Document edits ------------------------------------------------------

  undo(): void {
    // Mid-stroke, undo means "not this stroke" rather than removing the previous one too.
    if (this.builder) this.cancelStroke()
    else if (this.tool?.busy?.()) this.tool.cancel()
    else this.historyStep(() => this.doc.undo())
  }

  redo(): void {
    if (this.builder) return
    if (this.tool?.busy?.()) this.tool.cancel()
    else this.historyStep(() => this.doc.redo())
  }

  undoLayer(): void {
    if (this.builder) this.cancelStroke()
    else if (this.tool?.busy?.()) this.tool.cancel()
    else this.historyStep(() => this.doc.undoLayer())
  }

  redoLayer(): void {
    if (this.builder) return
    if (this.tool?.busy?.()) this.tool.cancel()
    else this.historyStep(() => this.doc.redoLayer())
  }

  private historyStep(step: () => DocumentChange | null): void {
    const startedAt = performance.now()
    let change: DocumentChange | null
    try {
      change = step()
    } catch (error) {
      this.setNotice(error instanceof Error ? error.message : 'There is not enough memory for this step.')
      return
    }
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
    if (id === this.doc.activeLayerId || !this.doc.layer(id)) return
    this.cancelStroke()
    this.doc.activeLayerId = id
    this.repaintLayers()
    this.publish()
  }

  updateLayer(id: string, patch: Partial<LayerProperties>): void {
    if (typeof patch.opacity === 'number') patch.opacity = Math.min(1, Math.max(0, patch.opacity))
    this.edit(() => this.doc.updateLayer(id, patch))
  }

  /** Back from painting inside a garment to the topmost layer for the whole page. */
  leaveGarment(): void {
    const layer = this.doc.layers.filter((l) => !l.fill && !l.regionId && l.visible && !l.locked).at(-1)
    if (layer) this.selectLayer(layer.id)
    else this.addLayer()
    this.focusGarment(null)
  }

  addLayer(): void {
    if (!this.edit(() => this.doc.addLayer() !== null)) this.explainLayerLimit()
  }

  duplicateLayer(id: string): void {
    if (!this.edit(() => this.doc.duplicateLayer(id) !== null)) this.explainLayerLimit()
  }

  explainLayerLimit(): void {
    this.setNotice(`A drawing can have up to ${MAX_LAYERS} layers.`)
  }

  deleteLayer(id: string): void {
    if (this.isUnlocked(id)) this.edit(() => this.doc.deleteLayer(id))
  }

  moveLayer(id: string, delta: 1 | -1): void {
    this.edit(() => this.doc.moveLayer(id, delta))
  }

  clearLayer(id: string): void {
    if (this.isUnlocked(id)) this.edit(() => this.doc.clearLayer(id))
  }

  mergeDown(id: string): void {
    const problem = this.doc.mergeProblem(id)
    if (problem) {
      this.setNotice(problem)
      return
    }
    // The comparison below needs all pixels.
    const blended = this.doc.layer(id)!.blend !== 'normal'
    if (!this.edit(() => this.doc.mergeDown(id, this.fabrics) === 'merged')) {
      this.setNotice(
        blended
          ? 'Merging would change how this blended layer looks, so nothing was changed. Keep the layers separate.'
          : 'Merging would change the picture, so nothing was changed.',
      )
    }
  }

  // --- Garments ------------------------------------------------------------

  /** Runs a change to garments and repaints. Returns what the change returned. */
  editGarments(change: (doc: ArtworkDocument) => boolean): boolean {
    return this.edit(() => change(this.doc))
  }

  /** Show a garment that is not part of the drawing yet, or null to stop. */
  showDraft(region: GarmentRegion | null, layer: NewFill | null = null): void {
    if (!region && !this.doc.draft) return
    this.doc.showDraft(region, layer)
    this.repaintLayers()
  }

  /** Mark the garment being worked on, and get its colour layer ready for quick changes. */
  focusGarment(rings: Rings | null, layerId: string | null = null): void {
    if (this.renderer.outline === rings && this.doc.focusId === layerId) return
    this.renderer.outline = rings
    this.doc.focusId = layerId
    this.repaintLayers()
  }

  /** Show handles, a shape preview or a symmetry guide. They are not part of the drawing. */
  showOverlay(overlay: Overlay | null): void {
    this.renderer.overlay = overlay
    this.renderer.renderAll()
  }

  /** Replace what a layer holds. One call is one undo step. */
  replaceItems(layerId: string, items: LayerItem[], dirty: Rect | null): boolean {
    return this.edit(() => this.doc.replaceItems(layerId, items, dirty))
  }

  previewItems(layerId: string, items: LayerItem[], dirty: Rect | null, keep?: Map<number, HTMLCanvasElement>): void {
    try {
      if (!this.doc.previewItems(layerId, items, dirty, keep)) return
    } catch (error) {
      this.setNotice(error instanceof Error ? error.message : 'The move could not be shown.')
      return
    }
    this.repaintLayers()
  }

  restorePreview(layerId: string, items: LayerItem[], tiles: Map<number, HTMLCanvasElement>): void {
    this.doc.restorePreview(layerId, items, tiles)
    this.repaintLayers()
  }

  commitPreview(layerId: string, beforeItems: LayerItem[], beforeTiles: Map<number, HTMLCanvasElement>, dirty: Rect | null): void {
    if (!this.doc.commitPreview(layerId, beforeItems, beforeTiles, dirty)) return
    this.publish()
  }

  private commitMirroredStroke(style: StrokeStyle, samples: number[], marks: ArrayLike<number>): DocumentChange {
    const layer = this.doc.activeLayer
    const first = strokeRecord(style, samples)
    const second = strokeRecord(style, mirrorSamples(samples, this.symmetry!))
    const dirty = unionRect(
      marksBounds(first, marksForRecord(first)),
      marksBounds(second, marksForRecord(second)),
    )
    try {
      if (this.doc.replaceItems(layer.id, [...layer.items, first, second], dirty)) {
        return { rect: dirty, structural: false }
      }
    } catch {
      // The pair can need more tiles than the stroke the finger drew.
    }
    // Keep the stroke the finger drew if the mirrored pair cannot be saved together.
    return this.doc.commitStroke(style, samples, marks)
  }

  /** Change a colour or fabric. Only the garment itself is repainted, so this can follow a finger. */
  setFill(layerId: string, fill: LayerFill): void {
    const { doc } = this
    const region = doc.layer(layerId)?.regionId
    if (!region || !doc.updateLayer(layerId, { fill })) return
    const { rings } = doc.region(region) ?? { rings: [] }
    const bounds = ringsBounds(rings)
    if (doc.focusLayer.id === layerId && this.renderer.cachesReady && !this.viewDirty && bounds) {
      this.pendingRect = unionRect(this.pendingRect, bounds)
      this.schedule()
    } else this.repaintLayers()
    this.prepareFabrics()
    this.publish()
  }

  /** The topmost garment at a point of the page. */
  regionAt({ x, y }: Point): GarmentRegion | null {
    for (const { fill, visible, regionId } of [...this.doc.layers].reverse()) {
      const region = fill && visible ? this.doc.region(regionId) : null
      if (region && insideRings(region.rings, x, y)) return region
    }
    return null
  }

  /** The drawn layers without paper, croquis or garment colours, for finding an area. */
  async samplePicture(source: 'visible' | 'active'): Promise<FillPicture> {
    this.stopIdleWork()
    const { doc } = this
    const scale = fillScale(doc)
    const width = Math.round(doc.width * scale)
    const height = Math.round(doc.height * scale)
    const canvas = this.createCanvas(width, height)
    const ctx = context2d(canvas)
    const layers =
      source === 'active'
        ? [{ ...doc.activeLayer, opacity: 1, visible: true, clipped: false }]
        : groupLayers(doc.layers).flatMap(({ base, clips }) => (base.fill ? [] : [base, ...clips.filter((l) => !l.fill)]))
    this.renderer.drawOnto(ctx, scale, layers)
    const pixels = new Uint8ClampedArray(width * height * 4)
    // In strips, because reading a whole page back would hold up the next frame.
    for (let y = 0; y < height; y += SAMPLE_ROWS) {
      const rows = Math.min(SAMPLE_ROWS, height - y)
      pixels.set(ctx.getImageData(0, y, width, rows).data, y * width * 4)
      await new Promise((resolve) => setTimeout(resolve, 0))
    }
    freeCanvas(canvas)
    this.schedule()
    return { width, height, scale, pixels }
  }

  /** Get an uploaded fabric ready. Returns the way of repeating that suits it. */
  addFabric(assetId: string, image: ImageBitmap): Repeat {
    this.fabrics.addUpload(assetId, image)
    const { width, height } = image
    const canvas = this.createCanvas(width, height)
    const ctx = context2d(canvas)
    ctx.drawImage(image, 0, 0)
    const { data } = ctx.getImageData(0, 0, width, height)
    freeCanvas(canvas)
    return repeatsCleanly(data, width, height) ? 'straight' : 'blend'
  }

  /** Wait for the fabrics of the open drawing, for pictures that are not redrawn later. */
  async fabricsReady(): Promise<void> {
    await this.fabrics.prepare(this.doc.layers.map((l) => l.fill))
  }

  /** Fabrics are made in the background, and show as a plain colour until then. */
  private prepareFabrics(): void {
    const { doc } = this
    const fills = doc.shownLayers.map((l) => l.fill)
    if (fills.every((f) => !f?.fabric || this.fabrics.isReady(f.fabric))) return
    void this.fabrics.prepare(fills).then(
      (added) => {
        if (added && this.doc === doc) this.repaintSoon()
      },
      // The plain colour stays, and the next change tries again.
      () => undefined,
    )
  }

  /** Something came in from outside. A stroke or gesture in progress is finished first. */
  repaintSoon(): void {
    if (this.disposed) return
    if (this.isBusy) this.repaintDue = true
    else this.repaintLayers()
  }

  private isUnlocked(id: string): boolean {
    if (!this.doc.layer(id)?.locked) return true
    this.setNotice('This layer is locked. Unlock it first.')
    return false
  }

  private edit(change: () => boolean): boolean {
    this.cancelStroke()
    if (!change()) return false
    this.repaintLayers()
    this.publish()
    return true
  }

  private repaintLayers(): void {
    this.repaintDue = false
    this.prepareFabrics()
    this.renderer.invalidateLayers()
    this.viewDirty = true
    this.schedule()
  }

  /** Repaint after the reference picture changed. */
  refresh(): void {
    this.cancelStroke()
    this.repaintLayers()
    this.publish()
  }

  /** Show another document and return the previous one, which the caller owns again. */
  openDocument(doc: ArtworkDocument): ArtworkDocument {
    if (this.disposed) {
      doc.dispose()
      return doc
    }
    this.cancelStroke()
    this.stopIdleWork()
    const previous = this.doc
    previous.draft = null
    previous.focusId = null
    this.renderer.outline = null
    this.renderer.setDocument(doc)
    this.doc = doc
    this.pendingRect = null
    if (previous.width !== doc.width || previous.height !== doc.height) this.fit()
    else this.repaintLayers()
    this.flush()
    this.publish()
    return previous
  }

  get document(): ArtworkDocument {
    return this.doc
  }

  /** A device test uses its own pages and brushes, which must not be kept. */
  setTesting(on: boolean): void {
    this.testing = on
  }

  isTesting(): boolean {
    return this.testing
  }

  createDocument(size: Size): ArtworkDocument {
    return new ArtworkDocument({ ...size, createCanvas: this.createCanvas, painter: this.painter })
  }

  memoryBytes(): { layers: number; history: number; screen: number } {
    return {
      layers: this.doc.layerByteSize(),
      history: this.doc.historyByteSize() + this.doc.pooledByteSize(),
      screen: this.renderer.byteSize() + this.painter.textures.byteSize() + this.fabrics.byteSize() + this.worker.byteSize(),
    }
  }

  setNotice(notice: string | null): void {
    if (this.notice === notice) return
    this.notice = notice
    this.publish()
  }

  async exportPng(options: { paper: boolean; reference: boolean }): Promise<Blob> {
    this.cancelStroke()
    await this.fabricsReady()
    this.stopIdleWork()
    const canvas = this.createCanvas(this.doc.width, this.doc.height)
    try {
      const limit = Math.max(COMFORTABLE_LAYER_BYTES, this.doc.layerByteSize())
      this.renderer.flatten(context2d(canvas), options, {
        before: (block) => this.doc.sharpenArea(block),
        after: () => this.doc.reduceDetail(this.sharpArea(), limit, Infinity),
      })
      return await new Promise((resolve, reject) => {
        canvas.toBlob(
          (blob) => (blob ? resolve(blob) : reject(new Error('This artwork is too large to export on this device.'))),
          'image/png',
        )
      })
    } finally {
      freeCanvas(canvas)
      this.schedule()
    }
  }

  drawThumbnail(layerId: string, canvas: HTMLCanvasElement): void {
    const layer = this.doc.layer(layerId)
    if (!layer) return
    const ctx = context2d(canvas)
    resetContext(ctx)
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    const alone = { ...layer, visible: true, clipped: false, opacity: 1, blend: 'normal' as const }
    this.renderer.drawOnto(ctx, canvas.width / this.doc.width, [alone])
  }

  /** The whole page as a small picture for the project list. */
  drawPreview(maxSize: number): HTMLCanvasElement {
    const scale = maxSize / Math.max(this.doc.width, this.doc.height)
    const canvas = this.createCanvas(
      Math.round(this.doc.width * scale),
      Math.round(this.doc.height * scale),
    )
    this.renderer.drawPage(context2d(canvas), scale)
    return canvas
  }

  // --- Frame loop ----------------------------------------------------------

  private schedule(): void {
    if (this.frameId !== null || this.disposed) return
    this.stopIdleWork()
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
    if (this.repaintDue && !this.isBusy) this.repaintLayers()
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
      this.planIdleWork(IDLE_AFTER_MS)
    }
    recordEngineWork(startedAt)
    this.clearPendingSamples()
  }

  private prepareCaches(): void {
    if (this.renderer.cachesReady) return
    const startedAt = performance.now()
    this.renderer.prepareCaches()
    this.perf.cache(performance.now() - startedAt)
  }

  // --- Idle work: memory and detail ----------------------------------------

  private planIdleWork(delay: number): void {
    if (this.idleTimer !== null || this.disposed) return
    this.idleTimer = setTimeout(() => {
      this.idleTimer = null
      this.workWhileIdle()
    }, delay)
  }

  private stopIdleWork(): void {
    if (this.idleTimer !== null) clearTimeout(this.idleTimer)
    this.idleTimer = null
    this.detailWork?.return(false)
    this.detailWork = null
  }

  /** The part of the page where reduced tiles would look soft. */
  private sharpArea(): Rect | null {
    return this.renderer.paintScale > REDUCED_SHOWS_ABOVE ? this.renderer.visibleRect() : null
  }

  /** One short slice at a time, so input is never kept waiting. */
  private workWhileIdle(): void {
    if (prepareGrain()) return this.planIdleWork(0)
    this.warmBrush()
    const startedAt = performance.now()
    this.detailWork ??= this.doc.restoreDetail(this.sharpArea())
    const result = runFor(this.detailWork, IDLE_SLICE_MS)
    this.doc.finishGraphics()
    if (!result || result.value) recordActivity('restoring detail', startedAt)
    if (!result) return this.planIdleWork(0)
    this.detailWork = null
    if (result.value) {
      this.repaintLayers()
      return
    }
    if (!this.doc.reduceDetail(this.sharpArea(), COMFORTABLE_LAYER_BYTES, 8)) return
    recordActivity('freeing memory', startedAt)
    this.planIdleWork(0)
  }

  /** Whether saving or other background work may run now without disturbing drawing. */


  get isBusy(): boolean {
    return this.builder !== null || this.navigating
  }

  get isDisposed(): boolean {
    return this.disposed
  }

  dispose(): void {
    if (this.frameId !== null) cancelAnimationFrame(this.frameId)
    this.frameId = null
    this.stopIdleWork()
    if (this.warmTimer !== null) clearTimeout(this.warmTimer)
    this.disposed = true
    this.builder = null
    this.listeners.clear()
    this.renderer.dispose()
    this.doc.dispose()
    this.painter.textures.dispose()
    this.fabrics.dispose()
    this.worker.dispose()
  }
}

function emptyStrokeInput(): StrokeInput {
  return { samples: 0, firstAt: 0, lastAt: 0, pressure: { min: 1, max: 0 } }
}

function strokeRecord(style: StrokeStyle, samples: number[]): StrokeRecord {
  const { brush, color, size, opacity, hardness, flow, smoothing, string } = style
  return {
    kind: 'stroke',
    id: createId('s'),
    ...{ brush, color, size, opacity, hardness, flow, smoothing, string },
    points: Float32Array.from(samples),
  }
}

function mirrorSamples(
  samples: number[],
  symmetry: { axis: 'vertical' | 'horizontal'; at: number },
): number[] {
  const next = samples.slice()
  for (let i = 0; i < next.length; i += 4) {
    if (symmetry.axis === 'vertical') next[i] = symmetry.at * 2 - next[i]!
    else next[i + 1] = symmetry.at * 2 - next[i + 1]!
  }
  return next
}
