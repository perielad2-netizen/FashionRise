import type { ArtworkDocument, LayerData, LayerProperties, Reference } from '../engine/artworkDocument'
import { MAX_DOCUMENT_EDGE } from '../engine/artworkDocument'
import { isDetail } from '../engine/details'
import { BRUSHES } from '../engine/brushes'
import { readShape, saveShape, type ShapeRecord } from '../engine/shapeModel'
import { FABRIC_IDS, REPEATS, type BlendMode, type FabricId, type GarmentRegion, type LayerFill, type LayerItem, type Rect, type Repeat, type StrokeRecord } from '../engine/types'

/**
 * The saved form of a project. Strokes are stored next to this manifest under their
 * ids, so a save writes only what is new. See docs/STUDIO-LAB-PHASE-1A.md for how
 * technical flats, measurements and materials are meant to join it.
 */
export const FORMAT = 'fashionrise-studio'
/** Newest version this editor reads. */
export const FORMAT_VERSION = 5
const DETAIL_VERSION = 4
const SHAPE_VERSION = 3
/** Written for drawings without garments, so that nothing about them changes. */
const PLAIN_VERSION = 1
/** Garments without editable shapes stay on version 2. */
const GARMENT_VERSION = 2

export const SIDES = ['front', 'back'] as const
export type SideId = (typeof SIDES)[number]

export type SavedItem =
  | { type: 'stroke'; id: string; detail?: true | 'rings' }
  | ({ type: 'shape' } & Omit<ShapeRecord, 'kind'>)
  | {
      type: 'group'
      id: string
      items: SavedItem[]
      opacity: number
      blend: BlendMode
      clipped: boolean
    }

/** Garment settings are only present on layers that have them. */
export type SavedLayer = Omit<LayerProperties, 'regionId' | 'fill'> &
  Partial<Pick<LayerProperties, 'regionId' | 'fill'>> & { id: string; items: SavedItem[] }

export type SavedReference = Pick<Reference, 'source' | 'rect' | 'opacity' | 'visible'>

export type SavedSide = {
  layers: SavedLayer[]
  activeLayerId: string
  reference: SavedReference | null
  /** Garments of this side. Their ids never change, so other documents can point to them. */
  regions?: GarmentRegion[]
}

export type ProjectManifest = {
  format: typeof FORMAT
  version: number
  id: string
  name: string
  createdAt: number
  updatedAt: number
  /** Pixels of the illustration. Says nothing about physical garment size. */
  canvas: { width: number; height: number }
  activeSide: SideId
  sides: Record<SideId, SavedSide>
  /** The damaged project this one was rescued from. */
  recoveredFrom?: string
}

export type SavedStroke = Omit<StrokeRecord, 'kind'>

export class FormatError extends Error {}
/** Not damaged, so it must not be rescued into a copy. */
export class NewerFormatError extends FormatError {}

const damaged = (what: string) =>
  new FormatError(`This project could not be opened because its ${what} is damaged.`)

type Json = Record<string, unknown>

const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
const isShare = (value: unknown): value is number =>
  typeof value === 'number' && value >= 0 && value <= 1
const isBlend = (value: unknown): value is BlendMode =>
  value === 'normal' || value === 'multiply' || value === 'screen'

// --- Writing -----------------------------------------------------------------

function saveItem(item: LayerItem): SavedItem {
  if (item.kind === 'stroke') {
    const saved: SavedItem = { type: 'stroke', id: item.id }
    if (isDetail(item.brush)) saved.detail = item.brush === 'rings' ? 'rings' : true
    return saved
  }
  if (item.kind === 'shape') return saveShape(item) as SavedItem
  const { id, items, opacity, blend, clipped } = item
  return { type: 'group', id, items: items.map(saveItem), opacity, blend, clipped }
}

/** `stored` is the side as last read, whose unknown fields are kept. */
export function saveSide(doc: ArtworkDocument, stored?: SavedSide): SavedSide {
  const before = new Map(stored?.layers.map((l) => [l.id, l]))
  const { regions: _, ...known } = stored ?? {}
  return {
    ...known,
    ...(doc.regions.length > 0 && { regions: doc.regions }),
    layers: doc.layers.map(({ id, name, visible, locked, opacity, blend, clipped, regionId, fill, items }) => {
      const { regionId: _region, fill: _fill, ...rest } = before.get(id) ?? {}
      return {
        ...rest,
        ...{ id, name, visible, locked, opacity, blend, clipped },
        ...(regionId !== null && { regionId }),
        ...(fill && { fill }),
        items: items.map(saveItem),
      }
    }),
    activeLayerId: doc.activeLayer.id,
    reference: doc.reference && {
      source: doc.reference.source,
      rect: doc.reference.rect,
      opacity: doc.reference.opacity,
      visible: doc.reference.visible,
    },
  }
}

function hasItem(side: SavedSide, matches: (i: SavedItem) => boolean): boolean {
  const walk = (items: SavedItem[]): boolean =>
    items.some((i) => matches(i) || (i.type === 'group' && walk(i.items)))
  return side.layers.some((l) => walk(l.items))
}

export const versionFor = (sides: Record<SideId, SavedSide>): number => {
  if (SIDES.some((s) => hasItem(sides[s], i => i.type === 'stroke' && i.detail === 'rings'))) return FORMAT_VERSION
  if (SIDES.some((s) => hasItem(sides[s], i => i.type === 'stroke' && !!i.detail))) return DETAIL_VERSION
  if (SIDES.some((s) => hasItem(sides[s], i => i.type === 'shape'))) return SHAPE_VERSION
  if (SIDES.some((s) => sides[s].regions)) return GARMENT_VERSION
  return PLAIN_VERSION
}

/** Uploaded pictures that a side shows. */
export function assetsOf(side: SavedSide): string[] {
  const sources = [side.reference?.source, ...side.layers.map((l) => l.fill?.fabric?.source)]
  return sources.flatMap((s) => (s?.kind === 'import' ? [s.assetId] : []))
}

export function strokeIdsOf(side: SavedSide): string[] {
  const idsIn = (items: SavedItem[]): string[] =>
    items.flatMap((i) => (i.type === 'group' ? idsIn(i.items) : i.type === 'stroke' ? [i.id] : []))
  return side.layers.flatMap((l) => idsIn(l.items))
}

export function* strokesIn(items: Iterable<LayerItem>): Generator<StrokeRecord> {
  for (const item of items) {
    if (item.kind === 'stroke') yield item
    else if (item.kind === 'group') yield* strokesIn(item.items)
  }
}

export function saveStroke(stroke: StrokeRecord): SavedStroke {
  const { id, brush, color, size, opacity, hardness, flow, smoothing, string, points } = stroke
  return { id, brush, color, size, opacity, hardness, flow, smoothing, string, points }
}

// --- Reading -----------------------------------------------------------------

/**
 * Checks everything the editor relies on. Parts it does not know are left in
 * place, and saving writes them back, so an older editor cannot erase them.
 */
export function readManifest(raw: unknown): ProjectManifest {
  if (!isObject(raw) || raw.format !== FORMAT || typeof raw.version !== 'number') {
    throw damaged('description')
  }
  if (raw.version > FORMAT_VERSION) {
    throw new NewerFormatError('This project was saved by a newer version of the studio. Reload the page to update.')
  }
  const { canvas, sides } = raw
  const isEdge = (n: unknown) => Number.isInteger(n) && (n as number) > 0 && (n as number) <= MAX_DOCUMENT_EDGE
  if (!isObject(canvas) || !isEdge(canvas.width) || !isEdge(canvas.height)) throw damaged('page size')
  if (typeof raw.id !== 'string' || typeof raw.name !== 'string') throw damaged('description')
  if (!isObject(sides)) throw damaged('artwork')
  for (const side of SIDES) checkSide(sides[side])
  if (!SIDES.includes(raw.activeSide as SideId)) throw damaged('description')
  return raw as ProjectManifest
}

function checkSide(side: unknown): void {
  if (!isObject(side) || !Array.isArray(side.layers) || side.layers.length === 0) throw damaged('artwork')
  for (const layer of side.layers as unknown[]) {
    if (!isObject(layer) || typeof layer.id !== 'string' || typeof layer.name !== 'string') {
      throw damaged('layer list')
    }
    if (!isShare(layer.opacity) || !isBlend(layer.blend)) throw damaged('layer list')
    checkItems(layer.items)
  }
  checkGarments(side)
  const { reference } = side
  if (reference === null) return
  if (!isObject(reference) || !isObject(reference.source) || !isRect(reference.rect)) {
    throw damaged('reference')
  }
  if (!isShare(reference.opacity)) throw damaged('reference')
}

function checkGarments({ regions = [], layers }: Json): void {
  if (!Array.isArray(regions)) throw damaged('garment list')
  const ids = new Set<unknown>()
  for (const region of regions as unknown[]) {
    if (!isObject(region) || typeof region.id !== 'string' || typeof region.name !== 'string') {
      throw damaged('garment list')
    }
    const { rings } = region
    if (!Array.isArray(rings) || !rings.every(isRing)) throw damaged('garment list')
    ids.add(region.id)
  }
  for (const { regionId = null, fill = null } of layers as Json[]) {
    if (regionId !== null && !ids.has(regionId)) throw damaged('garment list')
    if (fill !== null && (regionId === null || !isFill(fill))) throw damaged('garment colors')
  }
}

const isRing = (ring: unknown) =>
  ring instanceof Float32Array && ring.length >= 6 && ring.length % 2 === 0 && ring.every(Number.isFinite)
const isColor = (value: unknown) => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)

function isFill(fill: unknown): fill is LayerFill {
  if (!isObject(fill) || !isColor(fill.color) || typeof fill.lining !== 'boolean') return false
  const { fabric } = fill
  if (fabric === null) return true
  if (!isObject(fabric) || !isObject(fabric.source)) return false
  const { source, tint, scale, angle, x, y, opacity, repeat } = fabric
  const known =
    source.kind === 'builtin'
      ? FABRIC_IDS.includes(source.id as FabricId)
      : source.kind === 'import' && typeof source.assetId === 'string'
  return (
    known &&
    (tint === null || isColor(tint)) &&
    [scale, angle, x, y].every(Number.isFinite) &&
    (scale as number) > 0 &&
    isShare(opacity) &&
    REPEATS.includes(repeat as Repeat)
  )
}

function checkItems(items: unknown): void {
  if (!Array.isArray(items)) throw damaged('artwork')
  for (const item of items as unknown[]) {
    if (!isObject(item) || typeof item.id !== 'string') throw damaged('artwork')
    if (item.type === 'stroke') continue
    if (item.type === 'shape') {
      if (!readShape(item)) throw damaged('artwork')
      continue
    }
    if (item.type !== 'group' || !isShare(item.opacity) || !isBlend(item.blend)) throw damaged('artwork')
    checkItems(item.items)
  }
}

function isRect(value: unknown): value is Rect {
  return isObject(value) && [value.x, value.y, value.w, value.h].every((n) => Number.isFinite(n))
}

function readStroke(raw: SavedStroke | undefined): StrokeRecord | null {
  if (!raw || !(raw.brush in BRUSHES) || !(raw.points instanceof Float32Array)) return null
  const { size, opacity, hardness, flow, smoothing, string } = raw
  if (![size, opacity, hardness, flow, smoothing, string].every(Number.isFinite)) return null
  if (raw.points.length === 0 || raw.points.length % 4 !== 0 || !raw.points.every(Number.isFinite)) return null
  return { kind: 'stroke', ...raw }
}

export type LoadedSide = { layers: LayerData[]; missing: number }

/**
 * Turn a saved side back into layers. A stroke that cannot be read is left out and
 * counted, because losing one line is better than losing the drawing.
 */
export function loadSide(side: SavedSide, strokes: ReadonlyMap<string, SavedStroke>): LoadedSide {
  let missing = 0
  // Duplicated layers share strokes, and must keep sharing them to stay small.
  const loaded = new Map<string, StrokeRecord>()
  const loadItem = (item: SavedItem): LayerItem | null => {
    if (item.type === 'group') {
      const { id, opacity, blend, clipped } = item
      return { kind: 'group', id, items: loadItems(item.items), opacity, blend, clipped: clipped === true }
    }
    if (item.type === 'shape') {
      const shape = readShape(item)
      if (!shape) missing += 1
      return shape
    }
    const stroke = loaded.get(item.id) ?? readStroke(strokes.get(item.id))
    if (stroke) loaded.set(item.id, stroke)
    else missing += 1
    return stroke
  }
  const loadItems = (items: SavedItem[]) => items.map(loadItem).filter((i): i is LayerItem => i !== null)
  const layers = side.layers.map((layer) => ({
    id: layer.id,
    name: layer.name,
    visible: layer.visible !== false,
    locked: layer.locked === true,
    opacity: layer.opacity,
    blend: layer.blend,
    clipped: layer.clipped === true,
    regionId: layer.regionId ?? null,
    fill: layer.fill ?? null,
    items: loadItems(layer.items),
  }))
  return { layers, missing }
}
