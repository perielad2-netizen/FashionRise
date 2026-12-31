import { BrushPainter } from './brushPainter'
import type { FabricLibrary } from './fabricLibrary'
import { recordActivity } from './interruptions'
import { LayerCompositor } from './layerCompositor'
import { marksForRecord } from './strokeBuilder'
import { marksBounds, tileCol, tileKey, tileRow, type Marks } from './strokeRaster'
import { shapeBounds } from './shapeModel'
import { countStrokes, runToEnd, runFor, TilePainter, tilesIn, type TileMap } from './tilePainter'
import {
  createDomCanvas,
  context2d,
  createId,
  freeCanvas,
  resetContext,
  type BlendMode,
  type CanvasFactory,
  type GarmentRegion,
  type LayerFill,
  type LayerItem,
  type Rect,
  unionRect,
  type StrokeRecord,
  type StrokeStyle,
} from './types'

export type { TileMap } from './tilePainter'

export const DEFAULT_TILE_SIZE = 256
export const MAX_LAYERS = 24
export const MAX_DOCUMENT_EDGE = 8192
const DEFAULT_HISTORY_BYTES = 64 * 1024 * 1024
/**
 * Past this, phones start failing canvas allocations, sometimes without an error.
 * The real ceiling differs per device and has to be confirmed on hardware.
 */
const DEFAULT_LAYER_BYTES = 384 * 1024 * 1024
/** Above this, layers that are not being drawn on keep half-size tiles where that is not visible. */
export const COMFORTABLE_LAYER_BYTES = 120 * 1024 * 1024
const MAX_HISTORY_STEPS = 200
const MEMORY_LIMIT = 'This artwork has reached the memory limit. Delete a layer to continue.'
/** A slider drag is one undo step. */
const DRAG_PAUSE_MS = 900
/** Merging is checked on a copy of about this many pixels. */
const MERGE_CHECK_PIXELS = 700_000
/** Out of 255. Less is rounding and cannot be seen. */
const VISIBLE_DIFFERENCE = 5
/**
 * Half-covered pixels along an edge always blend a little differently after a merge.
 * Areas are more than two pixels wide, and get almost no tolerance.
 */
const TOLERATED_EDGES = 0.0015
const TOLERATED_AREA = 0.0001
/** Out of 255. Fainter paint is not what a tap meant. */
const PAINTED = 60

export type LayerProperties = {
  name: string
  visible: boolean
  locked: boolean
  opacity: number
  blend: BlendMode
  /** Shown only where the nearest unclipped layer below has pixels. */
  clipped: boolean
  /** The garment this layer belongs to. Paint on it stays inside that garment. */
  regionId: string | null
  /** Set on layers that show a colour or fabric. They hold no strokes. */
  fill: LayerFill | null
}

export type LabLayer = LayerProperties & {
  readonly id: string
  items: LayerItem[]
  tiles: TileMap
  /** Pixels were dropped to save memory; rebuild from items before showing. */
  stale: boolean
}

/** The colour of a new garment, below the lines or directly above a painted layer. */
export type NewFill = { fill: LayerFill; above: LabLayer | null }

/** A picture behind the artwork. It never becomes part of a layer. */
export type Reference = {
  source: { kind: 'croquis'; id: string } | { kind: 'import'; assetId: string; name: string }
  image: CanvasImageSource
  /** Where it lies on the page. */
  rect: Rect
  opacity: number
  visible: boolean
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

type ClearEntry = {
  kind: 'clear'
  layer: LabLayer
  items: LayerItem[]
  tiles: TileMap | null
}

type PropertyEntry = {
  kind: 'properties'
  layer: LabLayer
  before: Partial<LayerProperties>
  after: Partial<LayerProperties>
  at: number
}

type LayersEntry = {
  kind: 'layers'
  layer: null
  before: LabLayer[]
  after: LabLayer[]
  activeBefore: string
  activeAfter: string
  regionsBefore: GarmentRegion[]
  regionsAfter: GarmentRegion[]
}

type ItemsEntry = {
  kind: 'items'
  layer: LabLayer
  beforeItems: LayerItem[]
  afterItems: LayerItem[]
  keys: number[]
  before: TileSnapshot | null
  after: TileSnapshot | null
}

type HistoryEntry = StrokeEntry | ClearEntry | PropertyEntry | LayersEntry | ItemsEntry

export type DocumentOptions = {
  width: number
  height: number
  tileSize?: number
  historyBytes?: number
  layerBytes?: number
  createCanvas?: CanvasFactory
  /** Shared by documents of one session, so brush textures are built once. */
  painter?: BrushPainter
}

/** What the renderer must repaint after a document change. */
export type DocumentChange = { rect: Rect | null; structural: boolean }

export type LayerData = LayerProperties & { id: string; items: LayerItem[] }

const NEW_LAYER: Omit<LayerProperties, 'name'> = {
  visible: true,
  locked: false,
  opacity: 1,
  blend: 'normal',
  clipped: false,
  regionId: null,
  fill: null,
}

/** A garment that is still being shaped. It is shown, but not saved or exported. */
export type Draft = { layers: LabLayer[]; regions: GarmentRegion[]; focus: LabLayer }

/** One drawing: a stack of layers with their history. */
export class ArtworkDocument {
  readonly width: number
  readonly height: number
  readonly tileSize: number
  readonly cols: number
  readonly rows: number
  layers: LabLayer[]
  activeLayerId: string
  /** Replaced as a whole, never changed in place. */
  regions: GarmentRegion[] = []
  draft: Draft | null = null
  /** A layer whose look is being adjusted, which may not be the one that is drawn on. */
  focusId: string | null = null
  reference: Reference | null = null
  /** Grows with every change that would have to be saved. */
  revision = 0

  private readonly historyBytes: number
  private readonly layerBytes: number
  private readonly tiles: TilePainter
  private readonly ownPainter: BrushPainter | null
  private readonly createCanvas: CanvasFactory
  private done: HistoryEntry[] = []
  private undone: HistoryEntry[] = []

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
    this.historyBytes = options.historyBytes ?? DEFAULT_HISTORY_BYTES
    this.layerBytes = options.layerBytes ?? DEFAULT_LAYER_BYTES
    const createCanvas = options.createCanvas ?? createDomCanvas
    this.createCanvas = createCanvas
    this.ownPainter = options.painter ? null : new BrushPainter(createCanvas)
    this.tiles = new TilePainter(this, options.painter ?? this.ownPainter!, createCanvas)
    const first = newLayer('Layer 1')
    this.layers = [first]
    this.activeLayerId = first.id
  }

  get activeLayer(): LabLayer {
    return this.layers.find((l) => l.id === this.activeLayerId) ?? this.layers[0]!
  }

  layer(id: string): LabLayer | undefined {
    return this.layers.find((l) => l.id === id)
  }

  /** What the screen shows, with a garment that is still being shaped. */
  get shownLayers(): LabLayer[] {
    return this.draft?.layers ?? this.layers
  }

  /** The layer that changes most often now, so its neighbours can be cached. */
  get focusLayer(): LabLayer {
    return this.draft?.focus ?? this.layer(this.focusId ?? '') ?? this.activeLayer
  }

  region(id: string | null): GarmentRegion | undefined {
    return this.regions.find((r) => r.id === id)
  }

  /** The outline a layer is limited to, as shown now. */
  shownRegion(id: string): GarmentRegion | undefined {
    return (this.draft?.regions ?? this.regions).find((r) => r.id === id)
  }

  get canUndo(): boolean {
    return this.done.length > 0
  }

  get canRedo(): boolean {
    return this.undone.length > 0
  }

  get canUndoLayer(): boolean {
    return this.done.some((e) => e.layer === this.activeLayer)
  }

  get canRedoLayer(): boolean {
    return this.undone.some((e) => e.layer === this.activeLayer)
  }

  get strokeCount(): number {
    return this.layers.reduce((sum, l) => sum + countStrokes(l.items), 0)
  }

  // --- Strokes -------------------------------------------------------------

  commitStroke(style: StrokeStyle, samples: number[], marks: Marks): DocumentChange {
    const layer = this.activeLayer
    const { brush, color, size, opacity, hardness, flow, smoothing, string } = style
    const record: StrokeRecord = {
      kind: 'stroke',
      id: createId('s'),
      ...{ brush, color, size, opacity, hardness, flow, smoothing, string },
      points: Float32Array.from(samples),
    }
    // Same precision as a rebuild from the record, so both give identical pixels.
    const { before, after, keys } = this.paintStroke(layer, record, Float32Array.from(marks))
    if (keys.length === 0) return { rect: null, structural: false }
    // A new list, so an earlier undo step that held the old list stays unchanged.
    layer.items = [...layer.items, record]
    this.record({ kind: 'stroke', layer, record, keys, before, after })
    return { rect: marksBounds(style, marks), structural: false }
  }

  /**
   * Replace a layer's items and rebuild only the tiles that changed.
   * One call is one undo step. Shapes stay vectors; tiles are rebuilt from them.
   */
  replaceItems(layerId: string, items: LayerItem[], dirty: Rect | null): boolean {
    const layer = this.layer(layerId)
    if (!layer || layer.locked || layer.fill || !dirty) return false
    this.sharpen(layer)
    const keys = tilesIn(this, dirty)
    if (keys.length === 0 && items === layer.items) return false
    const beforeItems = layer.items.slice()
    const next = items.slice()
    const before: TileSnapshot = new Map()
    const after: TileSnapshot = new Map()
    const shared = new Set(this.layers.filter((l) => l !== layer).flatMap((l) => [...l.tiles.values()]))
    let available = Math.floor((this.layerBytes - this.layerByteSize()) / this.tiles.tileBytes)
    try {
      const only = new Set(keys)
      const fresh = runToEnd(this.tiles.rebuild(next, only))
      for (const key of keys) {
        const old = layer.tiles.get(key)
        const tile = fresh.get(key)
        if (tile && (!old || shared.has(old)) && (available -= 1) < 0) throw new Error(MEMORY_LIMIT)
        before.set(key, old)
        after.set(key, tile)
      }
      for (const tile of fresh.values()) {
        if (![...after.values()].includes(tile)) this.tiles.recycle(tile)
      }
    } catch (error) {
      for (const tile of after.values()) if (tile) this.tiles.recycle(tile)
      throw error
    }
    restoreTiles(layer, after)
    layer.items = next
    this.record({ kind: 'items', layer, beforeItems, afterItems: next, keys, before, after })
    return true
  }

  /** Show items without an undo step, so a drag can follow the finger. */
  previewItems(layerId: string, items: LayerItem[], dirty: Rect | null, keep?: TileMap): boolean {
    const layer = this.layer(layerId)
    if (!layer || layer.locked || layer.fill || !dirty) return false
    this.sharpen(layer)
    const keys = tilesIn(this, dirty)
    const shared = new Set(this.layers.filter((l) => l !== layer).flatMap((l) => [...l.tiles.values()]))
    let available = Math.floor((this.layerBytes - this.layerByteSize()) / this.tiles.tileBytes)
    const fresh = runToEnd(this.tiles.rebuild(items, new Set(keys)))
    const next: TileSnapshot = new Map()
    try {
      for (const key of keys) {
        const old = layer.tiles.get(key)
        const tile = fresh.get(key)
        if (tile && (!old || shared.has(old)) && (available -= 1) < 0) throw new Error(MEMORY_LIMIT)
        next.set(key, tile)
      }
    } catch (error) {
      for (const tile of fresh.values()) this.tiles.recycle(tile)
      throw error
    }
    for (const tile of fresh.values()) {
      if (![...next.values()].includes(tile)) this.tiles.recycle(tile)
    }
    const kept = new Set(keep?.values() ?? [])
    const dropped = keys
      .map((key) => layer.tiles.get(key))
      .filter((tile): tile is HTMLCanvasElement => !!tile && !kept.has(tile))
    restoreTiles(layer, next)
    layer.items = items
    this.releaseTiles(dropped)
    this.revision += 1
    return true
  }

  /** Put a layer back to the tiles it had before a preview. */
  restorePreview(layerId: string, items: LayerItem[], tiles: TileMap): void {
    const layer = this.layer(layerId)
    if (!layer) return
    const dropped = [...layer.tiles.values()].filter((tile) => ![...tiles.values()].includes(tile))
    layer.tiles = new Map(tiles)
    layer.items = items
    this.releaseTiles(dropped)
    this.revision += 1
  }

  /** Turn the preview now on screen into one undo step. */
  commitPreview(layerId: string, beforeItems: LayerItem[], beforeTiles: TileMap, dirty: Rect | null): boolean {
    const layer = this.layer(layerId)
    if (!layer || !dirty) return false
    const keys = tilesIn(this, dirty)
    const before: TileSnapshot = new Map(keys.map((key) => [key, beforeTiles.get(key)]))
    const after: TileSnapshot = new Map(keys.map((key) => [key, layer.tiles.get(key)]))
    const afterItems = layer.items.slice()
    layer.items = afterItems
    this.record({
      kind: 'items',
      layer,
      beforeItems: beforeItems.slice(),
      afterItems,
      keys,
      before,
      after,
    })
    return true
  }

  /** Bulk-load strokes with no undo steps. Only valid before any edit is recorded. */
  loadStrokes(layer: LabLayer, records: StrokeRecord[]): void {
    if (this.canUndo || this.canRedo) throw new Error('loadStrokes requires an empty history')
    for (const record of records) {
      const marks = marksForRecord(record)
      for (const [key, indexes] of this.tiles.buckets(record, marks)) {
        let tile = layer.tiles.get(key)
        if (!tile && record.brush === 'eraser') continue
        if (!tile) {
          if (this.layerByteSize() + this.tiles.tileBytes > this.layerBytes) throw new Error(MEMORY_LIMIT)
          layer.tiles.set(key, (tile = this.tiles.acquire()))
        }
        // No history step holds these tiles yet, so they need no copy.
        this.tiles.paintStroke(tile, key, record, marks, indexes)
      }
      layer.items = [...layer.items, record]
    }
    this.revision += 1
  }

  /** All or nothing: if memory runs out, the layer keeps exactly what it had. */
  private paintStroke(
    layer: LabLayer,
    record: StrokeRecord,
    marks: Marks,
  ): { before: TileSnapshot; after: TileSnapshot; keys: number[] } {
    const buckets = this.tiles.buckets(record, marks)
    this.sharpen(layer, [...buckets.keys()])
    const before: TileSnapshot = new Map()
    const after: TileSnapshot = new Map()
    // A tile shared with a duplicate stays in memory, so its replacement counts as new.
    const shared = new Set(this.layers.filter((l) => l !== layer).flatMap((l) => [...l.tiles.values()]))
    let available = Math.floor((this.layerBytes - this.layerByteSize()) / this.tiles.tileBytes)
    try {
      for (const [key, indexes] of buckets) {
        const old = layer.tiles.get(key)
        if (!old && record.brush === 'eraser') continue
        if ((!old || shared.has(old)) && (available -= 1) < 0) {
          throw new Error(MEMORY_LIMIT)
        }
        const tile = this.tiles.acquire(old)
        after.set(key, tile)
        before.set(key, old)
        this.tiles.paintStroke(tile, key, record, marks, indexes)
      }
    } catch (error) {
      for (const tile of after.values()) if (tile) this.tiles.recycle(tile)
      throw error
    }
    restoreTiles(layer, after)
    return { before, after, keys: [...after.keys()] }
  }

  // --- Rebuilding and detail -----------------------------------------------

  private rebuildLayer(layer: LabLayer, items = layer.items): void {
    layer.tiles = runToEnd(this.tiles.rebuild(items))
    layer.stale = false
  }

  private rebuildTiles(layer: LabLayer, keys: number[], items = layer.items): void {
    const only = new Set(keys)
    const fresh = runToEnd(this.tiles.rebuild(items, only))
    restoreTiles(layer, new Map(keys.map((key) => [key, fresh.get(key)])))
  }

  private isReduced(tile: HTMLCanvasElement | undefined): boolean {
    return tile !== undefined && tile.width < this.tileSize
  }

  /** Give the listed tiles full detail now, because they are about to be painted on. */
  private sharpen(layer: LabLayer, keys: Iterable<number> = layer.tiles.keys()): void {
    if (layer.stale) this.rebuildLayer(layer)
    const reduced = [...keys].filter((key) => this.isReduced(layer.tiles.get(key)))
    if (reduced.length === 0) return
    const old = reduced.map((key) => layer.tiles.get(key)!)
    this.rebuildTiles(layer, reduced)
    this.releaseTiles(old)
  }

  /** Full detail in one part of the page, for export. */
  sharpenArea(area: Rect): void {
    const keys = tilesIn(this, area)
    for (const layer of this.layers) if (layer.visible) this.sharpen(layer, keys)
  }

  /**
   * Save memory on layers that are not being drawn on. Tiles inside `sharp` keep
   * full detail because their loss would show. Returns whether anything changed.
   */
  reduceDetail(sharp: Rect | null, limit: number, maxTiles: number): boolean {
    let excess = this.layerByteSize() - limit
    const keep = new Set(sharp ? tilesIn(this, sharp) : [])
    const old: HTMLCanvasElement[] = []
    for (const layer of this.layers) {
      if (layer === this.activeLayer) continue
      for (const [key, tile] of layer.tiles) {
        if (excess <= 0 || old.length >= maxTiles) break
        if (this.isReduced(tile)) continue
        // Duplicates share tiles, and keep sharing the smaller one.
        const holders = this.layers.filter((l) => l.tiles.get(key) === tile)
        if (holders.includes(this.activeLayer)) continue
        if (keep.has(key) && holders.some((l) => l.visible)) continue
        const half = this.tiles.halved(tile)
        for (const holder of holders) holder.tiles.set(key, half)
        old.push(tile)
        excess -= byteSize(tile) - byteSize(half)
      }
    }
    if (old.length === 0) return false
    this.releaseTiles(old)
    // Undo may still hold the full tiles, which now count against its own budget.
    this.enforceHistoryBudget()
    return true
  }

  /** Tiles that need full detail back: everything being drawn on, and what is seen close up. */
  private missingDetail(sharp: Rect | null): { layer: LabLayer; keys: number[] } | null {
    const seen = sharp ? tilesIn(this, sharp) : []
    for (const layer of [this.activeLayer, ...this.layers]) {
      if (layer.stale) continue
      const wanted = layer === this.activeLayer ? layer.tiles.keys() : layer.visible ? seen : []
      const keys = [...wanted].filter((key) => this.isReduced(layer.tiles.get(key)))
      if (keys.length > 0) return { layer, keys }
    }
    return null
  }

  /** Restores missing detail a little at a time. The final value says whether tiles changed. */
  *restoreDetail(sharp: Rect | null): Generator<void, boolean> {
    const missing = this.missingDetail(sharp)
    if (!missing) return false
    const { layer, keys } = missing
    const { items } = layer
    const count = items.length
    const fresh = yield* this.tiles.rebuild(items, new Set(keys))
    if (layer.items !== items || items.length !== count) {
      // The layer was edited meanwhile, so these pixels are out of date.
      for (const tile of fresh.values()) this.tiles.recycle(tile)
      return false
    }
    for (const [key, tile] of fresh) {
      const old = layer.tiles.get(key)
      if (this.isReduced(old)) {
        layer.tiles.set(key, tile)
        this.releaseTiles([old!])
      } else this.tiles.recycle(tile)
    }
    return true
  }

  /** Free every pixel; `restorePixels` brings them back from vectors. */
  dropPixels(): void {
    const old = this.layers.flatMap((l) => [...l.tiles.values()])
    for (const layer of this.layers) {
      layer.tiles = new Map()
      layer.stale = true
    }
    // After the layers, so tiles that history shared with them go too.
    this.dropHistoryPixels()
    this.releaseTiles(old)
    this.tiles.dispose()
  }

  /** Rebuild dropped layers in slices, so the page stays responsive. */
  async restorePixels(sliceMs = 24): Promise<void> {
    const startedAt = performance.now()
    const stale = this.layers.some((l) => l.stale)
    for (const layer of this.layers) {
      if (!layer.stale) continue
      const steps = this.tiles.rebuild(layer.items)
      let result = runFor(steps, sliceMs)
      this.finishGraphics()
      while (!result) {
        await new Promise((resolve) => setTimeout(resolve, 0))
        result = runFor(steps, sliceMs)
        this.finishGraphics()
      }
      layer.tiles = result.value
      layer.stale = false
      if (layer !== this.activeLayer) this.reduceDetail(null, COMFORTABLE_LAYER_BYTES, Infinity)
    }
    if (stale) recordActivity('opening artwork', startedAt)
  }

  /** Wait for painted tiles now, so the next stroke does not have to. */
  finishGraphics(): void {
    this.tiles.queue.finish()
  }

  // --- Layers --------------------------------------------------------------

  addLayer(name = this.nextLayerName()): LabLayer | null {
    if (this.layers.length >= MAX_LAYERS) return null
    const layer = newLayer(name)
    // Between a layer and those clipped to it, a new one joins them. Otherwise they would
    // be clipped to the new, empty layer and disappear.
    layer.clipped = this.isClipping(this.layers.indexOf(this.activeLayer) + 1)
    this.insertAbove(this.activeLayer, layer)
    return layer
  }

  /** The copy shares strokes and pixels with the original until either is edited. */
  duplicateLayer(id: string): LabLayer | null {
    const source = this.layer(id)
    if (!source || this.layers.length >= MAX_LAYERS) return null
    const copy: LabLayer = {
      ...source,
      id: createId('layer'),
      name: `${source.name} copy`,
      locked: false,
      items: [...source.items],
      tiles: new Map(source.tiles),
    }
    this.insertAbove(source, copy)
    return copy
  }

  private insertAbove(below: LabLayer, layer: LabLayer): void {
    const at = this.layers.indexOf(below) + 1
    this.applyLayers([...this.layers.slice(0, at), layer, ...this.layers.slice(at)], layer.id)
  }

  private nextLayerName(): string {
    const used = this.layers.map((l) => Number(/^Layer (\d+)$/.exec(l.name)?.[1] ?? 0))
    return `Layer ${Math.max(0, ...used) + 1}`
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

  /** Why the layer cannot be merged down, or null if it can. */
  mergeProblem(id: string): string | null {
    const index = this.layers.findIndex((l) => l.id === id)
    const upper = this.layers[index]
    const lower = this.layers[index - 1]
    if (!upper || !lower) return 'There is no layer below to merge into.'
    if (upper.fill || lower.fill) return 'Garment colors stay on their own layer, so they remain editable.'
    if (upper.regionId !== lower.regionId) {
      return 'One of these layers is limited to a garment. Merging would lose that.'
    }
    if (!upper.visible || !lower.visible) return 'Show both layers before merging them.'
    if (upper.locked || lower.locked) return 'Unlock both layers before merging them.'
    if (this.isClipping(index - 1) && !upper.clipped) {
      return 'The layer below is clipped. Release it before merging.'
    }
    if (!upper.clipped && this.isClipping(index + 1)) {
      return 'Another layer is clipped to this one. Merge that one first.'
    }
    if (lower.blend !== 'normal' && lower.blend !== upper.blend) {
      return 'The layer below blends with the page. Set it to Normal before merging.'
    }
    return null
  }

  /** The bottom layer has nothing to be clipped to, whatever its setting says. */
  private isClipping(index: number): boolean {
    return index > 0 && this.layers[index]?.clipped === true
  }

  /**
   * The upper layer becomes a group inside the lower one, so every stroke stays editable.
   * Refused when the picture would not look the same afterwards.
   */
  mergeDown(id: string, fabrics: FabricLibrary | null = null): 'merged' | 'would change' | 'refused' {
    if (this.mergeProblem(id)) return 'refused'
    const index = this.layers.findIndex((l) => l.id === id)
    const upper = this.layers[index]!
    const lower = this.layers[index - 1]!
    this.sharpen(upper)
    this.sharpen(lower)
    const group = {
      kind: 'group' as const,
      id: createId('g'),
      items: [...upper.items],
      opacity: upper.opacity,
      blend: upper.blend,
      // Two layers clipped to the same base simply stack on each other.
      clipped: upper.clipped && !this.isClipping(index - 1),
    }
    const merged: LabLayer = { ...lower, id: createId('layer'), items: [], tiles: new Map() }
    if (lower.opacity === 1) {
      merged.items = [...lower.items]
      for (const [key, tile] of lower.tiles) merged.tiles.set(key, this.tiles.acquire(tile))
    } else {
      const base = {
        kind: 'group' as const,
        id: createId('g'),
        items: [...lower.items],
        opacity: lower.opacity,
        blend: 'normal' as const,
        clipped: false,
      }
      merged.items = [base]
      merged.opacity = 1
      for (const [key, tile] of lower.tiles) {
        const target = this.tiles.acquire()
        this.tiles.composeGroup(target, tile, base)
        merged.tiles.set(key, target)
      }
    }
    if (group.items.length > 0) merged.items.push(group)
    for (const [key, tile] of upper.tiles) {
      let target = merged.tiles.get(key)
      if (!target && !group.clipped) merged.tiles.set(key, (target = this.tiles.acquire()))
      if (target) this.tiles.composeGroup(target, tile, group)
    }
    const next = [...this.layers]
    next.splice(index - 1, 2, merged)
    // Multiply and Screen see only what is in their own layer after a merge, and no longer
    // the page and the layers further down.
    if ([upper, lower].some((l) => l.blend !== 'normal') && !this.looksSame(next, fabrics)) {
      this.releaseTiles([...merged.tiles.values()])
      return 'would change'
    }
    const active = [upper.id, lower.id].includes(this.activeLayerId) ? merged.id : this.activeLayerId
    this.applyLayers(next, active)
    return 'merged'
  }

  /** Whether another stack of layers gives the same picture, over the croquis as well. */
  private looksSame(other: LabLayer[], fabrics: FabricLibrary | null): boolean {
    const scale = Math.min(1, Math.sqrt(MERGE_CHECK_PIXELS / (this.width * this.height)))
    const width = Math.max(1, Math.round(this.width * scale))
    const height = Math.max(1, Math.round(this.height * scale))
    const compositor = new LayerCompositor(this.createCanvas, fabrics)
    const picture = (layers: LabLayer[]) => {
      const canvas = this.createCanvas(width, height)
      const ctx = context2d(canvas)
      resetContext(ctx)
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, width, height)
      const { reference } = this
      // Counts even while hidden, because it can be shown again after the merge.
      if (reference) {
        const { x, y, w, h } = reference.rect
        ctx.globalAlpha = reference.opacity
        ctx.drawImage(reference.image, x * scale, y * scale, w * scale, h * scale)
        ctx.globalAlpha = 1
      }
      compositor.draw(ctx, this, { scale, tx: 0, ty: 0 }, layers, { x: 0, y: 0, w: width, h: height })
      const { data } = ctx.getImageData(0, 0, width, height)
      freeCanvas(canvas)
      return data
    }
    const before = picture(this.layers)
    const after = picture(other)
    compositor.dispose()
    const differs = new Uint8Array(width * height)
    let edges = 0
    let area = 0
    for (let i = 0; i < before.length; i += 4) {
      const worst = Math.max(
        Math.abs(before[i]! - after[i]!),
        Math.abs(before[i + 1]! - after[i + 1]!),
        Math.abs(before[i + 2]! - after[i + 2]!),
      )
      if (worst <= VISIBLE_DIFFERENCE) continue
      const p = i / 4
      differs[p] = 1
      edges += 1
      if (p > width && p % width > 0 && differs[p - 1] && differs[p - width] && differs[p - width - 1]) area += 1
    }
    return edges <= differs.length * TOLERATED_EDGES && area <= differs.length * TOLERATED_AREA
  }

  // --- Garments ------------------------------------------------------------

  /** Show a garment without changing the drawing. Null hides it again. */
  showDraft(region: GarmentRegion | null, layer: NewFill | null = null): void {
    if (!region) {
      this.draft = null
      return
    }
    const known = this.region(region.id)
    const regions = known ? this.regions.map((r) => (r === known ? region : r)) : [...this.regions, region]
    const existing = this.fillLayer(region.id)
    if (existing || !layer) {
      this.draft = { layers: this.layers, regions, focus: existing ?? this.activeLayer }
      return
    }
    const focus: LabLayer = { ...newLayer(region.name), regionId: region.id, fill: layer.fill }
    // Being clipped means nothing at the bottom, but would once the garment is below.
    this.layers[0]!.clipped = false
    const layers = [...this.layers]
    layers.splice(this.fillPosition(layer.above), 0, focus)
    this.draft = { layers, regions, focus }
  }

  /** Make the garment shown now part of the drawing, as one undo step. */
  keepDraft(): boolean {
    const { draft } = this
    if (!draft || draft.layers.length > MAX_LAYERS) return false
    this.draft = null
    this.applyLayers(draft.layers, this.activeLayerId, draft.regions)
    return true
  }

  /** The topmost visible layer with paint at a point. */
  paintedLayerAt({ x, y }: { x: number; y: number }): LabLayer | null {
    const { tileSize } = this
    const probe = this.createCanvas(1, 1)
    const ctx = context2d(probe)
    const [col, row] = [Math.floor(x / tileSize), Math.floor(y / tileSize)]
    const isPainted = (layer: LabLayer) => {
      const tile = layer.tiles.get(tileKey(col, row))
      if (!tile) return false
      const pixel = tile.width / tileSize
      ctx.clearRect(0, 0, 1, 1)
      // Read from a copy, because reading a tile itself would slow it down for good.
      ctx.drawImage(tile, Math.floor((x - col * tileSize) * pixel), Math.floor((y - row * tileSize) * pixel), 1, 1, 0, 0, 1, 1)
      return ctx.getImageData(0, 0, 1, 1).data[3]! > PAINTED
    }
    const found = [...this.layers].reverse().find((l) => l.visible && !l.fill && isPainted(l))
    freeCanvas(probe)
    return found ?? null
  }

  /** Below the lines, or just above a painted area that gets a new colour. */
  private fillPosition(above: LabLayer | null): number {
    if (above) {
      let at = this.layers.indexOf(above) + 1
      while (this.isClipping(at)) at += 1
      return at
    }
    const lines = this.layers.findIndex((l, i) => !l.fill && !l.regionId && !this.isClipping(i))
    return lines < 0 ? this.layers.length : lines
  }

  /** The layer that colours a garment: the active one if it does, or else the topmost. */
  fillLayer(regionId: string): LabLayer | undefined {
    const fills = this.layers.filter((l) => l.fill && l.regionId === regionId)
    return fills.find((l) => l.id === this.activeLayerId) ?? fills.at(-1)
  }

  updateRegion(id: string, patch: Partial<Omit<GarmentRegion, 'id'>>): boolean {
    const region = this.region(id)
    if (!region) return false
    const next = this.regions.map((r) => (r === region ? { ...r, ...patch } : r))
    const layers =
      patch.name === undefined
        ? this.layers
        : this.layers.map((l) => (l.regionId === id && l.fill ? { ...l, name: patch.name! } : l))
    this.applyLayers(layers, this.activeLayerId, next)
    return true
  }

  /** Removes the garment with its colour. Paint inside it stays, no longer limited to it. */
  deleteRegion(id: string): boolean {
    if (!this.region(id)) return false
    const layers = this.layers
      .filter((l) => !(l.fill && l.regionId === id))
      .map((l) =>
        // A copy of its own, because the original must stay as it was for undo.
        l.regionId === id ? { ...l, regionId: null, items: [...l.items], tiles: new Map(l.tiles) } : l,
      )
    if (layers.length === 0) layers.push(newLayer('Layer 1'))
    const active = layers.some((l) => l.id === this.activeLayerId) ? this.activeLayerId : layers.at(-1)!.id
    this.applyLayers(layers, active, this.regions.filter((r) => r.id !== id))
    return true
  }

  /** The layer for painting inside a garment, above its colour. Null at the layer limit. */
  paintInside(regionId: string): LabLayer | null {
    const existing = this.layers.filter((l) => l.regionId === regionId && !l.fill && !l.locked && l.visible).at(-1)
    if (existing) {
      this.activeLayerId = existing.id
      return existing
    }
    const region = this.region(regionId)
    if (!region || this.layers.length >= MAX_LAYERS) return null
    const fill = this.fillLayer(regionId)
    const layer: LabLayer = { ...newLayer(`${region.name} paint`), regionId }
    const at = fill ? this.layers.indexOf(fill) + 1 : this.fillPosition(null)
    layer.clipped = this.isClipping(at)
    this.applyLayers([...this.layers.slice(0, at), layer, ...this.layers.slice(at)], layer.id)
    return layer
  }

  clearLayer(id: string): boolean {
    const layer = this.layer(id)
    if (!layer || layer.items.length === 0) return false
    this.record({ kind: 'clear', layer, items: layer.items.slice(), tiles: layer.stale ? null : layer.tiles })
    layer.items = []
    layer.tiles = new Map()
    layer.stale = false
    return true
  }

  /** Showing, hiding and locking are viewing aids, so they add no undo step. */
  updateLayer(id: string, patch: Partial<LayerProperties>): boolean {
    const layer = this.layer(id)
    if (!layer) return false
    const keys = (Object.keys(patch) as (keyof LayerProperties)[]).filter((k) => !isSame(patch[k], layer[k]))
    if (keys.length === 0) return false
    const before = Object.fromEntries(keys.map((k) => [k, layer[k]])) as Partial<LayerProperties>
    const after = Object.fromEntries(keys.map((k) => [k, patch[k]])) as Partial<LayerProperties>
    Object.assign(layer, after)
    this.revision += 1
    if (keys.every((k) => k === 'visible' || k === 'locked')) return true

    const at = performance.now()
    const last = this.done.at(-1)
    const dragged = draggedValue(before, after)
    if (
      last?.kind === 'properties' &&
      last.layer === layer &&
      dragged !== null &&
      dragged === draggedValue(last.before, last.after) &&
      at - last.at < DRAG_PAUSE_MS &&
      !this.undone.some((e) => !e.layer || e.layer === layer)
    ) {
      last.after = after
      last.at = at
      return true
    }
    this.record({ kind: 'properties', layer, before, after, at })
    return true
  }

  private applyLayers(next: LabLayer[], activeAfter: string, regions = this.regions): void {
    this.record({
      kind: 'layers',
      layer: null,
      before: this.layers,
      after: next,
      activeBefore: this.activeLayerId,
      activeAfter,
      regionsBefore: this.regions,
      regionsAfter: regions,
    })
    this.layers = next
    this.regions = regions
    this.activeLayerId = activeAfter
    this.enforceHistoryBudget()
  }

  // --- History -------------------------------------------------------------

  undo(): DocumentChange | null {
    return this.step(this.done, this.undone, this.done.length - 1, (e) => this.revert(e))
  }

  /** Undo the last change as if it had never been made. */
  takeBack(): void {
    if (this.undo()) this.undone.pop()
  }

  redo(): DocumentChange | null {
    return this.step(this.undone, this.done, this.undone.length - 1, (e) => this.reapply(e))
  }

  /**
   * Undo the last change made to the active layer, leaving newer work on other
   * layers alone. Changes to one layer never depend on another layer's.
   */
  undoLayer(): DocumentChange | null {
    const layer = this.activeLayer
    const index = this.done.map((e) => e.layer).lastIndexOf(layer)
    return this.step(this.done, this.undone, index, (e) => this.revert(e))
  }

  redoLayer(): DocumentChange | null {
    const layer = this.activeLayer
    const index = this.undone.map((e) => e.layer).lastIndexOf(layer)
    return this.step(this.undone, this.done, index, (e) => this.reapply(e))
  }

  private step(
    from: HistoryEntry[],
    to: HistoryEntry[],
    index: number,
    apply: (entry: HistoryEntry) => DocumentChange,
  ): DocumentChange | null {
    const entry = from[index]
    if (!entry) return null
    this.draft = null
    // Rebuilt tiles belong to no history step, so whatever replaces them must free them.
    const previous = entry.layer ? [...entry.layer.tiles.values()] : []
    // This can run out of memory, and then the step must not count as taken.
    const change = apply(entry)
    from.splice(index, 1)
    to.push(entry)
    this.releaseTiles(previous)
    this.enforceHistoryBudget()
    this.revision += 1
    return change
  }

  private revert(entry: HistoryEntry): DocumentChange {
    switch (entry.kind) {
      case 'layers':
        this.restoreStale(entry.before)
        this.layers = entry.before
        this.regions = entry.regionsBefore
        this.activeLayerId = entry.activeBefore
        return { rect: null, structural: true }
      case 'properties':
        Object.assign(entry.layer, entry.before)
        return { rect: null, structural: true }
      case 'clear':
        if (entry.tiles) entry.layer.tiles = entry.tiles
        else this.rebuildLayer(entry.layer, entry.items)
        entry.layer.items = entry.items
        return { rect: null, structural: true }
      case 'stroke': {
        // A new list, so work started on the old one notices the change.
        const items = entry.layer.items.slice(0, -1)
        if (entry.before) restoreTiles(entry.layer, entry.before)
        else this.rebuildTiles(entry.layer, entry.keys, items)
        entry.layer.items = items
        return this.changeForKeys(entry)
      }
      case 'items': {
        if (entry.before) restoreTiles(entry.layer, entry.before)
        else this.rebuildTiles(entry.layer, entry.keys, entry.beforeItems)
        entry.layer.items = entry.beforeItems.slice()
        return this.changeForKeys(entry)
      }
    }
  }

  private reapply(entry: HistoryEntry): DocumentChange {
    switch (entry.kind) {
      case 'layers':
        this.restoreStale(entry.after)
        this.layers = entry.after
        this.regions = entry.regionsAfter
        this.activeLayerId = entry.activeAfter
        return { rect: null, structural: true }
      case 'properties':
        Object.assign(entry.layer, entry.after)
        return { rect: null, structural: true }
      case 'clear':
        entry.layer.items = []
        entry.layer.tiles = new Map()
        return { rect: null, structural: true }
      case 'stroke':
        if (entry.after) restoreTiles(entry.layer, entry.after)
        else this.paintStroke(entry.layer, entry.record, marksForRecord(entry.record))
        entry.layer.items = [...entry.layer.items, entry.record]
        return this.changeForKeys(entry)
      case 'items':
        if (entry.after) restoreTiles(entry.layer, entry.after)
        else this.rebuildTiles(entry.layer, entry.keys, entry.afterItems)
        entry.layer.items = entry.afterItems.slice()
        return this.changeForKeys(entry)
    }
  }

  /** The changed layer may not be the active one, whose neighbours are cached. */
  private changeForKeys(entry: StrokeEntry | ItemsEntry): DocumentChange {
    if (entry.layer !== this.activeLayer) return { rect: null, structural: true }
    const cols = entry.keys.map(tileCol)
    const rows = entry.keys.map(tileRow)
    const x = Math.min(...cols) * this.tileSize
    const y = Math.min(...rows) * this.tileSize
    return {
      rect: {
        x,
        y,
        w: (Math.max(...cols) + 1) * this.tileSize - x,
        h: (Math.max(...rows) + 1) * this.tileSize - y,
      },
      structural: false,
    }
  }

  private restoreStale(layers: LabLayer[]): void {
    for (const layer of layers) if (layer.stale) this.rebuildLayer(layer)
  }

  /** A change to one layer keeps the redo steps of the others. */
  private record(entry: HistoryEntry): void {
    const kept = entry.layer
      ? this.undone.filter((e) => e.layer && e.layer !== entry.layer && this.layers.includes(e.layer))
      : []
    const dropped = this.undone.filter((e) => !kept.includes(e))
    this.undone = kept
    this.done.push(entry)
    this.revision += 1
    if (this.done.length > MAX_HISTORY_STEPS) dropped.push(this.done.shift()!)
    this.releaseTiles(dropped.flatMap(heldTiles))
    this.enforceHistoryBudget()
  }

  /**
   * Forget pixels, oldest step first, until history fits. A tile can be shared by
   * several steps, so it only counts as freed once its last holder is gone.
   */
  private enforceHistoryBudget(limit = this.historyBytes): void {
    const live = this.liveTiles()
    const entries = [...this.done, ...this.undone]
    const holders = new Map<HTMLCanvasElement, number>()
    let bytes = 0
    const hold = (tile: HTMLCanvasElement) => {
      if (live.has(tile)) return
      const count = holders.get(tile) ?? 0
      if (count === 0) bytes += byteSize(tile)
      holders.set(tile, count + 1)
    }
    for (const entry of entries) ownTiles(entry).forEach(hold)
    for (const layer of this.detachedLayers(entries)) [...layer.tiles.values()].forEach(hold)

    const dropped: HTMLCanvasElement[] = []
    for (const entry of entries) {
      if (bytes <= limit) break
      const tiles = ownTiles(entry)
      if (entry.kind === 'stroke' || entry.kind === 'items') {
        entry.before = null
        entry.after = null
      } else if (entry.kind === 'clear') {
        entry.tiles = null
      } else if (entry.kind === 'layers') {
        for (const layer of this.detachedLayers([entry])) {
          tiles.push(...layer.tiles.values())
          layer.tiles = new Map()
          layer.stale = true
        }
      }
      for (const tile of tiles) {
        const left = (holders.get(tile) ?? 0) - 1
        if (left > 0) holders.set(tile, left)
        else if (holders.delete(tile)) bytes -= byteSize(tile)
      }
      dropped.push(...tiles)
    }
    this.releaseTiles(dropped)
  }

  /** Free all history pixels. Undo still works, by rebuilding tiles from vectors. */
  dropHistoryPixels(): void {
    this.enforceHistoryBudget(0)
  }

  private detachedLayers(entries: HistoryEntry[]): Set<LabLayer> {
    const detached = new Set<LabLayer>()
    for (const entry of entries) {
      const mentioned = entry.kind === 'layers' ? [...entry.before, ...entry.after] : [entry.layer]
      for (const layer of mentioned) if (!this.layers.includes(layer)) detached.add(layer)
    }
    return detached
  }

  private liveTiles(): Set<HTMLCanvasElement> {
    return new Set(this.layers.flatMap((l) => [...l.tiles.values()]))
  }

  /** Memory held only for undo and redo, not shared with what is on the page. */
  historyByteSize(): number {
    const live = this.liveTiles()
    const held = new Set([...this.done, ...this.undone].flatMap(heldTiles))
    let bytes = 0
    for (const tile of held) if (!live.has(tile)) bytes += byteSize(tile)
    return bytes
  }

  pooledByteSize(): number {
    return this.tiles.pooledBytes
  }

  layerByteSize(): number {
    let bytes = 0
    for (const tile of this.liveTiles()) bytes += byteSize(tile)
    return bytes
  }

  /** Recycle tiles that neither a layer nor any remaining history step still uses. */
  private releaseTiles(candidates: HTMLCanvasElement[]): void {
    if (candidates.length === 0) return
    const inUse = this.liveTiles()
    for (const entry of [...this.done, ...this.undone]) {
      for (const tile of heldTiles(entry)) inUse.add(tile)
    }
    for (const tile of new Set(candidates)) if (!inUse.has(tile)) this.tiles.recycle(tile)
  }

  dispose(): void {
    const all = [
      ...this.layers.flatMap((l) => [...l.tiles.values()]),
      ...[...this.done, ...this.undone].flatMap(heldTiles),
    ]
    for (const tile of new Set(all)) freeCanvas(tile)
    this.tiles.dispose()
    this.ownPainter?.textures.dispose()
    this.done = []
    this.undone = []
    for (const layer of this.layers) layer.tiles = new Map()
    closePicture(this.reference)
    this.reference = null
  }

  // --- Loading -------------------------------------------------------------

  /** Replace the layers with saved ones. Call `restorePixels` before showing them. */
  loadLayers(layers: LayerData[], activeLayerId: string, regions: GarmentRegion[] = []): void {
    if (this.canUndo || this.canRedo) throw new Error('loadLayers requires an empty history')
    if (layers.length === 0) throw new Error('A drawing needs at least one layer')
    this.layers = layers.map((l) => ({ ...l, items: [...l.items], tiles: new Map(), stale: true }))
    this.activeLayerId = this.layer(activeLayerId)?.id ?? this.layers.at(-1)!.id
    this.regions = regions
  }

  /** Add an empty layer with no undo step. Only valid before any edit is recorded. */
  loadLayer(name: string): LabLayer {
    if (this.canUndo || this.canRedo) throw new Error('loadLayer requires an empty history')
    const layer = newLayer(name)
    this.layers = [...this.layers, layer]
    this.activeLayerId = layer.id
    return layer
  }

  /** The reference is separate from the artwork and has no undo steps. */
  setReference(reference: Reference | null): void {
    if (this.reference?.image !== reference?.image) closePicture(this.reference)
    this.reference = reference
    this.revision += 1
  }

  /** For tests: the tiles of one layer at any scale. */
  drawLayer(ctx: CanvasRenderingContext2D, layer: LabLayer, scale: number): void {
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'medium'
    const size = this.tileSize * scale
    for (const [key, tile] of layer.tiles) {
      const x = Math.round(tileCol(key) * size)
      const y = Math.round(tileRow(key) * size)
      ctx.drawImage(
        tile,
        x,
        y,
        Math.round((tileCol(key) + 1) * size) - x,
        Math.round((tileRow(key) + 1) * size) - y,
      )
    }
  }
}

/** An imported picture can hold many megabytes until it is closed. */
function closePicture(reference: Reference | null): void {
  if (reference && 'close' in reference.image) reference.image.close()
}

function newLayer(name: string): LabLayer {
  return { id: createId('layer'), name, ...NEW_LAYER, items: [], tiles: new Map(), stale: false }
}

/** Fills are made anew for every change, even back to the same value. */
const isSame = (a: unknown, b: unknown) =>
  a === b || (typeof a === 'object' && typeof b === 'object' && JSON.stringify(a) === JSON.stringify(b))

/** Settings that change all the time while a finger moves. */
const DRAGGED = new Set(['color', 'tint', 'scale', 'angle', 'x', 'y', 'opacity'])

/** The setting a slider or a finger is moving, or null if the change is something else. */
function draggedValue(before: Partial<LayerProperties>, after: Partial<LayerProperties>): string | null {
  const changed: string[] = []
  const compare = (a: object, b: object, path: string) => {
    for (const key of Object.keys(b)) {
      const [from, to] = [a[key as never] as unknown, b[key as never] as unknown]
      if (isSame(from, to)) continue
      const isPart = (key === 'fill' || key === 'fabric') && from !== null && to !== null
      if (isPart) compare(from as object, to as object, `${path}${key}.`)
      else changed.push(path + key)
    }
  }
  compare(before, after, '')
  // A fabric takes over the colour of its garment.
  if (changed.length === 2 && changed.includes('fill.color') && changed.includes('fill.fabric.tint')) return 'fill.color'
  // Moving a fabric changes both of its coordinates.
  const names = new Set(changed.map((c) => c.split('.').at(-1)!))
  const isDrag = [...names].every((n) => DRAGGED.has(n)) && (names.size === 1 || [...names].every((n) => 'xy'.includes(n)))
  if (names.size === 0 || !isDrag) return null
  return changed[0]!.replace(/\.[xy]$/, '.position')
}

function byteSize(tile: HTMLCanvasElement): number {
  return tile.width * tile.height * 4
}

function restoreTiles(layer: LabLayer, snapshot: TileSnapshot): void {
  for (const [key, tile] of snapshot) {
    if (tile) layer.tiles.set(key, tile)
    else layer.tiles.delete(key)
  }
}

/** Tiles referenced by the step itself, not through a layer it mentions. */
function ownTiles(entry: HistoryEntry): HTMLCanvasElement[] {
  if (entry.kind === 'clear') return [...(entry.tiles?.values() ?? [])]
  if (entry.kind !== 'stroke' && entry.kind !== 'items') return []
  return [...(entry.before?.values() ?? []), ...(entry.after?.values() ?? [])].filter(
    (t): t is HTMLCanvasElement => t !== undefined,
  )
}

export function boundsOfItems(items: LayerItem[]): Rect | null {
  let area: Rect | null = null
  for (const item of items) {
    if (item.kind === 'group') area = unionRect(area, boundsOfItems(item.items))
    else if (item.kind === 'shape') area = unionRect(area, shapeBounds(item))
    else area = unionRect(area, marksBounds(item, marksForRecord(item)))
  }
  return area
}

function heldTiles(entry: HistoryEntry): HTMLCanvasElement[] {
  if (entry.kind !== 'layers') return ownTiles(entry)
  return [...new Set([...entry.before, ...entry.after])].flatMap((l) => [...l.tiles.values()])
}
