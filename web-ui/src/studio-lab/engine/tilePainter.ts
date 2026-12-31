import { BRUSHES } from './brushes'
import type { BrushPainter } from './brushPainter'
import { GraphicsQueue } from './graphicsQueue'
import { marksForRecord } from './strokeBuilder'
import { bucketMarks, marksBounds, tileCol, tileKey, tileRow, type Marks } from './strokeRaster'
import { drawShape } from './shapeDraw'
import { shapeBounds, type ShapeRecord } from './shapeModel'
import {
  context2d,
  freeCanvas,
  intersectRect,
  resetContext,
  unionRect,
  type BlendMode,
  type CanvasFactory,
  type GroupRecord,
  type LayerItem,
  type Rect,
  type StrokeRecord,
} from './types'

/** Published tiles are never painted again; edits replace them with a painted copy. */
export type TileMap = Map<number, HTMLCanvasElement>

export type Grid = { width: number; tileSize: number; cols: number; rows: number }

export const BLEND: Record<BlendMode, GlobalCompositeOperation> = {
  normal: 'source-over',
  multiply: 'multiply',
  screen: 'screen',
}

const MAX_POOLED_TILES = 48
const boundsCache = new WeakMap<StrokeRecord, Rect>()

function boundsOf(record: StrokeRecord, marks?: Marks): Rect {
  let bounds = boundsCache.get(record)
  if (!bounds) {
    bounds = marksBounds(record, marks ?? marksForRecord(record)) ?? { x: 0, y: 0, w: 0, h: 0 }
    boundsCache.set(record, bounds)
  }
  return bounds
}

export function countStrokes(items: LayerItem[]): number {
  return items.reduce((sum, i) => sum + (i.kind === 'group' ? countStrokes(i.items) : i.kind === 'stroke' ? 1 : 0), 0)
}

export function countShapes(items: LayerItem[]): number {
  return items.reduce((sum, i) => sum + (i.kind === 'group' ? countShapes(i.items) : i.kind === 'shape' ? 1 : 0), 0)
}

/** Paints vector items into tiles, and owns the spare tiles. */
export class TilePainter {
  readonly grid: Grid
  readonly queue: GraphicsQueue
  private readonly painter: BrushPainter
  private readonly createCanvas: CanvasFactory
  private pool: HTMLCanvasElement[] = []
  private scratch: HTMLCanvasElement | null = null

  constructor(grid: Grid, painter: BrushPainter, createCanvas: CanvasFactory) {
    this.grid = grid
    this.painter = painter
    this.createCanvas = createCanvas
    this.queue = new GraphicsQueue(createCanvas)
  }

  get tileBytes(): number {
    return this.grid.tileSize ** 2 * 4
  }

  get pooledBytes(): number {
    return (this.pool.length + (this.scratch ? 1 : 0)) * this.tileBytes
  }

  /** A blank tile, or a full-size copy of `source`. */
  acquire(source?: HTMLCanvasElement): HTMLCanvasElement {
    const { tileSize } = this.grid
    const tile = this.pool.pop() ?? this.createCanvas(tileSize, tileSize)
    const ctx = context2d(tile)
    resetContext(ctx)
    ctx.clearRect(0, 0, tileSize, tileSize)
    if (source) ctx.drawImage(source, 0, 0)
    return tile
  }

  recycle(tile: HTMLCanvasElement): void {
    if (tile.width === this.grid.tileSize && this.pool.length < MAX_POOLED_TILES) this.pool.push(tile)
    else freeCanvas(tile)
  }

  paintShape(tile: HTMLCanvasElement, key: number, shape: ShapeRecord): void {
    const { tileSize } = this.grid
    this.queue.painted(tile)
    const ctx = context2d(tile)
    resetContext(ctx)
    ctx.translate(-tileCol(key) * tileSize, -tileRow(key) * tileSize)
    drawShape(ctx, shape)
  }

  keysFor(bounds: Rect): number[] {
    const { tileSize, cols, rows } = this.grid
    const c0 = Math.max(0, Math.floor(bounds.x / tileSize))
    const r0 = Math.max(0, Math.floor(bounds.y / tileSize))
    const c1 = Math.min(cols - 1, Math.floor((bounds.x + bounds.w) / tileSize))
    const r1 = Math.min(rows - 1, Math.floor((bounds.y + bounds.h) / tileSize))
    const keys: number[] = []
    if (c1 < c0 || r1 < r0) return keys
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) keys.push(tileKey(c, r))
    return keys
  }

  /** A quarter of the memory; good enough wherever tiles are shown at half size or less. */
  halved(tile: HTMLCanvasElement): HTMLCanvasElement {
    const size = Math.max(1, tile.width >> 1)
    const small = this.createCanvas(size, size)
    const ctx = context2d(small)
    ctx.imageSmoothingEnabled = true
    ctx.drawImage(tile, 0, 0, size, size)
    return small
  }

  /** The marks of a stroke that land on each tile. */
  buckets(record: StrokeRecord, marks: Marks): Map<number, number[]> {
    const { tileSize, cols, rows } = this.grid
    return bucketMarks(record, marks, tileSize, cols, rows)
  }

  paintStroke(
    tile: HTMLCanvasElement,
    key: number,
    record: StrokeRecord,
    marks: Marks,
    indexes: number[],
  ): void {
    const { tileSize, width } = this.grid
    const at = { scale: 1, tx: -tileCol(key) * tileSize, ty: -tileRow(key) * tileSize }
    const unit = width / 2048
    this.queue.painted(tile)
    const ctx = context2d(tile)
    resetContext(ctx)
    const operation = BRUSHES[record.brush].operation
    if (this.painter.paintsDirectly(record)) {
      ctx.globalCompositeOperation = operation
      ctx.globalAlpha = record.opacity
      this.painter.paint(ctx, at, record, marks, unit, { indexes })
      return
    }
    // Overlapping dabs must not exceed the stroke's opacity, so they meet here first.
    this.scratch ??= this.createCanvas(tileSize, tileSize)
    const scratch = context2d(this.scratch)
    resetContext(scratch)
    scratch.clearRect(0, 0, tileSize, tileSize)
    this.painter.paint(scratch, at, record, marks, unit, { indexes })
    this.painter.finish(scratch, at, record, unit, { x: 0, y: 0, w: tileSize, h: tileSize })
    ctx.globalCompositeOperation = operation
    ctx.globalAlpha = record.opacity
    ctx.drawImage(this.scratch, 0, 0)
  }

  /** Combine a merged layer's tile with what lies under it in the same layer. */
  composeGroup(
    target: HTMLCanvasElement,
    source: HTMLCanvasElement,
    group: Pick<GroupRecord, 'opacity' | 'blend' | 'clipped'>,
  ): void {
    const ctx = context2d(target)
    resetContext(ctx)
    ctx.globalAlpha = group.opacity
    if (group.clipped && group.blend === 'normal') {
      ctx.globalCompositeOperation = 'source-atop'
      ctx.drawImage(source, 0, 0)
      return
    }
    ctx.globalCompositeOperation = BLEND[group.blend]
    if (!group.clipped) {
      ctx.drawImage(source, 0, 0)
      return
    }
    const masked = this.acquire(source)
    const mask = context2d(masked)
    mask.globalCompositeOperation = 'destination-in'
    mask.drawImage(target, 0, 0)
    ctx.drawImage(masked, 0, 0)
    this.recycle(masked)
  }

  /**
   * Paint `items` from their vectors into new tiles. Yields between strokes, so the
   * caller can spread the work over idle time. An abandoned run must be closed with
   * `return()`, which frees its tiles.
   */
  *rebuild(items: LayerItem[], only?: ReadonlySet<number>): Generator<void, TileMap> {
    const tiles: TileMap = new Map()
    let finished = false
    const wanted = only && this.areaOf(only)
    try {
      for (const item of items) {
        if (item.kind === 'group') {
          const upper = yield* this.rebuild(item.items, only)
          for (const [key, source] of upper) {
            let target = tiles.get(key)
            if (!target && !item.clipped) tiles.set(key, (target = this.acquire()))
            if (target) this.composeGroup(target, source, item)
            this.recycle(source)
          }
          continue
        }
        if (item.kind === 'shape') {
          const bounds = shapeBounds(item)
          if (wanted && !intersectRect(bounds, wanted)) continue
          for (const key of this.keysFor(bounds)) {
            if (only && !only.has(key)) continue
            let tile = tiles.get(key)
            if (!tile) tiles.set(key, (tile = this.acquire()))
            this.paintShape(tile, key, item)
          }
          yield
          continue
        }
        if (wanted && boundsCache.has(item) && !intersectRect(boundsOf(item), wanted)) continue
        const marks = marksForRecord(item)
        boundsOf(item, marks)
        for (const [key, indexes] of this.buckets(item, marks)) {
          if (only && !only.has(key)) continue
          let tile = tiles.get(key)
          if (!tile) {
            if (item.brush === 'eraser') continue
            tiles.set(key, (tile = this.acquire()))
          }
          this.paintStroke(tile, key, item, marks, indexes)
        }
        yield
      }
      finished = true
      return tiles
    } finally {
      if (!finished) for (const tile of tiles.values()) this.recycle(tile)
    }
  }

  private areaOf(keys: Iterable<number>): Rect | null {
    const { tileSize } = this.grid
    let area: Rect | null = null
    for (const key of keys) {
      area = unionRect(area, {
        x: tileCol(key) * tileSize,
        y: tileRow(key) * tileSize,
        w: tileSize,
        h: tileSize,
      })
    }
    return area
  }

  dispose(): void {
    for (const tile of this.pool) freeCanvas(tile)
    if (this.scratch) freeCanvas(this.scratch)
    this.pool = []
    this.scratch = null
  }
}

export function runToEnd<T>(steps: Generator<void, T>): T {
  for (;;) {
    const step = steps.next()
    if (step.done) return step.value
  }
}

/** Works for at most `ms`; returns null while there is more to do. */
export function runFor<T>(steps: Generator<void, T>, ms: number): { value: T } | null {
  const until = performance.now() + ms
  do {
    const step = steps.next()
    if (step.done) return { value: step.value }
  } while (performance.now() < until)
  return null
}

export function tilesIn(grid: Grid, rect: Rect): number[] {
  const { tileSize, cols, rows } = grid
  const c1 = Math.min(cols - 1, Math.floor((rect.x + rect.w) / tileSize))
  const r1 = Math.min(rows - 1, Math.floor((rect.y + rect.h) / tileSize))
  const keys: number[] = []
  for (let row = Math.max(0, Math.floor(rect.y / tileSize)); row <= r1; row += 1) {
    for (let col = Math.max(0, Math.floor(rect.x / tileSize)); col <= c1; col += 1) {
      keys.push(tileKey(col, row))
    }
  }
  return keys
}
