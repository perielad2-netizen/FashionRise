import type { ArtworkDocument, LabLayer } from './artworkDocument'
import type { StrokeBuilder } from './strokeBuilder'
import { fillPolyline, polylineBounds, tileKey } from './strokeRaster'
import {
  context2d,
  createDomCanvas,
  intersectRect,
  unionRect,
  type CanvasFactory,
  type LabView,
  type Rect,
  type StrokeStyle,
} from './types'

const WORKSPACE_COLOR = '#0c1220'
export const PAPER_COLOR = '#ffffff'
/** Below half size, plain bilinear sampling skips source pixels and thin lines shimmer. */
const MIPMAP_BELOW_SCALE = 0.5

type LiveStroke = {
  builder: StrokeBuilder
  style: StrokeStyle
  /** Polyline points already painted into `ink`. */
  painted: number
  /** Where last frame's provisional tail was drawn, so it can be repainted. */
  tailRect: Rect | null
}

/**
 * Screen compositor. While drawing, only the changed rectangle is repainted from
 * three sources: a cached composite of the layers below, the active layer's tiles
 * plus the live stroke, and a cached composite of the layers above. Cost per frame
 * therefore does not depend on how many strokes or layers the document has.
 */
export class StudioRenderer {
  readonly canvas: HTMLCanvasElement
  view: LabView = { scale: 1, tx: 0, ty: 0 }

  private readonly ctx: CanvasRenderingContext2D
  private readonly below: HTMLCanvasElement
  private readonly above: HTMLCanvasElement
  /** The live stroke's settled part at full opacity, in screen space. */
  private readonly ink: HTMLCanvasElement
  /** Ink plus its provisional tail, before stroke opacity is applied. */
  private readonly stroke: HTMLCanvasElement
  private readonly active: HTMLCanvasElement
  private doc: ArtworkDocument
  private live: LiveStroke | null = null
  private cachesValid = false
  private hasAbove = false
  private inkDirty: Rect | null = null
  /** View the canvas was painted with when a gesture began; null when it must be repainted. */
  private capturedView: LabView | null = null
  private showOverview = false
  /** Whether `stroke` still holds a whole-page image from an earlier gesture. */
  private overviewValid = false
  private pixelRatio = 1

  constructor(
    canvas: HTMLCanvasElement,
    doc: ArtworkDocument,
    createCanvas: CanvasFactory = createDomCanvas,
  ) {
    this.canvas = canvas
    this.doc = doc
    this.ctx = context2d(canvas)
    this.below = createCanvas(1, 1)
    this.above = createCanvas(1, 1)
    this.ink = createCanvas(1, 1)
    this.stroke = createCanvas(1, 1)
    this.active = createCanvas(1, 1)
    Object.assign(canvas.style, { position: 'relative', transformOrigin: '0 0', willChange: 'transform' })
    Object.assign(this.stroke.style, {
      position: 'absolute',
      inset: '0',
      width: '100%',
      height: '100%',
      transformOrigin: '0 0',
      pointerEvents: 'none',
      display: 'none',
    })
    canvas.before(this.stroke)
  }

  dispose(): void {
    this.stroke.remove()
    this.resize(0, 0)
  }

  setDocument(doc: ArtworkDocument): void {
    this.cancelStroke()
    this.doc = doc
    this.invalidateLayers()
  }

  resize(width: number, height: number, pixelRatio = 1): void {
    this.pixelRatio = pixelRatio
    for (const c of [this.canvas, this.below, this.above, this.ink, this.stroke, this.active]) {
      c.width = width
      c.height = height
    }
    this.invalidateLayers()
    this.inkDirty = null
  }

  invalidateLayers(): void {
    this.cachesValid = false
    this.capturedView = null
    this.overviewValid = false
  }

  setView(view: LabView): void {
    this.view = view
    this.cachesValid = false
  }

  // --- Full repaint --------------------------------------------------------

  /** Repaint everything from tiles. Used for navigation and structural changes. */
  renderAll(): void {
    this.resetPlacement()
    this.paintBackdrop(this.ctx)
    this.drawLayers(this.ctx, this.doc.layers)
  }

  // --- Navigation ----------------------------------------------------------

  /**
   * During a gesture the browser moves the finished picture with a CSS transform,
   * so no canvas is redrawn or uploaded, whatever the layer count. A whole-page
   * image sits underneath when part of the page is off screen and could appear.
   */
  beginNavigation(): void {
    this.capturedView = this.view
    const paper = this.paperRect()
    const { width, height } = this.canvas
    this.showOverview =
      paper.x < 0 || paper.y < 0 || paper.x + paper.w > width || paper.y + paper.h > height
    if (this.showOverview && !this.overviewValid) this.paintOverview()
    this.renderNavigation()
  }

  endNavigation(): void {
    this.capturedView = null
  }

  /** Softer than a full repaint while zooming in; the caller repaints when it ends. */
  renderNavigation(): void {
    const from = this.capturedView
    if (!from) return this.renderAll()
    const { scale, tx, ty } = this.view
    const zoom = scale / from.scale
    this.place(this.canvas, zoom, tx - from.tx * zoom, ty - from.ty * zoom)
    if (!this.showOverview) return
    this.stroke.style.display = 'block'
    this.place(this.stroke, scale / this.overviewScale(), tx, ty)
  }

  private overviewScale(): number {
    return Math.min(this.canvas.width / this.doc.width, this.canvas.height / this.doc.height)
  }

  /** Borrows the live-stroke buffer, which is idle while navigating. */
  private paintOverview(): void {
    const current = this.view
    this.view = { scale: this.overviewScale(), tx: 0, ty: 0 }
    const ctx = context2d(this.stroke)
    this.paintBackdrop(ctx)
    this.drawLayers(ctx, this.doc.layers)
    this.view = current
    this.overviewValid = true
  }

  /** Offsets are in device pixels; CSS wants layout pixels. */
  private place(canvas: HTMLCanvasElement, zoom: number, x: number, y: number): void {
    canvas.style.transform = `matrix(${zoom}, 0, 0, ${zoom}, ${x / this.pixelRatio}, ${y / this.pixelRatio})`
  }

  private resetPlacement(): void {
    this.canvas.style.transform = ''
    this.stroke.style.display = 'none'
  }

  get cachesReady(): boolean {
    return this.cachesValid
  }

  /** Build the below/above caches so the next stroke starts without a hitch. */
  prepareCaches(): void {
    if (this.cachesValid) return
    const activeIndex = this.doc.layers.indexOf(this.doc.activeLayer)
    const belowCtx = context2d(this.below)
    this.paintBackdrop(belowCtx)
    this.drawLayers(belowCtx, this.doc.layers.slice(0, activeIndex))
    const upper = this.doc.layers.slice(activeIndex + 1).filter((l) => l.visible && l.tiles.size > 0)
    this.hasAbove = upper.length > 0
    if (this.hasAbove) {
      const aboveCtx = context2d(this.above)
      resetContext(aboveCtx)
      aboveCtx.clearRect(0, 0, this.above.width, this.above.height)
      this.drawLayers(aboveCtx, upper)
    }
    this.cachesValid = true
  }

  // --- Live stroke ---------------------------------------------------------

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
    const { builder, painted } = live
    const tail = builder.tail()
    const added = this.toScreen(polylineBounds(builder.poly, painted))
    const tailRect = this.toScreen(polylineBounds(tail))

    if (builder.poly.length / 3 > painted) {
      const inkCtx = context2d(this.ink)
      this.applyView(inkCtx)
      inkCtx.fillStyle = live.style.tool === 'eraser' ? '#000' : live.style.color
      fillPolyline(inkCtx, builder.poly, painted)
      live.painted = builder.poly.length / 3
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
  renderDocumentRect(rect: Rect, screenExtra: Rect | null = null): void {
    this.prepareCaches()
    this.overviewValid = false
    const area = unionRect(this.toScreen(rect), screenExtra)
    if (area) this.composite(area)
  }

  private composite(rect: Rect, tail: number[] = []): void {
    const visiblePaper = intersectRect(this.paperRect(), this.screenRect())
    const area = visiblePaper && intersectRect(rect, visiblePaper)
    if (!area) return
    const { x, y, w, h } = area
    const ctx = this.ctx
    const layer = this.doc.activeLayer

    resetContext(ctx)
    ctx.drawImage(this.below, x, y, w, h, x, y, w, h)

    const live = this.live
    if (!live) {
      ctx.save()
      clipTo(ctx, area)
      this.drawLayer(ctx, layer, area)
      ctx.restore()
    } else if (layer.visible) {
      const strokeCtx = context2d(this.stroke)
      resetContext(strokeCtx)
      strokeCtx.save()
      clipTo(strokeCtx, area)
      strokeCtx.clearRect(x, y, w, h)
      strokeCtx.drawImage(this.ink, x, y, w, h, x, y, w, h)
      if (tail.length > 0) {
        this.applyView(strokeCtx)
        strokeCtx.fillStyle = live.style.tool === 'eraser' ? '#000' : live.style.color
        fillPolyline(strokeCtx, tail)
      }
      strokeCtx.restore()

      const activeCtx = context2d(this.active)
      resetContext(activeCtx)
      activeCtx.save()
      clipTo(activeCtx, area)
      activeCtx.clearRect(x, y, w, h)
      this.drawTiles(activeCtx, layer, area)
      activeCtx.globalCompositeOperation =
        live.style.tool === 'eraser' ? 'destination-out' : 'source-over'
      activeCtx.globalAlpha = live.style.opacity
      activeCtx.drawImage(this.stroke, x, y, w, h, x, y, w, h)
      activeCtx.restore()

      ctx.globalAlpha = layer.opacity
      ctx.drawImage(this.active, x, y, w, h, x, y, w, h)
      ctx.globalAlpha = 1
    }

    if (this.hasAbove) ctx.drawImage(this.above, x, y, w, h, x, y, w, h)
  }

  // --- Drawing helpers -----------------------------------------------------

  private screenRect(): Rect {
    return { x: 0, y: 0, w: this.canvas.width, h: this.canvas.height }
  }

  private paperRect(view = this.view): Rect {
    const { scale, tx, ty } = view
    const x = Math.round(tx)
    const y = Math.round(ty)
    return {
      x,
      y,
      w: Math.round(this.doc.width * scale + tx) - x,
      h: Math.round(this.doc.height * scale + ty) - y,
    }
  }

  private applyView(ctx: CanvasRenderingContext2D): void {
    ctx.setTransform(this.view.scale, 0, 0, this.view.scale, this.view.tx, this.view.ty)
  }

  private toScreen(rect: Rect | null): Rect | null {
    if (!rect) return null
    const { scale, tx, ty } = this.view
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

  private paintBackdrop(ctx: CanvasRenderingContext2D): void {
    resetContext(ctx)
    ctx.fillStyle = WORKSPACE_COLOR
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height)
    const paper = this.paperRect()
    ctx.fillStyle = PAPER_COLOR
    ctx.fillRect(paper.x, paper.y, paper.w, paper.h)
  }

  /** Edge tiles can extend past the document, so full repaints clip to the paper. */
  private drawLayers(ctx: CanvasRenderingContext2D, layers: LabLayer[]): void {
    const area = intersectRect(this.paperRect(), this.screenRect())
    if (!area) return
    ctx.save()
    clipTo(ctx, area)
    for (const layer of layers) this.drawLayer(ctx, layer, area)
    ctx.restore()
  }

  private drawLayer(ctx: CanvasRenderingContext2D, layer: LabLayer, area: Rect): void {
    if (!layer.visible) return
    ctx.globalAlpha = layer.opacity
    this.drawTiles(ctx, layer, area)
    ctx.globalAlpha = 1
  }

  /**
   * Tile edges are rounded to whole device pixels. Neighbours then share an exact
   * edge, which avoids hairline seams at fractional zoom levels.
   */
  private drawTiles(ctx: CanvasRenderingContext2D, layer: LabLayer, area: Rect): void {
    if (layer.tiles.size === 0) return
    const { scale, tx, ty } = this.view
    const size = this.doc.tileSize
    const range = this.doc.tileRangeIn({
      x: (area.x - tx) / scale - 1,
      y: (area.y - ty) / scale - 1,
      w: area.w / scale + 2,
      h: area.h / scale + 2,
    })
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = scale < MIPMAP_BELOW_SCALE ? 'medium' : 'low'
    for (let row = range.r0; row <= range.r1; row += 1) {
      const y0 = Math.round(row * size * scale + ty)
      const y1 = Math.round((row + 1) * size * scale + ty)
      for (let col = range.c0; col <= range.c1; col += 1) {
        const tile = layer.tiles.get(tileKey(col, row))
        if (!tile) continue
        const x0 = Math.round(col * size * scale + tx)
        const x1 = Math.round((col + 1) * size * scale + tx)
        ctx.drawImage(tile, x0, y0, x1 - x0, y1 - y0)
      }
    }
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

function resetContext(ctx: CanvasRenderingContext2D): void {
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
}

function clipTo(ctx: CanvasRenderingContext2D, rect: Rect): void {
  ctx.beginPath()
  ctx.rect(rect.x, rect.y, rect.w, rect.h)
  ctx.clip()
}
