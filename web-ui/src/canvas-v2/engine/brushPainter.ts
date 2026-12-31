import { paintDetails, isDetail } from './details'
import { BRUSHES, usesDabs } from './brushes'
import { BrushTextures, hash, STAMP_VARIANTS, type GrainKind } from './brushTextures'
import { MARK_STRIDE } from './strokeBuilder'
import { traceCapsule, type Marks } from './strokeRaster'
import { context2d, resetContext, type CanvasFactory, type Placement, type Rect, type StrokeStyle } from './types'

const TAU = Math.PI * 2
/** Grain features cover this many document pixels per texture pixel. */
const GRAIN_ZOOM: Record<GrainKind, number> = { tooth: 0.9, coarse: 1.25, mottle: 2 }
const CHARCOAL_CRUMBS = 4
const WARM_MARKS = 24

/**
 * Paints marks at any zoom. Grain is fixed to the page, so a stroke looks the same
 * live, committed, and rebuilt, and repeated passes fill the paper's valleys.
 */
export class BrushPainter {
  readonly textures: BrushTextures

  constructor(createCanvas: CanvasFactory) {
    this.textures = new BrushTextures(createCanvas)
  }

  /**
   * Paint marks `indexes`, or every mark from `from` on. `offset` is the number of
   * marks before this list, which keeps each dab's random variation stable.
   * `unit` is the document's size relative to a standard page.
   */
  paint(
    ctx: CanvasRenderingContext2D,
    at: Placement,
    style: StrokeStyle,
    marks: Marks,
    unit: number,
    options: { from?: number; indexes?: number[]; offset?: number; previous?: Marks } = {},
  ): void {
    const { from = 0, indexes, offset = 0 } = options
    const count = indexes ? indexes.length : marks.length / MARK_STRIDE - from
    if (count <= 0) return
    const indexAt = indexes ? (n: number) => indexes[n]! : (n: number) => from + n
    ctx.setTransform(at.scale, 0, 0, at.scale, at.tx, at.ty)
    if (isDetail(style.brush)) {
      paintDetails(ctx, style.brush, style.color, marks, count, indexAt, options.previous)
    } else if (!usesDabs(style)) this.fillLine(ctx, style, marks, count, indexAt)
    else if (style.brush === 'pencil' || style.brush === 'charcoal') {
      this.grainDabs(ctx, at, style, marks, unit, count, indexAt, offset)
    } else this.softDabs(ctx, style, marks, count, indexAt, offset)
    ctx.globalAlpha = 1
  }

  private fillLine(
    ctx: CanvasRenderingContext2D,
    style: StrokeStyle,
    marks: Marks,
    count: number,
    indexAt: (n: number) => number,
  ): void {
    const { nib } = BRUSHES[style.brush]
    const cos = nib ? Math.cos(nib.angle) : 1
    const sin = nib ? Math.sin(nib.angle) : 0
    const ratio = nib ? nib.ratio : 1
    // Squashing the space turns round caps into the oval nib, and hulls stay hulls.
    if (nib) ctx.transform(cos, sin, -sin * ratio, cos * ratio, 0, 0)
    const nibX = (x: number, y: number) => x * cos + y * sin
    const nibY = (x: number, y: number) => (y * cos - x * sin) / ratio
    ctx.fillStyle = style.brush === 'eraser' ? '#000' : style.color
    ctx.beginPath()
    for (let n = 0; n < count; n += 1) {
      const index = indexAt(n)
      const b = index * MARK_STRIDE
      const a = index === 0 ? b : b - MARK_STRIDE
      traceCapsule(
        ctx,
        nibX(marks[a]!, marks[a + 1]!),
        nibY(marks[a]!, marks[a + 1]!),
        marks[a + 2]!,
        nibX(marks[b]!, marks[b + 1]!),
        nibY(marks[b]!, marks[b + 1]!),
        marks[b + 2]!,
      )
    }
    ctx.fill()
  }

  /** Scale the context so one unit is one texture pixel, and pick a sharp enough texture. */
  private useGrain(
    ctx: CanvasRenderingContext2D,
    at: Placement,
    kind: GrainKind,
    color: string,
    unit: number,
  ): number {
    let zoom = GRAIN_ZOOM[kind] * unit
    let level = 0
    while (level < 2 && at.scale * zoom < 0.6) {
      zoom *= 2
      level += 1
    }
    ctx.scale(zoom, zoom)
    ctx.fillStyle = this.textures.grain(kind, color, level)
    return zoom
  }

  private grainDabs(
    ctx: CanvasRenderingContext2D,
    at: Placement,
    style: StrokeStyle,
    marks: Marks,
    unit: number,
    count: number,
    indexAt: (n: number) => number,
    offset: number,
  ): void {
    const charcoal = style.brush === 'charcoal'
    const zoom = this.useGrain(ctx, at, charcoal ? 'coarse' : 'tooth', style.color, unit)
    const dot = (x: number, y: number, r: number, alpha: number) => {
      ctx.globalAlpha = Math.min(1, alpha)
      ctx.beginPath()
      ctx.arc(x / zoom, y / zoom, r / zoom, 0, TAU)
      ctx.fill()
    }
    for (let n = 0; n < count; n += 1) {
      const index = indexAt(n)
      const i = index * MARK_STRIDE
      const seed = (index + offset) * 31
      const x = marks[i]!
      const y = marks[i + 1]!
      const r = marks[i + 2]!
      const a = marks[i + 3]!
      if (!charcoal) {
        const sway = r * 0.5
        dot(
          x + (hash(seed) - 0.5) * sway,
          y + (hash(seed + 1) - 0.5) * sway,
          r * (0.75 + 0.35 * hash(seed + 2)),
          a * (0.7 + 0.6 * hash(seed + 3)),
        )
        continue
      }
      dot(x, y, r * (0.7 + 0.25 * hash(seed)), a * 0.55)
      // Crumbs scattered past the rim give the rough, broken edge.
      for (let k = 0; k < CHARCOAL_CRUMBS; k += 1) {
        const angle = hash(seed + 5 + k * 3) * TAU
        const distance = r * Math.sqrt(hash(seed + 6 + k * 3)) * 1.05
        const crumb = r * (0.05 + 0.17 * hash(seed + 7 + k * 3))
        dot(x + Math.cos(angle) * distance, y + Math.sin(angle) * distance, crumb, a * 0.8)
      }
    }
  }

  private softDabs(
    ctx: CanvasRenderingContext2D,
    style: StrokeStyle,
    marks: Marks,
    count: number,
    indexAt: (n: number) => number,
    offset: number,
  ): void {
    const color = style.brush === 'eraser' ? '#000000' : style.color
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'low'
    for (let n = 0; n < count; n += 1) {
      const index = indexAt(n)
      const i = index * MARK_STRIDE
      const r = marks[i + 2]!
      const stamp = this.textures.stamp(
        color,
        style.hardness,
        marks[i + 3]!,
        (index + offset) % STAMP_VARIANTS,
      )
      ctx.drawImage(stamp, marks[i]! - r, marks[i + 1]! - r, r * 2, r * 2)
    }
  }

  /** Texture applied once over the finished stroke, inside `rect` in canvas pixels. */
  finish(
    ctx: CanvasRenderingContext2D,
    at: Placement,
    style: StrokeStyle,
    unit: number,
    rect: Rect,
  ): void {
    if (style.brush !== 'marker') return
    ctx.setTransform(at.scale, 0, 0, at.scale, at.tx, at.ty)
    const zoom = this.useGrain(ctx, at, 'mottle', '#000000', unit)
    const k = at.scale * zoom
    ctx.globalCompositeOperation = 'destination-out'
    ctx.fillRect((rect.x - at.tx) / k, (rect.y - at.ty) / k, rect.w / k, rect.h / k)
    ctx.globalCompositeOperation = 'source-over'
  }

  /**
   * Paint a throwaway stroke. Textures and the graphics chip's programs are made on first
   * use, and without this the first real stroke would wait for them.
   */
  warm(canvas: HTMLCanvasElement, style: StrokeStyle, scales: number[], unit: number): void {
    const ctx = context2d(canvas)
    const { radius, dab } = BRUSHES[style.brush]
    for (const scale of scales) {
      const size = canvas.width / scale
      const marks: number[] = []
      for (let i = 0; i <= WARM_MARKS; i += 1) {
        const t = i / WARM_MARKS
        marks.push(size * t, size / 2, (style.size / 2) * radius(t, 0), dab(t, 0) * style.flow)
      }
      const at = { scale, tx: 0, ty: 0 }
      resetContext(ctx)
      this.paint(ctx, at, style, marks, unit)
      this.finish(ctx, at, style, unit, { x: 0, y: 0, w: canvas.width, h: canvas.height })
    }
  }

  /** Whether a finished stroke can be painted straight onto artwork, without a separate buffer. */
  paintsDirectly(style: StrokeStyle): boolean {
    if (style.brush === 'marker') return false
    return !usesDabs(style) || style.opacity === 1
  }
}
