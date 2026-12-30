import type { ArtworkDocument, LabLayer } from './artworkDocument'
import { tileKey } from './strokeRaster'
import { BLEND } from './tilePainter'
import {
  clipTo,
  context2d,
  freeCanvas,
  resetContext,
  type CanvasFactory,
  type Placement,
  type Rect,
} from './types'

/** Below half size, plain bilinear sampling skips source pixels and thin lines shimmer. */
const MIPMAP_BELOW_SCALE = 0.5

/** Pixels to use for a layer instead of its tiles, already placed on the target. */
export type LiveLayer = { layer: LabLayer; canvas: HTMLCanvasElement }

type LayerGroup = { base: LabLayer; clips: LabLayer[] }

/** A layer with the layers clipped to it. */
export function groupLayers(layers: LabLayer[]): LayerGroup[] {
  const groups: LayerGroup[] = []
  for (const layer of layers) {
    const last = groups.at(-1)
    if (layer.clipped && last) last.clips.push(layer)
    else groups.push({ base: layer, clips: [] })
  }
  return groups
}

const isEmpty = (layer: LabLayer, live?: LiveLayer) =>
  layer.tiles.size === 0 && live?.layer !== layer

/** Whether the layers look the same drawn on their own first and then onto the page. */
export function canFlatten(layers: LabLayer[]): boolean {
  return layers.every((l) => !l.visible || l.tiles.size === 0 || l.blend === 'normal')
}

/**
 * Draws a stack of layers with blending and clipping. Used for the screen, exports
 * and thumbnails, so they cannot disagree. Work buffers exist only once clipping needs them.
 */
export class LayerCompositor {
  private readonly createCanvas: CanvasFactory
  private group: HTMLCanvasElement | null = null
  private masked: HTMLCanvasElement | null = null

  constructor(createCanvas: CanvasFactory) {
    this.createCanvas = createCanvas
  }

  byteSize(): number {
    return [this.group, this.masked].reduce((sum, c) => sum + (c ? c.width * c.height * 4 : 0), 0)
  }

  dispose(): void {
    if (this.group) freeCanvas(this.group)
    if (this.masked) freeCanvas(this.masked)
    this.group = null
    this.masked = null
  }

  /** `area` must be whole pixels inside the target, and inside the page. */
  draw(
    ctx: CanvasRenderingContext2D,
    doc: ArtworkDocument,
    at: Placement,
    layers: LabLayer[],
    area: Rect,
    live?: LiveLayer,
  ): void {
    ctx.save()
    clipTo(ctx, area)
    for (const { base, clips } of groupLayers(layers)) {
      if (!base.visible || isEmpty(base, live)) continue
      const shown = clips.filter((l) => l.visible && !isEmpty(l, live))
      if (shown.length === 0) {
        this.drawLayer(ctx, doc, at, base, area, BLEND[base.blend], base.opacity, live)
        continue
      }
      this.drawClipped(ctx, doc, at, base, shown, area, live)
    }
    ctx.restore()
  }

  private drawClipped(
    ctx: CanvasRenderingContext2D,
    doc: ArtworkDocument,
    at: Placement,
    base: LabLayer,
    clips: LabLayer[],
    area: Rect,
    live?: LiveLayer,
  ): void {
    const { x, y, w, h } = area
    this.group = this.buffer(this.group, ctx.canvas)
    const group = this.start(this.group, area)
    this.drawLayer(group, doc, at, base, area, 'source-over', 1, live)
    const firstBlended = clips.findIndex((l) => l.blend !== 'normal')
    const plain = firstBlended < 0 ? clips : clips.slice(0, firstBlended)
    for (const clip of plain) {
      this.drawLayer(group, doc, at, clip, area, 'source-atop', clip.opacity, live)
    }
    group.restore()
    ctx.globalCompositeOperation = BLEND[base.blend]
    ctx.globalAlpha = base.opacity
    ctx.drawImage(this.group, x, y, w, h, x, y, w, h)

    // Blending needs the colours of the page itself, so these are cut out one by one.
    for (const clip of clips.slice(plain.length)) {
      this.masked = this.buffer(this.masked, ctx.canvas)
      const masked = this.start(this.masked, area)
      this.drawLayer(masked, doc, at, clip, area, 'source-over', 1, live)
      masked.globalCompositeOperation = 'destination-in'
      masked.drawImage(this.group, x, y, w, h, x, y, w, h)
      masked.restore()
      ctx.globalCompositeOperation = BLEND[clip.blend]
      ctx.globalAlpha = clip.opacity * base.opacity
      ctx.drawImage(this.masked, x, y, w, h, x, y, w, h)
    }
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
  }

  private buffer(
    canvas: HTMLCanvasElement | null,
    like: { width: number; height: number },
  ): HTMLCanvasElement {
    if (canvas && canvas.width === like.width && canvas.height === like.height) return canvas
    if (canvas) freeCanvas(canvas)
    return this.createCanvas(like.width, like.height)
  }

  private start(canvas: HTMLCanvasElement, area: Rect): CanvasRenderingContext2D {
    const ctx = context2d(canvas)
    resetContext(ctx)
    ctx.save()
    clipTo(ctx, area)
    ctx.clearRect(area.x, area.y, area.w, area.h)
    return ctx
  }

  private drawLayer(
    ctx: CanvasRenderingContext2D,
    doc: ArtworkDocument,
    at: Placement,
    layer: LabLayer,
    area: Rect,
    operation: GlobalCompositeOperation,
    alpha: number,
    live?: LiveLayer,
  ): void {
    ctx.globalCompositeOperation = operation
    ctx.globalAlpha = alpha
    if (live?.layer === layer) {
      const { x, y, w, h } = area
      ctx.drawImage(live.canvas, x, y, w, h, x, y, w, h)
    } else drawTiles(ctx, doc, at, layer, area)
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
  }
}

/**
 * Tile edges are rounded to whole device pixels. Neighbours then share an exact
 * edge, which avoids hairline seams at fractional zoom levels.
 */
export function drawTiles(
  ctx: CanvasRenderingContext2D,
  doc: ArtworkDocument,
  { scale, tx, ty }: Placement,
  layer: LabLayer,
  area: Rect,
): void {
  if (layer.tiles.size === 0) return
  const size = doc.tileSize
  const c0 = Math.max(0, Math.floor(((area.x - tx) / scale - 1) / size))
  const c1 = Math.min(doc.cols - 1, Math.floor(((area.x + area.w - tx) / scale + 1) / size))
  const r0 = Math.max(0, Math.floor(((area.y - ty) / scale - 1) / size))
  const r1 = Math.min(doc.rows - 1, Math.floor(((area.y + area.h - ty) / scale + 1) / size))
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = scale < MIPMAP_BELOW_SCALE ? 'medium' : 'low'
  for (let row = r0; row <= r1; row += 1) {
    const y0 = Math.round(row * size * scale + ty)
    const y1 = Math.round((row + 1) * size * scale + ty)
    for (let col = c0; col <= c1; col += 1) {
      const tile = layer.tiles.get(tileKey(col, row))
      if (!tile) continue
      const x0 = Math.round(col * size * scale + tx)
      const x1 = Math.round((col + 1) * size * scale + tx)
      ctx.drawImage(tile, x0, y0, x1 - x0, y1 - y0)
    }
  }
}
