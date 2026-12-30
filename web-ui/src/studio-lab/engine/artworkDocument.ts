import { polylineForRecord } from './strokeBuilder'
import { bucketSegments, polylineBounds, tileCol, tileRow, traceSegment } from './strokeRaster'
import {
  context2d,
  createDomCanvas,
  type CanvasFactory,
  type Rect,
  type StrokeRecord,
  type StrokeStyle,
} from './types'

export const DEFAULT_TILE_SIZE = 256
export const MAX_LAYERS = 24
/** Bigger documents need a tiled exporter and stroke limits that Phase 0 does not have. */
export const MAX_DOCUMENT_EDGE = 8192
const DEFAULT_HISTORY_BYTES = 96 * 1024 * 1024
const MAX_HISTORY_STEPS = 200
const MAX_POOLED_TILES = 48

/** Published tiles are never painted again; edits replace them with a painted copy. */
export type TileMap = Map<number, HTMLCanvasElement>

export type LabLayer = {
  readonly id: string
  name: string
  visible: boolean
  opacity: number
  strokes: StrokeRecord[]
  tiles: TileMap
  /** Pixels were dropped to save memory; rebuild from strokes before showing. */
  stale: boolean
}

type TileSnapshot = Map<number, HTMLCanvasElement | undefined>

type StrokeEntry = {
  kind: 'stroke'
  layer: LabLayer
  record: StrokeRecord
  keys: number[]
  /** Null once evicted: undo then rebuilds the touched tiles from vectors. */
  before: TileSnapshot | null
  after: TileSnapshot | null
}

type LayersEntry = {
  kind: 'layers'
  before: LabLayer[]
  after: LabLayer[]
  activeBefore: string
  activeAfter: string
}

type ClearEntry = {
  kind: 'clear'
  layer: LabLayer
  strokes: StrokeRecord[]
  tiles: TileMap | null
}

type HistoryEntry = StrokeEntry | LayersEntry | ClearEntry

export type DocumentOptions = {
  width: number
  height: number
  tileSize?: number
  historyBytes?: number
  createCanvas?: CanvasFactory
}

/** What the renderer must repaint after a document change. */
export type DocumentChange = { rect: Rect | null; structural: boolean }

let nextId = 0
function createId(prefix: string): string {
  nextId += 1
  return `${prefix}-${nextId}`
}

export class ArtworkDocument {
  readonly width: number
  readonly height: number
  readonly tileSize: number
  readonly cols: number
  readonly rows: number
  layers: LabLayer[]
  activeLayerId: string

  private readonly createCanvas: CanvasFactory
  private readonly historyBytes: number
  private done: HistoryEntry[] = []
  private undone: HistoryEntry[] = []
  private pool: HTMLCanvasElement[] = []

  constructor(options: DocumentOptions) {
    const { width, height } = options
    if (
      !Number.isInteger(width) ||
      !Number.isInteger(height) ||
      width < 1 ||
      height < 1 ||
      Math.max(width, height) > MAX_DOCUMENT_EDGE
    ) {
      throw new Error(`Unsupported document size ${width}×${height}`)
    }
    this.width = width
    this.height = height
    this.tileSize = options.tileSize ?? DEFAULT_TILE_SIZE
    this.cols = Math.ceil(width / this.tileSize)
    this.rows = Math.ceil(height / this.tileSize)
    this.createCanvas = options.createCanvas ?? createDomCanvas
    this.historyBytes = options.historyBytes ?? DEFAULT_HISTORY_BYTES
    const first = this.newLayer('Layer 1')
    this.layers = [first]
    this.activeLayerId = first.id
  }

  get activeLayer(): LabLayer {
    return this.layers.find((l) => l.id === this.activeLayerId) ?? this.layers[0]!
  }

  get canUndo(): boolean {
    return this.done.length > 0
  }

  get canRedo(): boolean {
    return this.undone.length > 0
  }

  get strokeCount(): number {
    return this.layers.reduce((sum, l) => sum + l.strokes.length, 0)
  }

  // --- Strokes -------------------------------------------------------------

  commitStroke(style: StrokeStyle, samples: number[], poly: number[]): DocumentChange {
    const layer = this.activeLayer
    const record: StrokeRecord = {
      id: createId('stroke'),
      tool: style.tool,
      color: style.color,
      size: style.size,
      opacity: style.opacity,
      points: Float32Array.from(samples),
    }
    const { before, after, keys } = this.paintStroke(layer, record, poly)
    if (keys.length === 0) return { rect: null, structural: false }
    layer.strokes.push(record)
    this.record({ kind: 'stroke', layer, record, keys, before, after })
    return { rect: polylineBounds(poly), structural: false }
  }

  /** Bulk-load strokes with no undo steps. Only valid before any edit is recorded. */
  loadStrokes(layer: LabLayer, records: StrokeRecord[]): void {
    if (this.canUndo || this.canRedo) throw new Error('loadStrokes requires an empty history')
    for (const record of records) {
      const { before } = this.paintStroke(layer, record, polylineForRecord(record))
      for (const old of before.values()) if (old) this.recycle(old)
      layer.strokes.push(record)
    }
  }

  private paintStroke(
    layer: LabLayer,
    record: StrokeRecord,
    poly: number[],
  ): { before: TileSnapshot; after: TileSnapshot; keys: number[] } {
    const before: TileSnapshot = new Map()
    const after: TileSnapshot = new Map()
    const keys: number[] = []
    for (const [key, segments] of bucketSegments(poly, this.tileSize, this.cols, this.rows)) {
      const old = layer.tiles.get(key)
      if (!old && record.tool === 'eraser') continue
      const tile = this.acquireTile(old)
      this.paintSegments(context2d(tile), key, record, poly, segments)
      before.set(key, old)
      after.set(key, tile)
      keys.push(key)
      layer.tiles.set(key, tile)
    }
    return { before, after, keys }
  }

  private paintSegments(
    ctx: CanvasRenderingContext2D,
    key: number,
    record: StrokeRecord,
    poly: number[],
    segments: number[],
  ): void {
    ctx.setTransform(1, 0, 0, 1, -tileCol(key) * this.tileSize, -tileRow(key) * this.tileSize)
    ctx.globalCompositeOperation = record.tool === 'eraser' ? 'destination-out' : 'source-over'
    ctx.globalAlpha = record.opacity
    ctx.fillStyle = record.tool === 'eraser' ? '#000' : record.color
    ctx.beginPath()
    for (const index of segments) traceSegment(ctx, poly, index)
    ctx.fill()
  }

  /** Re-rasterize tiles from vectors. `keys` omitted means the whole layer. */
  private rebuildTiles(layer: LabLayer, keys?: number[]): void {
    const only = keys ? new Set(keys) : undefined
    const fresh: TileMap = new Map()
    for (const record of layer.strokes) {
      const poly = polylineForRecord(record)
      const buckets = bucketSegments(poly, this.tileSize, this.cols, this.rows, only)
      for (const [key, segments] of buckets) {
        let tile = fresh.get(key)
        if (!tile) {
          if (record.tool === 'eraser') continue
          tile = this.acquireTile(undefined)
          fresh.set(key, tile)
        }
        this.paintSegments(context2d(tile), key, record, poly, segments)
      }
    }
    if (!only) {
      layer.tiles = fresh
      layer.stale = false
      return
    }
    for (const key of only) {
      const tile = fresh.get(key)
      if (tile) layer.tiles.set(key, tile)
      else layer.tiles.delete(key)
    }
  }

  // --- Layers --------------------------------------------------------------

  private newLayer(name: string): LabLayer {
    return {
      id: createId('layer'),
      name,
      visible: true,
      opacity: 1,
      strokes: [],
      tiles: new Map(),
      stale: false,
    }
  }

  addLayer(name = `Layer ${this.layers.length + 1}`): LabLayer | null {
    if (this.layers.length >= MAX_LAYERS) return null
    const layer = this.newLayer(name)
    const at = this.layers.indexOf(this.activeLayer) + 1
    this.applyLayers([...this.layers.slice(0, at), layer, ...this.layers.slice(at)], layer.id)
    return layer
  }

  deleteLayer(id: string): boolean {
    const index = this.layers.findIndex((l) => l.id === id)
    if (index < 0 || this.layers.length === 1) return false
    const next = this.layers.filter((l) => l.id !== id)
    const active =
      this.activeLayerId === id ? next[Math.max(0, index - 1)]!.id : this.activeLayerId
    this.applyLayers(next, active)
    return true
  }

  /** Move a layer up (+1, towards the viewer) or down (-1). */
  moveLayer(id: string, delta: 1 | -1): boolean {
    const from = this.layers.findIndex((l) => l.id === id)
    const to = from + delta
    if (from < 0 || to < 0 || to >= this.layers.length) return false
    const next = [...this.layers]
    const [layer] = next.splice(from, 1)
    next.splice(to, 0, layer!)
    this.applyLayers(next, this.activeLayerId)
    return true
  }

  clearLayer(id: string): boolean {
    const layer = this.layers.find((l) => l.id === id)
    if (!layer || layer.strokes.length === 0) return false
    this.record({ kind: 'clear', layer, strokes: layer.strokes, tiles: layer.tiles })
    layer.strokes = []
    layer.tiles = new Map()
    return true
  }

  private applyLayers(next: LabLayer[], activeAfter: string): void {
    this.record({
      kind: 'layers',
      before: this.layers,
      after: next,
      activeBefore: this.activeLayerId,
      activeAfter,
    })
    this.layers = next
    this.activeLayerId = activeAfter
  }

  // --- History -------------------------------------------------------------

  undo(): DocumentChange | null {
    const entry = this.done.pop()
    if (!entry) return null
    this.undone.push(entry)
    if (entry.kind === 'layers') {
      this.layers = entry.before
      this.activeLayerId = entry.activeBefore
      this.restoreStaleLayers()
      return { rect: null, structural: true }
    }
    if (entry.kind === 'clear') {
      entry.layer.strokes = entry.strokes
      if (entry.tiles) entry.layer.tiles = entry.tiles
      else this.rebuildTiles(entry.layer)
      return { rect: null, structural: true }
    }
    entry.layer.strokes.pop()
    if (entry.before) restoreTiles(entry.layer, entry.before)
    else this.rebuildTiles(entry.layer, entry.keys)
    return this.changeForKeys(entry)
  }

  redo(): DocumentChange | null {
    const entry = this.undone.pop()
    if (!entry) return null
    this.done.push(entry)
    if (entry.kind === 'layers') {
      this.layers = entry.after
      this.activeLayerId = entry.activeAfter
      this.restoreStaleLayers()
      return { rect: null, structural: true }
    }
    if (entry.kind === 'clear') {
      entry.layer.strokes = []
      entry.layer.tiles = new Map()
      return { rect: null, structural: true }
    }
    entry.layer.strokes.push(entry.record)
    if (entry.after) restoreTiles(entry.layer, entry.after)
    else this.paintStroke(entry.layer, entry.record, polylineForRecord(entry.record))
    return this.changeForKeys(entry)
  }

  /** The changed layer may not be the active one, whose neighbours are cached. */
  private changeForKeys(entry: StrokeEntry): DocumentChange {
    if (entry.layer !== this.activeLayer) return { rect: null, structural: true }
    let rect: Rect | null = null
    for (const key of entry.keys) {
      const x = tileCol(key) * this.tileSize
      const y = tileRow(key) * this.tileSize
      const right = Math.max(rect ? rect.x + rect.w : 0, x + this.tileSize)
      const bottom = Math.max(rect ? rect.y + rect.h : 0, y + this.tileSize)
      const left = Math.min(rect?.x ?? x, x)
      const top = Math.min(rect?.y ?? y, y)
      rect = { x: left, y: top, w: right - left, h: bottom - top }
    }
    return { rect, structural: false }
  }

  private restoreStaleLayers(): void {
    for (const layer of this.layers) if (layer.stale) this.rebuildTiles(layer)
  }

  private record(entry: HistoryEntry): void {
    const dropped = this.undone
    this.undone = []
    this.done.push(entry)
    if (this.done.length > MAX_HISTORY_STEPS) dropped.push(this.done.shift()!)
    this.releaseTiles(dropped.flatMap(heldTiles))
    this.enforceHistoryBudget()
  }

  private enforceHistoryBudget(): void {
    let bytes = this.historyByteSize()
    for (const entry of this.done) {
      if (bytes <= this.historyBytes) return
      const cost = this.entryBytes(entry)
      if (cost === 0) continue
      const tiles = heldTiles(entry)
      if (entry.kind === 'stroke') {
        entry.before = null
        entry.after = null
      } else if (entry.kind === 'clear') {
        entry.tiles = null
      } else {
        for (const layer of this.detachedLayers(entry)) {
          layer.tiles = new Map()
          layer.stale = true
        }
      }
      this.releaseTiles(tiles)
      bytes -= cost
    }
  }

  private detachedLayers(entry: LayersEntry): LabLayer[] {
    return entry.before.filter((l) => !this.layers.includes(l))
  }

  private entryBytes(entry: HistoryEntry): number {
    const tileBytes = this.tileSize * this.tileSize * 4
    if (entry.kind === 'stroke') {
      let count = 0
      for (const tile of entry.before?.values() ?? []) if (tile) count += 1
      return count * tileBytes
    }
    if (entry.kind === 'clear') return (entry.tiles?.size ?? 0) * tileBytes
    return this.detachedLayers(entry).reduce((sum, l) => sum + l.tiles.size, 0) * tileBytes
  }

  historyByteSize(): number {
    return this.done.reduce((sum, e) => sum + this.entryBytes(e), 0)
  }

  layerByteSize(): number {
    const tiles = this.layers.reduce((sum, l) => sum + l.tiles.size, 0)
    return tiles * this.tileSize * this.tileSize * 4
  }

  // --- Tile memory ---------------------------------------------------------

  private acquireTile(source: HTMLCanvasElement | undefined): HTMLCanvasElement {
    const tile = this.pool.pop() ?? this.createCanvas(this.tileSize, this.tileSize)
    const ctx = context2d(tile)
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = 'source-over'
    ctx.clearRect(0, 0, this.tileSize, this.tileSize)
    if (source) ctx.drawImage(source, 0, 0)
    return tile
  }

  private recycle(tile: HTMLCanvasElement): void {
    if (this.pool.length < MAX_POOLED_TILES) {
      this.pool.push(tile)
      return
    }
    // Zero size frees the backing store now; iOS Safari caps total canvas memory.
    tile.width = 0
    tile.height = 0
  }

  /** Recycle tiles that neither a layer nor any remaining history step still uses. */
  private releaseTiles(candidates: HTMLCanvasElement[]): void {
    if (candidates.length === 0) return
    const inUse = new Set<HTMLCanvasElement>()
    for (const layer of this.layers) for (const tile of layer.tiles.values()) inUse.add(tile)
    for (const entry of [...this.done, ...this.undone]) {
      for (const tile of heldTiles(entry)) inUse.add(tile)
    }
    for (const tile of new Set(candidates)) if (!inUse.has(tile)) this.recycle(tile)
  }

  dispose(): void {
    const all = [
      ...this.layers.flatMap((l) => [...l.tiles.values()]),
      ...[...this.done, ...this.undone].flatMap(heldTiles),
      ...this.pool,
    ]
    for (const tile of new Set(all)) {
      tile.width = 0
      tile.height = 0
    }
    this.pool = []
    this.done = []
    this.undone = []
    for (const layer of this.layers) layer.tiles = new Map()
  }

  // --- Output --------------------------------------------------------------

  /** Draw every visible layer at document resolution. */
  flatten(target: CanvasRenderingContext2D, background: string | null): void {
    if (background) {
      target.fillStyle = background
      target.fillRect(0, 0, this.width, this.height)
    }
    for (const layer of this.layers) {
      if (!layer.visible) continue
      target.globalAlpha = layer.opacity
      for (const [key, tile] of layer.tiles) {
        target.drawImage(tile, tileCol(key) * this.tileSize, tileRow(key) * this.tileSize)
      }
    }
    target.globalAlpha = 1
  }

  tileRangeIn(rect: Rect): { c0: number; c1: number; r0: number; r1: number } {
    return {
      c0: Math.max(0, Math.floor(rect.x / this.tileSize)),
      c1: Math.min(this.cols - 1, Math.floor((rect.x + rect.w) / this.tileSize)),
      r0: Math.max(0, Math.floor(rect.y / this.tileSize)),
      r1: Math.min(this.rows - 1, Math.floor((rect.y + rect.h) / this.tileSize)),
    }
  }

  /** Add an empty layer with no undo step. Only valid before any edit is recorded. */
  loadLayer(name: string): LabLayer {
    if (this.canUndo || this.canRedo) throw new Error('loadLayer requires an empty history')
    const layer = this.newLayer(name)
    this.layers = [...this.layers, layer]
    this.activeLayerId = layer.id
    return layer
  }
}

function restoreTiles(layer: LabLayer, snapshot: TileSnapshot): void {
  for (const [key, tile] of snapshot) {
    if (tile) layer.tiles.set(key, tile)
    else layer.tiles.delete(key)
  }
}

function heldTiles(entry: HistoryEntry): HTMLCanvasElement[] {
  if (entry.kind === 'clear') return entry.tiles ? [...entry.tiles.values()] : []
  if (entry.kind === 'layers') {
    return [...new Set([...entry.before, ...entry.after])].flatMap((l) => [...l.tiles.values()])
  }
  return [...(entry.before?.values() ?? []), ...(entry.after?.values() ?? [])].filter(
    (t): t is HTMLCanvasElement => t !== undefined,
  )
}
