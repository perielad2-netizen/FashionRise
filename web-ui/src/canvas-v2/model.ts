import { parseFillOp, type FillOp } from '@/lib/fills'

import { pickProfessionalFields } from '@/lib/professionalBrushes'
import type { Stroke } from '@/lib/strokes'
import { BRUSHES } from './engine/brushes'
import { isDetail } from './engine/details'
import type { BrushId, StrokeStyle } from './engine/types'

/** Newest preview document this build reads. */
export const CANVAS_V2_VERSION = 1
export const CANVAS_V2_FORMAT = 'fashionrise-canvas-v2'

export type CanvasV2Mark = {
  renderer: 1
  brush: BrushId
  samples: number[]
  hardness: number
  flow: number
  smoothing: number
}

export type CanvasStroke = Stroke & { canvasV2?: CanvasV2Mark }

export type CanvasSide = {
  strokes: CanvasStroke[]
  fills: FillOp[]
}

export type CanvasDocument = {
  format: typeof CANVAS_V2_FORMAT
  version: number
  model: string
  activeSide: 'front' | 'back'
  front: CanvasSide
  back: CanvasSide
  brush: {
    tool: 'draw' | 'erase' | 'fill' | 'eyedropper'
    color: string
    size: number
    opacity: number
    brushKind: 'tapered' | 'charcoal' | 'airbrush'
    drawBrush: BrushId | null
  }
}

export class NewerCanvasError extends Error {}
export class DamagedCanvasError extends Error {}

export const isCanvasV2 = (stroke: CanvasStroke): stroke is CanvasStroke & { canvasV2: CanvasV2Mark } =>
  stroke.canvasV2?.renderer === 1

export function styleOf(stroke: CanvasStroke & { canvasV2: CanvasV2Mark }): StrokeStyle {
  const mark = stroke.canvasV2
  return {
    brush: mark.brush,
    color: stroke.color,
    size: stroke.size,
    opacity: stroke.opacity,
    hardness: mark.hardness,
    flow: mark.flow,
    smoothing: mark.smoothing,
    string: 0,
  }
}

export function makeV2Stroke(input: {
  id: string
  brush: BrushId
  color: string
  size: number
  opacity: number
  samples: number[]
}): CanvasStroke {
  const settings = BRUSHES[input.brush].defaults
  const points: number[] = []
  for (let i = 0; i < input.samples.length; i += 4) {
    points.push(input.samples[i]!, input.samples[i + 1]!, input.samples[i + 2]!)
  }
  return {
    id: input.id,
    tool: input.brush === 'eraser' ? 'erase' : 'draw',
    points,
    color: input.color,
    size: input.size,
    opacity: input.opacity,
    brushKind: 'tapered',
    canvasV2: {
      renderer: 1,
      brush: input.brush,
      samples: input.samples,
      hardness: settings.hardness,
      flow: settings.flow,
      smoothing: settings.smoothing,
    },
  }
}

const brushes = new Set<string>(Object.keys(BRUSHES))

export function readStroke(raw: unknown): CanvasStroke | null {
  if (!raw || typeof raw !== 'object') return null
  const value = raw as Record<string, unknown>
  if (value.tool !== 'draw' && value.tool !== 'erase') return null
  if (typeof value.id !== 'string' || !value.id) return null
  if (!Array.isArray(value.points) || !value.points.every((n) => typeof n === 'number' && Number.isFinite(n))) {
    return null
  }
  if (typeof value.color !== 'string' || typeof value.size !== 'number' || typeof value.opacity !== 'number') {
    return null
  }
  const stroke: CanvasStroke = {
    id: value.id,
    tool: value.tool,
    points: [...value.points],
    color: value.color,
    size: value.size,
    opacity: value.opacity,
    ...pickProfessionalFields(value),
  }
  const mark = value.canvasV2
  if (mark == null) return stroke
  if (!mark || typeof mark !== 'object') return null
  const record = mark as Record<string, unknown>
  if (record.renderer !== 1 || typeof record.brush !== 'string' || !brushes.has(record.brush)) return null
  if (!Array.isArray(record.samples) || record.samples.length < 4 || record.samples.length % 4 !== 0) return null
  if (!record.samples.every((n) => typeof n === 'number' && Number.isFinite(n))) return null
  stroke.canvasV2 = {
    renderer: 1,
    brush: record.brush as BrushId,
    samples: [...record.samples] as number[],
    hardness: typeof record.hardness === 'number' ? record.hardness : 1,
    flow: typeof record.flow === 'number' ? record.flow : 1,
    smoothing: typeof record.smoothing === 'number' ? record.smoothing : 0.45,
  }
  if (stroke.tool === 'draw' && stroke.canvasV2.brush === 'eraser') return null
  if (isDetail(stroke.canvasV2.brush) && stroke.tool !== 'draw') return null
  return stroke
}

const brushKinds = new Set(['tapered', 'charcoal', 'airbrush'])
const tools = new Set(['draw', 'erase', 'fill', 'eyedropper'])

export function readBrush(raw: unknown, fallback: CanvasDocument['brush']): CanvasDocument['brush'] {
  if (!raw || typeof raw !== 'object') return fallback
  const value = raw as Record<string, unknown>
  const brushKind = typeof value.brushKind === 'string' && brushKinds.has(value.brushKind)
    ? value.brushKind as CanvasDocument['brush']['brushKind']
    : fallback.brushKind
  const drawBrush = typeof value.drawBrush === 'string' && brushes.has(value.drawBrush)
    ? value.drawBrush as BrushId
    : null
  return {
    tool: typeof value.tool === 'string' && tools.has(value.tool) ? value.tool as CanvasDocument['brush']['tool'] : fallback.tool,
    color: typeof value.color === 'string' ? value.color : fallback.color,
    size: typeof value.size === 'number' && Number.isFinite(value.size) ? value.size : fallback.size,
    opacity: typeof value.opacity === 'number' && Number.isFinite(value.opacity) ? value.opacity : fallback.opacity,
    brushKind,
    drawBrush,
  }
}

/** Open a copied production design. The copy is rewritten only in preview storage. */
export function documentFromLegacyCopy(raw: unknown): CanvasDocument {
  if (!raw || typeof raw !== 'object') throw new DamagedCanvasError('This copied design could not be read.')
  const value = raw as Record<string, unknown>
  if (value.format === CANVAS_V2_FORMAT) return readDocument(raw)
  const base = emptyDocument(typeof value.model === 'string' ? value.model : 'female-straight')
  const frontRaw = value.front && typeof value.front === 'object' ? value.front : value
  const backRaw = value.back && typeof value.back === 'object' ? value.back : { strokes: [], fills: [] }
  const side = (input: unknown): CanvasSide => {
    if (!input || typeof input !== 'object') throw new DamagedCanvasError('A side of this copied design is damaged.')
    const record = input as { strokes?: unknown; fills?: unknown }
    const strokeList = Array.isArray(record.strokes) ? record.strokes : []
    const fillList = Array.isArray(record.fills) ? record.fills : []
    const strokes = strokeList.map(readStroke)
    if (strokes.some((stroke) => stroke == null)) throw new DamagedCanvasError('A stroke in this copied design is damaged.')
    const fills = fillList.map(parseFillOp)
    if (fills.some((fill) => fill == null)) throw new DamagedCanvasError('A fill in this copied design is damaged.')
    return { strokes: strokes as CanvasSide['strokes'], fills: fills as FillOp[] }
  }
  return {
    ...base,
    activeSide: value.activeSide === 'back' ? 'back' : 'front',
    front: side(frontRaw),
    back: side(backRaw),
  }
}

function readSide(raw: unknown): CanvasSide {
  if (!raw || typeof raw !== 'object') throw new DamagedCanvasError('A side of this design is damaged.')
  const side = raw as { strokes?: unknown; fills?: unknown }
  if (!Array.isArray(side.strokes) || !Array.isArray(side.fills)) {
    throw new DamagedCanvasError('A side of this design is damaged.')
  }
  const strokes = side.strokes.map(readStroke)
  if (strokes.some((stroke) => stroke == null)) throw new DamagedCanvasError('A stroke in this design is damaged.')
  const fills = side.fills.map(parseFillOp)
  if (fills.some((fill) => fill == null)) throw new DamagedCanvasError('A fill in this design is damaged.')
  return { strokes: strokes as CanvasSide['strokes'], fills: fills as FillOp[] }
}

export function readDocument(raw: unknown): CanvasDocument {
  if (!raw || typeof raw !== 'object') throw new DamagedCanvasError('This design could not be read.')
  const value = raw as Record<string, unknown>
  if (value.format !== CANVAS_V2_FORMAT || typeof value.version !== 'number') {
    throw new DamagedCanvasError('This design could not be read.')
  }
  if (value.version > CANVAS_V2_VERSION) {
    throw new NewerCanvasError('This design was saved by a newer Canvas 2.0. The original was left untouched.')
  }
  if (value.version !== CANVAS_V2_VERSION) {
    throw new DamagedCanvasError('This design uses a version this preview cannot read. The original was left untouched.')
  }
  const base = emptyDocument(typeof value.model === 'string' ? value.model : 'female-straight')
  return {
    ...base,
    version: value.version,
    activeSide: value.activeSide === 'back' ? 'back' : 'front',
    front: readSide(value.front),
    back: readSide(value.back),
    brush: readBrush(value.brush, base.brush),
  }
}

export function emptyDocument(model = 'female-straight'): CanvasDocument {
  return {
    format: CANVAS_V2_FORMAT,
    version: CANVAS_V2_VERSION,
    model,
    activeSide: 'front',
    front: { strokes: [], fills: [] },
    back: { strokes: [], fills: [] },
    brush: {
      tool: 'draw',
      color: '#1C1C1E',
      size: 1.75,
      opacity: 1,
      brushKind: 'tapered',
      drawBrush: null,
    },
  }
}
