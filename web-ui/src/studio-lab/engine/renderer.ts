import type { ArtworkDocument, LabLayer } from './artworkDocument'
import { BRUSHES } from './brushes'
import type { BrushPainter } from './brushPainter'
import type { FabricLibrary } from './fabricLibrary'
import { canFlatten, drawTiles, groupLayers, hasContent, LayerCompositor } from './layerCompositor'
import { drawShape } from './shapeDraw'
import type { ShapeRecord } from './shapeModel'
import { ringsBounds, traceRings, type Rings } from './shapes'
import { MARK_STRIDE, type StrokeBuilder } from './strokeBuilder'
import { marksBounds } from './strokeRaster'
import {
  clipTo,
  context2d,
  createDomCanvas,
  intersectRect,
  resetContext,
  unionRect,
  type CanvasFactory,
  type LabView,
  type Placement,
  type Rect,
  type StrokeStyle,
} from './types'
import { MAGNIFICATION } from './precision'
import { rotate, type Point, type Size } from './viewport'

const WORKSPACE_COLOR = '#171b2b'
export const PAPER_COLOR = '#ffffff'

export type Overlay = {
  preview: ShapeRecord[]
  box: Rect | null
  /** Corner, side and rotate handles. A turned box uses its own corners. */
  handles?: { x: number; y: number }[] | null
  points: { x: number; y: number; kind: 'anchor' | 'handle' }[]
  symmetry: { axis: 'vertical' | 'horizontal'; at: number } | null
}

type LiveStroke = {
  builder: StrokeBuilder
  style: StrokeStyle
  /** Marks already painted into `ink`. */
  painted: number
  /** Where last frame's provisional tail was drawn, so it can be repainted. */
  tailRect: Rect | null
}

/**
 * Screen compositor. While drawing, only the changed rectangle is repainted from
 * three sources: a cached composite of the layers below, the active layer's group
 * with the live stroke, and the layers above. Cost per frame therefore does not
 * depend on how many strokes the document has.
 *
 * The canvas itself is never rotated: it covers the turned screen, and the browser
 * rotates the finished picture. Tiles then always meet on whole pixels.
 */
export class StudioRenderer {
  readonly canvas: HTMLCanvasElement
  view: LabView = { scale: 1, tx: 0, ty: 0, angle: 0 }
  /** The garment being worked on. Drawn on the screen only. */
  outline: Rings | null = null
  /** Shape preview, selection and guides. Never part of the artwork. */
  overlay: Overlay | null = null

  private readonly ctx: CanvasRenderingContext2D
  private readonly createCanvas: CanvasFactory
  private readonly painter: BrushPainter
  private readonly fabrics: FabricLibrary
  private readonly compositor: LayerCompositor
  private readonly below: HTMLCanvasElement
  /** Created once there is something above the active layer. */
  private above: HTMLCanvasElement | null = null
  /** The live stroke's settled part at full opacity, in canvas space. */
  private readonly ink: HTMLCanvasElement
  /** Ink plus its provisional tail, before stroke opacity is applied. */
  private readonly stroke: HTMLCanvasElement
  private readonly active: HTMLCanvasElement
  private doc: ArtworkDocument
  private live: LiveStroke | null = null
  private cachesValid = false
  private activeGroup: LabLayer[] = []
  /** Layers above that blend with the page, so they cannot be cached as one picture. */
  private blendedAbove: LabLayer[] = []
  private hasAbove = false
  private inkDirty: Rect | null = null
  /** How the canvas was painted when a gesture began; null when it must be repainted. */
  private captured: Placement | null = null
  private showOverview = false
  /** Whether `stroke` still holds a whole-page image from an earlier gesture. */
  private overviewValid = false
  private screen: Size = { width: 0, height: 0 }
  private pixelRatio = 1
  private maxPixels = Infinity
  private placement: Placement = { scale: 1, tx: 0, ty: 0 }

  constructor(
    canvas: HTMLCanvasElement,
    doc: ArtworkDocument,
    painter: BrushPainter,
    fabrics: FabricLibrary,
    createCanvas: CanvasFactory = createDomCanvas,
  ) {
    this.canvas = canvas
    this.doc = doc
    this.painter = painter
    this.fabrics = fabrics
    this.createCanvas = createCanvas
    this.compositor = new LayerCompositor(createCanvas, fabrics)
    this.ctx = context2d(canvas)
    this.below = createCanvas(1, 1)
    this.ink = createCanvas(1, 1)
    this.stroke = createCanvas(1, 1)
    this.active = createCanvas(1, 1)
    for (const layer of [this.stroke, canvas]) {
      Object.assign(layer.style, {
        position: 'absolute',
        left: '0',
        top: '0',
        transformOrigin: '0 0',
        willChange: 'transform',
      })
    }
    Object.assign(this.stroke.style, { pointerEvents: 'none', display: 'none' })
    canvas.before(this.stroke)
  }

  dispose(): void {
    this.stroke.remove()
    this.resizeBuffers(0, 0)
    this.compositor.dispose()
  }

  setDocument(doc: ArtworkDocument): void {
    this.cancelStroke()
    this.doc = doc
    this.invalidateLayers()
  }

  /** `maxPixels` limits the canvas, which has to be larger than the screen when turned. */
  resize(width: number, height: number, pixelRatio = 1, maxPixels = Infinity): void {
    this.screen = { width, height }
    this.pixelRatio = pixelRatio
    this.maxPixels = maxPixels
    this.resizeBuffers(0, 0)
    this.updatePlacement()
    this.invalidateLayers()
  }

  private resizeBuffers(width: number, height: number): void {
    for (const canvas of [this.canvas, this.below, this.ink, this.stroke, this.active]) {
      canvas.width = width
      canvas.height = height
    }
    for (const canvas of [this.canvas, this.stroke]) {
      canvas.style.width = `${width / this.pixelRatio}px`
      canvas.style.height = `${height / this.pixelRatio}px`
    }
    if (this.above) {
      this.above.width = 0
      this.above.height = 0
      this.above = null
    }
    this.inkDirty = null
    this.overviewValid = false
  }

  byteSize(): number {
    const buffers = [this.canvas, this.below, this.ink, this.stroke, this.active, this.above]
    const bytes = buffers.reduce((sum, c) => sum + (c ? c.width * c.height * 4 : 0), 0)
    return bytes + this.compositor.byteSize()
  }

  invalidateLayers(): void {
    this.cachesValid = false
    this.captured = null
    this.overviewValid = false
  }

  setView(view: LabView): void {
    this.view = view
    this.cachesValid = false
  }

  /** The part of the page on screen, in document pixels. */
  visibleRect(): Rect {
    const { scale, tx, ty } = this.placement
    return {
      x: -tx / scale,
      y: -ty / scale,
      w: this.canvas.width / scale,
      h: this.canvas.height / scale,
    }
  }

  /** Canvas pixels per document pixel at rest. */
  get paintScale(): number {
    return this.placement.scale
  }

  /** Fit the canvas around the turned screen and work out where the page lands on it. */
  private updatePlacement(): void {
    const { width, height } = this.screen
    const { angle, scale, tx, ty } = this.view
    const cos = Math.abs(Math.cos(angle))
    const sin = Math.abs(Math.sin(angle))
    // Subtract rounding noise, so right angles do not gain a pixel.
    const fullWidth = Math.ceil(width * cos + height * sin - 1e-6)
    const fullHeight = Math.ceil(width * sin + height * cos - 1e-6)
    const quality = Math.min(1, Math.sqrt(this.maxPixels / Math.max(1, fullWidth * fullHeight)))
    const w = Math.floor(fullWidth * quality)
    const h = Math.floor(fullHeight * quality)
    if (this.canvas.width !== w || this.canvas.height !== h) this.resizeBuffers(w, h)
    const center = { x: width / 2, y: height / 2 }
    const held = rotate({ x: center.x - tx, y: center.y - ty }, -angle)
    this.placement = {
      scale: scale * quality,
      tx: w / 2 - held.x * quality,
      ty: h / 2 - held.y * quality,
    }
  }

  // --- Full repaint --------------------------------------------------------

  /** Repaint everything from tiles. Used for navigation and structural changes. */
  renderAll(): void {
    this.updatePlacement()
    this.stroke.style.display = 'none'
    this.place(this.canvas, this.placement)
    this.paintBackdrop(this.ctx, this.placement)
    this.drawLayers(this.ctx, this.placement, this.doc.shownLayers)
    this.drawOutline()
    this.drawOverlay()
  }

  // --- Navigation ----------------------------------------------------------

  /**
   * During a gesture the browser moves the finished picture with a CSS transform,
   * so no canvas is redrawn or uploaded, whatever the layer count. A whole-page
   * image sits underneath when part of the page is off screen and could appear.
   */
  beginNavigation(): void {
    this.captured = this.placement
    const paper = this.paperRect(this.placement)
    const { width, height } = this.canvas
    this.showOverview =
      paper.x < 0 || paper.y < 0 || paper.x + paper.w > width || paper.y + paper.h > height
    if (this.showOverview && !this.overviewValid) this.paintOverview()
    this.renderNavigation()
  }

  endNavigation(): void {
    this.captured = null
  }

  /** Softer than a full repaint while zooming in; the caller repaints when it ends. */
  renderNavigation(): void {
    if (!this.captured) return this.renderAll()
    this.place(this.canvas, this.captured)
    if (!this.showOverview) return
    this.stroke.style.display = 'block'
    this.place(this.stroke, this.overviewPlacement())
  }

  private overviewPlacement(): Placement {
    const { width, height } = this.canvas
    return { scale: Math.min(width / this.doc.width, height / this.doc.height), tx: 0, ty: 0 }
  }

  /** Borrows the live-stroke buffer, which is idle while navigating. */
  private paintOverview(): void {
    const ctx = context2d(this.stroke)
    resetContext(ctx)
    ctx.clearRect(0, 0, this.stroke.width, this.stroke.height)
    this.paintPaper(ctx, this.overviewPlacement())
    this.drawLayers(ctx, this.overviewPlacement(), this.doc.shownLayers)
    this.overviewValid = true
  }

  /** Move a canvas painted at `at` to where the current view wants that part of the page. */
  private place(canvas: HTMLCanvasElement, at: Placement): void {
    const { scale, angle, tx, ty } = this.view
    const zoom = scale / at.scale
    const origin = rotate({ x: at.tx * zoom, y: at.ty * zoom }, angle)
    // Rounding noise would make the browser resample a picture that already fits exactly.
    const exact = (value: number) => {
      const whole = Math.round(value)
      return Math.abs(value - whole) < 1e-6 ? whole : value
    }
    const a = exact(Math.cos(angle) * zoom)
    const b = exact(Math.sin(angle) * zoom)
    const e = exact(tx - origin.x) / this.pixelRatio
    const f = exact(ty - origin.y) / this.pixelRatio
    canvas.style.transform = `matrix(${a}, ${b}, ${-b}, ${a}, ${e}, ${f})`
  }

  get cachesReady(): boolean {
    return this.cachesValid
  }

  /** Build the below/above caches so the next stroke starts without a hitch. */
  prepareCaches(): void {
    if (this.cachesValid) return
    const groups = groupLayers(this.doc.shownLayers).map(({ base, clips }) => [base, ...clips])
    const index = groups.findIndex((group) => group.includes(this.doc.focusLayer))
    this.activeGroup = groups[index]!
    const belowCtx = context2d(this.below)
    this.paintBackdrop(belowCtx, this.placement)
    this.drawLayers(belowCtx, this.placement, groups.slice(0, index).flat())

    const upper = groups.slice(index + 1).flat()
    const shown = upper.some((l) => l.visible && hasContent(l))
    const cacheable = canFlatten(upper)
    this.hasAbove = shown && cacheable
    this.blendedAbove = shown && !cacheable ? upper : []
    if (this.hasAbove) {
      this.above ??= this.createCanvas(this.canvas.width, this.canvas.height)
      const aboveCtx = context2d(this.above)
      resetContext(aboveCtx)
      aboveCtx.clearRect(0, 0, this.above.width, this.above.height)
      this.drawLayers(aboveCtx, this.placement, upper)
    }
    this.cachesValid = true
  }

  // --- Live stroke ---------------------------------------------------------

  drawLoupe(ctx: CanvasRenderingContext2D, point: Point): void {
    const { scale, tx, ty } = this.placement
    const c = ctx.canvas.width / 2
    const zoom = MAGNIFICATION * 2 * this.view.scale / (this.pixelRatio * scale)
    const radius = Math.ceil(Math.SQRT2 * c / zoom)
    ctx.fillStyle = '#222539'
    ctx.fillRect(0, 0, c * 2, c * 2)
    ctx.save()
    ctx.translate(c, c)
    ctx.rotate(this.view.angle)
    ctx.scale(zoom, zoom)
    ctx.drawImage(this.canvas, point.x * scale + tx - radius, point.y * scale + ty - radius,
      radius * 2, radius * 2, -radius, -radius, radius * 2, radius * 2)
    ctx.restore()
  }

  beginStroke(builder: StrokeBuilder, style: StrokeStyle): void {
    this.prepareCaches()
    this.clearInk()
    this.overviewValid = false
    this.live = { builder, style, painted: 0, tailRect: null }
  }

  /** Paint what the live stroke gained since the previous call. */
  renderLive(): void {
    const live = this.live
    if (!live) return
    const { builder, painted, style } = live
    const tail = builder.tail()
    const added = this.toCanvas(marksBounds(style, builder.marks, painted))
    const tailRect = this.toCanvas(marksBounds(style, tail))

    if (added) {
      const inkCtx = context2d(this.ink)
      resetContext(inkCtx)
      this.painter.paint(inkCtx, this.placement, style, builder.marks, this.unit, { from: painted })
      live.painted = builder.marks.length / MARK_STRIDE
      this.inkDirty = unionRect(this.inkDirty, added)
    }

    const dirty = unionRect(unionRect(added, live.tailRect), tailRect)
    live.tailRect = tailRect
    if (dirty) this.composite(dirty, tail)
  }

  /** Drop the live stroke. The caller repaints, from new tiles or the old ones. */
  endStroke(): Rect | null {
    if (!this.live) return null
    const area = unionRect(this.inkDirty, this.live.tailRect)
    this.live = null
    this.clearInk()
    return area
  }

  cancelStroke(): void {
    const area = this.endStroke()
    if (area && this.cachesValid) this.composite(area)
  }

  /** Repaint a document-space rectangle of the active layer. */
  renderDocumentRect(rect: Rect | null, canvasExtra: Rect | null = null): void {
    this.prepareCaches()
    this.overviewValid = false
    const area = unionRect(this.toCanvas(rect), canvasExtra)
    if (area) this.composite(area)
  }

  private composite(rect: Rect, tail: number[] = []): void {
    const area = this.paperArea(this.placement, rect)
    if (!area) return
    const { x, y, w, h } = area
    const ctx = this.ctx
    const layer = this.doc.activeLayer

    resetContext(ctx)
    ctx.drawImage(this.below, x, y, w, h, x, y, w, h)

    const live = this.live
    if (live && layer.visible) {
      const { style } = live
      const strokeCtx = context2d(this.stroke)
      resetContext(strokeCtx)
      strokeCtx.save()
      clipTo(strokeCtx, area)
      strokeCtx.clearRect(x, y, w, h)
      strokeCtx.drawImage(this.ink, x, y, w, h, x, y, w, h)
      const offset = live.builder.marks.length / MARK_STRIDE
      this.painter.paint(strokeCtx, this.placement, style, tail, this.unit, { offset, previous: live.builder.marks })
      this.painter.finish(strokeCtx, this.placement, style, this.unit, area)
      strokeCtx.restore()

      const activeCtx = context2d(this.active)
      resetContext(activeCtx)
      activeCtx.save()
      clipTo(activeCtx, area)
      activeCtx.clearRect(x, y, w, h)
      drawTiles(activeCtx, this.doc, this.placement, layer, area)
      activeCtx.globalCompositeOperation = BRUSHES[style.brush].operation
      activeCtx.globalAlpha = style.opacity
      activeCtx.drawImage(this.stroke, x, y, w, h, x, y, w, h)
      activeCtx.restore()
    }
    this.compositor.draw(
      ctx,
      this.doc,
      this.placement,
      this.activeGroup,
      area,
      live ? { layer, canvas: this.active } : undefined,
    )
    if (this.hasAbove) ctx.drawImage(this.above!, x, y, w, h, x, y, w, h)
    if (this.blendedAbove.length > 0) {
      this.compositor.draw(ctx, this.doc, this.placement, this.blendedAbove, area)
    }
    this.drawOutline(area)
    this.drawOverlay()
  }

  private drawOutline(area = this.paperArea(this.placement)): void {
    if (!this.outline || !area) return
    const { ctx } = this
    ctx.save()
    clipTo(ctx, area)
    ctx.beginPath()
    traceRings(ctx, this.outline, this.placement)
    ctx.lineJoin = 'round'
    ctx.lineWidth = 3.5 * this.pixelRatio
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)'
    ctx.stroke()
    ctx.setLineDash([5 * this.pixelRatio, 4 * this.pixelRatio])
    ctx.lineWidth = 1.5 * this.pixelRatio
    ctx.strokeStyle = '#d6337f'
    ctx.stroke()
    ctx.restore()
  }

  private drawOverlay(): void {
    const overlay = this.overlay
    if (!overlay) return
    const { ctx, placement } = this
    const px = this.pixelRatio
    ctx.save()
    ctx.setTransform(placement.scale, 0, 0, placement.scale, placement.tx, placement.ty)
    if (overlay.symmetry) {
      ctx.beginPath()
      if (overlay.symmetry.axis === 'vertical') {
        ctx.moveTo(overlay.symmetry.at, 0)
        ctx.lineTo(overlay.symmetry.at, this.doc.height)
      } else {
        ctx.moveTo(0, overlay.symmetry.at)
        ctx.lineTo(this.doc.width, overlay.symmetry.at)
      }
      ctx.strokeStyle = 'rgba(214, 51, 127, 0.9)'
      ctx.lineWidth = (1.5 * px) / placement.scale
      ctx.setLineDash([(6 * px) / placement.scale, (5 * px) / placement.scale])
      ctx.stroke()
      ctx.setLineDash([])
    }
    for (const shape of overlay.preview) drawShape(ctx, shape)
    if (overlay.box) {
      const { x, y, w, h } = overlay.box
      const handles =
        overlay.handles && overlay.handles.length >= 4
          ? overlay.handles
          : [
              { x, y },
              { x: x + w, y },
              { x: x + w, y: y + h },
              { x, y: y + h },
              { x: x + w / 2, y },
              { x: x + w / 2, y: y + h + 18 / placement.scale },
            ]
      ctx.strokeStyle = '#d6337f'
      ctx.lineWidth = 1.5 / placement.scale
      ctx.setLineDash([5 / placement.scale, 4 / placement.scale])
      if (overlay.handles && overlay.handles.length >= 4) {
        ctx.beginPath()
        ctx.moveTo(handles[0]!.x, handles[0]!.y)
        for (let i = 1; i < 4; i += 1) ctx.lineTo(handles[i]!.x, handles[i]!.y)
        ctx.closePath()
        ctx.stroke()
      } else ctx.strokeRect(x, y, w, h)
      ctx.setLineDash([])
      const handle = 7 / placement.scale
      ctx.fillStyle = '#ffffff'
      for (const spot of handles) {
        ctx.beginPath()
        ctx.arc(spot.x, spot.y, handle, 0, Math.PI * 2)
        ctx.fill()
        ctx.stroke()
      }
    }
    for (const point of overlay.points) {
      ctx.beginPath()
      ctx.arc(point.x, point.y, (point.kind === 'handle' ? 5 : 6) / placement.scale, 0, Math.PI * 2)
      ctx.fillStyle = point.kind === 'handle' ? '#ffd0e4' : '#ffffff'
      ctx.fill()
      ctx.strokeStyle = '#d6337f'
      ctx.lineWidth = 1.5 / placement.scale
      ctx.stroke()
    }
    ctx.restore()
  }

  /** Repaint one garment after its colour or fabric changed. */
  renderRegion(rings: Rings): void {
    const bounds = ringsBounds(rings)
    if (bounds) this.renderDocumentRect(bounds)
  }

  // --- Export --------------------------------------------------------------

  /** Draw the page at full size, block by block, so blending needs only small buffers. */
  flatten(
    target: CanvasRenderingContext2D,
    options: { paper: boolean; reference: boolean },
    /** Called before and after each block, which needs its tiles in full detail. */
    around: { before: (block: Rect) => void; after: () => void },
  ): void {
    const { doc } = this
    const size = doc.tileSize * 2
    const block = this.createCanvas(size, size)
    const ctx = context2d(block)
    const compositor = new LayerCompositor(this.createCanvas, this.fabrics)
    const { draft } = doc
    doc.draft = null
    try {
      for (let y = 0; y < doc.height; y += size) {
        for (let x = 0; x < doc.width; x += size) {
          const at = { scale: 1, tx: -x, ty: -y }
          const area = { x: 0, y: 0, w: Math.min(size, doc.width - x), h: Math.min(size, doc.height - y) }
          resetContext(ctx)
          ctx.clearRect(0, 0, size, size)
          if (options.paper) {
            ctx.fillStyle = PAPER_COLOR
            ctx.fillRect(0, 0, size, size)
          }
          if (options.reference) this.drawReference(ctx, at)
          around.before({ ...area, x, y })
          compositor.draw(ctx, doc, at, doc.layers, area)
          around.after()
          target.drawImage(block, 0, 0, area.w, area.h, x, y, area.w, area.h)
        }
      }
    } finally {
      doc.draft = draft
      compositor.dispose()
      block.width = 0
      block.height = 0
    }
  }

  /** The whole page, reference included, for previews. */
  drawPage(ctx: CanvasRenderingContext2D, scale: number): void {
    const { width, height } = ctx.canvas
    const at = { scale, tx: 0, ty: 0 }
    ctx.fillStyle = PAPER_COLOR
    ctx.fillRect(0, 0, width, height)
    this.drawReference(ctx, at)
    this.drawOnto(ctx, at.scale, this.doc.layers)
  }

  /** Layers without paper or reference, as saved rather than as being shaped. */
  drawOnto(ctx: CanvasRenderingContext2D, scale: number, layers: LabLayer[]): void {
    const compositor = new LayerCompositor(this.createCanvas, this.fabrics)
    const { doc } = this
    const { draft } = doc
    doc.draft = null
    const area = { x: 0, y: 0, w: ctx.canvas.width, h: ctx.canvas.height }
    compositor.draw(ctx, doc, { scale, tx: 0, ty: 0 }, layers, area)
    doc.draft = draft
    compositor.dispose()
  }

  // --- Drawing helpers -----------------------------------------------------

  private get unit(): number {
    return this.doc.width / 2048
  }

  private paperRect({ scale, tx, ty }: Placement): Rect {
    const x = Math.round(tx)
    const y = Math.round(ty)
    return {
      x,
      y,
      w: Math.round(this.doc.width * scale + tx) - x,
      h: Math.round(this.doc.height * scale + ty) - y,
    }
  }

  /** The visible part of the page, optionally limited to `rect`. */
  private paperArea(at: Placement, rect?: Rect): Rect | null {
    const canvas = { x: 0, y: 0, w: this.canvas.width, h: this.canvas.height }
    const visible = intersectRect(this.paperRect(at), canvas)
    return visible && rect ? intersectRect(rect, visible) : visible
  }

  private toCanvas(rect: Rect | null): Rect | null {
    if (!rect) return null
    const { scale, tx, ty } = this.placement
    const margin = 2
    const x = Math.floor(rect.x * scale + tx) - margin
    const y = Math.floor(rect.y * scale + ty) - margin
    return {
      x,
      y,
      w: Math.ceil((rect.x + rect.w) * scale + tx) + margin - x,
      h: Math.ceil((rect.y + rect.h) * scale + ty) + margin - y,
    }
  }

  private paintBackdrop(ctx: CanvasRenderingContext2D, at: Placement): void {
    resetContext(ctx)
    ctx.fillStyle = WORKSPACE_COLOR
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height)
    this.paintPaper(ctx, at)
  }

  private paintPaper(ctx: CanvasRenderingContext2D, at: Placement): void {
    const area = this.paperArea(at)
    if (!area) return
    ctx.fillStyle = PAPER_COLOR
    ctx.fillRect(area.x, area.y, area.w, area.h)
    ctx.save()
    clipTo(ctx, area)
    this.drawReference(ctx, at)
    ctx.restore()
  }

  private drawReference(ctx: CanvasRenderingContext2D, { scale, tx, ty }: Placement): void {
    const { reference } = this.doc
    if (!reference?.visible) return
    const { image, rect, opacity } = reference
    ctx.globalAlpha = opacity
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(image, rect.x * scale + tx, rect.y * scale + ty, rect.w * scale, rect.h * scale)
    ctx.globalAlpha = 1
  }

  /** Edge tiles can extend past the page, so everything is limited to the paper. */
  private drawLayers(ctx: CanvasRenderingContext2D, at: Placement, layers: LabLayer[]): void {
    const area = this.paperArea(at)
    if (area) this.compositor.draw(ctx, this.doc, at, layers, area)
  }

  private clearInk(): void {
    if (!this.inkDirty) return
    const ctx = context2d(this.ink)
    resetContext(ctx)
    const { x, y, w, h } = this.inkDirty
    ctx.clearRect(x, y, w, h)
    this.inkDirty = null
  }
}
