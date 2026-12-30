import type { ArtworkDocument, LayerData, LayerProperties, Reference } from '../engine/artworkDocument'
import { MAX_DOCUMENT_EDGE } from '../engine/artworkDocument'
import { BRUSHES } from '../engine/brushes'
import type { BlendMode, LayerItem, Rect, StrokeRecord } from '../engine/types'

/**
 * The saved form of a project. Strokes are stored next to this manifest under their
 * ids, so a save writes only what is new. See docs/STUDIO-LAB-PHASE-1A.md for how
 * technical flats, measurements and materials are meant to join it.
 */
export const FORMAT = 'fashionrise-studio'
export const FORMAT_VERSION = 1

export const SIDES = ['front', 'back'] as const
export type SideId = (typeof SIDES)[number]

export type SavedItem =
  | { type: 'stroke'; id: string }
  | {
      type: 'group'
      id: string
      items: SavedItem[]
      opacity: number
      blend: BlendMode
      clipped: boolean
    }

export type SavedLayer = LayerProperties & { id: string; items: SavedItem[] }

export type SavedReference = Pick<Reference, 'source' | 'rect' | 'opacity' | 'visible'>

export type SavedSide = {
  layers: SavedLayer[]
  activeLayerId: string
  reference: SavedReference | null
}

export type ProjectManifest = {
  format: typeof FORMAT
  version: typeof FORMAT_VERSION
  id: string
  name: string
  createdAt: number
  updatedAt: number
  /** Pixels of the illustration. Says nothing about physical garment size. */
  canvas: { width: number; height: number }
  activeSide: SideId
  sides: Record<SideId, SavedSide>
}

export type SavedStroke = Omit<StrokeRecord, 'kind'>

export class FormatError extends Error {}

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
  if (item.kind === 'stroke') return { type: 'stroke', id: item.id }
  const { id, items, opacity, blend, clipped } = item
  return { type: 'group', id, items: items.map(saveItem), opacity, blend, clipped }
}

/** `stored` is the side as last read, whose unknown fields are kept. */
export function saveSide(doc: ArtworkDocument, stored?: SavedSide): SavedSide {
  const before = new Map(stored?.layers.map((l) => [l.id, l]))
  return {
    ...stored,
    layers: doc.layers.map(({ id, name, visible, locked, opacity, blend, clipped, items }) => ({
      ...before.get(id),
      ...{ id, name, visible, locked, opacity, blend, clipped },
      items: items.map(saveItem),
    })),
    activeLayerId: doc.activeLayer.id,
    reference: doc.reference && {
      source: doc.reference.source,
      rect: doc.reference.rect,
      opacity: doc.reference.opacity,
      visible: doc.reference.visible,
    },
  }
}

export function* strokesIn(items: Iterable<LayerItem>): Generator<StrokeRecord> {
  for (const item of items) {
    if (item.kind === 'stroke') yield item
    else yield* strokesIn(item.items)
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
    throw new FormatError('This project was saved by a newer version of the studio. Reload the page to update.')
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
  const { reference } = side
  if (reference === null) return
  if (!isObject(reference) || !isObject(reference.source) || !isRect(reference.rect)) {
    throw damaged('reference')
  }
  if (!isShare(reference.opacity)) throw damaged('reference')
}

function checkItems(items: unknown): void {
  if (!Array.isArray(items)) throw damaged('artwork')
  for (const item of items as unknown[]) {
    if (!isObject(item) || typeof item.id !== 'string') throw damaged('artwork')
    if (item.type === 'stroke') continue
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
  if (raw.points.length === 0 || raw.points.length % 4 !== 0) return null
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
    items: loadItems(layer.items),
  }))
  return { layers, missing }
}
