import type { ShapeRecord } from './shapeModel'

export type { ShapeRecord }

export type BrushId =
  | import('./details').Detail
  | 'pencil'
  | 'fineliner'
  | 'ink'
  | 'marker'
  | 'charcoal'
  | 'airbrush'
  | 'eraser'

export type StrokeStyle = {
  brush: BrushId
  /** #rrggbb */
  color: string
  /** Nominal diameter in document pixels. */
  size: number
  /** 0–1. Caps the whole stroke; for the eraser this is the erase strength. */
  opacity: number
  /** 0–1. Edge sharpness of the airbrush and eraser. */
  hardness: number
  /** 0–1. How much each dab lays down before it builds up. */
  flow: number
  /** 0–1. Rounds off hand jitter. */
  smoothing: number
  /** Length in document pixels of the string the brush is pulled on; 0 is off. */
  string: number
}

/** Vector source of truth for one stroke; tiles can always be rebuilt from it. Never mutated. */
export type StrokeRecord = StrokeStyle & {
  kind: 'stroke'
  id: string
  /** Raw input samples in document space: x, y, pressure, tilt, … */
  points: Float32Array
}

export type BlendMode = 'normal' | 'multiply' | 'screen'

/** A merged layer. Keeping its strokes means merging loses no editable data. */
export type GroupRecord = {
  kind: 'group'
  id: string
  items: LayerItem[]
  opacity: number
  blend: BlendMode
  /** Shown only where the items before it in the same list have pixels. */
  clipped: boolean
}

export type LayerItem = StrokeRecord | GroupRecord | ShapeRecord

export const FABRIC_IDS = [
  'cotton', 'linen', 'denim', 'knit', 'silk', 'satin', 'velvet', 'leather', 'lace', 'chiffon',
] as const
export type FabricId = (typeof FABRIC_IDS)[number]

/** How a picture continues past its edges: as it is, faded into itself, or mirrored. */
export const REPEATS = ['straight', 'blend', 'mirror'] as const
export type Repeat = (typeof REPEATS)[number]

/** A material as it lies on a garment. */
export type FabricFill = {
  source: { kind: 'builtin'; id: FabricId } | { kind: 'import'; assetId: string; name: string }
  /** #rrggbb, or null for the material's own colour. */
  tint: string | null
  scale: number
  /** Degrees. */
  angle: number
  /** The page point the pattern starts from. */
  x: number
  y: number
  opacity: number
  /** How an uploaded picture continues past its edge. */
  repeat: Repeat
}

/** What a fill layer shows inside its garment. */
export type LayerFill = {
  color: string
  fabric: FabricFill | null
  /** The colour also shows behind the fabric. Off keeps lace and chiffon see-through. */
  lining: boolean
}

/**
 * A garment, or a part of one. The id is stable, so a tech pack can refer to it. The outline
 * is a drawing in page pixels and says nothing about physical size.
 */
export type GarmentRegion = {
  id: string
  name: string
  rings: readonly Float32Array[]
  /** Free text such as composition or weight. */
  material: { note: string } | null
}

export type Rect = { x: number; y: number; w: number; h: number }

/** Axis-aligned mapping from document pixels to canvas pixels: canvas = doc * scale + t. */
export type Placement = { scale: number; tx: number; ty: number }

/** What the user sees: screen = rotate(angle) * doc * scale + t, in device pixels. */
export type LabView = Placement & { angle: number }

export type CanvasFactory = (width: number, height: number) => HTMLCanvasElement

export const createDomCanvas: CanvasFactory = (width, height) => {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas
}

export function context2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas 2D is unavailable')
  return ctx
}

export function resetContext(ctx: CanvasRenderingContext2D): void {
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
}

export function clipTo(ctx: CanvasRenderingContext2D, rect: Rect): void {
  ctx.beginPath()
  ctx.rect(rect.x, rect.y, rect.w, rect.h)
  ctx.clip()
}

/** Zero size frees the backing store now; iOS Safari caps total canvas memory. */
export function freeCanvas(canvas: HTMLCanvasElement): void {
  canvas.width = 0
  canvas.height = 0
}

export function unionRect(a: Rect | null, b: Rect | null): Rect | null {
  if (!a) return b
  if (!b) return a
  const x = Math.min(a.x, b.x)
  const y = Math.min(a.y, b.y)
  return {
    x,
    y,
    w: Math.max(a.x + a.w, b.x + b.w) - x,
    h: Math.max(a.y + a.h, b.y + b.h) - y,
  }
}

export function intersectRect(a: Rect, b: Rect): Rect | null {
  const x = Math.max(a.x, b.x)
  const y = Math.max(a.y, b.y)
  const w = Math.min(a.x + a.w, b.x + b.w) - x
  const h = Math.min(a.y + a.h, b.y + b.h) - y
  return w > 0 && h > 0 ? { x, y, w, h } : null
}

let nextId = 0
const session = Math.random().toString(36).slice(2, 8)

/** Unique across sessions, because ids are saved with the artwork. */
export function createId(prefix: string): string {
  nextId += 1
  return `${prefix}-${Date.now().toString(36)}-${session}-${nextId.toString(36)}`
}
