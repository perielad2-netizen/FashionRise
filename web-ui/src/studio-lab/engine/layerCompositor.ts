import type { ArtworkDocument, LabLayer } from './artworkDocument'
import type { FabricLibrary } from './fabricLibrary'
import { ringsBounds, traceRings, type Rings } from './shapes'
import { tileKey } from './strokeRaster'
import { BLEND } from './tilePainter'
import {
  clipTo,
  context2d,
  freeCanvas,
  intersectRect,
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
type Buffer = 'group' | 'masked' | 'part'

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

/** Whether a layer has anything to show. */
export const hasContent = (layer: LabLayer) => layer.fill !== null || layer.tiles.size > 0

/** Whether the layers look the same drawn on their own first and then onto the page. */
export function canFlatten(layers: LabLayer[]): boolean {
  return layers.every((l) => !l.visible || !hasContent(l) || l.blend === 'normal')
}

/**
 * Draws a stack of layers with blending, clipping and garments. Used for the screen, exports
 * and thumbnails, so they cannot disagree. Work buffers exist only once they are needed.
 */
export class LayerCompositor {
  private readonly createCanvas: CanvasFactory
  /** Without it, fabrics show as their plain colour. */
  private readonly fabrics: FabricLibrary | null
  private readonly buffers = new Map<Buffer, HTMLCanvasElement>()

  constructor(createCanvas: CanvasFactory, fabrics: FabricLibrary | null = null) {
    this.createCanvas = createCanvas
    this.fabrics = fabrics
  }

  byteSize(): number {
    let bytes = 0
    for (const { width, height } of this.buffers.values()) bytes += width * height * 4
    return bytes
  }

  dispose(): void {
    for (const canvas of this.buffers.values()) freeCanvas(canvas)
    this.buffers.clear()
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
    const shows = (l: LabLayer) => l.visible && (hasContent(l) || live?.layer === l)
    ctx.save()
    clipTo(ctx, area)
    for (const { base, clips } of groupLayers(layers)) {
      if (!shows(base)) continue
      const shown = clips.filter(shows)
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
    const group = this.start('group', ctx.canvas, area)
    this.drawLayer(group, doc, at, base, area, 'source-over', 1, live)
    const firstBlended = clips.findIndex((l) => l.blend !== 'normal')
    const plain = firstBlended < 0 ? clips : clips.slice(0, firstBlended)
    for (const clip of plain) {
      this.drawLayer(group, doc, at, clip, area, 'source-atop', clip.opacity, live)
    }
    group.restore()
    ctx.globalCompositeOperation = BLEND[base.blend]
    ctx.globalAlpha = base.opacity
    ctx.drawImage(group.canvas, x, y, w, h, x, y, w, h)

    // Blending needs the colours of the page itself, so these are cut out one by one.
    for (const clip of clips.slice(plain.length)) {
      const masked = this.start('masked', ctx.canvas, area)
      this.drawLayer(masked, doc, at, clip, area, 'source-over', 1, live)
      masked.globalCompositeOperation = 'destination-in'
      masked.drawImage(group.canvas, x, y, w, h, x, y, w, h)
      masked.restore()
      ctx.globalCompositeOperation = BLEND[clip.blend]
      ctx.globalAlpha = clip.opacity * base.opacity
      ctx.drawImage(masked.canvas, x, y, w, h, x, y, w, h)
    }
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
  }

  /** An empty buffer the size of the target, limited to `area` until it is restored. */
  private start(name: Buffer, like: HTMLCanvasElement, area: Rect): CanvasRenderingContext2D {
    let canvas = this.buffers.get(name)
    if (!canvas || canvas.width !== like.width || canvas.height !== like.height) {
      if (canvas) freeCanvas(canvas)
      canvas = this.createCanvas(like.width, like.height)
      this.buffers.set(name, canvas)
    }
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
    whole: Rect,
    operation: GlobalCompositeOperation,
    alpha: number,
    live?: LiveLayer,
  ): void {
    const region = layer.regionId === null ? undefined : doc.shownRegion(layer.regionId)
    // Only as much as the garment covers, because fabrics take several passes.
    const area = region ? coveredBy(region.rings, at, whole) : whole
    if (!area) return
    const { x, y, w, h } = area
    let source: CanvasRenderingContext2D | null = null
    if (layer.fill) {
      if (!region) return
      const { fabric } = layer.fill
      const isPlain = operation === 'source-over' && alpha === 1
      if (fabric && isPlain && this.fabrics?.isOpaque(layer.fill)) {
        this.fabrics.paint(ctx, fabric, at, doc.width / 2048, (c) => traceRings(c, region.rings, at))
        return
      }
      if (!fabric) {
        ctx.globalCompositeOperation = operation
        ctx.globalAlpha = alpha
        ctx.fillStyle = layer.fill.color
        ctx.beginPath()
        traceRings(ctx, region.rings, at)
        ctx.fill('evenodd')
        ctx.globalAlpha = 1
        ctx.globalCompositeOperation = 'source-over'
        return
      }
      source = this.start('part', ctx.canvas, area)
      this.paintFabric(source, doc, at, layer, area)
    } else if (region) {
      source = this.start('part', ctx.canvas, area)
      if (live?.layer === layer) source.drawImage(live.canvas, x, y, w, h, x, y, w, h)
      else drawTiles(source, doc, at, layer, area)
    }
    if (source && region) {
      source.globalCompositeOperation = 'destination-in'
      source.globalAlpha = 1
      source.fillStyle = '#000'
      source.beginPath()
      traceRings(source, region.rings, at)
      source.fill('evenodd')
      source.restore()
    }
    ctx.globalCompositeOperation = operation
    ctx.globalAlpha = alpha
    if (source) ctx.drawImage(source.canvas, x, y, w, h, x, y, w, h)
    else if (live?.layer === layer) ctx.drawImage(live.canvas, x, y, w, h, x, y, w, h)
    else drawTiles(ctx, doc, at, layer, area)
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
  }

  /** Covers the whole area; the garment's outline is cut out afterwards. */
  private paintFabric(
    ctx: CanvasRenderingContext2D,
    doc: ArtworkDocument,
    at: Placement,
    { fill }: LabLayer,
    area: Rect,
  ): void {
    if (!fill?.fabric) return
    const cover = (c: CanvasRenderingContext2D) => c.rect(area.x, area.y, area.w, area.h)
    const painted = this.fabrics?.paint(ctx, fill.fabric, at, doc.width / 2048, cover) ?? false
    // Until a fabric is ready, its colour stands in for it.
    if (painted && !fill.lining) return
    ctx.globalCompositeOperation = 'destination-over'
    ctx.globalAlpha = 1
    ctx.fillStyle = fill.color
    ctx.fillRect(area.x, area.y, area.w, area.h)
  }
}

/** The part of `area` that a garment can reach, in whole pixels. */
function coveredBy(rings: Rings, { scale, tx, ty }: Placement, area: Rect): Rect | null {
  const bounds = ringsBounds(rings)
  if (!bounds) return null
  const x = Math.floor(bounds.x * scale + tx) - 1
  const y = Math.floor(bounds.y * scale + ty) - 1
  const right = Math.ceil((bounds.x + bounds.w) * scale + tx) + 1
  const bottom = Math.ceil((bounds.y + bounds.h) * scale + ty) + 1
  return intersectRect({ x, y, w: right - x, h: bottom - y }, area)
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
