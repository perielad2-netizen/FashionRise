import { DETAILS, isDetail, type Detail } from './details'
import type { BrushId, StrokeStyle } from './types'

/** What the user adjusts. `stabilization` becomes a string length when a stroke starts. */
export type BrushSettings = Omit<StrokeStyle, 'brush' | 'color' | 'string'> & {
  /** 0–1. */
  stabilization: number
}

type AdjustableSetting = 'hardness' | 'flow'

export type BrushDefinition = {
  id: BrushId
  name: string
  /** One line for the brush list. */
  use: string
  operation: 'source-over' | 'multiply' | 'destination-out'
  /** Share of half the size, from pressure and tilt (0 upright, 1 flat). */
  radius: (pressure: number, tilt: number) => number
  /** Opacity of one dab at full flow, from pressure and tilt. */
  dab: (pressure: number, tilt: number) => number
  /** Distance between dabs as a share of the diameter. */
  spacing: number
  /** How far marks can land outside the radius, as a multiple of it. */
  reach: number
  /** How strongly finger speed stands in for pressure. */
  speedResponse: number
  /** An oval nib. Its fixed angle gives thick and thin strokes. */
  nib?: { ratio: number; angle: number }
  sizeRange: [number, number]
  defaults: BrushSettings
  adjusts: AdjustableSetting[]
}

const mix = (from: number, to: number, t: number) => from + (to - from) * t

const defaults = (
  size: number,
  patch: Partial<BrushSettings> = {},
): BrushSettings => ({
  size,
  opacity: 1,
  hardness: 1,
  flow: 1,
  smoothing: 0.45,
  stabilization: 0,
  ...patch,
})

function detailBrush(id: Detail): BrushDefinition {
  const [name, size, spacing] = DETAILS[id]
  return {
    id, name, use: 'Draw along the seam.', operation: 'source-over',
    radius: () => 1, dab: () => 1, spacing, speedResponse: 0,
    // A stitch can extend back one complete interval plus its width.
    reach: Math.max(1.2, spacing * 2 + 1), sizeRange: [3, 160],
    defaults: defaults(size, { smoothing: 0.5 }), adjusts: [],
  }
}
export const DETAIL_BRUSHES = (Object.keys(DETAILS) as Detail[]).map(detailBrush)
const detailMap = Object.fromEntries(DETAIL_BRUSHES.map(b => [b.id, b])) as Record<Detail, BrushDefinition>

export const BRUSHES: Record<BrushId, BrushDefinition> = {
  ...detailMap,
  pencil: {
    id: 'pencil',
    name: 'Graphite pencil',
    use: 'Sketching and soft shading. Tilt a pen to shade wide.',
    operation: 'source-over',
    radius: (p, tilt) => mix(0.7, 1.25, p) * mix(1, 4.5, tilt),
    dab: (p, tilt) => mix(0.1, 0.62, p ** 1.4) * mix(1, 0.4, tilt),
    spacing: 0.16,
    reach: 1.35,
    speedResponse: 0.9,
    sizeRange: [2, 60],
    defaults: defaults(9, { flow: 0.8, smoothing: 0.35 }),
    adjusts: ['flow'],
  },
  fineliner: {
    id: 'fineliner',
    name: 'Technical fineliner',
    use: 'Even line for seams and flats.',
    operation: 'source-over',
    radius: (p) => mix(0.96, 1.04, p),
    dab: () => 1,
    spacing: 0,
    reach: 1,
    speedResponse: 0,
    sizeRange: [1, 40],
    defaults: defaults(5, { smoothing: 0.6 }),
    adjusts: [],
  },
  ink: {
    id: 'ink',
    name: 'Pressure ink',
    use: 'Line that swells and tapers.',
    operation: 'source-over',
    radius: (p) => 1 + 0.8 * (2 * p - 1),
    dab: () => 1,
    spacing: 0,
    reach: 1,
    speedResponse: 1,
    sizeRange: [1, 120],
    defaults: defaults(12, { smoothing: 0.5 }),
    adjusts: [],
  },
  marker: {
    id: 'marker',
    name: 'Fashion marker',
    use: 'Flat translucent color that darkens where strokes overlap.',
    operation: 'multiply',
    radius: () => 1,
    dab: () => 1,
    spacing: 0,
    reach: 1,
    speedResponse: 0,
    nib: { ratio: 0.42, angle: -Math.PI / 4.5 },
    sizeRange: [8, 240],
    defaults: defaults(72, { opacity: 0.6, smoothing: 0.55 }),
    adjusts: [],
  },
  charcoal: {
    id: 'charcoal',
    name: 'Soft charcoal',
    use: 'Broad grainy tone that builds up.',
    operation: 'source-over',
    radius: (p, tilt) => mix(0.75, 1.15, p) * mix(1, 2, tilt),
    dab: (p, tilt) => mix(0.06, 0.4, p) * mix(1, 0.6, tilt),
    spacing: 0.13,
    reach: 1.4,
    speedResponse: 0.6,
    sizeRange: [8, 240],
    defaults: defaults(46, { flow: 0.7, smoothing: 0.4 }),
    adjusts: ['flow'],
  },
  airbrush: {
    id: 'airbrush',
    name: 'Soft airbrush',
    use: 'Smooth shading and blush.',
    operation: 'source-over',
    radius: () => 1,
    dab: (p) => mix(0.03, 0.27, p),
    spacing: 0.1,
    reach: 1,
    speedResponse: 0.25,
    sizeRange: [10, 600],
    defaults: defaults(180, { hardness: 0, flow: 0.4, smoothing: 0.5 }),
    adjusts: ['hardness', 'flow'],
  },
  eraser: {
    id: 'eraser',
    name: 'Precision eraser',
    use: 'Crisp by default. Lower the hardness for a soft edge.',
    operation: 'destination-out',
    radius: () => 1,
    dab: () => 0.55,
    spacing: 0.08,
    reach: 1,
    speedResponse: 0,
    sizeRange: [1, 400],
    defaults: defaults(28),
    adjusts: ['hardness'],
  },
}

export const DRAWING_BRUSHES: BrushDefinition[] = [
  BRUSHES.pencil,
  BRUSHES.fineliner,
  BRUSHES.ink,
  BRUSHES.marker,
  BRUSHES.charcoal,
  BRUSHES.airbrush,
]

/** Crisp brushes fill one outline; grainy and soft ones lay down many dabs. */
export function usesDabs({ brush, hardness }: Pick<StrokeStyle, 'brush' | 'hardness'>): boolean {
  if (brush === 'eraser') return hardness < 1
  return isDetail(brush) || brush === 'pencil' || brush === 'charcoal' || brush === 'airbrush'
}

export function defaultStyle(brush: BrushId, color: string): StrokeStyle {
  const { stabilization: _, ...settings } = BRUSHES[brush].defaults
  return { brush, color, ...settings, string: 0 }
}
